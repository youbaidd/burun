import { useEffect, useId, useState } from 'react'
import { language, t } from '../../../shared/i18n'
import type { LocalModel, NotesProviderCheck, NotesProviderSettings, ModelBlock, ModelInventory, SpeechChoice, SpeechModels } from '../../../shared/models'
import { notesPercent } from '../notesSetup'
import { providerOf, providersFor, type ProviderRole } from '../../../shared/providers'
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
    <ProviderSetting role="speech" />
    <SpeechModelSetting />
    <ProviderSetting role="notes" />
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

const checkCopy = (c: NotesProviderCheck['result']) => ({
  ok: t('Connected. Pick a model from the list.'),
  key: t('The provider didn’t accept this key.'),
  network: t('Yogurt couldn’t reach the provider. Check the address and your internet connection.'),
  other: t('Something went wrong. Try again.'),
})[c]

/**
 * Who writes notes and answers: the notes model on this computer, or an AI provider picked here (main/cloudNotes.ts):
 * Anthropic, OpenRouter, OpenAI, Groq, Gemini, a server on this computer (Ollama, LM Studio) or any OpenAI-style one.
 * Keys are sealed in the keychain and never shown again. Turning the provider on or off, or picking another, restarts
 * Yogurt; the model, address and key apply at once.
 */
