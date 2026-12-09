import { describe, expect, it, vi } from 'vitest'
import { cloudTranscribe, CLOUD_HEARD_PROB, languageCode, toVerbose, type CloudSpeech } from '../src/main/asr/cloudSpeech'
import { createTranscriber } from '../src/main/asr/transcribe'
import { speechConfig } from '../src/main/cloudNotes'

const openrouter: CloudSpeech = { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'sk-or-secret', model: 'openai/whisper-large-v3-turbo', style: 'openrouter' }
const groq: CloudSpeech = { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1/', apiKey: 'gsk-secret', model: 'whisper-large-v3-turbo', style: 'openai' }
const chunk = (startMs = 0, seconds = 2) => ({ track: 'them' as const, startMs, samples: new Float32Array(16000 * seconds).fill(0.1), clearMs: seconds * 1000 })

/** a provider that answers each request with the next of these, recording what it was sent */
function provider(...answers: Array<Record<string, unknown> | number>) {
  const sent: { url: string; init: RequestInit }[] = []
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), init: init! })
    const a = answers.length > 1 ? answers.shift()! : answers[0]
    return typeof a === 'number'
      ? new Response(JSON.stringify({ error: { message: 'nope' } }), { status: a })
      : new Response(JSON.stringify(a), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as unknown as typeof fetch
  return { fetchFn, sent }
}
const said = (text: string, language = 'english') => ({ text, language, duration: 2, segments: [{ start: 0.2, end: 1.8, text: ` ${text}`, avg_logprob: -0.2, no_speech_prob: 0.01 }] })

describe('what a provider answers, as whisper-server would', () => {
  it('reads a language as a code or as OpenAI’s name for it', () => {
    expect(languageCode('english')).toBe('en')
    expect(languageCode('German')).toBe('de')
    expect(languageCode('fr')).toBe('fr')
    expect(languageCode('klingon')).toBeUndefined()
  })
  it('a language the provider heard can lock a track; one it was told is no evidence', () => {
    expect(toVerbose(said('Hello'), 32000, undefined)).toMatchObject({ detected_language: 'en', detected_language_probability: CLOUD_HEARD_PROB, segments: [{ start: 0.2, end: 1.8, text: ' Hello', avg_logprob: -0.2 }] })
    expect(toVerbose(said('Hallo', 'german'), 32000, 'en')).toMatchObject({ detected_language: 'en', detected_language_probability: 0 })
  })
  it('an answer with only text is one line over the whole chunk', () => {
    expect(toVerbose({ text: 'Just text' }, 48000, undefined).segments).toEqual([{ start: 0, end: 3, text: ' Just text' }])
    expect(toVerbose({ text: '  ' }, 48000, undefined).segments).toEqual([])
  })
})

describe('a chunk sent to a provider', () => {
  it('OpenRouter gets JSON with the audio as base64 wav, the language when it is known, and the meeting’s names', async () => {
    const { fetchFn, sent } = provider(said('Hello'))
    await cloudTranscribe(openrouter, new Float32Array(1600), { language: 'en', prompt: 'Burun, Priya', beam_size: '1' }, { signal: new AbortController().signal, fetchFn })
    expect(sent[0].url).toBe('https://openrouter.ai/api/v1/audio/transcriptions')
    expect((sent[0].init.headers as Record<string, string>).Authorization).toBe('Bearer sk-or-secret')
    const body = JSON.parse(String(sent[0].init.body))
    expect(body).toMatchObject({ model: 'openai/whisper-large-v3-turbo', response_format: 'verbose_json', language: 'en', prompt: 'Burun, Priya', input_audio: { format: 'wav' } })
    expect(Buffer.from(body.input_audio.data, 'base64').subarray(0, 4).toString()).toBe('RIFF')
    expect(body).not.toHaveProperty('beam_size')
  })
  it('Groq and the others get OpenAI’s form, with no language when it is to be heard', async () => {
    const { fetchFn, sent } = provider(said('Hello'))
    await cloudTranscribe(groq, new Float32Array(1600), { language: 'auto' }, { signal: new AbortController().signal, fetchFn })
    expect(sent[0].url).toBe('https://api.groq.com/openai/v1/audio/transcriptions')
    const form = sent[0].init.body as FormData
    expect(form.get('model')).toBe('whisper-large-v3-turbo')
    expect(form.get('response_format')).toBe('verbose_json')
    expect(form.get('language')).toBeNull()
    expect((form.get('file') as File).type).toBe('audio/wav')
  })
  it('a refused key says so, without the key', async () => {
    const { fetchFn } = provider(401)
    const err = await cloudTranscribe(openrouter, new Float32Array(1600), {}, { signal: new AbortController().signal, fetchFn }).then(() => new Error(), (e: Error) => e)
    expect(err.message).toContain('OpenRouter didn’t accept the API key')
    expect(err.message).not.toContain('sk-or-secret')
  })
})

