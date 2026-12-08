import type { Catalog } from '@yogurt/picker'
import type { SpeechChoice, SpeechModelOption } from '../shared/models'

export const AUTO = 'auto'

/** Every speech model the catalog has, best first: Parakeet, then the whisper models (base and tiny too, on request). */
export function speechOptions(c: Pick<Catalog, 'asr' | 'parakeet'>): SpeechModelOption[] {
  const whisper = (id: string) =>
    id.includes('turbo') ? 'Most accurate whisper, every language. Slow without Apple silicon or a graphics card.'
    : id.includes('small') ? 'Every language. Fast enough to keep up live on most processors.'
    : id.includes('base') ? 'Every language, weaker outside English. Very fast.'
    : id.includes('tiny') ? 'Every language, many mistakes. Fastest.'
    : 'Every language.'
  return [
    ...(c.parakeet ? [{ id: c.parakeet.id, name: c.parakeet.name, purpose: 'Most accurate for English and 24 other European languages.', bytes: c.parakeet.bytes, engine: 'parakeet' as const }] : []),
    ...c.asr.map((a) => ({ id: a.id, name: a.name, purpose: whisper(a.id), bytes: a.bytes, engine: 'whisper' as const })),
  ]
}

/** What settings.json asks for, or auto when it names a model this build doesn't have. */
export function readSpeechChoice(s: { speechModel?: unknown; speechAfterMeeting?: unknown }, c: Pick<Catalog, 'asr' | 'parakeet'>): SpeechChoice {
  const known = typeof s.speechModel === 'string' && speechOptions(c).some((o) => o.id === s.speechModel)
  return { model: known ? (s.speechModel as string) : AUTO, afterMeeting: s.speechAfterMeeting === true }
}

/** a choice to save, or null when it isn't one */
export function validSpeechChoice(v: unknown, c: Pick<Catalog, 'asr' | 'parakeet'>): SpeechChoice | null {
  if (!v || typeof v !== 'object') return null
  const { model, afterMeeting } = v as Record<string, unknown>
  if (typeof model !== 'string' || typeof afterMeeting !== 'boolean') return null
  if (model !== AUTO && !speechOptions(c).some((o) => o.id === model)) return null
  return { model, afterMeeting }
}
