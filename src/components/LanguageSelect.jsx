import { useI18n } from '../i18n/LanguageContext'

const LANGUAGES = [
  { code: 'uz', label: 'UZ' },
  { code: 'ru', label: 'RU' },
  { code: 'en', label: 'EN' },
]

function LanguageSelect({ onChange, className = '' }) {
  const { languageCode, t } = useI18n()

  return (
    <select
      className={`language-select ${className}`}
      aria-label={t('header.language')}
      value={languageCode}
      onChange={(event) => onChange(event.target.value)}
    >
      {LANGUAGES.map((language) => (
        <option key={language.code} value={language.code}>
          {language.label}
        </option>
      ))}
    </select>
  )
}

export default LanguageSelect
