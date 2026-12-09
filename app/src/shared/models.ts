export type ModelBlock = 'in-use' | 'downloading' | 'busy'
export type LocalModel = {
  id: string
  name: string
  purpose: string
  bytes: number
  inUse: boolean
  fraction?: number
  blocked?: ModelBlock
}
export type ModelInventory = { models: LocalModel[]; bytes: number }
export type RemoveModelResult = 'removed' | 'missing' | 'failed' | ModelBlock

/**
 * The speech model the person picked in Settings → Models. 'auto' leaves it to setup (Parakeet where it keeps up,
 * whisper by memory on Apple silicon or by the speed check elsewhere). afterMeeting reads meetings from their recording
 * once they end instead of live: for a model this computer can't keep up with.
 */
export type SpeechChoice = { model: string; afterMeeting: boolean }
export type SpeechModelOption = { id: string; name: string; purpose: string; bytes: number; /** Parakeet reads only live; whisper can read after the meeting */ engine: 'parakeet' | 'whisper' }
export type SpeechModels = { choice: SpeechChoice; options: SpeechModelOption[]; /** the speech model file transcribing now, by file name */ active?: string }
/** saved: Yogurt restarts to use it; recording: not while a meeting is recorded; invalid: not a model in this build */
export type SetSpeechResult = 'saved' | 'recording' | 'invalid'

/** Settings → Models: an AI provider writing notes and answers (main/cloudNotes.ts). Keys themselves never come back. */
export type NotesProviderSettings = {
  on: boolean
  /** what this run of Yogurt uses: turning cloud on or off, or another provider, applies after the restart */
  running: { on: boolean; provider: string }
  provider: string
  /** each provider's saved model and address, and whether a key is saved for it */
  saved: Record<string, { model: string; baseUrl?: string; hasKey: boolean }>
  /** the provider reading meetings or writing notes right now; none: this computer */
  inUse?: { provider: string; model: string }
  /** turned on, but not used: what is missing */
  problem?: 'key' | 'url' | 'model'
}
export type SetNotesProvider = { role?: 'notes' | 'speech'; on: boolean; provider: string; model: string; baseUrl?: string; apiKey?: string }
export type SetNotesProviderResult = 'saved' | 'restarting' | 'recording' | 'invalid'
export type NotesProviderCheck = { result: 'ok' | 'key' | 'network' | 'other'; models?: string[] }
