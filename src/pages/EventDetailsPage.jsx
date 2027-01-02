import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { markPostsRead } from '../api/cabinetApi'
import { useI18n } from '../i18n/LanguageContext'
import {
  cancelParticipation,
  fetchEventById,
  participateInEvent,
} from '../api/aemApi'
import Countdown from '../components/Countdown'
import EventCheckInPass from '../components/EventCheckInPass'
import EventGuests from '../components/EventGuests'
import EventPoster from '../components/EventPoster'
import Groupmates from '../components/Groupmates'
import LessonClash from '../components/LessonClash'
import ShareEventPanel from '../components/ShareEventPanel'
import PageSEO, { EventStructuredData } from '../components/PageSEO'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate } from '../i18n/formatDate'
import { compareByStart, getEventLifecycle, getEventStart, getTimeText } from '../utils/eventTime'
import { rememberJoinIntent, signInPath, takeJoinIntent } from '../utils/joinIntent'
import { findVenue } from '../utils/venue'
import { isPlainClick, useOpenEvent } from '../utils/viewNavigate'
import '../styles/events-wall.css'
import '../styles/event-details.css'

const MAX_SUGGESTIONS = 3

function SuggestedEvent({ event }) {
  const openEvent = useOpenEvent()
  const linkRef = useRef(null)

  return (
    <Link
      to={`/events/${event.id}`}
      ref={linkRef}
      className="wall-card__poster"
      onClick={(clickEvent) => {
        if (!isPlainClick(clickEvent)) return
        clickEvent.preventDefault()
        openEvent(event, linkRef.current?.querySelector('.poster__cover'))
      }}
    >
      <EventPoster event={event} />
    </Link>
  )
}

/** Where to be and who invites. */
function EventFacts({ event, organizer, showsMapLink }) {
  const { languageCode, t } = useI18n()
  return (
    <ul className="event-facts">
      <li>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4" />
        </svg>
        <span>
          <strong>
            {formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { weekday: 'short', day: 'numeric', month: 'long' })}
          </strong>
          {getTimeText(event)}
        </span>
      </li>
      <li>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.2 12 21 12 21zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z" />
        </svg>
        <span>
          <strong>{event.location}</strong>
          {showsMapLink ? <Link to={`/campus?event=${event.id}`}>{t('eventDetails.showIn3d')}</Link> : null}
        </span>
      </li>
      <li>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5" />
        </svg>
        <span>
          <strong>{organizer}</strong>
        </span>
      </li>
    </ul>
  )
}

function formatModerationStatus(status, languageCode) {
  const normalized = String(status ?? 'pending').toLowerCase()
  if (languageCode === 'ru') {
    return { pending: 'На проверке', approved: 'Одобрено', rejected: 'Отклонено' }[normalized] ?? normalized
  }

  if (languageCode === 'uz') {
    return { pending: 'Tekshiruvda', approved: 'Tasdiqlangan', rejected: 'Rad etilgan' }[normalized] ?? normalized
  }

  return { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }[normalized] ?? normalized
}

