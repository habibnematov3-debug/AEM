import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { getCategoryTone } from '../constants/eventCategories'
import { formatDisplayDate, formatMonthTitle, getWeekdayNames } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { compareByStart, getTimeText, shortTime, toDateKey } from '../utils/eventTime'

const MAX_PER_DAY = 3

function monthStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function shiftMonth(date, by) {
  return new Date(date.getFullYear(), date.getMonth() + by, 1)
}

function buildDays(month) {
  const lead = (month.getDay() + 6) % 7
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells = Math.ceil((lead + length) / 7) * 7
  return Array.from({ length: cells }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - lead + 1))
}

function EventCalendar({ events }) {
  const { languageCode, t } = useI18n()
  const todayKey = toDateKey(new Date())
  const sorted = useMemo(() => [...events].sort(compareByStart), [events])
  const nextEvent = sorted.find((event) => event.eventDate >= todayKey)
  // Open on the month of the next event, so the first view is never empty by accident.
  const [month, setMonth] = useState(() =>
    monthStart(nextEvent ? new Date(`${nextEvent.eventDate}T00:00:00`) : new Date()),
  )
  const [selectedKey, setSelectedKey] = useState(nextEvent?.eventDate ?? todayKey)

  const byDay = useMemo(() => {
    const map = new Map()
    sorted.forEach((event) => {
      map.set(event.eventDate, [...(map.get(event.eventDate) ?? []), event])
    })
    return map
  }, [sorted])

  const days = buildDays(month)
  const monthKey = toDateKey(month).slice(0, 7)
  const hasEventsThisMonth = sorted.some((event) => event.eventDate.startsWith(monthKey))
  const laterEvent = sorted.find((event) => event.eventDate.slice(0, 7) > monthKey)
  const selectedEvents = byDay.get(selectedKey) ?? []

  function openMonth(date, dayKey) {
    setMonth(monthStart(date))
    setSelectedKey(dayKey ?? sorted.find((event) => event.eventDate.startsWith(toDateKey(date).slice(0, 7)))?.eventDate ?? '')
  }

  return (
    <section className="calendar">
      <div className="calendar__bar">
        <h2 aria-live="polite">{formatMonthTitle(month, languageCode)}</h2>
        <button type="button" className="button button--outline button--small" onClick={() => openMonth(new Date(), todayKey)}>
          {t('calendar.today')}
        </button>
        <button type="button" className="calendar__arrow" onClick={() => openMonth(shiftMonth(month, -1))} aria-label={t('calendar.previous')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button type="button" className="calendar__arrow" onClick={() => openMonth(shiftMonth(month, 1))} aria-label={t('calendar.next')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>

      <div className="calendar__weekdays" aria-hidden="true">
        {getWeekdayNames(languageCode).map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>

      <div className="calendar__grid" key={monthKey}>
        {days.map((date) => {
          const key = toDateKey(date)
          const dayEvents = byDay.get(key) ?? []
          const className = [
            'calendar__day',
            date.getMonth() !== month.getMonth() && 'calendar__day--outside',
            key === todayKey && 'calendar__day--today',
            key === selectedKey && 'calendar__day--selected',
          ]
            .filter(Boolean)
            .join(' ')

          return (
            <div key={key} className={className}>
              <button
                type="button"
                className="calendar__number"
                onClick={() => setSelectedKey(key)}
                aria-pressed={key === selectedKey}
                aria-label={t('calendar.dayEvents', {
                  date: formatDisplayDate(date, languageCode, { day: 'numeric', month: 'long' }),
                  count: dayEvents.length,
                })}
              >
                {date.getDate()}
              </button>
              {dayEvents.slice(0, MAX_PER_DAY).map((event) => (
                <Link
                  key={event.id}
                  to={`/events/${event.id}`}
                  state={{ event }}
                  className={`calendar__event tone-${getCategoryTone(event.category)}`}
                >
                  <b>{shortTime(event.startTime)}</b> {event.title}
                </Link>
              ))}
              {dayEvents.length > MAX_PER_DAY ? (
                <span className="calendar__more">{t('calendar.more', { count: dayEvents.length - MAX_PER_DAY })}</span>
              ) : null}
            </div>
          )
        })}
      </div>

      {!hasEventsThisMonth ? (
        <div className="calendar__empty">
          <p>{t('calendar.noneInMonth')}</p>
          {laterEvent ? (
            <button
              type="button"
              className="button button--primary button--small"
              onClick={() => openMonth(new Date(`${laterEvent.eventDate}T00:00:00`), laterEvent.eventDate)}
            >
              {t('calendar.nextWithEvents', {
                month: formatMonthTitle(new Date(`${laterEvent.eventDate}T00:00:00`), languageCode),
              })}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* On phones the grid shows coloured marks and the chosen day is listed here. */}
      {selectedKey && hasEventsThisMonth ? (
        <div className="calendar__agenda">
          <h3>
            {formatDisplayDate(`${selectedKey}T00:00:00`, languageCode, { weekday: 'long', day: 'numeric', month: 'long' })}
          </h3>
          {selectedEvents.length ? (
            selectedEvents.map((event) => (
              <Link
                key={event.id}
                to={`/events/${event.id}`}
                state={{ event }}
                className={`calendar__agenda-item tone-${getCategoryTone(event.category)}`}
              >
                <strong>{event.title}</strong>
                <span>
                  {getTimeText(event)}, {event.location}
                </span>
              </Link>
            ))
          ) : (
            <p>{t('calendar.noneOnDay')}</p>
          )}
        </div>
      ) : null}
    </section>
  )
}

export default EventCalendar
