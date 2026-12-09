import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { describe, expect, it, vi } from 'vitest'
import { checkCloud, cloudChat, CloudEngine, explainOpenAI, openaiClient, readCloudChoice, withoutThinking, type CloudConfig } from '../src/main/cloudNotes'
import type { Engine } from '../src/main/engine'
import { NotesProviderError } from '../src/main/providerError'
import { PROVIDERS, providerOf, validBaseUrl } from '../src/shared/providers'

const ollama = providerOf('ollama'), openrouter = providerOf('openrouter'), anthropic = providerOf('anthropic')

/** an OpenAI-style client whose stream sends these pieces, recording what it was asked */
function fakeOpenAI(pieces: string[], models: string[] = []) {
  const asked: { params: Record<string, unknown>; opts: Record<string, unknown> }[] = []
  const client = {
    chat: { completions: { create: async (params: Record<string, unknown>, opts: Record<string, unknown>) => {
      asked.push({ params, opts })
      return (async function* () { for (const p of pieces) yield { choices: [{ delta: { content: p } }] } })()
    } } },
    models: { list: () => (async function* () { for (const id of models) yield { id } })() },
  } as unknown as OpenAI
  return { client, asked }
}

describe('the provider picked in Settings', () => {
  it('reads what builds before providers saved (Claude only) as the Anthropic provider', () => {
    expect(readCloudChoice({ notesEngine: 'claude', claudeModel: 'claude-haiku-5-5', claudeKey: 'sealed' })).toMatchObject({ on: true, provider: { id: 'anthropic' }, model: 'claude-haiku-5-5', sealedKey: 'sealed' })
  })
  it('keeps a model, address and key for each provider, and only moves the address of one that can move', () => {
    const s = { notesEngine: 'cloud' as const, notesProvider: 'ollama', providerModels: { ollama: 'llama3.2', openrouter: 'x/y' }, providerUrls: { ollama: 'http://studio.local:11434/v1/', openrouter: 'http://evil.example' }, providerKeys: { openrouter: 'k' } }
    expect(readCloudChoice(s)).toMatchObject({ provider: { id: 'ollama' }, model: 'llama3.2', baseUrl: 'http://studio.local:11434/v1', sealedKey: undefined })
    expect(readCloudChoice(s, 'openrouter')).toMatchObject({ model: 'x/y', baseUrl: 'https://openrouter.ai/api/v1', sealedKey: 'k' })
    expect(readCloudChoice({})).toMatchObject({ on: false, provider: { id: 'anthropic' }, model: 'claude-opus-5-5' })
  })
  it('takes only web addresses', () => {
    expect(validBaseUrl(' https://api.example.com/v1/ ')).toBe('https://api.example.com/v1')
    expect(validBaseUrl('file:///etc/passwd')).toBeUndefined()
    expect(validBaseUrl('not a url')).toBeUndefined()
  })
  it('every provider has a way in: an address, or the Anthropic API', () => {
    for (const p of PROVIDERS) expect(p.kind === 'anthropic' || !!p.baseUrl || p.editableUrl).toBe(true)
  })
})

describe('a model that thinks out loud', () => {
  const run = (pieces: string[]) => { const got: string[] = []; const f = withoutThinking(t => got.push(t)); pieces.forEach(f.push); f.end(); return { text: f.text(), got: got.join('') } }
  it('keeps only the answer, however the pieces fall', () => {
    expect(run(['<thi', 'nk>plan the ', 'notes</th', 'ink>\n\n', '## Decisions'])).toEqual({ text: '## Decisions', got: '## Decisions' })
    expect(run(['  <think>x</think>Answer'])).toMatchObject({ text: 'Answer' })
  })
  it('leaves an answer without thinking alone, even one that starts like a tag', () => {
    expect(run(['Hello', ' there'])).toMatchObject({ text: 'Hello there' })
    expect(run(['<'])).toMatchObject({ text: '<' })
    expect(run(['<b>bold</b>'])).toMatchObject({ text: '<b>bold</b>' })
  })
})

