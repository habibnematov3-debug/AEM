import { useEffect, useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import NewPasswordField from './NewPasswordField'

const CODE_LENGTH = 6
const RESEND_DELAY_MS = 60 * 1000

function ResendButton({ sentAt, disabled, onResend }) {
  const { t } = useI18n()
  const [now, setNow] = useState(() => Date.now())
  const secondsLeft = Math.ceil((sentAt + RESEND_DELAY_MS - now) / 1000)

  useEffect(() => {
    const timerId = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timerId)
  }, [])

  return (
    <button type="button" disabled={disabled || secondsLeft > 0} onClick={onResend}>
      {secondsLeft > 0 ? t('auth.codeResendIn', { seconds: secondsLeft }) : t('auth.codeResend')}
    </button>
  )
}

// Second step of sign-up and of password reset; the reset also asks for the new password.
function EmailCodeForm({ asksPassword, sentAt, isSubmitting, onSubmit, onResend, onUseOtherEmail }) {
  const { t } = useI18n()
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit({ code, password })
  }

  function handleCode(event) {
    // Codes are often pasted with spaces, so clean them up instead of limiting the length.
    const next = event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(next)
    // Nothing else to fill in: the last digit is also the button.
    if (!asksPassword && next.length === CODE_LENGTH && next !== code) onSubmit({ code: next, password })
  }

  return (
    <>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label>
          <span>{t('auth.codeLabel')}</span>
          <input
            className="auth-form__code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            disabled={isSubmitting}
            value={code}
            onChange={handleCode}
            // Tapping a rejected code selects it, so the next one replaces it.
            onFocus={(event) => event.target.select()}
            aria-describedby="email-code-hint"
            required
          />
          <small id="email-code-hint">{t('auth.codeHint')}</small>
        </label>

        {asksPassword ? (
          <NewPasswordField
            label={t('auth.newPassword')}
            value={password}
            onChange={setPassword}
            disabled={isSubmitting}
          />
        ) : null}

        <button type="submit" className="button button--primary" disabled={isSubmitting || code.length < CODE_LENGTH}>
          {isSubmitting ? t('auth.codeChecking') : t(asksPassword ? 'auth.codeSubmitReset' : 'auth.codeSubmitSignup')}
        </button>
      </form>

      <p className="auth-card__footer auth-card__footer--split">
        <ResendButton key={sentAt} sentAt={sentAt} disabled={isSubmitting} onResend={onResend} />
        <button type="button" disabled={isSubmitting} onClick={onUseOtherEmail}>
          {t('auth.codeOtherEmail')}
        </button>
      </p>
    </>
  )
}

export default EmailCodeForm
