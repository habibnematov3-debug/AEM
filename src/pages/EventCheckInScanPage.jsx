import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { checkInParticipantByToken, extractCheckInToken, fetchEventParticipants } from '../api/aemApi'
import GuestList from '../components/GuestList'
import TicketCamera from '../components/TicketCamera'
import { useI18n } from '../i18n/LanguageContext'
import { getCheckInProblem } from '../utils/checkIn'
import '../styles/checkin.css'

const RESULT_MS = 4000

/** At the door: the camera reads one ticket after another, and every guest is marked at once. */
function EventCheckInScanPage() {
  const { t } = useI18n()
  const { eventId } = useParams()
  const [door, setDoor] = useState(null)
  const [problem, setProblem] = useState('')
  const [result, setResult] = useState(null)
  const isSending = useRef(false)

  useEffect(() => {
    let isCurrent = true
    fetchEventParticipants(eventId)
      .then(({ event, participants }) => isCurrent && setDoor({ event, guests: participants }))
      .catch(({ status }) => {
        if (!isCurrent) return
        setProblem(status === 403 ? 'checkInScan.forbidden' : status === 404 ? 'checkInScan.notFound' : 'checkInScan.loadError')
      })
    return () => {
      isCurrent = false
    }
  }, [eventId])

  useEffect(() => {
    if (!result) return undefined
    const timer = window.setTimeout(() => setResult(null), RESULT_MS)
    return () => window.clearTimeout(timer)
  }, [result])

  const handleMarked = ({ id, checkedInAt }) =>
    setDoor((current) => ({
      ...current,
      guests: current.guests.map((guest) => (guest.id === id ? { ...guest, checkedInAt } : guest)),
    }))

  async function handleTicket(text) {
    if (isSending.current) return
    isSending.current = true
    try {
      const { participation } = await checkInParticipantByToken(eventId, extractCheckInToken(text))
      handleMarked(participation)
      setResult({ isOk: true, text: participation.userName, id: Date.now() })
      navigator.vibrate?.(60)
    } catch (error) {
      setResult({ isOk: false, text: t(getCheckInProblem(error)), id: Date.now() })
      navigator.vibrate?.([60, 70, 60])
    } finally {
      isSending.current = false
    }
  }

  if (problem) {
    return (
      <section className="door-problem" role="alert">
        <h1>{t(problem)}</h1>
        <Link to={`/events/${eventId}`} className="button button--primary">
          {t('checkInScan.backToEvent')}
        </Link>
      </section>
    )
  }

  if (!door) return <div className="door-loading" role="status" aria-label={t('common.loadingPage')} />

  const going = door.guests.filter((guest) => guest.status === 'joined')
  const came = going.filter((guest) => guest.checkedInAt).length

  return (
    <section className="door">
      <header className="door__head">
        <h1>
          <Link to={`/events/${eventId}`}>{door.event.title}</Link>
        </h1>
        <p>{t('checkInScan.came', { count: came, total: going.length })}</p>
      </header>
      <TicketCamera onTicket={handleTicket}>
        <div role="status">
          {result ? (
            <p key={result.id} className={result.isOk ? 'door-result' : 'door-result door-result--wrong'}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={result.isOk ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6.5 6.5l11 11M17.5 6.5l-11 11'} />
              </svg>
              {result.text}
            </p>
          ) : null}
        </div>
      </TicketCamera>
      <div className="door__guests">
        <GuestList event={door.event} guests={door.guests} onMarked={handleMarked} />
      </div>
    </section>
  )
}

export default EventCheckInScanPage
