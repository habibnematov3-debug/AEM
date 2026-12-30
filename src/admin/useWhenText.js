import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText } from '../utils/eventTime'

/** "Thu, 31 Dec, 16:00–17:30" in the chosen language. */
export function useWhenText() {
  const { languageCode } = useI18n()
  return (event) => {
    const date = formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
    return [date, getTimeText(event)].filter(Boolean).join(', ')
  }
}
