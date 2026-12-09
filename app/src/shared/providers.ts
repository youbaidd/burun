import { msg } from './i18n'

/**
 * The AI providers that can write notes and answers in place of the notes model on this computer
 * (main/cloudNotes.ts). Anthropic is called through its own API; every other one speaks the OpenAI chat API, so
 * one adapter covers OpenRouter, Groq, Gemini, Ollama, LM Studio and any server that offers it (Custom).
 */
export type ProviderKind = 'anthropic' | 'openai'
export type ProviderPreset = {
  id: string
  name: string
  kind: ProviderKind
  /** the API's address; Custom has none until one is typed, and local servers can be moved */
  baseUrl?: string
  /** where to make a key, shown under the key field */
  keyUrl?: string
  /** false: a server on this computer or network, which takes no key */
  needsKey: boolean
  /** the address can be changed in Settings */
  editableUrl?: boolean
  /**
   * What notes may put in one prompt. Models differ, so this is a floor most of them clear; notes split anything
   * longer into parts, as they do for a small model. Servers on this computer keep a short window unless told otherwise.
   */
  context: number
  /** models offered before the provider's own list is fetched (Test), each with a short note */
  suggested?: { id: string; name: string; note: string }[]
}

export const PROVIDERS: ProviderPreset[] = [
  { id: 'anthropic', name: 'Anthropic (Claude)', kind: 'anthropic', keyUrl: 'console.anthropic.com', needsKey: true, context: 200_000, suggested: [
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', note: msg('Best notes and answers.') },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', note: msg('Faster and about half the price.') },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', note: msg('Fastest and cheapest.') },
  ] },
  { id: 'openrouter', name: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', keyUrl: 'openrouter.ai/keys', needsKey: true, context: 32_000 },
  { id: 'openai', name: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', keyUrl: 'platform.openai.com/api-keys', needsKey: true, context: 32_000 },
  { id: 'groq', name: 'Groq', kind: 'openai', baseUrl: 'https://api.groq.com/openai/v1', keyUrl: 'console.groq.com/keys', needsKey: true, context: 32_000 },
  { id: 'gemini', name: 'Google Gemini', kind: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keyUrl: 'aistudio.google.com/apikey', needsKey: true, context: 32_000 },
  { id: 'ollama', name: 'Ollama', kind: 'openai', baseUrl: 'http://localhost:11434/v1', needsKey: false, editableUrl: true, context: 4_096 },
  { id: 'lmstudio', name: 'LM Studio', kind: 'openai', baseUrl: 'http://localhost:1234/v1', needsKey: false, editableUrl: true, context: 4_096 },
  { id: 'custom', name: 'Custom (OpenAI-compatible)', kind: 'openai', needsKey: false, editableUrl: true, context: 32_000 },
]
export const DEFAULT_PROVIDER = 'anthropic'
export const providerOf = (id: unknown): ProviderPreset => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0]

/** an address a provider can be reached at: http(s) only, so a typed address can't point Yogurt at a file */
export function validBaseUrl(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  try {
    const u = new URL(v.trim())
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString().replace(/\/+$/, '') : undefined
  } catch { return undefined }
}
