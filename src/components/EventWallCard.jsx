import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'
import { getEventLifecycle, toDateKey } from '../utils/eventTime'
import { rememberJoinIntent, signInPath } from '../utils/joinIntent'
import { isPlainClick, useOpenEvent } from '../utils/viewNavigate'
import EventPoster from './EventPoster'
import Groupmates from './Groupmates'
import LessonClash from './LessonClash'

const FEW_SEATS = 10

function getStatusLine(event, lifecycle, t) {
  if (lifecycle === 'finished') return { text: '', tone: 'quiet' }

  const today = new Date()
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  const dayText =
    lifecycle === 'inProgress'
      ? t('wall.now')
      : event.eventDate === toDateKey(today)
        ? t('wall.today')
        : event.eventDate === toDateKey(tomorrow)
          ? t('wall.tomorrow')
          : ''

  const seats = event.spotsRemaining
  const isScarce = event.capacity && seats !== null && seats <= FEW_SEATS
  const seatText = isScarce
    ? seats <= 0
      ? t('wall.full')
      : seats === 1
        ? t('wall.seatsLeftOne')
        : t('wall.seatsLeft', { count: seats })
    : event.joinedCount > 0
      ? t('wall.goingCount', { count: event.joinedCount })
      : ''

  return {
    text: [dayText, seatText].filter(Boolean).join(', '),
    tone: isScarce ? 'urgent' : dayText ? 'soon' : 'plain',
  }
}

/** On phones only the `isLead` event is a large poster; the others are rows that open the event. */
function EventWallCard({ event, currentUser, onJoin, onToggleLike, eager = false, isLead = false }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const openEvent = useOpenEvent()
  const posterRef = useRef(null)
  const [isJoining, setIsJoining] = useState(false)
  const [justJoined, setJustJoined] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isLiking, setIsLiking] = useState(false)

  const path = `/events/${event.id}`
  const lifecycle = getEventLifecycle(event)
  const isCreator = Boolean(currentUser?.id) && currentUser.id === event.creatorId
  const isFull = Boolean(event.capacity) && event.spotsRemaining !== null && event.spotsRemaining <= 0
  const status = getStatusLine(event, lifecycle, t)

  function handleOpen(clickEvent) {
    if (!isPlainClick(clickEvent)) return
    clickEvent.preventDefault()
    openEvent(event, posterRef.current?.querySelector('.poster__cover'))
  }

  async function handleJoin() {
    if (!currentUser?.id) {
      rememberJoinIntent(event.id)
      navigate(signInPath(path, 'signup'))
      return
    }

    setIsJoining(true)
    setErrorMessage('')
    try {
      await onJoin(event.id)
      setJustJoined(true)
    } catch (error) {
      setErrorMessage(error.message || t('wall.joinFailed'))
    } finally {
      setIsJoining(false)
    }
  }

  async function handleLike() {
    if (isLiking) return
    setIsLiking(true)
    try {
      await onToggleLike(event)
    } catch {
      // The heart simply stays as it was.
    } finally {
      setIsLiking(false)
    }
  }

  const heart = (
    <>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20.3 4.8 13.4a4.9 4.9 0 0 1 7-6.9l.2.3.2-.3a4.9 4.9 0 0 1 7 6.9z" />
      </svg>
      {event.likesCount > 0 ? <span>{event.likesCount}</span> : null}
    </>
  )

  return (
    <article className={isLead ? 'wall-card wall-card--lead' : 'wall-card'}>
      <Link to={path} className="wall-card__poster" ref={posterRef} onClick={handleOpen}>
        <EventPoster event={event} eager={eager} />
      </Link>

      {currentUser?.id ? (
        <button
          type="button"
          className={event.isLiked ? 'wall-card__like wall-card__like--on' : 'wall-card__like'}
          onClick={handleLike}
          aria-pressed={event.isLiked}
          aria-label={t(event.isLiked ? 'wall.unlike' : 'wall.like', { title: event.title })}
        >
          {heart}
        </button>
      ) : event.likesCount > 0 ? (
        <span className="wall-card__like wall-card__like--static">{heart}</span>
      ) : null}

      {lifecycle === 'finished' ? null : <Groupmates event={event} className="wall-card__mates" />}
      {lifecycle === 'finished' ? null : event.isJoined || event.isWaitlisted ? (
        <Link
          to={path}
          onClick={handleOpen}
          className={justJoined ? 'wall-card__stub wall-card__stub--new' : 'wall-card__stub'}
        >
          <span>{event.isJoined ? t('wall.going') : t('wall.waitlisted')}</span>
          <strong>{event.isJoined ? t('wall.ticket') : t('eventDetails.openEvent')}</strong>
        </Link>
      ) : (
        <div className="wall-card__row">
          <p className={`wall-card__status wall-card__status--${status.tone}`}>
            {isCreator ? t('wall.yours') : status.text}
          </p>
          {isCreator ? (
            <Link to="/organizer" className="button button--outline button--small">
              {t('wall.manage')}
            </Link>
          ) : (
            <button type="button" className="button button--outline button--small" onClick={handleJoin} disabled={isJoining}>
              {isJoining ? t('wall.joining') : isFull ? t('wall.joinQueue') : t('wall.join')}
            </button>
          )}
        </div>
      )}
      {isCreator ? null : <LessonClash event={event} isShort />}
      {errorMessage ? (
        <p className="wall-card__error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </article>
  )
}

/** The empty place after the last event: add your own. */
export function OpenSlot({ currentUser }) {
  const { t } = useI18n()
  const target = '/organizer?create=1'

  return (
    <Link to={currentUser?.id ? target : signInPath(target, 'signup')} className="open-slot">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
      {t('wall.slotAction')}
    </Link>
  )
}

export default EventWallCard
