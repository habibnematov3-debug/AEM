import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { fetchRecommendedEvents } from '../api/aemApi'
import Countdown from '../components/Countdown'
import EventCalendar from '../components/EventCalendar'
import { EventArt } from '../components/EventPoster'
import EventWallCard, { OpenSlot } from '../components/EventWallCard'
import HelloBand from '../components/HelloBand'
import Intro from '../components/Intro'
import PageSEO from '../components/PageSEO'
import { EVENT_CATEGORIES, getCategoryKey, getCategoryName } from '../constants/eventCategories'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { hasCabinet } from '../utils/cabinet'
import { compareByStart, getDateRange, getEventLifecycle, getEventStart, getTimeText, isInRange } from '../utils/eventTime'
import '../styles/events-wall.css'

// With only a few events there is nothing to narrow down.
const MIN_EVENTS_FOR_FILTERS = 4

// The menu is at the top on computers and at the bottom on phones.
const inMenu = (path) => `.site-header a[href="${path}"], .tab-bar a[href="${path}"]`
const INTRO_STEPS = [
  { key: 'event', target: '.wall-grid > :first-child' },
  { key: 'timetable', target: inMenu('/timetable') },
  { key: 'campus', target: inMenu('/campus') },
  { key: 'tickets', target: inMenu('/joined-events') },
  { key: 'profile', target: inMenu('/profile') },
]

const VIEWS = [
  { value: '', label: 'wall.viewWall', icon: 'M4 5h6v6H4zM4 14h6v5H4zM13.5 6.5H20M13.5 9.5h4M13.5 15H20M13.5 18h4' },
  { value: 'calendar', label: 'wall.viewCalendar', icon: 'M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4' },
]

const WHEN_OPTIONS = [
  { value: '', label: 'wall.whenAny' },
  { value: 'today', label: 'wall.whenToday' },
  { value: 'week', label: 'wall.whenWeek' },
  { value: 'month', label: 'wall.whenMonth' },
]

function NextTicket({ event }) {
  const { languageCode, t } = useI18n()
  const isNow = getEventLifecycle(event) === 'inProgress'

  return (
    <Link to={`/events/${event.id}`} state={{ event }} className="next-ticket">
      <EventArt event={event} eager />
      <span className="next-ticket__body">
        <strong>{event.title}</strong>
        <span>
          {formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { day: 'numeric', month: 'long' })}, {getTimeText(event)}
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
  const isPhone = useIsPhone()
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
  const openEventsCount = events.filter((event) => getEventLifecycle(event) !== 'finished').length
  const showFilters = Boolean(when || topic) || openEventsCount >= MIN_EVENTS_FOR_FILTERS

  function clearFilters() {
    onClearSearch()
    setSearchParams({}, { replace: true })
  }

  const cardProps = { currentUser, onJoin: onParticipateEvent, onToggleLike: onToggleEventLike }

  // On phones the two views are icons at the end of the filters.
  const hasIcons = isPhone && showFilters
  const viewSwitch = (
    <div className="segmented" role="group" aria-label={t('wall.viewLabel')}>
      {VIEWS.map(({ value, label, icon }) => (
        <button
          key={label}
          type="button"
          aria-pressed={isCalendar === Boolean(value)}
          aria-label={hasIcons ? t(label) : undefined}
          onClick={() => setParam('view', value)}
        >
          {hasIcons ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={icon} />
            </svg>
          ) : (
            t(label)
          )}
        </button>
      ))}
    </div>
  )

  return (
    <div className="wall-page">
      <PageSEO title={t('wall.title')} description={t('wall.seoDescription')} path="/students" />

      {currentUser?.id ? <HelloBand currentUser={currentUser} /> : null}

      {isPhone ? (
        <h1 className="in-top-line">{t('wall.title')}</h1>
      ) : (
        <div className="wall-page__head">
          <h1>{t('wall.title')}</h1>
          {viewSwitch}
        </div>
      )}

      {nextTicket ? <NextTicket event={nextTicket} /> : null}

      <div className="wall-tools">
        {showFilters ? (
          <div className="wall-filters">
            {!isCalendar
              ? whenOptions.map((option) => (
                  <button key={option.value} type="button" aria-pressed={when === option.value} onClick={() => setParam('when', option.value)}>
                    {t(option.label)}
                  </button>
                ))
              : null}
            {topics.length > 1 || topic ? (
              <select
                aria-label={t('wall.topicLabel')}
                data-active={Boolean(topic)}
                value={topic}
                onChange={(event) => setParam('topic', event.target.value)}
              >
                <option value="">{t('wall.topicAll')}</option>
                {topics.map((value) => (
                  <option key={value} value={value}>
                    {getCategoryName(value, t)}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        ) : null}
        {isPhone ? viewSwitch : null}
      </div>

      {searchValue.trim() ? (
        <p className="wall-page__search">
          {t('wall.searchingFor', { query: searchValue.trim() })}
          <button type="button" onClick={onClearSearch}>
            {t('wall.clearSearch')}
          </button>
        </p>
      ) : null}

      <div>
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
                  isLead={index === 0}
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

      {/* Professors, tutors and administrators have an introduction of their own. */}
      {currentUser?.id && currentUser.role !== 'admin' && !hasCabinet(currentUser) && !eventsLoading ? (
        <Intro name="student" user={currentUser} steps={INTRO_STEPS} />
      ) : null}
    </div>
  )
}

export default StudentsPage
