import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { fetchRecommendedEvents } from '../api/aemApi'
import Countdown from '../components/Countdown'
import EventCalendar from '../components/EventCalendar'
import EventWallCard, { OpenSlot } from '../components/EventWallCard'
import PageSEO from '../components/PageSEO'
import { EVENT_CATEGORIES, getCategoryKey, getCategoryName, getCategoryTone } from '../constants/eventCategories'
import { getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { compareByStart, getDateRange, getEventLifecycle, getEventStart, getTimeText, isInRange } from '../utils/eventTime'
import '../styles/events-wall.css'

const WHEN_OPTIONS = [
  { value: '', label: 'wall.whenAny' },
  { value: 'today', label: 'wall.whenToday' },
  { value: 'week', label: 'wall.whenWeek' },
  { value: 'weekend', label: 'wall.whenWeekend' },
  { value: 'month', label: 'wall.whenMonth' },
]

function NextTicket({ event }) {
  const { languageCode, t } = useI18n()
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)
  const isNow = getEventLifecycle(event) === 'inProgress'

  return (
    <Link to={`/events/${event.id}`} state={{ event }} className={`next-ticket tone-${getCategoryTone(event.category)}`}>
      <span className="next-ticket__date">
        <strong>{day}</strong>
        {month}
      </span>
      <span className="next-ticket__body">
        <span>{t('wall.nextTicket')}</span>
        <strong>{event.title}</strong>
        <span>
          {getTimeText(event)}, {event.location}
        </span>
      </span>
      <span className="next-ticket__side">
        {isNow ? <b>{t('wall.now')}</b> : <Countdown target={getEventStart(event)} />}
        <span className="next-ticket__open">{t('wall.openTicket')}</span>
      </span>
    </Link>
  )
}

