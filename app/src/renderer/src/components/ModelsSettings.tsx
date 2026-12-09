import { useEffect, useId, useState } from 'react'
import { language, t } from '../../../shared/i18n'
import type { ClaudeCheck, ClaudeSettings, LocalModel, ModelBlock, ModelInventory, SpeechChoice, SpeechModels } from '../../../shared/models'
import { notesPercent } from '../notesSetup'
import { LoadingContent } from './LoadingContent'
import { Modal, ModalClose } from './Modal'
import { InlineError } from './InlineError'
import { ChevronDown } from './Icons'
import { SettingsToggle } from './SettingsToggle'

export function modelSize(bytes: number) {
  const unit = bytes >= 1e9 ? 'gigabyte' : bytes >= 1e6 ? 'megabyte' : bytes >= 1e3 ? 'kilobyte' : 'byte'
  const divisor = bytes >= 1e9 ? 1e9 : bytes >= 1e6 ? 1e6 : bytes >= 1e3 ? 1e3 : 1
  return new Intl.NumberFormat(language(), { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: 1 }).format(bytes / divisor)
}

const modelName = (model: LocalModel) => model.id === 'unfinished' ? t('Unfinished downloads') : model.name
const blockedCopy = (reason: ModelBlock) => ({
  'in-use': t('Yogurt is using this model, so it can’t be removed.'),
  downloading: t('This download needs to finish before you can remove it.'),
  busy: t('Yogurt is preparing models, so they can’t be removed yet.'),
})[reason]

export function ModelsSettings() {
  const [inventory, setInventory] = useState<ModelInventory>()
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState<LocalModel>()
  useEffect(() => {
    let stopped = false, timer: ReturnType<typeof setTimeout>
    const refresh = async () => {
      try {
        const next = await window.yogurt.models.list()
        if (!stopped) { setInventory(next); setFailed(false) }
      } catch { if (!stopped) setFailed(true) }
      finally { if (!stopped) timer = setTimeout(() => void refresh(), 1000) }
    }
    void refresh()
    return () => { stopped = true; clearTimeout(timer) }
  }, [])
  // A confirmation stays current if a download finishes or a model becomes needed while it is open.
  const confirming = selected && (inventory?.models.find(m => m.id === selected.id) ?? selected)
  return <section aria-labelledby="models-heading" data-testid="settings-models">
    <div className="settings-models-heading">
      <h2 id="models-heading" className="settings-section-heading">{t('Models')}</h2>
      {inventory && <span className="settings-description settings-model-size">{t('{size} on disk', { size: modelSize(inventory.bytes) })}</span>}
    </div>
    <SpeechModelSetting />
    <NotesEngineSetting />
    {failed && <p role="alert" className="settings-description">{t('Yogurt couldn’t read the model files.')}</p>}
    <LoadingContent pending={!inventory && !failed} skeleton={<div className="settings-group"><div className="settings-row"><div className="settings-row-copy"><p className="settings-label">{t('Models')}</p><p className="settings-description">{t('Writes summaries and answers questions.')}</p></div></div></div>}>
      {inventory && <div className="settings-group">
        {inventory.models.length ? inventory.models.map(model => {
          const name = modelName(model)
          const progress = model.fraction === undefined ? undefined : Math.floor(model.fraction * 100)
          return <div key={model.id} className="settings-row settings-model-row">
            <div className="settings-row-copy">
              <p className="settings-label settings-model-name" title={name}>{name}</p>
              <p className="settings-description">{t(model.purpose)}</p>
              <p className="settings-description settings-model-size">{modelSize(model.bytes)}{model.inUse ? <> · {t('In use')}</> : model.blocked === 'busy' ? <> · {t('Preparing…')}</> : null}</p>
              {progress !== undefined && <>
                <p className="settings-description">{t('Downloading · {percent}', { percent: notesPercent(model.fraction!) })}</p>
                <div className="notes-download-progress" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
                  <span style={{ width: `${progress}%` }} />
                </div>
              </>}
            </div>
            {!model.blocked && <button className="workspace-button settings-action" aria-label={t('Remove {name}', { name })} onClick={() => setSelected(model)}>{t('Remove')}</button>}
          </div>
        }) : <p className="settings-row settings-description">{t('No downloaded models on this computer.')}</p>}
      </div>}
    </LoadingContent>
    {confirming && <RemoveModel model={confirming} onCancel={() => setSelected(undefined)} onRemoved={() => {
      setInventory(current => current && { models: current.models.filter(m => m.id !== confirming.id), bytes: current.bytes - confirming.bytes })
      setSelected(undefined)
    }} />}
  </section>
}

