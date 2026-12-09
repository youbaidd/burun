import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import type { ChatRequest, Engine } from './engine'
import type { Settings } from './settings'
import { claudeChat, explain as explainClaude, toClaudeMessages } from './claudeNotes'
import { NotesProviderError } from './providerError'
import type { CloudSpeech } from './asr/cloudSpeech'
import { providerOf, validBaseUrl, type ProviderPreset, type ProviderRole } from '../shared/providers'

/**
 * Notes and answers written by an AI provider picked in Settings, in place of the notes model on this computer: for a
 * computer that writes too slowly, or anyone who would rather use a model of their own choosing. The transcript and
 * notes go to the provider; audio never does. Meaning search keeps using the embedding model on this computer.
 */

/** the provider choice as saved: Settings → Storage & backup → Notes and answers, or Transcription */
export type CloudChoice = { on: boolean; provider: ProviderPreset; model: string; baseUrl?: string; sealedKey?: string }

/**
 * The saved choice for a role. Keys and addresses belong to the provider, so one key serves both roles. Builds before
 * providers saved only Claude for notes (notesEngine "claude", claudeModel, claudeKey), which read as Anthropic.
 */
export function readCloudChoice(s: Settings, providerId?: unknown, role: ProviderRole = 'notes'): CloudChoice {
  const speech = role === 'speech'
  const id = providerId ?? (speech ? s.speechProvider : s.notesProvider ?? (s.notesEngine === 'claude' ? 'anthropic' : undefined))
  const provider = providerOf(id, role)
  const legacy = !speech && provider.id === 'anthropic'
  const models = speech ? s.speechProviderModels : s.providerModels
  return {
    on: speech ? s.speechEngine === 'cloud' : s.notesEngine === 'cloud' || s.notesEngine === 'claude',
    provider,
    model: models?.[provider.id] ?? (legacy ? s.claudeModel : undefined) ?? (speech ? provider.speech?.model : provider.suggested?.[0]?.id) ?? '',
    baseUrl: (provider.editableUrl ? validBaseUrl(s.providerUrls?.[provider.id]) : undefined) ?? provider.baseUrl,
    sealedKey: s.providerKeys?.[provider.id] ?? (provider.id === 'anthropic' ? s.claudeKey : undefined),
  }
}

/** what one request needs: the provider, its model and address, and the key opened from the keychain */
export type CloudConfig = { provider: ProviderPreset; model: string; baseUrl?: string; apiKey?: string }

export function anthropicClient(c: CloudConfig): Anthropic {
  // with no key saved, the SDK's own sign-in (ANTHROPIC_API_KEY or an `ant auth login` profile) is tried
  try { return c.apiKey ? new Anthropic({ apiKey: c.apiKey }) : new Anthropic() } catch {
    throw new NotesProviderError('Add your Anthropic API key in Settings → Storage & backup.', 'key')
  }
}
export function openaiClient(c: CloudConfig): OpenAI {
  if (!c.baseUrl) throw new NotesProviderError(`Add ${c.provider.name}’s address in Settings → Storage & backup.`, 'network')
  if (c.provider.needsKey && !c.apiKey) throw new NotesProviderError(`Add your ${c.provider.name} API key in Settings → Storage & backup.`, 'key')
  // a server that takes no key still wants the header filled
  return new OpenAI({ apiKey: c.apiKey || 'not-needed', baseURL: c.baseUrl, maxRetries: 2 })
}

/** an error from an OpenAI-style provider as words the notes can show, never the key */
export function explainOpenAI(e: unknown, name: string): NotesProviderError | unknown {
  if (e instanceof NotesProviderError) return e
  if (e instanceof OpenAI.AuthenticationError || e instanceof OpenAI.PermissionDeniedError) return new NotesProviderError(`${name} didn’t accept the API key. Check it in Settings → Storage & backup.`, 'key')
  if (e instanceof OpenAI.NotFoundError) return new NotesProviderError(`${name} has no model by that name. Pick another in Settings → Storage & backup.`, 'model')
  if (e instanceof OpenAI.RateLimitError) return new NotesProviderError(`${name} is busy or the account’s limit was reached. Try again in a minute.`, 'limit')
  if (e instanceof OpenAI.APIConnectionError) return new NotesProviderError(`Yogurt couldn’t reach ${name}. Check the address and your internet connection.`, 'network')
  if (e instanceof OpenAI.APIError) return new NotesProviderError(`${name} returned an error (${e.status ?? 'unknown'}).`, 'other')
  return e
}

