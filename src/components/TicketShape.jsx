import { getCategoryTone } from '../constants/eventCategories'
import { getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText } from '../utils/eventTime'
import '../styles/ticket.css'

/** The paper ticket: event on the left, a tear-off code on the right. */
function TicketShape({ event, holder = '', label, code, printing = false }) {
  const { languageCode, t } = useI18n()
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)

  return (
    <div className={printing ? 'ticket-slot ticket-slot--printing' : 'ticket-slot'}>
      <div className={`ticket tone-${getCategoryTone(event.category)}`}>
        <div className="ticket__date">
          <strong>{day}</strong>
          {month}
        </div>
        <div className="ticket__main">
          <span>{label}</span>
          <strong>{event.title}</strong>
          <span>
            {[getTimeText(event), event.location].filter(Boolean).join(', ')}
          </span>
          {holder ? (
            <span className="ticket__holder">
              {t('eventDetails.ticketName')}: <b>{holder}</b>
            </span>
          ) : null}
        </div>
        <div className="ticket__code">{code}</div>
      </div>
    </div>
  )
}

export default TicketShape
