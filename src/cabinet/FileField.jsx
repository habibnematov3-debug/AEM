import { useId, useState } from 'react'

import { FILE_TYPES } from '../api/cabinetApi'
import { useI18n } from '../i18n/LanguageContext'
import { formatSize, getErrorText } from '../utils/cabinet'

/** Choosing files or dropping them, with the state of each upload. */
function FileField({ upload }) {
  const { languageCode, t } = useI18n()
  const inputId = useId()
  const [isOver, setIsOver] = useState(false)

  function handleDrop(event) {
    event.preventDefault()
    setIsOver(false)
    upload.add(event.dataTransfer.files)
  }

  return (
    <div className="cab-field">
      <span className="cab-field__label">{t('cabinet.form.files')}</span>
      {upload.files.length ? (
        <ul className="cab-files">
          {upload.files.map((file) => (
            <li key={file.key} className={`cab-files__item cab-files__item--${file.state}`}>
              <span className="cab-files__name">{file.name}</span>
              {file.state === 'uploading' ? (
                <progress value={file.progress} max="1" aria-label={file.name} />
              ) : file.state === 'failed' ? (
                <span className="cab-files__problem" role="alert">
                  {file.error?.payload?.code ? getErrorText(t, file.error) : t('cabinet.form.uploadFailed')}
                  {['file_size', 'file_type'].includes(file.error?.payload?.code) ? null : (
                    <button type="button" className="cab-link" onClick={() => upload.retry(file)}>
                      {t('cabinet.form.retry')}
                    </button>
                  )}
                </span>
              ) : (
                <small>{formatSize(file.size, languageCode)}</small>
              )}
              <button type="button" className="cab-files__remove" onClick={() => upload.remove(file)} aria-label={t('cabinet.form.removeFile', { name: file.name })}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <label
        htmlFor={inputId}
        className={isOver ? 'cab-drop cab-drop--over' : 'cab-drop'}
        onDragOver={(event) => {
          event.preventDefault()
          setIsOver(true)
        }}
        onDragLeave={() => setIsOver(false)}
        onDrop={handleDrop}
      >
        <input
          id={inputId}
          type="file"
          multiple
          accept={FILE_TYPES}
          onChange={(event) => {
            upload.add(event.target.files)
            event.target.value = ''
          }}
        />
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span>
          <strong>{t('cabinet.form.addFiles')}</strong>
          <small>{t('cabinet.form.filesHelp')}</small>
        </span>
      </label>
    </div>
  )
}

export default FileField