/**
 * Words streamed by a model that thinks out loud first (DeepSeek R1, Qwen and others on Ollama or LM Studio put their
 * reasoning in <think>…</think> before the answer): only the answer reaches the notes.
 */
export function withoutThinking(onToken: (text: string) => void): { push: (text: string) => void; end: () => void; text: () => string } {
  const OPEN = '<think>', CLOSE = '</think>'
  let state: 'start' | 'thinking' | 'after' | 'answer' = 'start'
  let held = '', out = ''
  const emit = (t: string) => { if (t) { out += t; onToken(t) } }
  const push = (t: string) => {
    if (state === 'answer') return emit(t)
    held += t
    if (state === 'start') {
      const lead = held.trimStart()
      if (lead.startsWith(OPEN)) { state = 'thinking'; held = lead.slice(OPEN.length) }
      else if (!OPEN.startsWith(lead)) { state = 'answer'; const h = held; held = ''; return emit(h) }
      else return
    }
    if (state === 'thinking') {
      const i = held.indexOf(CLOSE)
      if (i < 0) return
      state = 'after'; held = held.slice(i + CLOSE.length)
    }
    // the blank lines between the thinking and the answer
    const rest = held.trimStart()
    if (rest) { state = 'answer'; held = ''; emit(rest) }
  }
  // a reply that only ever looked like the start of <think> is an answer after all; unfinished thinking is dropped
  const end = () => { if (state === 'start') emit(held); held = '' }
  return { push, end, text: () => out }
}

/** One request to an OpenAI-style provider: the answer streamed to onToken; a stopped job's signal stops it. */
export async function openaiChat(c: CloudConfig, client: OpenAI, req: ChatRequest, onToken: (text: string) => void, signal?: AbortSignal): Promise<string> {
  // the same shape Claude gets: one system prompt, turns that alternate, and no started answer to continue
  const { system, messages } = toClaudeMessages(req.messages)
  if (!messages.length) return ''
  const t0 = performance.now()
  try {
    // no max_tokens or temperature: reasoning models refuse them, and a cut-off note is worse than a long one
    const stream = await client.chat.completions.create({
      model: c.model,
      messages: [...(system ? [{ role: 'system' as const, content: system }] : []), ...messages.map((m) => ({ role: m.role, content: m.content as string }))],
      stream: true,
    }, { signal })
    const answer = withoutThinking(onToken)
    for await (const chunk of stream) {
      const t = chunk.choices[0]?.delta?.content
      if (t) answer.push(t)
    }
    answer.end()
    console.info('NOTES', `${c.provider.name} (${c.model}) answered in ${((performance.now() - t0) / 1000).toFixed(1)} s`)
    return answer.text()
  } catch (e) {
    if (signal?.aborted) throw signal.reason ?? e
    const why = explainOpenAI(e, c.provider.name)
    console.error('NOTES', `${c.provider.name} request failed: ${why instanceof Error ? why.message : String(why)}`)
    throw why
  }
}

export type CloudDeps = {
  /** the provider, model, address and key, read at each request so a change in Settings applies at once */
  config: () => CloudConfig
  /** stand-ins for the SDK clients (tests) */
  clients?: { anthropic?: (c: CloudConfig) => Anthropic; openai?: (c: CloudConfig) => OpenAI }
}

/** One request to whichever provider is picked. */
export function cloudChat(d: CloudDeps, req: ChatRequest, onToken: (text: string) => void, signal?: AbortSignal): Promise<string> {
  const c = d.config()
  if (c.provider.kind === 'anthropic') {
    const client = (d.clients?.anthropic ?? anthropicClient)(c)
    return claudeChat({ client: () => client, model: () => c.model }, req, onToken, signal)
  }
  let client: OpenAI
  try { client = (d.clients?.openai ?? openaiClient)(c) } catch (e) { return Promise.reject(e) }
  return openaiChat(c, client, req, onToken, signal)
}