function EventDetailsPage({
  currentUser,
  authReady = false,
  events = [],
  onEventChange = () => {},
  onToggleEventLike = null,
}) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const { eventId } = useParams()
  const location = useLocation()
  // Coming from a poster, the event is already known: show it at once and
  // refresh it in the background.
  const knownEvent = location.state?.event?.id === eventId ? location.state.event : null
  const [event, setEvent] = useState(knownEvent)
  const [status, setStatus] = useState(knownEvent ? 'ready' : 'loading')
  const [justJoined, setJustJoined] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [actionFeedback, setActionFeedback] = useState({ type: '', message: '' })
  const [isJoining, setIsJoining] = useState(false)
  const [isCanceling, setIsCanceling] = useState(false)
  const [isTogglingLike, setIsTogglingLike] = useState(false)

  useEffect(() => {
    let isMounted = true

    async function loadEvent() {
      setErrorMessage('')

      try {
        const fetchedEvent = await fetchEventById(eventId)
        if (!isMounted) {
          return
        }

        setEvent(fetchedEvent)
        setStatus('ready')
      } catch (error) {
        if (!isMounted) {
          return
        }

        if (error.status === 404) {
          setEvent(null)
          setStatus('not-found')
          return
        }
        if (knownEvent) {
          return
        }

        setEvent(null)

        setErrorMessage(error.message || error.detail || t('eventDetails.errorTitle'))
        setStatus('error')
      }
    }

    loadEvent()

    return () => {
      isMounted = false
    }
    // Signing in changes what the server says about this event (joined, liked).
  }, [currentUser?.id, eventId]) // eslint-disable-line react-hooks/exhaustive-deps

  // The notification of a tutor's invitation leads here: the tutor sees it was opened.
  const invitationId = Number(new URLSearchParams(location.search).get('post'))
  useEffect(() => {
    if (currentUser?.id && invitationId) markPostsRead([invitationId]).catch(() => {})
  }, [currentUser?.id, invitationId])

  const finishJoinIntent = useEffectEvent(() => {
    const isJoinable =
      event?.moderationStatus === 'approved' &&
      event.creatorId !== currentUser?.id &&
      getEventLifecycle(event) !== 'finished'
    if (currentUser?.id && event && takeJoinIntent(event.id) && isJoinable) {
      handleParticipate()
    }
  })

  // A visitor who pressed Join and then signed in gets the seat without pressing again.
  useEffect(() => {
    if (authReady && currentUser?.id && event?.id === eventId) {
      finishJoinIntent()
    }
  }, [authReady, currentUser?.id, event?.id, eventId])

  // The ticket takes the place of what the person was reading.
  useEffect(() => {
    if (!justJoined) return
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelector('.event-pass, .join-panel')?.scrollIntoView({ block: isPhone ? 'center' : 'nearest', behavior: isStill ? 'auto' : 'smooth' })
  }, [isPhone, justJoined])

  function handleGuestJoin() {
    rememberJoinIntent(event.id)
    navigate(signInPath(`/events/${event.id}`, 'signup'))
  }

  function handleBack() {
    // A shared link has no page of ours behind it.
    if (location.key !== 'default') {
      navigate(-1)
      return
    }

    navigate('/students')
  }

  async function handleParticipate() {
    if (!event || !currentUser || isJoining || event.isJoined || event.isWaitlisted) {
      return
    }

    setIsJoining(true)
    setActionFeedback({ type: '', message: '' })

    try {
      const result = await participateInEvent(event.id)
      setEvent(result.event)
      onEventChange(result.event)
      // The ticket (or the place in the queue) appears right here; no extra message needed.
      setJustJoined(true)
    } catch (error) {
      setActionFeedback({
        type: 'error',
        message: error.message || t('eventDetails.joinError'),
      })
    } finally {
      setIsJoining(false)
    }
  }

  async function handleCancelParticipation() {
    if (!event || !currentUser || isCanceling || (!event.isJoined && !event.isWaitlisted)) {
      return
    }

    setIsCanceling(true)
    setActionFeedback({ type: '', message: '' })

    try {
      const result = await cancelParticipation(event.id)
      setEvent(result.event)
      onEventChange(result.event)
      setJustJoined(false)
      setActionFeedback({
        type: 'success',
        message: t('eventDetails.cancelled'),
      })
    } catch (error) {
      setActionFeedback({
        type: 'error',
        message: error.message || t('eventDetails.cancelError'),
      })
    } finally {
      setIsCanceling(false)
    }
  }

  async function handleToggleLike() {
    if (!event || !currentUser || !onToggleEventLike || isTogglingLike) {
      return
    }

    setIsTogglingLike(true)
    setActionFeedback({ type: '', message: '' })

    try {
      const result = await onToggleEventLike(event)
      setEvent(result.event)
    } catch (error) {
      setActionFeedback({
        type: 'error',
        message: error.message || t('eventDetails.likeError'),
      })
    } finally {
      setIsTogglingLike(false)
    }
  }

  if (status !== 'ready' || !event) {
    const [title, text] =
      status === 'not-found'
        ? [t('eventDetails.notFoundTitle'), t('eventDetails.notFoundDescription')]
        : status === 'error'
          ? [t('eventDetails.errorTitle'), errorMessage]
          : [t('eventDetails.loadingTitle'), '']

    return (
      <section className="event-page event-page--message" role={status === 'error' ? 'alert' : 'status'}>
        <h1>{title}</h1>
        {text ? <p>{text}</p> : null}
        {status !== 'loading' ? (
          <Link to="/students" className="button button--primary">
            {t('eventDetails.backToEvents')}
          </Link>
        ) : null}
      </section>
    )
  }

  const isSignedIn = Boolean(currentUser?.id)
  const isCreator = isSignedIn && currentUser.id === event.creatorId
  const isPubliclyAvailable = event.moderationStatus === 'approved'
  const lifecycle = getEventLifecycle(event)
  const isFinished = lifecycle === 'finished'
  const canParticipate = !isCreator && isPubliclyAvailable
  const isInvited = canParticipate && !isFinished && !event.isJoined && !event.isWaitlisted
  const canLike = isSignedIn && isPubliclyAvailable && onToggleEventLike
  const hasJoined = Boolean(event.isJoined)
  const isWaitlisted = Boolean(event.isWaitlisted)
  const isFull = Boolean(event.capacity) && event.spotsRemaining !== null && event.spotsRemaining <= 0
  const organizerText = event.creatorName || event.organizerName || t('common.unknownOrganizer')
  const joinLabel = isFull ? t('eventDetails.joinQueue') : t('eventDetails.participate')
  const suggestions = events
    .filter((other) => other.id !== event.id && getEventLifecycle(other) !== 'finished')
    .sort(compareByStart)
    .slice(0, MAX_SUGGESTIONS)

  return (
    <div className={isInvited ? 'event-page event-page--invited' : 'event-page'} data-event-page={event.id}>
      <PageSEO title={event.title} description={event.description} path={`/events/${event.id}`} image={event.image} />
      <EventStructuredData event={event} />
      <button type="button" className="event-page__back" onClick={handleBack}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        {t('eventDetails.backToEvents')}
      </button>

      <article className="event-page__layout">
        <div className="event-page__main">
          <EventPoster event={event} size="large" as="h1" transitionName="event-poster" eager />
          <p className="event-page__about">{event.description}</p>
        </div>

        <div className="event-page__side">
          <EventFacts event={event} organizer={organizerText} showsMapLink={Boolean(findVenue(event)) && !isFinished} />

          <section className="join-panel">
            <div className="join-panel__numbers">
              {lifecycle === 'upcoming' ? (
                <p>
                  {t('eventDetails.startsIn')} <Countdown target={getEventStart(event)} />
                </p>
              ) : lifecycle === 'inProgress' ? (
                <p>
                  <b>{t('wall.now')}</b>
                </p>
              ) : null}
              {event.capacity || event.joinedCount ? (
                <p>
                  {event.capacity
                    ? t('eventDetails.seatsTaken', { joined: event.joinedCount, capacity: event.capacity })
                    : t('eventDetails.joinedInfo', { count: event.joinedCount })}
                </p>
              ) : null}
              {event.capacity ? (
                <div className="join-panel__seats" aria-hidden="true">
                  <i style={{ '--taken': Math.min(1, event.joinedCount / event.capacity) }} />
                </div>
              ) : null}
              {isFinished ? null : <Groupmates event={event} className="join-panel__mates" />}
            </div>

            {!isPubliclyAvailable ? (
              <p className="join-panel__note">
                <b>{formatModerationStatus(event.moderationStatus, languageCode)}.</b> {t('eventDetails.pendingJoinNote')}
              </p>
            ) : null}

            {isCreator ? null : <LessonClash event={event} />}

            <div className="join-panel__actions">
              {isFinished ? (
                <p className="join-panel__note">{t('eventDetails.finishedNote')}</p>
              ) : isCreator ? (
                <p className="join-panel__note">{t('eventDetails.creatorNote')}</p>
              ) : canParticipate && (hasJoined || isWaitlisted) ? (
                <>
                  <p className="join-panel__going">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7" />
                    </svg>
                    {hasJoined ? t('wall.going') : t('wall.waitlisted')}
                  </p>
                  <button
                    type="button"
                    className="join-panel__cancel"
                    onClick={handleCancelParticipation}
                    disabled={isCanceling}
                  >
                    {isCanceling ? t('eventDetails.cancellingParticipation') : t('eventDetails.cancelParticipation')}
                  </button>
                </>
              ) : canParticipate ? (
                <button
                  type="button"
                  className="button button--primary join-panel__join"
                  onClick={isSignedIn ? handleParticipate : handleGuestJoin}
                  disabled={isJoining}
                >
                  {isJoining ? t('eventDetails.joining') : joinLabel}
                </button>
              ) : null}

              {canLike ? (
                <button
                  type="button"
                  className={event.isLiked ? 'wall-card__like wall-card__like--on' : 'wall-card__like'}
                  onClick={handleToggleLike}
                  disabled={isTogglingLike}
                  aria-pressed={event.isLiked}
                  aria-label={t(event.isLiked ? 'wall.unlike' : 'wall.like', { title: event.title })}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 20.3 4.8 13.4a4.9 4.9 0 0 1 7-6.9l.2.3.2-.3a4.9 4.9 0 0 1 7 6.9z" />
                  </svg>
                  {event.likesCount > 0 ? <span>{event.likesCount}</span> : null}
                </button>
              ) : null}

              {actionFeedback.message ? (
                <p role="status" className={`event-feedback event-feedback--${actionFeedback.type}`}>
                  {actionFeedback.message}
                </p>
              ) : null}
            </div>

            {canParticipate && !isFinished && !hasJoined && isWaitlisted ? (
              <p className="join-panel__note">
                {event.waitlistPosition
                  ? t('eventDetails.waitlistPositionInfo', { count: event.waitlistPosition })
                  : t('eventDetails.waitlistedNote')}
              </p>
            ) : null}
          </section>

          {hasJoined && !isCreator ? (
            <EventCheckInPass event={event} holder={currentUser.name} printing={justJoined} />
          ) : null}

          {isPubliclyAvailable && !isFinished ? <ShareEventPanel event={event} withQr={isCreator} /> : null}
        </div>
      </article>

      {isCreator ? <EventGuests event={event} /> : null}

      {suggestions.length ? (
        <section className="event-page__also">
          <h2>{t('eventDetails.alsoTitle')}</h2>
          <div className="wall-grid">
            {suggestions.map((other) => (
              <article key={other.id} className="wall-card">
                <SuggestedEvent event={other} />
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

export default EventDetailsPage
