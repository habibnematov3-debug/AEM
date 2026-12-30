import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import PageSEO from '../components/PageSEO'
import { useMyGroup, useTimetables } from '../hooks/useTimetable'
import { formatDayRange, formatDisplayDate, getWeekdayNames } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText, toDateKey } from '../utils/eventTime'
import {
  addDays,
  getCoverage,
  getLessonsOn,
  getLessonTime,
  getMonday,
  getTimetableOn,
  getWeekday,
  parseDateKey,
  setMyGroup,
  toMinutes,
} from '../utils/timetable'
import { getRoomBlock } from '../utils/venue'
import '../styles/events-wall.css'
import '../styles/timetable.css'

const KINDS = ['group', 'teacher', 'room']
const LIST_TITLES = { group: 'timetable.groups', teacher: 'timetable.teachers', room: 'timetable.rooms' }
const WORK_DAYS = 5
const FEWEST_PERIODS = 4
const TINTS = 10
const phone = window.matchMedia('(max-width: 900px)')

const viewPath = (kind, name) => `/timetable?${new URLSearchParams({ [kind]: name })}`
const mapPath = (room) => `/campus?${new URLSearchParams({ room })}`

function useIsPhone() {
  return useSyncExternalStore(
    (onChange) => {
      phone.addEventListener('change', onChange)
      return () => phone.removeEventListener('change', onChange)
    },
    () => phone.matches,
  )
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.2 12 21 12 21zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z" />
    </svg>
  )
}

function RoomLink({ room }) {
  const { t } = useI18n()
  if (!getRoomBlock(room)) return <span className="tt-room">{room}</span>
  return (
    <Link to={mapPath(room)} className="tt-room" title={t('timetable.showIn3d')} aria-label={`${room}, ${t('timetable.showIn3d')}`}>
      <PinIcon />
      {room}
    </Link>
  )
}

