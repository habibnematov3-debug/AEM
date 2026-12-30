import { useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'

// Choosing a password, with its rules: sign-up and password reset.
function NewPasswordField({ label, value, onChange, disabled }) {
  const { t } = useI18n()
  const [isShown, setIsShown] = useState(false)
  const rules = [
    { label: t('auth.passwordRuleLength'), valid: value.length >= 8 },
    { label: t('auth.passwordRuleLetter'), valid: /[A-Za-z]/.test(value) },
    { label: t('auth.passwordRuleNumber'), valid: /\d/.test(value) },
  ]

  return (
    <>
      <label>
        <span>{label}</span>
        <span className="auth-password">
          <input
            type={isShown ? 'text' : 'password'}
            autoComplete="new-password"
            disabled={disabled}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={t('auth.passwordCreatePlaceholder')}
            aria-describedby="new-password-rules"
            required
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsShown((current) => !current)}
            aria-label={`${t(isShown ? 'common.hide' : 'common.show')} ${t('common.password')}`}
          >
            {t(isShown ? 'common.hide' : 'common.show')}
          </button>
        </span>
      </label>

      {value ? (
        <ul id="new-password-rules" className="auth-password-help">
          {rules.map((rule) => (
            <li key={rule.label} className={rule.valid ? 'is-met' : undefined}>
              {rule.label}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}

export default NewPasswordField
