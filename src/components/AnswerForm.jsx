import { useState } from 'react'

import { sendAnswer } from '../api/cabinetApi'
import FileField from '../cabinet/FileField'
import FormWindow from '../cabinet/FormWindow'
import { useFiles } from '../cabinet/useFiles'
import { useI18n } from '../i18n/LanguageContext'
import { isPastDue, refuse } from '../utils/cabinet'
import '../cabinet/cabinet.css'

/** Handing homework in, or replacing what was handed in before. */
function AnswerForm({ task, onSent, onClose }) {
  const { t } = useI18n()
  const { answer } = task
  const [note, setNote] = useState(answer?.note ?? '')
  const upload = useFiles(answer?.files ?? [], task.id)

  async function handleSubmit() {
    if (upload.isUploading) refuse('files_uploading')
    if (upload.hasFailed) refuse('files_failed')
    if (!upload.files.length && !note.trim()) refuse('answer_required')
    onSent(await sendAnswer(task.id, { note, files: upload.toSend() }))
  }

  return (
    <FormWindow
      title={t('cabinet.answer.title')}
      subtitle={[task.title, task.subject].join(', ')}
      submitLabel={t('cabinet.answer.submit')}
      note={isPastDue(task) ? t('cabinet.answer.lateHelp') : ''}
      isDirty={note !== (answer?.note ?? '') || upload.isChanged}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <FileField upload={upload} />
      <label className="cab-field">
        <span className="cab-field__label">{t('cabinet.answer.note')}</span>
        <textarea value={note} maxLength={3000} rows={3} placeholder={t('cabinet.answer.noteHelp')} onChange={(event) => setNote(event.target.value)} />
      </label>
    </FormWindow>
  )
}

export default AnswerForm