/** Every group, teacher and room, narrowed down by typing. */
function Finder({ timetable, title, onPick, onBack }) {
  const { t } = useI18n()
  const [kind, setKind] = useState('group')
  const [query, setQuery] = useState('')
  const text = query.trim().toLowerCase().replace(/\s+/g, ' ')

  const lists = useMemo(() => {
    const rows = (names, getKey) => [...new Set(names.map(getKey))].map((key) => names.filter((name) => getKey(name) === key))
    const matching = (names) => names.filter((name) => name.toLowerCase().includes(text) || name.toLowerCase().replaceAll('-', '').includes(text))
    return {
      group: rows(matching(timetable.groups.map((group) => group.name)), (name) => name[0]),
      teacher: [matching(timetable.teachers)].filter((row) => row.length),
      room: rows(matching(timetable.rooms.map((room) => room.name)), (name) => getRoomBlock(name)),
    }
  }, [text, timetable])
  const shownKinds = text ? KINDS.filter((item) => lists[item].length) : [kind]

  return (
    <section className="tt-finder">
      <div className="tt-finder__head">
        <h1>{title}</h1>
        {onBack ? (
          <button type="button" className="button button--outline button--small" onClick={onBack}>
            {t('timetable.back')}
          </button>
        ) : null}
      </div>
      <div className="tt-finder__tools">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('timetable.search')}
          aria-label={t('timetable.search')}
        />
        {text ? null : (
          <div className="segmented">
            {KINDS.map((item) => (
              <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>
                {t(LIST_TITLES[item])}
              </button>
            ))}
          </div>
        )}
      </div>
      {shownKinds.length ? null : <p className="tt-quiet">{t('timetable.nothingFound')}</p>}
      {shownKinds.map((item) => (
        <div key={item} className={`tt-names tt-names--${item}`}>
          {text ? <h2>{t(LIST_TITLES[item])}</h2> : null}
          {lists[item].map((row) => (
            <ul key={row[0]}>
              {row.map((name) => (
                <li key={name}>
                  <button type="button" onClick={() => onPick(item, name)}>
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          ))}
        </div>
      ))}
    </section>
  )
}

/** Who teaches it or who comes to it: whatever the current view does not say. */
function LessonPeople({ lesson, kind }) {
  const groups = lesson.groups.map((group) => ['group', group.name, group.part ? `${group.name} (${group.part})` : group.name])
  const teachers = lesson.teachers.map((name) => ['teacher', name, name])
  const people = kind === 'group' ? teachers : kind === 'teacher' ? groups : [...teachers, ...groups]
  if (!people.length) return null
  return (
    <span className="tt-people" title={people.map(([, , label]) => label).join(', ')}>
      {people.map(([type, name, label], index) => (
        <span key={`${type}-${name}`}>
          {index ? ', ' : ''}
          <Link to={viewPath(type, name)}>{label}</Link>
        </span>
      ))}
    </span>
  )
}

function Lesson({ lesson, tint, selection, isNow }) {
  const part = selection.kind === 'group' ? lesson.groups.find((group) => group.name === selection.name)?.part : ''
  return (
    <div className={isNow ? 'tt-item tt-item--now' : `tt-item tt-tint-${tint}`}>
      <span className="sr-only">{getLessonTime(lesson)}</span>
      <strong>{lesson.subject}</strong>
      <span className="tt-item__where">
        {selection.kind === 'room' ? null : lesson.rooms.map((room) => <RoomLink key={room} room={room} />)}
        {part ? <em>{part}</em> : null}
      </span>
      <LessonPeople lesson={lesson} kind={selection.kind} />
    </div>
  )
}

function JoinedEvent({ event }) {
  return (
    <Link to={`/events/${event.id}`} state={{ event }} className="tt-item tt-item--event">
      <strong>{event.title}</strong>
      <span className="tt-people">
        {getTimeText(event)}, {event.location}
      </span>
    </Link>
  )
}

const renderItem = (item, selection, nowMinutes) =>
  item.event ? (
    <JoinedEvent event={item.event} />
  ) : (
    <Lesson lesson={item.lesson} tint={item.tint} selection={selection} isNow={nowMinutes >= item.from && nowMinutes < item.till} />
  )

/** The first and the last period an item takes; one outside the periods goes to the nearest. */
function getPeriodSpan(item, periods) {
  const next = periods.findIndex((period) => toMinutes(period.end) > item.from)
  const first = next < 0 ? periods.length - 1 : next
  const last = periods.filter((period) => toMinutes(period.start) < item.till).length - 1
  return { first, last: Math.max(first, last) }
}

/** The whole week for wide screens: days go down, periods go across, as in EduPage. */
function WeekGrid({ days, periods, selection, todayKey, nowMinutes }) {
  const { languageCode, t } = useI18n()
  const weekdays = getWeekdayNames(languageCode)
  const rows = days.map((day) => ({
    ...day,
    isToday: day.key === todayKey,
    items: day.items.map((item) => ({ ...item, ...getPeriodSpan(item, periods) })),
  }))
  // A long event must not add empty columns, so only its start counts.
  const used = rows.flatMap((day) => day.items.map((item) => (item.event ? item.first : item.last) + 1))
  const shownPeriods = periods.slice(0, Math.max(FEWEST_PERIODS, ...used))
  const hasToday = rows.some((day) => day.isToday)
  const isOn = (period) => hasToday && nowMinutes >= toMinutes(period.start) && nowMinutes < toMinutes(period.end)

  return (
    <div className="tt-week" style={{ '--periods': shownPeriods.length }}>
      <div className="tt-week__periods" aria-hidden="true">
        {shownPeriods.map((period) => (
          <span key={period.n} className={isOn(period) ? 'tt-week__period tt-week__period--now' : 'tt-week__period'}>
            <b>{period.start}</b> {period.end}
          </span>
        ))}
      </div>
      {rows.map((day) => (
        <section key={day.key} className={day.isToday ? 'tt-week__row tt-week__row--today' : 'tt-week__row'}>
          <h2>
            {weekdays[getWeekday(day.date)]} <b>{day.date.getDate()}</b>
          </h2>
          {day.items.length ? (
            <div className="tt-week__lessons">
              {day.items.map((item) => (
                <div key={item.id} style={{ gridColumn: `${item.first + 1} / ${Math.min(item.last + 1, shownPeriods.length) + 1}` }}>
                  {renderItem(item, selection, day.isToday ? nowMinutes : -1)}
                </div>
              ))}
            </div>
          ) : (
            <p>{t('timetable.noLessonsDay')}</p>
          )}
        </section>
      ))}
    </div>
  )
}

/** One day as a list, for phones. */
function DayList({ days, dayKey, onPickDay, selection, todayKey, nowMinutes }) {
  const { languageCode, t } = useI18n()
  const weekdays = getWeekdayNames(languageCode)
  const day = days.find((item) => item.key === dayKey) ?? days[0]

  return (
    <>
      <div className="tt-days" role="group" aria-label={t('timetable.days')}>
        {days.map((item) => (
          <button
            key={item.key}
            type="button"
            className={item.key === todayKey ? 'tt-days__today' : undefined}
            aria-pressed={item === day}
            onClick={() => onPickDay(item.key)}
          >
            {weekdays[getWeekday(item.date)]}
            <b>{item.date.getDate()}</b>
          </button>
        ))}
      </div>
      {day.items.length ? (
        <ol key={day.key} className="tt-day">
          {day.items.map((item) => (
            <li key={item.id}>
              <span className="tt-day__time">
                <b>{item.start}</b>
                {item.end}
              </span>
              {renderItem(item, selection, day.key === todayKey ? nowMinutes : -1)}
            </li>
          ))}
        </ol>
      ) : (
        <p className="tt-empty">{t('timetable.noLessonsDay')}</p>
      )}
    </>
  )
}

/** The lesson that is on, or the next one today. */
function NowLine({ items, nowMinutes }) {
  const { t } = useI18n()
  const item = items.find(({ lesson, till }) => lesson && till > nowMinutes)
  if (!item) return null
  const isNow = item.from <= nowMinutes
  return (
    <p className={isNow ? 'tt-now tt-now--on' : 'tt-now'}>
      <span>{t(isNow ? 'timetable.now' : 'timetable.next')}</span>
      <strong>{item.lesson.subject}</strong>
      {item.lesson.rooms.map((room) => (
        <RoomLink key={room} room={room} />
      ))}
      <span>{isNow ? t('timetable.minutesLeft', { count: item.till - nowMinutes }) : t('timetable.startsAt', { time: item.start })}</span>
    </p>
  )
}

function getDayItems(timetables, date, selection, events) {
  const key = toDateKey(date)
  const items = [
    ...getLessonsOn(timetables, key, selection).map((lesson, index) => ({
      id: `lesson-${index}`,
      lesson,
      start: lesson.start,
      end: lesson.end,
    })),
    ...events
      .filter((event) => event.eventDate === key && event.startTime)
      .map((event) => ({
        id: `event-${event.id}`,
        event,
        start: event.startTime.slice(0, 5),
        end: (event.endTime || '').slice(0, 5),
      })),
  ].map((item) => {
    const from = toMinutes(item.start)
    return { ...item, from, till: item.end ? Math.max(toMinutes(item.end), from + 1) : from + 60 }
  })
  return { key, date, items: items.sort((a, b) => a.from - b.from || a.till - b.till) }
}

/** Gives every subject of the week its own colour, the same one on all days. */
function addTints(days) {
  const subjects = [...new Set(days.flatMap((day) => day.items.map((item) => item.lesson?.subject)).filter(Boolean))].sort()
  return days.map((day) => ({
    ...day,
    items: day.items.map((item) => ({ ...item, tint: item.lesson ? subjects.indexOf(item.lesson.subject) % TINTS : 0 })),
  }))
}

/** Where to open: today, Monday when it is a weekend, or the last known week. */
function getFirstDay(timetables, now) {
  const { from, to } = getCoverage(timetables)
  const today = getWeekday(now) >= WORK_DAYS ? addDays(getMonday(now), 7) : now
  const key = toDateKey(today)
  if (key < from) return parseDateKey(from)
  return to && toDateKey(now) > to ? getMonday(parseDateKey(to)) : today
}

function Schedule({ timetables, selection, myGroup, events, onFind }) {
  const { languageCode, t } = useI18n()
  const [, setSearchParams] = useSearchParams()
  const isPhone = useIsPhone()
  const now = useNow()
  const [openDay, setOpenDay] = useState(() => getFirstDay(timetables, now))
  const [visitorParts, setVisitorParts] = useState([])

  const todayKey = toDateKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const { from, to } = getCoverage(timetables)
  const isOver = Boolean(to) && todayKey > to
  const isMine = selection.kind === 'group' && selection.name === myGroup?.name
  const parts = isMine ? myGroup.parts : visitorParts

  const monday = getMonday(openDay)
  const mondayKey = toDateKey(monday)
  const shownEvents = isMine ? events.filter((event) => event.isJoined) : []
  const days = addTints(
    [0, 1, 2, 3, 4, 5, 6]
      .map((index) => getDayItems(timetables, addDays(monday, index), { ...selection, parts }, shownEvents))
      // Saturday and Sunday appear only when there is something on them.
      .filter((day, index) => index < WORK_DAYS || day.items.length),
  )

  const weekTimetables = days.map((day) => getTimetableOn(timetables, day.key)).filter(Boolean)
  const newest = timetables.at(-1)
  const { periods } = weekTimetables[0] ?? newest
  const isExamWeek = days.some((day) => day.items.some((item) => item.lesson?.isExam))
  const today = days.find((day) => day.key === todayKey)
  const choices = selection.kind === 'group' ? ((weekTimetables[0] ?? newest).groups.find((group) => group.name === selection.name)?.parts ?? []) : []
  const seats = selection.kind === 'room' ? newest.rooms.find((room) => room.name === selection.name)?.seats : null

  const canGoBack = mondayKey > from
  const canGoOn = !to || toDateKey(addDays(monday, 7)) <= to
  const homeDay = getFirstDay(timetables, now)
  const isHome = toDateKey(getMonday(homeDay)) === mondayKey

  function togglePart(choice, part) {
    const others = parts.filter((item) => !choice.includes(item))
    const next = parts.includes(part) ? others : [...others, part]
    if (isMine) setMyGroup({ ...myGroup, parts: next })
    else setVisitorParts(next)
  }

  function makeMine() {
    setMyGroup({ name: selection.name, parts: visitorParts })
    setSearchParams({}, { replace: true })
  }

  return (
    <>
      <header className="tt-head">
        <h1>{selection.name}</h1>
        {seats ? <span className="tt-quiet">{t('timetable.seats', { count: seats })}</span> : null}
        <div className="tt-head__actions">
          {selection.kind === 'room' && getRoomBlock(selection.name) ? (
            <Link to={mapPath(selection.name)} className="button button--outline button--small">
              {t('timetable.showIn3d')}
            </Link>
          ) : null}
          {selection.kind === 'group' && !isMine ? (
            <button type="button" className="button button--primary button--small" onClick={makeMine}>
              {t('timetable.makeMine')}
            </button>
          ) : null}
          {myGroup && !isMine ? (
            <Link to="/timetable" className="button button--outline button--small">
              {t('timetable.toMine', { name: myGroup.name })}
            </Link>
          ) : null}
          <button type="button" className="button button--outline button--small" onClick={onFind}>
            {t('timetable.change')}
          </button>
        </div>
      </header>

      {isOver ? <p className="tt-notice">{t('timetable.notPublished')}</p> : null}
      {today ? <NowLine items={today.items} nowMinutes={nowMinutes} /> : null}

      <div className="tt-bar">
        <div className="tt-bar__week">
          <button type="button" onClick={() => setOpenDay(addDays(monday, -7))} disabled={!canGoBack} aria-label={t('timetable.previousWeek')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <strong aria-live="polite">{formatDayRange(monday, addDays(monday, WORK_DAYS - 1), languageCode)}</strong>
          <button type="button" onClick={() => setOpenDay(addDays(monday, 7))} disabled={!canGoOn} aria-label={t('timetable.nextWeek')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          {isHome || isOver ? null : (
            <button type="button" className="tt-bar__today" onClick={() => setOpenDay(homeDay)}>
              {t('timetable.toToday')}
            </button>
          )}
          {isExamWeek ? <span className="tt-bar__exams">{t('timetable.exams')}</span> : null}
        </div>
        {choices.length ? (
          <div className="tt-bar__parts" role="group" aria-label={t('timetable.myPart')}>
            <span aria-hidden="true">{t('timetable.myPart')}</span>
            {choices.map((choice) => (
              <div key={choice.join()} className="segmented">
                {choice.map((part) => (
                  <button key={part} type="button" aria-pressed={parts.includes(part)} onClick={() => togglePart(choice, part)}>
                    {part}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {isPhone ? (
        <DayList
          days={days}
          dayKey={toDateKey(openDay)}
          onPickDay={(key) => setOpenDay(parseDateKey(key))}
          selection={selection}
          todayKey={todayKey}
          nowMinutes={nowMinutes}
        />
      ) : days.some((day) => day.items.length) ? (
        <WeekGrid days={days} periods={periods} selection={selection} todayKey={todayKey} nowMinutes={nowMinutes} />
      ) : (
        <p className="tt-empty">{t('timetable.noLessonsWeek')}</p>
      )}
      <p className="sr-only">{formatDisplayDate(openDay, languageCode, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </>
  )
}

function TimetablePage({ events, isSignedIn }) {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const { timetables, hasFailed, retry } = useTimetables()
  const myGroup = useMyGroup()
  const [isFinding, setIsFinding] = useState(false)

  const linkedKind = KINDS.find((kind) => searchParams.get(kind))
  const linkedName = linkedKind ? searchParams.get(linkedKind) : ''
  const kind = linkedKind ?? 'group'
  const name = linkedName || myGroup?.name || ''
  const selection = useMemo(() => (name ? { kind, name } : null), [kind, name])

  function handlePick(pickedKind, pickedName) {
    setIsFinding(false)
    window.scrollTo(0, 0)
    // The first group a visitor opens is their own. People who are signed in have
    // already told us theirs, or that they have none.
    const isFirst = pickedKind === 'group' && !myGroup && !isSignedIn
    if (isFirst) setMyGroup({ name: pickedName, parts: [] })
    const isOwn = isFirst || (pickedKind === 'group' && myGroup?.name === pickedName)
    setSearchParams(isOwn ? {} : { [pickedKind]: pickedName })
  }

  return (
    <div className="tt-page">
      <PageSEO title={t('timetable.title')} description={t('timetable.description')} path="/timetable" />
      {hasFailed ? (
        <section className="wall-message">
          <h1>{t('timetable.loadFailed')}</h1>
          <button type="button" className="button button--primary" onClick={retry}>
            {t('common.retry')}
          </button>
        </section>
      ) : !timetables ? (
        <div className="tt-loading" role="status">
          <span className="sr-only">{t('common.loadingPage')}</span>
        </div>
      ) : !timetables.length ? (
        <section className="wall-message">
          <h1>{t('timetable.title')}</h1>
          <p>{t('timetable.noTimetable')}</p>
        </section>
      ) : isFinding || !selection ? (
        <Finder
          timetable={getTimetableOn(timetables, toDateKey(new Date())) ?? timetables.at(-1)}
          title={t(selection || isSignedIn ? 'timetable.findTitle' : 'timetable.pickTitle')}
          onPick={handlePick}
          onBack={selection ? () => setIsFinding(false) : null}
        />
      ) : (
        <Schedule
          key={`${kind}-${name}`}
          timetables={timetables}
          selection={selection}
          myGroup={myGroup}
          events={events}
          onFind={() => {
            window.scrollTo(0, 0)
            setIsFinding(true)
          }}
        />
      )}
    </div>
  )
}

export default TimetablePage
