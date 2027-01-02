import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { cancelParticipation, fetchMyParticipations } from '../api/aemApi'
import FormWindow from '../cabinet/FormWindow'
import Notice from '../cabinet/Notice'
import { EventArt } from '../components/EventPoster'
import PageSEO from '../components/PageSEO'
import Stamp from '../components/Stamp'
import { useIsPhone } from '../hooks/useIsPhone'
import { useNotice } from '../hooks/useNotice'
import { formatDisplayDate, getDayAndMonth } from '../i18n/formatDate'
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
  if (participation.checkedInAt) {
    return 'attended'
  }
  const lifecycle = getEventLifecycle(participation.event)
  if (lifecycle === 'finished') {
    return 'ended'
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
  const isPhone = useIsPhone()
  const { event } = participation
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)
  // The picture already carries the date.
  const [weekday] = formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { weekday: isPhone ? 'short' : 'long' }).split(',')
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
        <EventArt event={event} />
        <span className="poster__date">
          <strong>{day}</strong>
          <span>{month}</span>
        </span>
      </Link>

      <div className="joined-row__body">
        <span className={status === 'attended' ? 'sr-only' : `joined-row__status joined-row__status--${status}`}>{statusText}</span>
        <h3 className="joined-row__title">
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p className="joined-row__meta">
          <span>{[weekday, timeText].filter(Boolean).join(', ')}</span>
          <span>{event.location}</span>
        </p>
      </div>

      {status === 'attended' ? (
        <div className="joined-row__actions">
          <Stamp event={event} />
        </div>
      ) : (
        <div className="joined-row__actions">
          <Link to={`/events/${event.id}`} className={isActive ? 'button button--primary button--small' : 'button button--outline button--small'}>
            {status === 'going' || status === 'now' ? t('joinedEventsPage.showPass') : t('joinedEventsPage.open')}
          </Link>
          {isActive && status !== 'now' ? (
            <button
              type="button"
              className="joined-row__cancel"
              onClick={() => onCancel(participation)}
            >
              {status === 'waitlist' ? t('joinedEventsPage.leaveWaitlist') : t('joinedEventsPage.cancelPlace')}
            </button>
          ) : null}
        </div>
      )}
    </article>
  )
}

function JoinedEventsPage({ searchValue = '' }) {
  const { languageCode, t } = useI18n()
  const [participations, setParticipations] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [pendingCancel, setPendingCancel] = useState(null)
  const { notice, say } = useNotice()

  useEffect(() => {
    let isMounted = true

    async function loadParticipations() {
      setIsLoading(true)
      setLoadError('')

      try {
        const activeParticipations = await fetchMyParticipations()
        if (isMounted) {
          setParticipations(activeParticipations)
        }
      } catch (error) {
        if (isMounted) {
          setLoadError(error.message || t('joinedEventsPage.loadError'))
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

  const { activeRows, pastRows } = useMemo(() => {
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

    return { activeRows: active, pastRows: past }
  }, [participations, searchValue])

  async function handleCancel() {
    const { event } = pendingCancel
    await cancelParticipation(event.id)
    setParticipations((current) => current.filter((participation) => participation.event.id !== event.id))
    say(t(isWaitlistCancel ? 'joinedEventsPage.leftWaitlist' : 'joinedEventsPage.placeCancelled', { title: event.title }))
  }

  const isWaitlistCancel = pendingCancel?.status === 'waitlisted'
  const hasAny = participations.length > 0

  return (
    <section className="joined-events-page">
      <PageSEO title={t('joinedEventsPage.title')} description={t('joinedEventsPage.subtitle')} path="/joined-events" />
      <div className="joined-events-page__intro in-top-line">
        <h1>{t('joinedEventsPage.title')}</h1>
      </div>

      {loadError ? (
        <p className="joined-events-page__error" role="alert">
          {loadError}
        </p>
      ) : null}

      {isLoading ? (
        <div className="joined-events-page__loading" role="status" aria-label={t('joinedEventsPage.loadingTitle')} />
      ) : activeRows.length || pastRows.length ? (
        <div className="joined-lists">
          {activeRows.length ? (
            <div className="joined-list">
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
            <Link to="/students" className="button button--primary">
              {t('joinedEventsPage.browseEvents')}
            </Link>
          ) : null}
        </div>
      )}

      {pendingCancel ? (
        <FormWindow
          title={t(isWaitlistCancel ? 'joinedEventsPage.confirmLeaveTitle' : 'joinedEventsPage.confirmCancelTitle')}
          submitLabel={t(isWaitlistCancel ? 'joinedEventsPage.leaveWaitlist' : 'joinedEventsPage.cancelPlace')}
          closeLabel={t(isWaitlistCancel ? 'joinedEventsPage.stayInQueue' : 'joinedEventsPage.keepPlace')}
          size="md"
          isDanger
          onSubmit={handleCancel}
          onClose={() => setPendingCancel(null)}
        >
          <p>
            {t(isWaitlistCancel ? 'joinedEventsPage.confirmLeaveText' : 'joinedEventsPage.confirmCancelText', { title: pendingCancel.event.title })}
          </p>
        </FormWindow>
      ) : null}

      <Notice notice={notice} />
    </section>
  )
}

export default JoinedEventsPage