describe('a request to an OpenAI-style provider', () => {
  const config = (p = openrouter, model = 'meta/llama'): CloudConfig => ({ provider: p, model, baseUrl: p.baseUrl, apiKey: 'k' })
  it('streams the answer with the model picked, with no settings reasoning models refuse', async () => {
    const { client, asked } = fakeOpenAI(['Key ', 'points'])
    const got: string[] = []
    const ac = new AbortController()
    const text = await cloudChat({ config: () => config(), clients: { openai: () => client } }, { messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'U' }, { role: 'assistant', content: '#' }], maxTokens: 300, temperature: 0.2 }, t => got.push(t), ac.signal)
    expect(text).toBe('Key points')
    expect(got).toEqual(['Key ', 'points'])
    expect(asked[0].params).toEqual({ model: 'meta/llama', stream: true, messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'U\n\nBegin your answer with exactly: #' }] })
    expect(asked[0].opts.signal).toBe(ac.signal)
  })
  it('a missing key or address says what to add, before anything is sent', () => {
    expect(() => openaiClient({ provider: openrouter, model: 'm', baseUrl: openrouter.baseUrl })).toThrow(NotesProviderError)
    expect(() => openaiClient({ provider: providerOf('custom'), model: 'm' })).toThrow(/address/)
    expect(openaiClient({ provider: ollama, model: 'm', baseUrl: ollama.baseUrl })).toBeInstanceOf(OpenAI)
  })
  it('errors become plain words, never the key', () => {
    const auth = new OpenAI.AuthenticationError(401, { message: 'bad sk-or-123' }, 'bad', new Headers())
    expect(explainOpenAI(auth, 'OpenRouter')).toMatchObject({ kind: 'key', message: expect.stringContaining('OpenRouter') })
    expect((explainOpenAI(auth, 'OpenRouter') as Error).message).not.toContain('sk-or')
    expect(explainOpenAI(new OpenAI.NotFoundError(404, undefined, 'nf', new Headers()), 'Groq')).toMatchObject({ kind: 'model' })
    expect(explainOpenAI(new OpenAI.APIConnectionError({ message: 'down' }), 'Ollama')).toMatchObject({ kind: 'network' })
  })
  it('Anthropic goes through the Claude API instead', async () => {
    const stream = vi.fn(() => ({ async *[Symbol.asyncIterator]() { yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } } }, finalMessage: async () => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }) }))
    const client = { beta: { messages: { stream } } } as unknown as Anthropic
    expect(await cloudChat({ config: () => ({ provider: anthropic, model: 'claude-opus-5-5', apiKey: 'k' }), clients: { anthropic: () => client } }, { messages: [{ role: 'user', content: 'U' }] }, () => {})).toBe('hi')
    expect(stream).toHaveBeenCalledOnce()
  })
})

describe('Test in Settings', () => {
  it('lists the models the provider offers, in order', async () => {
    const { client } = fakeOpenAI([], ['zeta', 'alpha'])
    expect(await checkCloud({ provider: openrouter, model: '', baseUrl: openrouter.baseUrl, apiKey: 'k' }, { openai: () => client })).toEqual({ result: 'ok', models: ['alpha', 'zeta'] })
  })
  it('says which part is wrong: the key or the connection', async () => {
    const failing = (e: Error) => ({ models: { list: () => (async function* () { throw e })() } }) as unknown as OpenAI
    expect(await checkCloud({ provider: openrouter, model: '', baseUrl: openrouter.baseUrl, apiKey: 'k' }, { openai: () => failing(new OpenAI.AuthenticationError(401, undefined, 'x', new Headers())) })).toEqual({ result: 'key' })
    expect(await checkCloud({ provider: ollama, model: '', baseUrl: ollama.baseUrl }, { openai: () => failing(new OpenAI.APIConnectionError({ message: 'refused' })) })).toEqual({ result: 'network' })
    expect(await checkCloud({ provider: openrouter, model: '', baseUrl: openrouter.baseUrl })).toEqual({ result: 'key' })
  })
})

describe('the provider engine', () => {
  it('loads nothing, takes the provider’s prompt size, and keeps meaning search on this computer', async () => {
    const local = { embed: vi.fn(async () => [[1, 2]]), unloadEmbed: vi.fn(async () => {}), onExit: vi.fn(), dispose: vi.fn() } as unknown as Engine
    const e = new CloudEngine(local, { config: () => ({ provider: ollama, model: 'llama3.2', baseUrl: ollama.baseUrl }), clients: { openai: () => fakeOpenAI(['ok']).client } })
    expect((await e.load()).contextSize).toBe(ollama.context)
    expect(await e.count(['abcdef'])).toEqual([2])
    expect(await e.preload()).toBe(0)
    expect(await e.embed('/models/embed.gguf', ['hi'])).toEqual([[1, 2]])
    expect(await e.chat({ messages: [{ role: 'user', content: 'U' }] }, () => {})).toBe('ok')
  })
})