/**
 * The notes model's Engine, answered by the provider picked. Nothing is loaded or read ahead; the embedding model
 * (meaning search) still runs in the engine on this computer, which this one passes those calls to.
 */
export class CloudEngine implements Engine {
  constructor(private local: Engine, private d: CloudDeps) {}
  /** the provider's prompt size; a different provider is picked with a restart, so this stays right */
  async load(): Promise<{ contextSize: number }> { return { contextSize: this.d.config().provider.context } }
  async unload(): Promise<void> {}
  /** a rough count (about 3.5 characters a token in English); a high guess only makes notes split sooner */
  async count(texts: string[]): Promise<number[]> { return texts.map((t) => Math.ceil(t.length / 3)) }
  chat(req: ChatRequest, onToken: (text: string) => void, signal?: AbortSignal): Promise<string> { return cloudChat(this.d, req, onToken, signal) }
  async preload(): Promise<number> { return 0 }
  embed(modelPath: string, texts: string[]): Promise<number[][]> { return this.local.embed(modelPath, texts) }
  unloadEmbed(): Promise<void> { return this.local.unloadEmbed() }
  onExit(cb: () => void): void { this.local.onExit(cb) }
  dispose(): void { this.local.dispose() }
}

export type CloudCheck = { result: 'ok' | 'key' | 'network' | 'other'; models?: string[] }

/**
 * Settings → Test: whether the provider answers with this key, and the models it offers (for the model field).
 * Listing models writes nothing, so no tokens are used.
 */
export async function checkCloud(c: CloudConfig, clients: CloudDeps['clients'] = {}, role: ProviderRole = 'notes'): Promise<CloudCheck> {
  const kind = (why: unknown): CloudCheck['result'] => why instanceof NotesProviderError && (why.kind === 'key' || why.kind === 'network') ? why.kind : 'other'
  const ids: string[] = []
  try {
    if (c.provider.kind === 'anthropic') {
      for await (const m of (clients.anthropic ?? anthropicClient)(c).models.list()) { ids.push(m.id); if (ids.length >= 1000) break }
    } else {
      // OpenRouter lists its transcription models apart from the chat ones
      const query = role === 'speech' && c.provider.speech?.style === 'openrouter' ? { query: { output_modalities: 'transcription' } } : undefined
      for await (const m of (clients.openai ?? openaiClient)(c).models.list(query)) { ids.push(m.id); if (ids.length >= 1000) break }
    }
  } catch (e) {
    return { result: kind(c.provider.kind === 'anthropic' ? (e instanceof NotesProviderError ? e : explainClaude(e)) : explainOpenAI(e, c.provider.name)) }
  }
  return { result: 'ok', models: ids.sort((a, b) => a.localeCompare(b)) }
}

/**
 * Why a provider turned on in Settings can't be used yet: no key (or one the keychain can't open), no address, or no
 * model. Settings shows it, and the log says it at each meeting it applies to, so nothing falls back unseen.
 */
export type ProviderProblem = 'key' | 'url' | 'model'
export function choiceProblem(c: CloudChoice, open: (sealed: string) => string | undefined): ProviderProblem | undefined {
  if (!c.baseUrl && c.provider.kind !== 'anthropic') return 'url'
  if (c.provider.needsKey && c.provider.kind !== 'anthropic' && !(c.sealedKey && open(c.sealedKey))) return 'key'
  if (!c.model) return 'model'
  return undefined
}

/** the transcription provider for a meeting starting now; problem: turned on but not usable, so whisper reads it */
export function speechStatus(s: Settings, open: (sealed: string) => string | undefined): { config?: CloudSpeech; problem?: ProviderProblem } {
  const c = readCloudChoice(s, undefined, 'speech')
  if (!c.on || !c.provider.speech) return {}
  const problem = choiceProblem(c, open)
  if (problem) return { problem }
  const apiKey = c.sealedKey ? open(c.sealedKey) : undefined
  return { config: { name: c.provider.name, baseUrl: c.baseUrl!, model: c.model, style: c.provider.speech.style, ...(apiKey ? { apiKey } : {}) } }
}
export const speechConfig = (s: Settings, open: (sealed: string) => string | undefined): CloudSpeech | undefined => speechStatus(s, open).config
