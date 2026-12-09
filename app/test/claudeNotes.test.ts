import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { checkClaude, claudeChat, ClaudeEngine, ClaudeNotesError, claudeModelOf, DEFAULT_CLAUDE_MODEL, explain, toClaudeMessages, type ClaudeDeps } from '../src/main/claudeNotes'
import type { Engine } from '../src/main/engine'

/** a client whose stream sends these words, then a final message, recording what it was asked */
function fakeClient(words: string[], final: { stop_reason?: string; model?: string } = {}, fail?: Error) {
  const asked: { params: Record<string, unknown>; opts: Record<string, unknown> }[] = []
  const stream = (params: Record<string, unknown>, opts: Record<string, unknown>) => {
    asked.push({ params, opts })
    return {
      async *[Symbol.asyncIterator]() {
        if (fail) throw fail
        for (const w of words) yield { type: 'content_block_delta', delta: { type: 'text_delta', text: w } }
      },
      finalMessage: async () => ({ model: final.model ?? params.model, stop_reason: final.stop_reason ?? 'end_turn', usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0 } }),
    }
  }
  return { asked, client: { beta: { messages: { stream } } } as unknown as Anthropic }
}
const deps = (client: Anthropic, model = 'claude-opus-5-5'): ClaudeDeps => ({ client: () => client, model: () => model })

describe('the engine messages as Claude messages', () => {
  it('moves system messages to the system prompt and joins neighbours with the same role', () => {
    expect(toClaudeMessages([
      { role: 'system', content: 'You write meeting notes.' },
      { role: 'user', content: 'Transcript' },
      { role: 'user', content: 'Notes' },
      { role: 'assistant', content: 'Earlier answer' },
      { role: 'user', content: 'Write the summary.' },
    ])).toEqual({ system: 'You write meeting notes.', messages: [
      { role: 'user', content: 'Transcript\n\nNotes' },
      { role: 'assistant', content: 'Earlier answer' },
      { role: 'user', content: 'Write the summary.' },
    ] })
  })
  it('never starts with Claude, and turns a started answer into an instruction (no prefill)', () => {
    expect(toClaudeMessages([{ role: 'assistant', content: 'stray' }, { role: 'user', content: 'Title?' }, { role: 'assistant', content: '"' }]))
      .toEqual({ messages: [{ role: 'user', content: 'Title?\n\nBegin your answer with exactly: "' }] })
  })
})

describe('a request to Claude', () => {
  it('streams the words, with the model picked, medium effort, caching and server-side fallback', async () => {
    const { client, asked } = fakeClient(['Key ', 'points'])
    const got: string[] = []
    const ac = new AbortController()
    const text = await claudeChat(deps(client, 'claude-sonnet-5-5'), { messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'U' }], maxTokens: 400, temperature: 0.2 }, (t) => got.push(t), ac.signal)
    expect(text).toBe('Key points')
    expect(got).toEqual(['Key ', 'points'])
    const p = asked[0].params
    expect(p).toMatchObject({ model: 'claude-sonnet-5-5', system: 'S', messages: [{ role: 'user', content: 'U' }], output_config: { effort: 'medium' }, cache_control: { type: 'ephemeral' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    // room for thinking on top of the answer; no sampling settings (these models refuse them)
    expect(p.max_tokens).toBe(8400)
    expect(p).not.toHaveProperty('temperature')
    expect(asked[0].opts.signal).toBe(ac.signal)
  })
  it('a refusal is an error the notes can show', async () => {
    const { client } = fakeClient(['x'], { stop_reason: 'refusal' })
    await expect(claudeChat(deps(client), { messages: [{ role: 'user', content: 'U' }] }, () => {})).rejects.toMatchObject({ kind: 'refused' })
  })
  it('a refused key and a lost connection become plain words, never the key', () => {
    const auth = new Anthropic.AuthenticationError(401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 'invalid', new Headers())
    expect(explain(auth)).toMatchObject({ kind: 'key' })
    expect(explain(new Anthropic.APIConnectionError({ message: 'offline' }))).toMatchObject({ kind: 'network' })
    expect((explain(auth) as Error).message).not.toContain('x-api-key')
  })
  it('a stopped job stops with its own reason, not as a Claude error', async () => {
    const ac = new AbortController()
    const reason = new Error('stopped')
    ac.abort(reason)
    const { client } = fakeClient([], {}, new Anthropic.APIUserAbortError())
    await expect(claudeChat(deps(client), { messages: [{ role: 'user', content: 'U' }] }, () => {}, ac.signal)).rejects.toBe(reason)
  })
})

describe('the Claude engine', () => {
  it('loads nothing, counts high, reads nothing ahead, and keeps meaning search on this computer', async () => {
    const local = { embed: vi.fn(async () => [[1, 2]]), unloadEmbed: vi.fn(async () => {}), onExit: vi.fn(), dispose: vi.fn() } as unknown as Engine
    const e = new ClaudeEngine(local, deps(fakeClient(['ok']).client))
    expect((await e.load()).contextSize).toBeGreaterThan(100_000)
    expect(await e.count(['abcdef'])).toEqual([2])
    expect(await e.preload()).toBe(0)
    expect(await e.embed('/models/embed.gguf', ['hi'])).toEqual([[1, 2]])
    expect(local.embed).toHaveBeenCalledWith('/models/embed.gguf', ['hi'])
    expect(await e.chat({ messages: [{ role: 'user', content: 'U' }] }, () => {})).toBe('ok')
  })
  it('falls back to Opus 5.5 for a model name it does not know', () => {
    expect(claudeModelOf('claude-haiku-5-5')).toBe('claude-haiku-5-5')
    expect(claudeModelOf('gpt-something')).toBe(DEFAULT_CLAUDE_MODEL)
    expect(claudeModelOf(undefined)).toBe(DEFAULT_CLAUDE_MODEL)
  })
  it('Test checks the key with a model lookup, which uses no tokens', async () => {
    const ok = { models: { retrieve: vi.fn(async () => ({ id: 'claude-opus-5-5' })) } } as unknown as Anthropic
    expect(await checkClaude(ok, 'claude-opus-5-5')).toBe('ok')
    const bad = { models: { retrieve: async () => { throw new Anthropic.AuthenticationError(401, undefined, 'invalid', new Headers()) } } } as unknown as Anthropic
    expect(await checkClaude(bad, 'claude-opus-5-5')).toBe('key')
    expect(new ClaudeNotesError('x', 'key')).toBeInstanceOf(Error)
  })
})
