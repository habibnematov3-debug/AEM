import { useI18n } from '../i18n/LanguageContext'

/** How many of the reader's own study group are going. */
function Groupmates({ event, className }) {
  const { t } = useI18n()
  if (!event.groupmatesCount) return null
  return (
    <p className={className}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8.500 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM15.500 11a3 3 0 1 0 0-6M3 19c.5-3 2.700-4.500 5.500-4.500S13.500 16 14 19M16.500 14.500c2.400.3 4 1.800 4.500 4.500" />
      </svg>
      {t('mates.going', { count: event.groupmatesCount })}
    </p>
  )
}

export default Groupmates
