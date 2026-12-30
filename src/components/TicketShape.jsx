import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText } from '../utils/eventTime'
import '../styles/ticket.css'

/** The ticket: event and holder on one side, the code to scan on the other. */
function TicketShape({ event, holder, code, printing = false }) {
  const { languageCode } = useI18n()
  const date = formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { day: 'numeric', month: 'long' })

  return (
    <div className={printing ? 'ticket-slot ticket-slot--printing' : 'ticket-slot'}>
      <div className="ticket">
        <div className="ticket__main">
          <strong>{event.title}</strong>
          <span className="ticket__facts">
            <span>
              {date}, {getTimeText(event)}
            </span>
            <span>{event.location}</span>
          </span>
          <span className="ticket__holder">{holder}</span>
        </div>
        <div className="ticket__code">{code}</div>
      </div>
    </div>
  )
}

export default TicketShape
