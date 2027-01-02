import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { fetchEventParticipants } from '../api/aemApi'
import { useI18n } from '../i18n/LanguageContext'
import { getEventLifecycle } from '../utils/eventTime'
import GuestList from './GuestList'

/** On the page of one's own event: who signed up, and the way to the camera at the door. */
function EventGuests({ event }) {
  const { t } = useI18n()
  const [guests, setGuests] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    let isCurrent = true
    fetchEventParticipants(event.id)
      .then(({ participants }) => isCurrent && setGuests(participants))
      .catch(() => isCurrent && setHasFailed(true))
    return () => {
      isCurrent = false
    }
  }, [event.id])

  return (
    <section className="event-guests">
      <header>
        <h2>
          {t('eventDetails.participantsTitle')} {guests?.length ? <span>{guests.length}</span> : null}
        </h2>
        {guests?.length && getEventLifecycle(event) !== 'finished' ? (
          <Link to={`/events/${event.id}/check-in`} className="button button--primary button--small">
            {t('eventDetails.openScanner')}
          </Link>
        ) : null}
      </header>
      {guests ? (
        <GuestList
          event={event}
          guests={guests}
          onMarked={({ id, checkedInAt }) =>
            setGuests((current) => current.map((guest) => (guest.id === id ? { ...guest, checkedInAt } : guest)))
          }
        />
      ) : hasFailed ? (
        <p role="alert">{t('checkInScan.loadError')}</p>
      ) : (
        <div className="event-guests__loading" role="status" aria-label={t('common.loadingPage')} />
      )}
    </section>
  )
}

export default EventGuests