describe('live transcription through a provider', () => {
  it('makes lines on meeting time, and locks the track on the language heard so the next chunk is told it', async () => {
    const { fetchFn, sent } = provider(said('Good morning everyone'), said('Let us start'))
    const heard: string[] = []
    const read = createTranscriber({ cloud: groq, url: async () => groq.baseUrl, fetchFn, onLanguage: (_t, l) => heard.push(l) })
    const first = await read(chunk(10_000))
    expect(first).toEqual([expect.objectContaining({ track: 'them', startMs: 10_200, endMs: 11_800, text: 'Good morning everyone' })])
    expect((sent[0].init.body as FormData).get('language')).toBeNull()
    await read(chunk(12_000))
    expect((sent[1].init.body as FormData).get('language')).toBe('en')
    expect(heard).toEqual(['en', 'en'])
  })
  it('a dropped connection or a busy provider is tried again; a refused key is not', async () => {
    const busy = provider(503, said('Back again'))
    expect((await createTranscriber({ cloud: groq, url: async () => '', fetchFn: busy.fetchFn })(chunk()))[0].text).toBe('Back again')
    expect(busy.sent).toHaveLength(2)
    const refused = provider(401)
    await expect(createTranscriber({ cloud: groq, url: async () => '', fetchFn: refused.fetchFn })(chunk())).rejects.toThrow(/API key/)
    expect(refused.sent).toHaveLength(1)
  }, 10_000)
})

describe('the transcription provider for a meeting', () => {
  const open = (sealed: string) => sealed.replace('sealed:', '')
  it('is OpenRouter’s Whisper turbo with its key, once turned on', () => {
    expect(speechConfig({}, open)).toBeUndefined()
    expect(speechConfig({ speechEngine: 'cloud', speechProvider: 'openrouter', providerKeys: { openrouter: 'sealed:k' } }, open))
      .toEqual({ name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/whisper-large-v3-turbo', style: 'openrouter', apiKey: 'k' })
  })
  it('stays on this computer while it is missing a key or a model', () => {
    expect(speechConfig({ speechEngine: 'cloud', speechProvider: 'openrouter' }, open)).toBeUndefined()
    expect(speechConfig({ speechEngine: 'cloud', speechProvider: 'custom', providerUrls: { custom: 'http://box.local:8000/v1' } }, open)).toBeUndefined()
    expect(speechConfig({ speechEngine: 'cloud', speechProvider: 'custom', providerUrls: { custom: 'http://box.local:8000/v1' }, speechProviderModels: { custom: 'large-v3' } }, open))
      .toMatchObject({ baseUrl: 'http://box.local:8000/v1', model: 'large-v3', style: 'openai' })
  })
  it('shares the key saved for notes, but not the model', () => {
    const s = { speechEngine: 'cloud' as const, speechProvider: 'groq', providerKeys: { groq: 'sealed:g' }, providerModels: { groq: 'llama-3.3-70b' } }
    expect(speechConfig(s, open)).toMatchObject({ apiKey: 'g', model: 'whisper-large-v3-turbo' })
  })
})

describe('a transcription provider that is on but can’t be used', () => {
  const open = (sealed: string) => (sealed === 'sealed:bad' ? undefined : sealed.replace('sealed:', ''))
  it('says what is missing instead of falling back unseen', async () => {
    const { speechStatus } = await import('../src/main/cloudNotes')
    expect(speechStatus({}, open)).toEqual({})
    expect(speechStatus({ speechEngine: 'cloud', speechProvider: 'openrouter' }, open)).toEqual({ problem: 'key' })
    expect(speechStatus({ speechEngine: 'cloud', speechProvider: 'openrouter', providerKeys: { openrouter: 'sealed:bad' } }, open)).toEqual({ problem: 'key' })
    expect(speechStatus({ speechEngine: 'cloud', speechProvider: 'custom' }, open)).toEqual({ problem: 'url' })
    expect(speechStatus({ speechEngine: 'cloud', speechProvider: 'groq', providerKeys: { groq: 'sealed:g' }, speechProviderModels: { groq: '' } }, open)).toEqual({ problem: 'model' })
    expect(speechStatus({ speechEngine: 'cloud', speechProvider: 'groq', providerKeys: { groq: 'sealed:g' } }, open).config).toMatchObject({ name: 'Groq' })
  })
})
