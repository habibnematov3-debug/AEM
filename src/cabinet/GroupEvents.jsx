import { Link } from 'react-router-dom'

import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate, getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { compareByStart, getEventLifecycle, getTimeText, toDateKey } from '../utils/eventTime'
import { parseDateKey } from '../utils/timetable'

/** Who of the group signed up; folded, because a group can be large. */
function People({ people, summary }) {
  const { t } = useI18n()
  if (!people.length) return <p className="cab-people post__source">{t('cabinet.events.nobody')}</p>
  return (
    <details className="cab-people">
      <summary>{summary}</summary>
      <ul>
        {people.map(({ id, name, came }) => (
          <li key={id} className={came ? 'cab-people__came' : undefined}>
            {name}
          </li>
        ))}
      </ul>
    </details>
  )
}

function EventRow({ event, isPast = false, children, action }) {
  const { languageCode } = useI18n()
  const isPhone = useIsPhone()
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)
  // The day and the month are beside the title.
  const weekday = formatDisplayDate(parseDateKey(event.eventDate), languageCode, { weekday: isPhone ? 'short' : 'long' })
  const details = [event.startTime ? getTimeText(event) : '', event.location].filter(Boolean)
  return (
    <li className="post post--dated post--event">
      <span className={isPast ? 'post__date post__date--past' : 'post__date'} aria-hidden="true">
        <b>{day}</b>
        {month}
      </span>
      <div className="post__main">
        <h3>
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        {details.length ? <p className="post__source">{[weekday, ...details].join(', ')}</p> : null}
        {children}
      </div>
      {action ? <div className="post__actions">{action}</div> : null}
    </li>
  )
}

/** Coming events to invite the group to, and past ones with who came. */
function GroupEvents({ members, events, messages, onInvite }) {
  const { t } = useI18n()
  const coming = events.filter((event) => ['upcoming', 'inProgress'].includes(getEventLifecycle(event))).sort(compareByStart)
  const today = toDateKey(new Date())
  const past = [...new Map(members.flatMap((member) => member.events).map((event) => [event.id, event])).values()]
    .filter((event) => event.eventDate < today)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate))
  const invitedIds = new Set(messages.map((post) => post.event?.id))

  const getPeople = (event) =>
    members
      .map(({ id, name, events: joined }) => ({ id, name, joined: joined.find((item) => item.id === event.id) }))
      .filter((person) => person.joined)
      .map((person) => ({ ...person, came: person.joined.came }))

  return (
    <>
      <section className="posts-subject">
        <h2>{t('cabinet.events.coming')}</h2>
        {coming.length ? (
          <ul className="posts">
            {coming.map((event) => {
              const people = getPeople(event)
              return (
                <EventRow
                  key={event.id}
                  event={event}
                  action={
                    invitedIds.has(event.id) ? (
                      <span className="cab-ok">{t('cabinet.events.invited')}</span>
                    ) : (
                      <button type="button" onClick={() => onInvite(event)} disabled={!members.length}>
                        {t('cabinet.events.invite')}
                      </button>
                    )
                  }
                >
                  <People people={people} summary={t('cabinet.events.joined', { joined: people.length, all: members.length })} />
                </EventRow>
              )
            })}
          </ul>
        ) : (
          <p className="tt-empty">{t('cabinet.events.empty')}</p>
        )}
      </section>
      {past.length ? (
        <section className="posts-subject">
          <h2>{t('cabinet.events.past')}</h2>
          <ul className="posts">
            {past.map((event) => {
              const people = getPeople(event)
              const came = people.filter((person) => person.came).length
              return (
                <EventRow key={event.id} event={event} isPast>
                  <People people={people} summary={t('cabinet.events.came', { joined: people.length, came })} />
                </EventRow>
              )
            })}
          </ul>
        </section>
      ) : null}
    </>
  )
}

export default GroupEvents
