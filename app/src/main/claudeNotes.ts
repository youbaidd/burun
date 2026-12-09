import Anthropic from '@anthropic-ai/sdk'
import type { EngineMessage } from '../shared/engine-protocol'
import type { ChatRequest, Engine } from './engine'
import { msg } from '../shared/i18n'

/**
 * Notes and answers written by Claude through the Claude API, in place of the notes model on this computer: for a
 * computer whose processor writes too slowly (an Intel Mac). The transcript and notes go to Anthropic; audio never does.
 * Meaning search keeps using the embedding model on this computer (Claude has none).
 */

export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', note: msg('Best notes and answers.') },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', note: msg('Faster and about half the price.') },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', note: msg('Fastest and cheapest.') },
] as const
export const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5'
export const claudeModelOf = (v: unknown): string => CLAUDE_MODELS.some((m) => m.id === v) ? v as string : DEFAULT_CLAUDE_MODEL

/**
 * What the notes may put in one prompt. Claude reads far more than this, but a meeting's notes rarely need it, and the
 * cap keeps the cost of one request bounded. Notes split anything longer into parts, as they do for a small model.
 */
export const CLAUDE_CONTEXT = 200_000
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

/** a refusal or an error as words the notes can show, never the key */
export class ClaudeNotesError extends Error {
  constructor(message: string, readonly kind: 'key' | 'network' | 'refused' | 'limit' | 'other') { super(message); this.name = 'ClaudeNotesError' }
}
export function explain(e: unknown): ClaudeNotesError | unknown {
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new ClaudeNotesError('Claude didn’t accept the API key. Check it in Settings → Storage & backup.', 'key')
  if (e instanceof Anthropic.RateLimitError) return new ClaudeNotesError('Claude is busy or the account’s limit was reached. Try again in a minute.', 'limit')
  if (e instanceof Anthropic.APIConnectionError) return new ClaudeNotesError('Yogurt couldn’t reach Claude. Check your internet connection.', 'network')
  if (e instanceof Anthropic.APIError) return new ClaudeNotesError(`Claude returned an error (${e.status ?? 'unknown'}).`, 'other')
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
    if (final.stop_reason === 'refusal') throw new ClaudeNotesError('Claude declined to write this.', 'refused')
    return text
  } catch (e) {
    if (signal?.aborted) throw signal.reason ?? e
    const why = explain(e)
    console.error('NOTES', `Claude request failed: ${why instanceof Error ? why.message : String(why)}`)
    throw why
  }
}

/**
 * The notes model's Engine, answered by Claude. Nothing is loaded or read ahead; the embedding model (meaning search)
 * still runs in the engine on this computer, which this one passes those calls to.
 */
export class ClaudeEngine implements Engine {
  constructor(private local: Engine, private d: ClaudeDeps) {}
  async load(): Promise<{ contextSize: number }> { return { contextSize: CLAUDE_CONTEXT } }
  async unload(): Promise<void> {}
  async count(texts: string[]): Promise<number[]> { return texts.map(estimateTokens) }
  chat(req: ChatRequest, onToken: (text: string) => void, signal?: AbortSignal): Promise<string> { return claudeChat(this.d, req, onToken, signal) }
  async preload(): Promise<number> { return 0 }
  embed(modelPath: string, texts: string[]): Promise<number[][]> { return this.local.embed(modelPath, texts) }
  unloadEmbed(): Promise<void> { return this.local.unloadEmbed() }
  onExit(cb: () => void): void { this.local.onExit(cb) }
  dispose(): void { this.local.dispose() }
}

/** Settings → Test: whether the key works and the model is there, without writing anything (no tokens are used) */
export async function checkClaude(client: Anthropic, model: string): Promise<'ok' | 'key' | 'network' | 'other'> {
  try { await client.models.retrieve(model); return 'ok' } catch (e) {
    const why = explain(e)
    return why instanceof ClaudeNotesError && (why.kind === 'key' || why.kind === 'network') ? why.kind : 'other'
  }
}