function StudentsPage({
  currentUser,
  events = [],
  eventsLoading = false,
  eventsFailed = false,
  onRetry = () => {},
  searchValue = '',
  onClearSearch = () => {},
  onToggleEventLike,
  onParticipateEvent,
}) {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const [recommendedIds, setRecommendedIds] = useState([])
  const userId = currentUser?.id ?? ''

  // Filters live in the address, so a filtered wall can be shared or reopened.
  const when = searchParams.get('when') ?? ''
  const topic = searchParams.get('topic') ?? ''
  const isCalendar = searchParams.get('view') === 'calendar'

  function setParam(key, value) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  }

  useEffect(() => {
    if (!userId) {
      return undefined
    }
    let isMounted = true
    fetchRecommendedEvents()
      .then((list) => {
        if (isMounted) setRecommendedIds(list.map((event) => event.id))
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [userId])

  const topics = useMemo(() => {
    const present = new Set(events.map((event) => getCategoryKey(event.category)))
    return EVENT_CATEGORIES.map((category) => category.value).filter((value) => present.has(value))
  }, [events])

  const { matching, upcoming, past, nextTicket } = useMemo(() => {
    const query = searchValue.trim().toLowerCase()
    const range = getDateRange(when)
    const found = events.filter((event) => {
      if (topic && getCategoryKey(event.category) !== topic) return false
      if (!query) return true
      return `${event.title} ${event.location} ${event.category} ${event.description}`.toLowerCase().includes(query)
    })
    const isPast = (event) => getEventLifecycle(event) === 'finished'
    const active = found.filter((event) => !isPast(event) && isInRange(event, range)).sort(compareByStart)

    return {
      matching: found,
      upcoming:
        when === 'foryou'
          ? recommendedIds.map((id) => active.find((event) => event.id === id)).filter(Boolean)
          : active,
      past: when ? [] : found.filter(isPast).sort((a, b) => compareByStart(b, a)),
      nextTicket: events.filter((event) => event.isJoined && !isPast(event)).sort(compareByStart)[0],
    }
  }, [events, recommendedIds, searchValue, topic, when])

  const whenOptions =
    userId && recommendedIds.length ? [...WHEN_OPTIONS, { value: 'foryou', label: 'wall.whenForYou' }] : WHEN_OPTIONS
  const hasFilters = Boolean(when || topic || searchValue.trim())

  function clearFilters() {
    onClearSearch()
    setSearchParams({}, { replace: true })
  }

  const cardProps = { currentUser, onJoin: onParticipateEvent, onToggleLike: onToggleEventLike }

  return (
    <div className="wall-page">
      <PageSEO title={t('wall.title')} description={t('wall.seoDescription')} path="/students" />

      <div className="wall-page__head" data-tour="students-intro">
        <h1>{t('wall.title')}</h1>
        <div className="segmented" role="group" aria-label={t('wall.viewLabel')}>
          <button type="button" aria-pressed={!isCalendar} onClick={() => setParam('view', '')}>
            {t('wall.viewWall')}
          </button>
          <button type="button" aria-pressed={isCalendar} onClick={() => setParam('view', 'calendar')}>
            {t('wall.viewCalendar')}
          </button>
        </div>
      </div>

      {nextTicket ? <NextTicket event={nextTicket} /> : null}

      <div className="wall-filters">
        {!isCalendar ? (
          <div className="wall-filters__when" role="group" aria-label={t('wall.whenLabel')}>
            {whenOptions.map((option) => (
              <button key={option.value} type="button" aria-pressed={when === option.value} onClick={() => setParam('when', option.value)}>
                {t(option.label)}
              </button>
            ))}
          </div>
        ) : null}
        {topics.length > 1 || topic ? (
          <div className="wall-filters__topics" role="group" aria-label={t('wall.topicLabel')}>
            <button type="button" aria-pressed={!topic} onClick={() => setParam('topic', '')}>
              {t('wall.topicAll')}
            </button>
            {topics.map((value) => (
              <button
                key={value}
                type="button"
                className={`tone-${getCategoryTone(value)}`}
                aria-pressed={topic === value}
                onClick={() => setParam('topic', topic === value ? '' : value)}
              >
                <i aria-hidden="true" />
                {getCategoryName(value, t)}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {searchValue.trim() ? (
        <p className="wall-page__search">
          {t('wall.searchingFor', { query: searchValue.trim() })}
          <button type="button" onClick={onClearSearch}>
            {t('wall.clearSearch')}
          </button>
        </p>
      ) : null}

      <div data-tour="students-catalog">
        {eventsLoading ? (
          <div className="wall-grid" role="status" aria-label={t('wall.loading')}>
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="wall-skeleton" />
            ))}
          </div>
        ) : eventsFailed ? (
          <div className="wall-message" role="alert">
            <h2>{t('wall.failedTitle')}</h2>
            <p>{t('wall.failedText')}</p>
            <button type="button" className="button button--primary" onClick={onRetry}>
              {t('common.retry')}
            </button>
          </div>
        ) : isCalendar ? (
          <EventCalendar key={topic} events={matching} />
        ) : (
          <>
            {!upcoming.length ? (
              <div className="wall-message">
                <h2>{hasFilters ? t('wall.emptyTitle') : t('wall.noneTitle')}</h2>
                <p>{hasFilters ? t('wall.emptyText') : t('wall.noneText')}</p>
                {hasFilters ? (
                  <button type="button" className="button button--primary" onClick={clearFilters}>
                    {t('wall.clearFilters')}
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className="wall-grid">
              {upcoming.map((event, index) => (
                <EventWallCard
                  key={event.id}
                  event={event}
                  eager={index < 4}
                  tour={index === 0 ? 'students-first-card' : undefined}
                  {...cardProps}
                />
              ))}
              {!hasFilters ? <OpenSlot currentUser={currentUser} /> : null}
            </div>
            {past.length ? (
              <details className="wall-past">
                <summary>{t('wall.pastTitle', { count: past.length })}</summary>
                <div className="wall-grid">
                  {past.map((event) => (
                    <EventWallCard key={event.id} event={event} {...cardProps} />
                  ))}
                </div>
              </details>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

export default StudentsPage