function RemoveModel({ model, onCancel, onRemoved }: { model: LocalModel; onCancel(): void; onRemoved(): void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const remove = async () => {
    setBusy(true); setError(undefined)
    try {
      const result = await window.yogurt.models.remove(model.id)
      if (result === 'removed' || result === 'missing') { onRemoved(); return }
      setError(result === 'failed' ? t('Yogurt couldn’t remove these files.') : blockedCopy(result))
    } catch { setError(t('Yogurt couldn’t remove these files.')) }
    finally { setBusy(false) }
  }
  return <Modal testId="model-remove-confirm" role="alertdialog" title={t('Remove “{name}”?', { name: modelName(model) })}
    description={model.blocked ? blockedCopy(model.blocked) : model.id === 'unfinished'
      ? t('Your models keep working, and unfinished downloads restart if needed.')
      : t('Your current models keep working, and Yogurt downloads this one again if needed.')}
    onCancel={onCancel} busy={busy}>
    {error && <InlineError testId="model-remove-error" className="inline-error-in-dialog"><span>{error}</span></InlineError>}
    <div className="modal-actions">
      {!model.blocked && <button className="modal-button danger" disabled={busy} onClick={() => void remove()}>{busy ? t('Removing…') : t('Remove')}</button>}
      <ModalClose data-dialog-cancel className="workspace-button" disabled={busy}>{model.blocked ? t('Close') : t('Cancel')}</ModalClose>
    </div>
  </Modal>
}

/**
 * Which speech model transcribes: Automatic (setup's pick for this computer) or one picked by hand. A whisper model
 * picked by hand can read meetings after they end instead of live, for a model this computer can't keep up with.
 * Saving restarts Yogurt, which downloads the model if it isn't here yet.
 */
function SpeechModelSetting() {
  const id = useId()
  const [speech, setSpeech] = useState<SpeechModels>()
  const [draft, setDraft] = useState<SpeechChoice>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  useEffect(() => { void window.yogurt.models.speech().then(s => { setSpeech(s); setDraft(s.choice) }).catch(() => setError(t('Yogurt couldn’t read the model files.'))) }, [])
  if (!speech || !draft) return error ? <p role="alert" className="settings-description">{error}</p> : null
  const option = speech.options.find(o => o.id === draft.model)
  // Parakeet only ever reads live: "after the meeting" is for whisper models
  const whisper = option?.engine === 'whisper'
  const changed = draft.model !== speech.choice.model || (whisper && draft.afterMeeting !== speech.choice.afterMeeting)
  const save = async () => {
    setBusy(true); setError(undefined)
    try {
      const result = await window.yogurt.models.setSpeech({ model: draft.model, afterMeeting: whisper && draft.afterMeeting })
      if (result === 'recording') setError(t('Stop recording first, then change the transcription model.'))
      else if (result === 'invalid') setError(t('Yogurt couldn’t save that choice.'))
      // saved: Yogurt restarts in a moment
    } catch { setError(t('Yogurt couldn’t save that choice.')) }
    finally { setBusy(false) }
  }
  return <div className="settings-group settings-speech-model" data-testid="speech-model-setting">
    <div className="settings-row">
      <div className="settings-row-copy">
        <label htmlFor={id} className="settings-label">{t('Transcription model')}</label>
        <p id={`${id}-description`} className="settings-description">{option
          ? `${t(option.purpose)} ${modelSize(option.bytes)}`
          : t('Yogurt picks the best model that keeps up on this computer.')}</p>
        {speech.active && <p className="settings-description settings-model-size">{t('Transcribing with {file}', { file: speech.active })}</p>}
      </div>
      <span className="settings-select-wrap">
        <select id={id} data-testid="speech-model" aria-describedby={`${id}-description`} value={draft.model} disabled={busy}
          onChange={event => setDraft({ ...draft, model: event.target.value })} className="settings-select">
          <option value="auto">{t('Automatic')}</option>
          {speech.options.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select><ChevronDown size={14} aria-hidden="true" />
      </span>
    </div>
    {whisper && <div className="settings-row">
      <div className="settings-row-copy">
        <p className="settings-label">{t('Transcribe after the meeting')}</p>
        <p className="settings-description">{t('For a model too slow to keep up live: the recording is transcribed once the meeting ends.')}</p>
      </div>
      <SettingsToggle type="button" data-testid="speech-after-meeting" role="switch" aria-checked={draft.afterMeeting} aria-label={t('Transcribe after the meeting')}
        className="settings-toggle" disabled={busy} onClick={() => setDraft({ ...draft, afterMeeting: !draft.afterMeeting })}>
        <span className="settings-toggle-knob" />
      </SettingsToggle>
    </div>}
    {(changed || error) && <div className="settings-row">
      {error ? <InlineError testId="speech-model-error"><span>{error}</span></InlineError>
        : <p className="settings-description">{t('Yogurt restarts to switch models, and downloads the new one if needed.')}</p>}
      {changed && <button className="workspace-button settings-action" disabled={busy} onClick={() => void save()}>{busy ? t('Saving…') : t('Restart and switch')}</button>}
    </div>}
  </div>
}

const checkCopy = (c: ClaudeCheck) => ({
  ok: t('The key works.'),
  key: t('Claude didn’t accept this key.'),
  network: t('Yogurt couldn’t reach Claude. Check your internet connection.'),
  other: t('Something went wrong. Try again.'),
})[c]

/**
 * Who writes notes and answers: the notes model on this computer, or Claude through the Claude API (main/claudeNotes.ts).
 * The key is sealed in the keychain and never shown again. Turning Claude on or off restarts Yogurt; the model applies at once.
 */
function NotesEngineSetting() {
  const id = useId()
  const [claude, setClaude] = useState<ClaudeSettings>()
  const [on, setOn] = useState(false)
  const [model, setModel] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; error?: boolean }>()
  const refresh = () => window.yogurt.models.claude().then(c => { setClaude(c); setOn(c.on); setModel(c.model) })
  useEffect(() => { void refresh().catch(() => {}) }, [])
  if (!claude) return null
  const restart = on !== claude.running
  const changed = on !== claude.on || model !== claude.model || !!key.trim()
  const needsKey = on && !claude.hasKey && !key.trim()
  const run = async (work: () => Promise<void>) => { setBusy(true); setNote(undefined); try { await work() } catch { setNote({ text: t('Something went wrong. Try again.'), error: true }) } finally { setBusy(false) } }
  const save = () => run(async () => {
    const r = await window.yogurt.models.setClaude({ on, model, ...(key.trim() ? { apiKey: key.trim() } : {}) })
    if (r === 'recording') setNote({ text: t('Stop recording first.'), error: true })
    else if (r === 'invalid') setNote({ text: t('Something went wrong. Try again.'), error: true })
    else if (r === 'saved') { setKey(''); setNote({ text: t('Saved') }); await refresh() }
  })
  const test = () => run(async () => {
    const r = await window.yogurt.models.testClaude({ model, ...(key.trim() ? { apiKey: key.trim() } : {}) })
    setNote({ text: checkCopy(r), error: r !== 'ok' })
  })
  const picked = claude.models.find(m => m.id === model)
  return <div className="settings-group settings-speech-model" data-testid="notes-engine-setting">
    <div className="settings-row">
      <div className="settings-row-copy">
        <label htmlFor={id} className="settings-label">{t('Notes and answers')}</label>
        <p className="settings-description">{on
          ? t('Transcripts and notes are sent to Anthropic to write notes and answer questions. Audio stays on this computer.')
          : t('Written by the notes model on this computer. Nothing leaves it.')}</p>
      </div>
      <span className="settings-select-wrap">
        <select id={id} data-testid="notes-engine" value={on ? 'claude' : 'local'} disabled={busy} onChange={e => { setOn(e.target.value === 'claude'); setNote(undefined) }} className="settings-select">
          <option value="local">{t('On this computer')}</option>
          <option value="claude">{t('Claude (cloud)')}</option>
        </select><ChevronDown size={14} aria-hidden="true" />
      </span>
    </div>
    {on && <div className="settings-row">
      <div className="settings-row-copy">
        <label htmlFor={`${id}-model`} className="settings-label">{t('Claude model')}</label>
        {picked && <p className="settings-description">{t(picked.note)}</p>}
      </div>
      <span className="settings-select-wrap">
        <select id={`${id}-model`} data-testid="claude-model" value={model} disabled={busy} onChange={e => setModel(e.target.value)} className="settings-select">
          {claude.models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select><ChevronDown size={14} aria-hidden="true" />
      </span>
    </div>}
    {on && <form className="settings-row" onSubmit={e => { e.preventDefault(); if (changed && !needsKey) void save() }}>
      <div className="settings-row-copy">
        <label htmlFor={`${id}-key`} className="settings-label">{t('API key')}</label>
        <p className="settings-description">{t('Create one at console.anthropic.com. Claude bills it for each note and answer.')}</p>
      </div>
      <div className="settings-backup-actions">
        <input id={`${id}-key`} type="password" data-testid="claude-key" className="settings-name-field settings-claude-key" value={key} onChange={e => setKey(e.target.value)} autoComplete="off" spellCheck={false} disabled={busy}
          placeholder={claude.hasKey ? t('Saved in your keychain') : 'sk-ant-…'} />
        <button type="button" className="ghost-btn" data-testid="claude-test" disabled={busy || (!claude.hasKey && !key.trim())} onClick={() => void test()}>{t('Test')}</button>
        {claude.hasKey && !key.trim() && <button type="button" className="ghost-btn" disabled={busy} aria-label={t('Remove {name}', { name: t('API key') })}
          onClick={() => void run(async () => { await window.yogurt.models.forgetClaudeKey(); await refresh() })}>{t('Remove')}</button>}
      </div>
    </form>}
    {(changed || note) && <div className="settings-row">
      {note ? (note.error ? <InlineError testId="claude-error"><span>{note.text}</span></InlineError> : <p className="settings-description" role="status">{note.text}</p>)
        : <p className="settings-description">{needsKey ? t('Add your API key to use Claude.') : restart ? t('Yogurt restarts to switch.') : ''}</p>}
      {changed && <button className="workspace-button settings-action" data-testid="claude-save" disabled={busy || needsKey} onClick={() => void save()}>{busy ? t('Saving…') : restart ? t('Restart and switch') : t('Save')}</button>}
    </div>}
  </div>
}
