import { useMemo, useState } from 'react'

import Intro from '../components/Intro'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate, getWeekdayNames } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { compareByStart, shortTime, toDateKey } from '../utils/eventTime'
import { useAdmin } from './AdminContext'
import { getChecks, getStatus } from './adminEvents'
import { EventLine, Icon, PageHead, SlimButton } from './parts'

const DAYS = 14
const inMenu = (path) => `nav a[href="${path}"]`
const INTRO_STEPS = [
  { key: 'queue' },
  { key: 'add' },
  { key: 'events', target: inMenu('/events') },
  // Only super administrators have these two.
  { key: 'users', target: inMenu('/users') },
  { key: 'announcements', target: inMenu('/announcements') },
  // On phones some pages are behind the last item of the menu.
  { key: 'more' },
]

function nextDays() {
  const today = new Date()
  return Array.from(
    { length: DAYS },
    (_, index) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + index),
  )
}

/** Two weeks from today, seven days in a row. An empty day adds an event. */
function TwoWeeks({ events }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const { addEvent, openEvent } = useAdmin()
  const weekdays = getWeekdayNames(languageCode)
  const days = nextDays().map((day) => {
    const key = toDateKey(day)
    return { day, key, dayEvents: events.filter((event) => event.eventDate === key && getStatus(event) !== 'rejected').sort(compareByStart) }
  })

  if (isPhone && !days.some(({ dayEvents }) => dayEvents.length)) return <p className="adm-quiet">{t('admin.today.quiet')}</p>
  return (
    <ol className="adm-board">
      {days.map(({ day, key, dayEvents }, index) => {
        // A list of empty days says nothing on a small screen.
        if (isPhone && !dayEvents.length) return null
        const isWeekend = day.getDay() === 0 || day.getDay() === 6
        const dateText = formatDisplayDate(day, languageCode, { day: 'numeric', month: 'long' })
        const className = [
          'adm-day',
          index === 0 ? 'adm-day--today' : '',
          isWeekend ? 'adm-day--weekend' : '',
          dayEvents.length ? '' : 'adm-day--empty',
        ].join(' ')
        return (
          <li key={key} className={className}>
            <div className="adm-day__head">
              <span>{index === 0 ? t('admin.today.today') : weekdays[(day.getDay() + 6) % 7]}</span>
              <strong>{day.getDate()}</strong>
              <button
                type="button"
                className="adm-day__add"
                onClick={() => addEvent(key)}
                aria-label={t('admin.today.addOn', { date: dateText })}
                title={t('admin.today.addOn', { date: dateText })}
              >
                <Icon name="plus" />
              </button>
            </div>
            {dayEvents.map((event) => (
              <button
                key={event.id}
                type="button"
                className={`adm-slot adm-slot--${getStatus(event)}`}
                onClick={() => openEvent(event.id)}
                title={`${event.title}, ${t(`admin.status.${getStatus(event)}`)}`}
              >
                <span>{shortTime(event.startTime)}</span>
                {event.title}
              </button>
            ))}
          </li>
        )
      })}
    </ol>
  )
}

