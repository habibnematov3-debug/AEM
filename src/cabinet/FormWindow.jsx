import { useId, useState } from 'react'

import Modal from '../components/Modal'
import { useI18n } from '../i18n/LanguageContext'
import { getErrorText } from '../utils/cabinet'

/**
 * The window every cabinet form opens in: heading, fields, and one bar with the
 * main button. `onSubmit` may throw a refusal of the API; it is shown in words.
 * `children` may be a function: it gets `run`, which does the same for an action
 * inside the form, and whether something is being sent.
 */
function FormWindow({ title, subtitle, submitLabel, closeLabel, note, isDirty = false, isDanger = false, size = 'lg', onSubmit, onClose, children }) {
  const { t } = useI18n()
  const titleId = useId()
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  function handleClose() {
    if (isBusy || (isDirty && !window.confirm(t('cabinet.form.discard')))) return
    onClose()
  }

  async function run(action) {
    setIsBusy(true)
    setProblem('')
    try {
      await action()
      onClose()
    } catch (error) {
      setProblem(getErrorText(t, error))
      setIsBusy(false)
    }
  }

  return (
    <Modal size={size} onClose={handleClose} labelledBy={titleId}>
      <form
        className="cab-window"
        noValidate
        // The message is about the last attempt; it goes once something is changed.
        onChange={() => setProblem('')}
        onClickCapture={() => setProblem('')}
        onSubmit={(event) => {
          event.preventDefault()
          run(onSubmit)
        }}
      >
        <header className="cab-window__head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="cab-window__close" onClick={handleClose} aria-label={t('cabinet.close')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        {children ? <div className="cab-window__body">{typeof children === 'function' ? children(run, isBusy) : children}</div> : null}
        <footer className={submitLabel || problem || note ? 'cab-window__foot' : 'cab-window__foot cab-window__foot--close'}>
          {problem ? (
            <p className="cab-window__problem" role="alert">
              {problem}
            </p>
          ) : note ? (
            <p>{note}</p>
          ) : null}
          {/* On phones only a dangerous action needs a second button next to it. */}
          <button type="button" className={isDanger ? 'button button--outline' : 'button button--outline cab-window__cancel'} disabled={isBusy} onClick={handleClose}>
            {closeLabel ?? t('cabinet.close')}
          </button>
          {submitLabel ? (
            <button type="submit" className={isDanger ? 'button cab-button--danger' : 'button button--primary'} disabled={isBusy}>
              {isBusy ? t('cabinet.sending') : submitLabel}
            </button>
          ) : null}
        </footer>
      </form>
    </Modal>
  )
}

export default FormWindow
