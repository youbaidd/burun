import Anthropic from '@anthropic-ai/sdk'
import type { EngineMessage } from '../shared/engine-protocol'
import type { ChatRequest } from './engine'
import { NotesProviderError } from './providerError'

/**
 * Notes and answers written by Claude through the Claude API (the Anthropic provider of cloudNotes.ts). The transcript
 * and notes go to Anthropic; audio never does.
 */

/** room for Claude's thinking as well as the answer: a short answer (a title) must never be cut off by its thinking */
const ANSWER_ROOM = 8_000
const MAX_TOKENS = 32_000

/** a rough token count (about 3.5 characters a token in English); a high guess only makes notes split sooner */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3)

/**
 * The engine's messages as Claude's: system messages become the system prompt, neighbours with the same role are
 * joined, and the conversation starts and ends with the person (Claude doesn't continue a started answer).
 */
export function toClaudeMessages(messages: EngineMessage[]): { system?: string; messages: Anthropic.MessageParam[] } {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).filter(Boolean).join('\n\n')
  const out: { role: 'user' | 'assistant'; content: string }[] = []
  for (const m of messages) {
    if (m.role === 'system') continue
    const last = out.at(-1)
    if (last?.role === m.role) last.content += `\n\n${m.content}`
    else out.push({ role: m.role, content: m.content })
  }
  while (out[0]?.role === 'assistant') out.shift()
  const tail = out.at(-1)
  if (tail?.role === 'assistant') {
    out.pop()
    const ask = out.at(-1)
    if (ask) ask.content += `\n\nBegin your answer with exactly: ${tail.content}`
  }
  return { ...(system ? { system } : {}), messages: out }
}

/** an error from the Claude API as words the notes can show, never the key */
export function explain(e: unknown): NotesProviderError | unknown {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new NotesProviderError('Claude didn’t accept the API key. Check it in Settings → Storage & backup.', 'key')
  if (e instanceof Anthropic.NotFoundError) return new NotesProviderError('Claude has no model by that name. Pick another in Settings → Storage & backup.', 'model')
  if (e instanceof Anthropic.RateLimitError) return new NotesProviderError('Claude is busy or the account’s limit was reached. Try again in a minute.', 'limit')
  if (e instanceof Anthropic.APIConnectionError) return new NotesProviderError('Yogurt couldn’t reach Claude. Check your internet connection.', 'network')
  if (e instanceof Anthropic.APIError) return new NotesProviderError(`Claude returned an error (${e.status ?? 'unknown'}).`, 'other')
  return e
}

export type ClaudeDeps = {
  /** the client, made fresh each request so a key saved in Settings applies at once */
  client: () => Anthropic
  /** the model picked in Settings, read at each request */
  model: () => string
}

/** One request: Claude's answer streamed to onToken; a stopped job's signal stops it. */
export async function claudeChat(d: ClaudeDeps, req: ChatRequest, onToken: (text: string) => void, signal?: AbortSignal): Promise<string> {
  const { system, messages } = toClaudeMessages(req.messages)
  if (!messages.length) return ''
  const model = d.model()
  const t0 = performance.now()
  try {
    const stream = d.client().beta.messages.stream({
      model,
      max_tokens: Math.min(MAX_TOKENS, (req.maxTokens ?? 0) + ANSWER_ROOM),
      ...(system ? { system } : {}),
      messages,
      // notes, titles and answers: thinking stays on (it can't be turned off on these models) at a moderate depth
      output_config: { effort: 'medium' },
      // a follow-up question about the same meeting reads it from the cache
      cache_control: { type: 'ephemeral' },
      // a policy decline is retried on Anthropic's chosen substitute model, inside the same request
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    }, { signal })
    let text = ''
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') { text += event.delta.text; onToken(event.delta.text) }
    }
    const final = await stream.finalMessage()
    console.info('NOTES', `Claude (${final.model}) answered in ${((performance.now() - t0) / 1000).toFixed(1)} s: ${final.usage.input_tokens} tokens in, ${final.usage.output_tokens} out, ${final.usage.cache_read_input_tokens ?? 0} from the cache`)
    if (final.stop_reason === 'refusal') throw new NotesProviderError('Claude declined to write this.', 'refused')
    return text
  } catch (e) {
    if (signal?.aborted) throw signal.reason ?? e
    const why = explain(e)
    console.error('NOTES', `Claude request failed: ${why instanceof Error ? why.message : String(why)}`)
    throw why
  }
}