function JoinsChart({ timeline }) {
  const { languageCode, t } = useI18n()
  const [active, setActive] = useState(null)
  const days = timeline.slice(-DAYS)
  const total = days.reduce((sum, day) => sum + day.joins, 0)
  const max = Math.max(1, ...days.map((day) => day.joins))
  const label = (day) => formatDisplayDate(`${day.date}T00:00:00`, languageCode, { day: 'numeric', month: 'short' })

  if (!total) return <p className="adm-quiet">{t('admin.today.joinsEmpty')}</p>

  return (
    <div className="adm-chart">
      <p className="adm-chart__value">
        {active === null
          ? t('admin.today.joinsTotal', { count: total })
          : t('admin.today.joinsDay', { date: label(days[active]), count: days[active].joins })}
      </p>
      <div className="adm-chart__plot" aria-hidden="true" onMouseLeave={() => setActive(null)}>
        {days.map((day, index) => (
          <div
            key={day.date}
            className={index === active ? 'adm-chart__day adm-chart__day--active' : 'adm-chart__day'}
            onMouseEnter={() => setActive(index)}
            onClick={() => setActive(index)}
          >
            <i style={{ height: day.joins ? `${Math.max(4, (day.joins / max) * 100)}%` : 0 }} />
          </div>
        ))}
      </div>
      <div className="adm-chart__axis" aria-hidden="true">
        <span>{label(days[0])}</span>
        <span>{label(days[days.length - 1])}</span>
      </div>
      <div className="sr-only">
        <table>
          <caption>{t('admin.today.joinsTitle')}</caption>
          <thead>
            <tr>
              <th>{t('admin.today.day')}</th>
              <th>{t('admin.today.count')}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <td>{label(day)}</td>
                <td>{day.joins}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Numbers({ stats }) {
  const { t } = useI18n()
  const past = stats.attended + stats.noShows
  const items = [
    ['statUsers', stats.users],
    ['statUpcoming', stats.upcoming + stats.inProgress],
    ['statJoined', stats.joined],
    // Nobody was ever checked in: 0% would say more than we know.
    ...(stats.attended ? [['statTurnout', `${Math.round((stats.attended / past) * 100)}%`]] : []),
  ]
  return (
    <ul className="adm-numbers">
      {items.map(([key, value]) => (
        <li key={key}>
          <strong>{value}</strong> {t(`admin.today.${key}`)}
        </li>
      ))}
    </ul>
  )
}

function TodayPage() {
  const { languageCode, t } = useI18n()
  const { addEvent, approve, currentUser, dashboard, editEvent, events, openEvent, timetables } = useAdmin()
  const [busyId, setBusyId] = useState('')

  const { queue, toFix } = useMemo(() => {
    const withChecks = (events ?? []).map((event) => ({ event, checks: getChecks(event, events, timetables) }))
    withChecks.sort((a, b) => compareByStart(a.event, b.event))
    return {
      queue: withChecks.filter(({ event }) => event.moderationStatus === 'pending'),
      toFix: withChecks.filter(({ event, checks }) => event.moderationStatus === 'approved' && checks.length),
    }
  }, [events, timetables])

  async function handleApprove(event) {
    setBusyId(event.id)
    await approve(event)
    setBusyId('')
  }

  const today = formatDisplayDate(new Date(), languageCode, { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      <PageHead title={today.charAt(0).toUpperCase() + today.slice(1)}>
        <SlimButton isPrimary icon="plus" label={t('admin.addEvent')} data-tour="add" onClick={() => addEvent()} />
      </PageHead>

      {!events || !dashboard ? (
        <div className="adm-skeleton" aria-label={t('common.loadingPage')} />
      ) : (
        <>
          <Numbers stats={dashboard.stats} />

          <section className="adm-section" data-tour="queue">
            <h2>
              {t('admin.today.queue')}
              {queue.length ? <span className="adm-count">{queue.length}</span> : null}
            </h2>
            {queue.length ? (
              <ul className="adm-lines">
                {queue.map(({ event, checks }) => (
                  <EventLine key={event.id} event={event} checks={checks} onOpen={() => openEvent(event.id)}>
                    <button
                      type="button"
                      className="adm-button adm-button--primary"
                      disabled={busyId === event.id}
                      onClick={() => handleApprove(event)}
                    >
                      {t('admin.event.approve')}
                    </button>
                    <button type="button" className="adm-button" onClick={() => openEvent(event.id, 'reject')}>
                      {t('admin.event.reject')}
                    </button>
                  </EventLine>
                ))}
              </ul>
            ) : (
              <p className="adm-quiet">{t('admin.today.queueEmpty')}</p>
            )}
          </section>

          {toFix.length ? (
            <section className="adm-section">
              <h2>{t('admin.today.fix')}</h2>
              <ul className="adm-lines">
                {toFix.map(({ event, checks }) => (
                  <EventLine key={event.id} event={event} checks={checks} onOpen={() => openEvent(event.id)}>
                    <button type="button" className="adm-button" onClick={() => editEvent(event)}>
                      {t('admin.event.fix')}
                    </button>
                  </EventLine>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="adm-section">
            <h2>{t('admin.today.nextTwoWeeks')}</h2>
            <TwoWeeks events={events} />
          </section>

          <div className="adm-pair">
            <section className="adm-section">
              <h2>{t('admin.today.joinsTitle')}</h2>
              <JoinsChart timeline={dashboard.activityTimeline} />
            </section>
            {currentUser.isSuperAdmin ? (
              <section className="adm-section">
                <h2>{t('admin.today.newPeople')}</h2>
                {dashboard.recentUsers.length ? (
                  <ul className="adm-people">
                    {dashboard.recentUsers.map((user) => (
                      <li key={user.id}>
                        <span>
                          <strong>{user.name}</strong>
                          <span className="adm-quiet">{user.email}</span>
                        </span>
                        <span className="adm-quiet">
                          {formatDisplayDate(user.createdAt, languageCode, { day: 'numeric', month: 'short' })}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="adm-quiet">{t('admin.today.newPeopleEmpty')}</p>
                )}
              </section>
            ) : null}
          </div>
          <Intro name="admin" user={currentUser} steps={INTRO_STEPS} />
        </>
      )}
    </>
  )
}

export default TodayPage
