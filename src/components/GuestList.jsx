import { useState } from 'react'

import { checkInParticipant } from '../api/aemApi'
import { useI18n } from '../i18n/LanguageContext'
import { getCheckInProblem, getClock } from '../utils/checkIn'
import { getEventLifecycle } from '../utils/eventTime'
import '../styles/checkin.css'

const SEARCH_FROM = 8

/** Who signed up for an event. One tap says that a guest has come. */
function GuestList({ event, guests, onMarked }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState('')
  const [problem, setProblem] = useState('')
  const text = query.trim().toLowerCase()
  // Nearly every address ends in the same "@gmail.com", so it counts only when it is typed.
  const shown = guests.filter(({ userName, email }) => `${userName} ${text.includes('@') ? email : email.split('@')[0]}`.toLowerCase().includes(text))
  const canMark = getEventLifecycle(event) !== 'finished'

  async function handleMark(guest) {
    setBusyId(guest.id)
    setProblem('')
    try {
      const { participation } = await checkInParticipant(event.id, guest.id)
      onMarked({ id: guest.id, checkedInAt: participation.checked_in_at })
    } catch (error) {
      setProblem(t(getCheckInProblem(error)))
    } finally {
      setBusyId('')
    }
  }

  if (!guests.length) return <p className="guests__none">{t('eventDetails.noParticipants')}</p>

  return (
    <div className="guests">
      {guests.length >= SEARCH_FROM ? (
        <input
          type="search"
          value={query}
          onChange={(changeEvent) => setQuery(changeEvent.target.value)}
          placeholder={t('checkInScan.search')}
          aria-label={t('checkInScan.search')}
        />
      ) : null}
      {problem ? (
        <p className="guests__problem" role="alert">
          {problem}
        </p>
      ) : null}
      {shown.length ? (
        <ul>
          {shown.map((guest) => (
            <li key={guest.id}>
              <span className="guests__who">
                <strong>{guest.userName}</strong>
                <small>{guest.email}</small>
              </span>
              {guest.checkedInAt ? (
                <span className="guests__came">
                  <span className="sr-only">{t('eventDetails.checkedIn')}</span> {getClock(guest.checkedInAt)}
                </span>
              ) : guest.status === 'waitlisted' ? (
                <span className="guests__queue">{t('eventDetails.waitlisted')}</span>
              ) : canMark ? (
                <button type="button" className="button button--outline button--small" disabled={Boolean(busyId)} onClick={() => handleMark(guest)}>
                  {t(busyId === guest.id ? 'eventDetails.checkingIn' : 'eventDetails.checkIn')}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="guests__none">{t('checkInScan.nobody')}</p>
      )}
    </div>
  )
}

export default GuestList
