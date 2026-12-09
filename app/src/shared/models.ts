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

/** Settings → Models: Claude writing notes and answers (main/claudeNotes.ts). The key itself never comes back. */
export type ClaudeSettings = { on: boolean; /** what this run of Yogurt uses: a change of on applies after the restart */ running: boolean; model: string; hasKey: boolean; models: { id: string; name: string; note: string }[] }
export type SetClaudeResult = 'saved' | 'restarting' | 'recording' | 'invalid'
export type ClaudeCheck = 'ok' | 'key' | 'network' | 'other'
