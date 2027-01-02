import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'

import { checkInParticipantByToken } from '../api/aemApi'
import { useI18n } from '../i18n/LanguageContext'
import { getCheckInProblem } from '../utils/checkIn'
import '../styles/checkin.css'

/** Opens when a ticket is read with the phone's own camera: marks the guest and says so. */
function EventCheckInResultPage() {
  const { t } = useI18n()
  const { eventId } = useParams()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [answer, setAnswer] = useState(null)

  useEffect(() => {
    let isCurrent = true
    checkInParticipantByToken(eventId, token)
      .then(({ event, participation }) => isCurrent && setAnswer({ isOk: true, name: participation.userName, title: event.title }))
      .catch((error) => isCurrent && setAnswer({ problem: getCheckInProblem(error) }))
    return () => {
      isCurrent = false
    }
  }, [eventId, token])

  return (
    <section className="door-answer" role="status">
      {answer ? (
        <>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={answer.isOk ? undefined : 'is-wrong'}>
            <path d={answer.isOk ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6.5 6.5l11 11M17.5 6.5l-11 11'} />
          </svg>
          <h1>{answer.isOk ? answer.name : t(answer.problem)}</h1>
          {answer.isOk ? <p>{t('checkInResult.marked', { title: answer.title })}</p> : null}
          <Link to={`/events/${eventId}/check-in`} className="button button--primary">
            {t('checkInResult.guests')}
          </Link>
        </>
      ) : (
        <h1>{t('checkInResult.loading')}</h1>
      )}
    </section>
  )
}

export default EventCheckInResultPage
