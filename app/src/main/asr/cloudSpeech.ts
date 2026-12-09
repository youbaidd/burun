import { WHISPER_CODES } from '../../shared/spoken'
import { wavBytes } from './wav'

/**
 * Speech read by an AI provider instead of whisper on this computer: each chunk of a meeting is sent to the provider's
 * transcription API (OpenAI's /audio/transcriptions, which OpenRouter, Groq and others offer too) and its answer is
 * made into the shape whisper-server gives, so everything after it (language lock, made-up lines, echoes) works the same.
 * The chunk's audio leaves this computer; nothing else about the meeting does, except the names in the prompt.
 */
export type CloudSpeech = {
  /** the provider's name, for errors and the log */
  name: string
  /** the API's address, up to /v1 */
  baseUrl: string
  apiKey?: string
  model: string
  /** OpenRouter takes JSON with the audio in base64; the others take OpenAI's multipart form */
  style: 'openrouter' | 'openai'
}

/** what whisper-server answers, as far as the transcriber reads it */
export type Verbose = {
  detected_language?: string
  detected_language_probability?: number
  segments?: Array<{ start: number; end: number; text: string; avg_logprob?: number; no_speech_prob?: number }>
}

/**
 * How sure the transcriber is told the provider was of the language it heard: enough to lock a track on it (0.8), not
 * enough to move a lock on its own (0.9). Providers don't say; a language they were told is no evidence at all.
 */
export const CLOUD_HEARD_PROB = 0.85

const names = (() => {
  const m = new Map<string, string>()
  const d = new Intl.DisplayNames(['en'], { type: 'language' })
  for (const code of WHISPER_CODES) { try { const n = d.of(code); if (n) m.set(n.toLowerCase(), code) } catch { /* not a code Intl knows */ } }
  return m
})()
/** a language as whisper's code: providers answer with a code ("en") or OpenAI's name ("english") */
export function languageCode(v: unknown): string | undefined {
  if (typeof v !== 'string' || !v.trim()) return undefined
  const s = v.trim().toLowerCase()
  if ((WHISPER_CODES as readonly string[]).includes(s)) return s
  return names.get(s) ?? names.get(s.split(/[-_ (]/)[0])
}

type Answer = { text?: string; language?: string; duration?: number; segments?: Array<{ start?: number; end?: number; text?: string; avg_logprob?: number; no_speech_prob?: number }> }

/** the provider's answer as whisper-server's; one with no segments is one segment over the whole chunk */
export function toVerbose(a: Answer, samples: number, told: string | undefined): Verbose {
  const heard = told ? undefined : languageCode(a.language)
  const segments = a.segments?.length
    ? a.segments.map((s) => ({ start: Number(s.start ?? 0), end: Number(s.end ?? 0), text: String(s.text ?? ''), ...(typeof s.avg_logprob === 'number' ? { avg_logprob: s.avg_logprob } : {}), ...(typeof s.no_speech_prob === 'number' ? { no_speech_prob: s.no_speech_prob } : {}) }))
    : a.text?.trim() ? [{ start: 0, end: a.duration ?? samples / 16000, text: ` ${a.text.trim()}` }] : []
  return {
    detected_language: told ?? heard ?? 'auto',
    detected_language_probability: heard ? CLOUD_HEARD_PROB : 0,
    segments,
  }
}

/** a provider's error as words for the log, without the key */
async function errorOf(res: Response, name: string): Promise<Error> {
  let why = ''
  try {
    const body = await res.text()
    try { const j = JSON.parse(body); why = String(j?.error?.message ?? j?.message ?? '') } catch { why = body }
  } catch { /* no body */ }
  const what = res.status === 401 || res.status === 403 ? 'didn’t accept the API key' : res.status === 402 ? 'needs more credit on the account' : res.status === 429 ? 'is busy or the account’s limit was reached' : `answered ${res.status}`
  return Object.assign(new Error(`${name} ${what}${why ? `: ${why.slice(0, 200)}` : ''}`), { status: res.status })
}

/**
 * One chunk to the provider. fields are whisper-server's (language, prompt, temperature, …): the ones the provider
 * understands are passed on, the rest (beam size and the like) have no meaning there.
 */
export async function cloudTranscribe(c: CloudSpeech, samples: Float32Array, fields: Record<string, string>, o: { signal: AbortSignal; fetchFn?: typeof fetch }): Promise<Verbose> {
  const fetchFn = o.fetchFn ?? fetch
  const told = fields.language && fields.language !== 'auto' ? fields.language : undefined
  const wav = wavBytes(samples)
  const url = `${c.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`
  const auth: Record<string, string> = c.apiKey ? { Authorization: `Bearer ${c.apiKey}` } : {}
  let res: Response
  if (c.style === 'openrouter') {
    res = await fetchFn(url, {
      method: 'POST', signal: o.signal,
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: c.model,
        input_audio: { data: wav.toString('base64'), format: 'wav' },
        response_format: 'verbose_json',
        temperature: 0,
        ...(told ? { language: told } : {}),
        ...(fields.prompt ? { prompt: fields.prompt } : {}),
      }),
    })
  } else {
    const form = new FormData()
    form.set('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'chunk.wav')
    form.set('model', c.model)
    form.set('response_format', 'verbose_json')
    form.set('temperature', '0')
    if (told) form.set('language', told)
    if (fields.prompt) form.set('prompt', fields.prompt)
    res = await fetchFn(url, { method: 'POST', signal: o.signal, headers: auth, body: form })
  }
  if (!res.ok) throw await errorOf(res, c.name)
  return toVerbose((await res.json()) as Answer, samples.length, told)
}
