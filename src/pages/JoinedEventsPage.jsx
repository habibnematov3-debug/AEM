import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { cancelParticipation, fetchMyParticipations } from '../api/aemApi'
import { EventArt } from '../components/EventPoster'
import Modal from '../components/Modal'
import PageSEO from '../components/PageSEO'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import '../styles/joined-events.css'

function getEventLifecycle(event) {
  if (!event?.eventDate) {
    return null
  }

  const startTime = event.startTime || '00:00'
  const endTime = event.endTime || startTime
  const start = new Date(`${event.eventDate}T${startTime}`).getTime()
  const end = new Date(`${event.eventDate}T${endTime}`).getTime()
  const now = Date.now()

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null
  }
  if (now < start) {
    return 'upcoming'
  }
  if (now > end) {
    return 'finished'
  }
  return 'inProgress'
}

// One plain status per sign-up, from the student's point of view.
function getJoinedStatus(participation) {
  const lifecycle = getEventLifecycle(participation.event)
  if (lifecycle === 'finished') {
    return participation.checkedInAt ? 'attended' : 'ended'
  }
  if (participation.status === 'waitlisted') {
    return 'waitlist'
  }
  return lifecycle === 'inProgress' ? 'now' : 'going'
}

function eventStartKey(event) {
  return `${event.eventDate || '9999-12-31'}T${event.startTime || '00:00'}`
}

function JoinedEventRow({ participation, status, languageCode, t, onCancel }) {
  const { event } = participation
  const dateText =
    formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { weekday: 'short', day: 'numeric', month: 'short' }) ||
    event.eventDate
  const startText = event.startTime ? event.startTime.slice(0, 5) : ''
  const endText = event.endTime ? event.endTime.slice(0, 5) : ''
  const timeText = startText && endText ? `${startText}–${endText}` : startText
  const isActive = status === 'going' || status === 'now' || status === 'waitlist'

  const statusText =
    status === 'waitlist' && event.waitlistPosition
      ? t('joinedEventsPage.status.waitlistPosition', { position: event.waitlistPosition })
      : t(`joinedEventsPage.status.${status}`)

  return (
    <article className={`joined-row joined-row--${status}`}>
      <Link to={`/events/${event.id}`} className="joined-row__thumb" tabIndex={-1} aria-hidden="true">
        <EventArt event={event} cols={4} rows={3} />
      </Link>

      <div className="joined-row__body">
        <span className={`joined-row__status joined-row__status--${status}`}>{statusText}</span>
        <h3 className="joined-row__title">
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p className="joined-row__meta">
          {dateText}
          {timeText ? `, ${timeText}` : ''}, {event.location}
        </p>
        {status === 'going' || status === 'now' ? (
          <p className="joined-row__hint">{t('joinedEventsPage.passHint')}</p>
        ) : null}
        {status === 'waitlist' ? <p className="joined-row__hint">{t('joinedEventsPage.waitlistHint')}</p> : null}
      </div>

      <div className="joined-row__actions">
        <Link to={`/events/${event.id}`} className="joined-row__button">
          {status === 'going' || status === 'now' ? t('joinedEventsPage.showPass') : t('joinedEventsPage.open')}
        </Link>
        {isActive && status !== 'now' ? (
          <button
            type="button"
            className="joined-row__button joined-row__button--quiet"
            onClick={() => onCancel(participation)}
          >
            {status === 'waitlist' ? t('joinedEventsPage.leaveWaitlist') : t('joinedEventsPage.cancelPlace')}
          </button>
        ) : null}
      </div>
    </article>
  )
}

