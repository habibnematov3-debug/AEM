import { useI18n } from '../i18n/LanguageContext'

export function TelegramLink({ name, className = 'button button--outline button--small' }) {
  const { t } = useI18n()
  return (
    <a className={className} href={`https://t.me/${name}`} target="_blank" rel="noreferrer">
      {t('tutor.write')}
      <span className="sr-only"> (Telegram)</span>
    </a>
  )
}

/** Who looks after the student's group, above their timetable. */
function MyTutor({ tutor }) {
  const { t } = useI18n()
  return (
    <div className="tt-tutor">
      <p>
        <span>{t('tutor.yours')}</span>
        <strong>{tutor.name}</strong>
      </p>
      {tutor.telegram ? <TelegramLink name={tutor.telegram} /> : null}
    </div>
  )
}

export default MyTutor
