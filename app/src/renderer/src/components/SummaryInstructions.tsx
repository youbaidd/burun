import { useEffect, useId, useState } from 'react'
import { t } from '../../../shared/i18n'
import { SUMMARY_INSTRUCTIONS_MAX } from '../../../shared/rewriteNote'

/**
 * Settings → Summary instructions: the person's own request for every meeting's summary (what to include, sections,
 * format, tone), added to what the notes model is told (main/notes/enhance.ts). Applies to summaries written from now on.
 */
export function SummaryInstructions({ saved, onSaved }: { saved?: string; onSaved: (text: string) => void }) {
  const id = useId()
  const [text, setText] = useState(saved ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  useEffect(() => { if (saved !== undefined) setText(saved) }, [saved])
  if (saved === undefined) return null
  const changed = text.trim() !== saved
  const save = async () => {
    setState('saving')
    try { await window.yogurt.settings.setSummaryInstructions(text.trim()); onSaved(text.trim()); setState('saved') } catch { setState('failed') }
  }
  return <div className="settings-row settings-row-stacked" data-testid="summary-instructions-setting">
    <div className="settings-row-copy">
      <label htmlFor={id} className="settings-label">{t('Summary instructions')}</label>
      <p id={`${id}-description`} className="settings-description">{t('Added to every summary from now on: what to include, the sections you want, length or tone. For example: “Start with decisions, and keep personal stories.”')}</p>
      <textarea id={id} data-testid="summary-instructions" className="settings-name-field settings-instructions" rows={4} maxLength={SUMMARY_INSTRUCTIONS_MAX}
        value={text} aria-describedby={`${id}-description`} onChange={e => { setText(e.target.value); setState('idle') }} />
      <div className="settings-backup-actions">
        {changed && <button type="button" className="workspace-button settings-action" data-testid="summary-instructions-save" disabled={state === 'saving'} onClick={() => void save()}>{state === 'saving' ? t('Saving…') : t('Save')}</button>}
        {!changed && state === 'saved' && <p className="settings-description" role="status">{t('Saved')}</p>}
        {state === 'failed' && <p className="settings-description" role="alert">{t('Something went wrong. Try again.')}</p>}
      </div>
    </div>
  </div>
}