function JoinedEventsPage({ currentUser, searchValue = '' }) {
  const { languageCode, t } = useI18n()
  const [participations, setParticipations] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [feedback, setFeedback] = useState({ type: '', message: '' })
  const [pendingCancel, setPendingCancel] = useState(null)
  const [isCancelling, setIsCancelling] = useState(false)

  useEffect(() => {
    let isMounted = true

    async function loadParticipations() {
      setIsLoading(true)
      setFeedback({ type: '', message: '' })

      try {
        const activeParticipations = await fetchMyParticipations()
        if (isMounted) {
          setParticipations(activeParticipations)
        }
      } catch (error) {
        if (isMounted) {
          setFeedback({ type: 'error', message: error.message || t('joinedEventsPage.loadError') })
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }

    loadParticipations()

    return () => {
      isMounted = false
    }
  }, [t])

  const { activeRows, pastRows, counts } = useMemo(() => {
    const query = searchValue.trim().toLowerCase()
    const rows = participations
      .filter((participation) => {
        if (!query) {
          return true
        }
        const event = participation.event
        const haystack = `${event.title} ${event.location} ${event.category} ${event.creatorName}`.toLowerCase()
        return haystack.includes(query)
      })
      .map((participation) => ({ participation, status: getJoinedStatus(participation) }))

    const isPast = (row) => row.status === 'attended' || row.status === 'ended'
    const active = rows
      .filter((row) => !isPast(row))
      .sort((a, b) => eventStartKey(a.participation.event).localeCompare(eventStartKey(b.participation.event)))
    const past = rows
      .filter(isPast)
      .sort((a, b) => eventStartKey(b.participation.event).localeCompare(eventStartKey(a.participation.event)))

    const totals = { going: 0, waitlist: 0, attended: 0 }
    participations.forEach((participation) => {
      const status = getJoinedStatus(participation)
      if (status === 'going' || status === 'now') totals.going += 1
      if (status === 'waitlist') totals.waitlist += 1
      if (status === 'attended') totals.attended += 1
    })

    return { activeRows: active, pastRows: past, counts: totals }
  }, [participations, searchValue])

  const summaryChips = [
    { key: 'going', value: counts.going },
    { key: 'waitlist', value: counts.waitlist },
    { key: 'attended', value: counts.attended },
  ].filter((chip) => chip.value > 0)

  async function handleConfirmCancel() {
    if (!pendingCancel) {
      return
    }

    const event = pendingCancel.event
    setIsCancelling(true)
    setFeedback({ type: '', message: '' })

    try {
      await cancelParticipation(event.id)
      setParticipations((current) => current.filter((participation) => participation.event.id !== event.id))
      setFeedback({
        type: 'success',
        message:
          pendingCancel.status === 'waitlisted'
            ? t('joinedEventsPage.leftWaitlist', { title: event.title })
            : t('joinedEventsPage.placeCancelled', { title: event.title }),
      })
      setPendingCancel(null)
    } catch (error) {
      setFeedback({ type: 'error', message: error.message || t('joinedEventsPage.cancelError') })
      setPendingCancel(null)
    } finally {
      setIsCancelling(false)
    }
  }

  const isWaitlistCancel = pendingCancel?.status === 'waitlisted'
  const hasAny = participations.length > 0

  return (
    <section className="joined-events-page">
      <PageSEO title={t('joinedEventsPage.title')} description={t('joinedEventsPage.subtitle')} path="/joined-events" />
      <div className="joined-events-page__intro" data-tour="joined-intro">
        <p className="joined-events-page__eyebrow">
          {t('students.welcome', { name: currentUser?.name ?? t('common.defaultStudent') })}
        </p>
        <h1>{t('joinedEventsPage.title')}</h1>
        <p>{t('joinedEventsPage.subtitle')}</p>
      </div>

      {feedback.message ? (
        <div
          role="status"
          className={
            feedback.type === 'error'
              ? 'joined-events-page__feedback joined-events-page__feedback--error'
              : 'joined-events-page__feedback joined-events-page__feedback--success'
          }
        >
          {feedback.message}
        </div>
      ) : null}

      {summaryChips.length ? (
        <ul className="joined-summary" aria-label={t('joinedEventsPage.summaryLabel')}>
          {summaryChips.map((chip) => (
            <li key={chip.key} className={`joined-summary__chip joined-summary__chip--${chip.key}`}>
              <strong>{chip.value}</strong> {t(`joinedEventsPage.summaryChip.${chip.key}`)}
            </li>
          ))}
        </ul>
      ) : null}

      {isLoading ? (
        <div className="joined-events-page__empty">
          <h2>{t('joinedEventsPage.loadingTitle')}</h2>
        </div>
      ) : activeRows.length || pastRows.length ? (
        <div className="joined-lists">
          {activeRows.length ? (
            <div className="joined-list" data-tour="joined-first-card">
              {activeRows.map(({ participation, status }) => (
                <JoinedEventRow
                  key={participation.id}
                  participation={participation}
                  status={status}
                  languageCode={languageCode}
                  t={t}
                  onCancel={setPendingCancel}
                />
              ))}
            </div>
          ) : null}
          {pastRows.length ? (
            <section className="joined-list" aria-labelledby="joined-past-title">
              <h2 id="joined-past-title" className="joined-list__title">
                {t('joinedEventsPage.pastTitle', { count: pastRows.length })}
              </h2>
              {pastRows.map(({ participation, status }) => (
                <JoinedEventRow
                  key={participation.id}
                  participation={participation}
                  status={status}
                  languageCode={languageCode}
                  t={t}
                  onCancel={setPendingCancel}
                />
              ))}
            </section>
          ) : null}
        </div>
      ) : (
        <div className="joined-events-page__empty">
          <h2>{hasAny ? t('joinedEventsPage.noMatchesTitle') : t('joinedEventsPage.emptyTitle')}</h2>
          <p>{hasAny ? t('joinedEventsPage.noMatchesDescription') : t('joinedEventsPage.emptyDescription')}</p>
          {!hasAny ? (
            <Link to="/students" className="joined-row__button">
              {t('joinedEventsPage.browseEvents')}
            </Link>
          ) : null}
        </div>
      )}

      {pendingCancel ? (
        <Modal onClose={() => (isCancelling ? null : setPendingCancel(null))} labelledBy="cancel-place-title">
          <div className="joined-dialog">
            <h2 id="cancel-place-title">
              {isWaitlistCancel ? t('joinedEventsPage.confirmLeaveTitle') : t('joinedEventsPage.confirmCancelTitle')}
            </h2>
            <p>
              {isWaitlistCancel
                ? t('joinedEventsPage.confirmLeaveText', { title: pendingCancel.event.title })
                : t('joinedEventsPage.confirmCancelText', { title: pendingCancel.event.title })}
            </p>
            <div className="joined-dialog__actions">
              <button
                type="button"
                className="joined-row__button"
                onClick={() => setPendingCancel(null)}
                disabled={isCancelling}
              >
                {isWaitlistCancel ? t('joinedEventsPage.stayInQueue') : t('joinedEventsPage.keepPlace')}
              </button>
              <button
                type="button"
                className="joined-row__button joined-row__button--danger"
                onClick={handleConfirmCancel}
                disabled={isCancelling}
              >
                {isCancelling
                  ? t('joinedEventsPage.cancelling')
                  : isWaitlistCancel
                    ? t('joinedEventsPage.leaveWaitlist')
                    : t('joinedEventsPage.cancelPlace')}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}

export default JoinedEventsPage