function ProviderSetting({ role }: { role: ProviderRole }) {
  const speech = role === 'speech', tid = speech ? 'speech-' : ''
  const id = useId()
  const [current, setCurrent] = useState<NotesProviderSettings>()
  const [on, setOn] = useState(false)
  const [providerId, setProviderId] = useState('')
  const [model, setModel] = useState('')
  const [url, setUrl] = useState('')
  const [key, setKey] = useState('')
  const [listed, setListed] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; error?: boolean }>()
  const pick = (c: NotesProviderSettings, p: string) => { setProviderId(p); setModel(c.saved[p]?.model ?? ''); setUrl(c.saved[p]?.baseUrl ?? ''); setKey(''); setNote(undefined) }
  const refresh = () => window.yogurt.models.notesProvider(role).then(c => { setCurrent(c); setOn(c.on); pick(c, c.provider) })
  useEffect(() => { void refresh().catch(() => {}) }, [])
  if (!current) return null
  const provider = providerOf(providerId, role)
  const saved = current.saved[provider.id]
  // transcription is set up at each meeting's start, so only notes wait for a restart
  const restart = !speech && (on !== current.running.on || (on && provider.id !== current.running.provider))
  const changed = on !== current.on || (on && (provider.id !== current.provider || model.trim() !== (saved?.model ?? '') || (provider.editableUrl && url.trim() !== (saved?.baseUrl ?? '')) || !!key.trim()))
  const needsKey = on && provider.needsKey && !saved?.hasKey && !key.trim()
  const needsUrl = on && provider.editableUrl && !url.trim()
  const needsModel = on && !model.trim()
  const blocked = needsKey || needsUrl || needsModel
  const models = listed[provider.id] ?? provider.suggested?.map(m => m.id) ?? []
  const suggestion = provider.suggested?.find(m => m.id === model.trim())
  const run = async (work: () => Promise<void>) => { setBusy(true); setNote(undefined); try { await work() } catch { setNote({ text: t('Something went wrong. Try again.'), error: true }) } finally { setBusy(false) } }
  const typed = () => ({ role, provider: provider.id, ...(provider.editableUrl && url.trim() ? { baseUrl: url.trim() } : {}), ...(key.trim() ? { apiKey: key.trim() } : {}) })
  const save = () => run(async () => {
    const r = await window.yogurt.models.setNotesProvider({ on, model: model.trim(), ...typed() })
    if (r === 'recording') setNote({ text: t('Stop recording first.'), error: true })
    else if (r === 'invalid') setNote({ text: t('Something went wrong. Try again.'), error: true })
    else if (r === 'saved') { await refresh(); setNote({ text: t('Saved') }) }
  })
  const test = () => run(async () => {
    const r = await window.yogurt.models.testNotesProvider(typed())
    if (r.models?.length) setListed(l => ({ ...l, [provider.id]: r.models! }))
    const missing = r.result === 'ok' && !!model.trim() && !!r.models?.length && !r.models.includes(model.trim())
    setNote(missing ? { text: t('This provider has no model by that name.'), error: true } : { text: checkCopy(r.result), error: r.result !== 'ok' })
  })
  const keyHint = provider.keyUrl ? (speech ? t('Create one at {site}. The provider bills it for each minute of audio.', { site: provider.keyUrl }) : t('Create one at {site}. The provider bills it for each note and answer.', { site: provider.keyUrl }))
    : provider.needsKey ? '' : t('Optional. Only if your server asks for one.')
  return <div className="settings-group settings-speech-model" data-testid={`${speech ? 'speech' : 'notes'}-engine-setting`}>
    <div className="settings-row">
      <div className="settings-row-copy">
        <label htmlFor={id} className="settings-label">{speech ? t('Transcription') : t('Notes and answers')}</label>
        <p className="settings-description">{speech
          ? (on ? t('Meeting audio is sent to the provider you pick, a few seconds at a time, to be transcribed.') : t('The transcription model below runs on this computer. Audio never leaves it.'))
          : on ? t('Transcripts and notes are sent to the provider you pick to write notes and answers. Audio stays on this computer.')
          : t('Written by the notes model on this computer. Nothing leaves it.')}</p>
        {current.problem
          ? <InlineError testId={`${tid}provider-problem`}><span>{({ key: t('Not in use: the API key is missing.'), url: t('Not in use: the server’s address is missing.'), model: t('Not in use: no model is picked.') })[current.problem]}</span></InlineError>
          : current.inUse && <p className="settings-description settings-model-size" role="status" data-testid={`${tid}provider-status`}>{t('In use: {provider}, {model}.', current.inUse)}</p>}
      </div>
      <span className="settings-select-wrap">
        <select id={id} data-testid={`${speech ? 'speech' : 'notes'}-engine`} value={on ? 'cloud' : 'local'} disabled={busy} onChange={e => { setOn(e.target.value === 'cloud'); setNote(undefined) }} className="settings-select">
          <option value="local">{t('On this computer')}</option>
          <option value="cloud">{t('AI provider')}</option>
        </select><ChevronDown size={14} aria-hidden="true" />
      </span>
    </div>
    {on && <div className="settings-row">
      <div className="settings-row-copy"><label htmlFor={`${id}-provider`} className="settings-label">{t('Provider')}</label></div>
      <span className="settings-select-wrap">
        <select id={`${id}-provider`} data-testid={`${speech ? 'speech' : 'notes'}-provider`} value={provider.id} disabled={busy} onChange={e => pick(current, e.target.value)} className="settings-select">
          {providersFor(role).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select><ChevronDown size={14} aria-hidden="true" />
      </span>
    </div>}
    {on && provider.editableUrl && <div className="settings-row">
      <div className="settings-row-copy"><label htmlFor={`${id}-url`} className="settings-label">{t('Address')}</label></div>
      <input id={`${id}-url`} data-testid={`${tid}provider-url`} className="settings-name-field settings-claude-key" value={url} onChange={e => setUrl(e.target.value)} disabled={busy}
        autoComplete="off" spellCheck={false} placeholder={provider.baseUrl ?? 'https://…/v1'} />
    </div>}
    {on && <form className="settings-row" onSubmit={e => { e.preventDefault(); void test() }}>
      <div className="settings-row-copy">
        <label htmlFor={`${id}-key`} className="settings-label">{t('API key')}</label>
        {keyHint && <p className="settings-description">{keyHint}</p>}
      </div>
      <div className="settings-backup-actions">
        <input id={`${id}-key`} type="password" data-testid={`${tid}provider-key`} className="settings-name-field settings-claude-key" value={key} onChange={e => setKey(e.target.value)} autoComplete="off" spellCheck={false} disabled={busy}
          placeholder={saved?.hasKey ? t('Saved in your keychain') : ''} />
        <button type="submit" className="ghost-btn" data-testid={`${tid}provider-test`} disabled={busy || (provider.needsKey && !saved?.hasKey && !key.trim() && provider.id !== 'anthropic') || needsUrl}>{t('Test')}</button>
        {saved?.hasKey && !key.trim() && <button type="button" className="ghost-btn" disabled={busy} aria-label={t('Remove {name}', { name: t('API key') })}
          onClick={() => void run(async () => { await window.yogurt.models.forgetProviderKey(provider.id); await refresh(); pick({ ...current, saved: { ...current.saved, [provider.id]: { ...saved, hasKey: false } } }, provider.id) })}>{t('Remove')}</button>}
      </div>
    </form>}
    {on && <div className="settings-row">
      <div className="settings-row-copy">
        <label htmlFor={`${id}-model`} className="settings-label">{t('Model')}</label>
        <p className="settings-description">{suggestion ? t(suggestion.note) : t('Press Test to list the models this provider offers.')}</p>
      </div>
      <input id={`${id}-model`} data-testid={`${tid}provider-model`} list={`${id}-models`} className="settings-name-field settings-claude-key" value={model} onChange={e => setModel(e.target.value)} disabled={busy} autoComplete="off" spellCheck={false} />
      <datalist id={`${id}-models`}>{models.map(m => <option key={m} value={m} />)}</datalist>
    </div>}
    {(changed || note) && <div className="settings-row">
      {note ? (note.error ? <InlineError testId={`${tid}provider-error`}><span>{note.text}</span></InlineError> : <p className="settings-description" role="status">{note.text}</p>)
        : <p className="settings-description">{needsKey ? t('Add your API key to use this provider.') : needsUrl ? t('Add the address of your server.') : needsModel ? t('Pick a model to use this provider.') : restart ? t('Yogurt restarts to switch.') : speech ? t('Applies from the next meeting.') : ''}</p>}
      {changed && <button className="workspace-button settings-action" data-testid={`${tid}provider-save`} disabled={busy || blocked} onClick={() => void save()}>{busy ? t('Saving…') : restart ? t('Restart and switch') : t('Save')}</button>}
    </div>}
  </div>
}
