import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'

import { formatDayRange, formatDisplayDate, getWeekdayNames } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText, toDateKey } from '../utils/eventTime'
import {
  addDays,
  applyChanges,
  getCoverage,
  getFirstDay,
  getLessonsOn,
  getLessonTime,
  getMonday,
  getTimetableOn,
  getWeekday,
  getWhenText,
  isLessonOff,
  parseDateKey,
  toMinutes,
  WORK_DAYS,
} from '../utils/timetable'
import { getMapPath, getRoomBlock } from '../utils/venue'
import '../styles/events-wall.css'
import '../styles/timetable.css'

const FEWEST_PERIODS = 4
const TINTS = 10
// How far ahead the next day with lessons is looked for.
const NEXT_DAYS = 21
const NONE = []
const phone = window.matchMedia('(max-width: 900px)')

const viewPath = (kind, name) => `/timetable?${new URLSearchParams({ [kind]: name })}`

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
    <Link to={getMapPath(room)} className="tt-room" title={t('timetable.showIn3d')} aria-label={`${room}, ${t('timetable.showIn3d')}`}>
      <PinIcon />
      {room}
    </Link>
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

/** What a professor changed about this lesson. */
export function LessonChange({ lesson }) {
  const { languageCode, t } = useI18n()
  if (!lesson.change) return null
  const { type, to } = lesson.change.change
  const text = lesson.isMoved
    ? t('cabinet.change.moved')
    : type === 'moved'
      ? t('cabinet.change.movedTo', { when: getWhenText(to, languageCode) })
      : t(type === 'cancelled' ? 'cabinet.change.cancelled' : 'cabinet.change.newRoom')
  return <span className={isLessonOff(lesson) ? 'tt-change tt-change--off' : 'tt-change'}>{text}</span>
}

function Lesson({ lesson, tint, selection, isNow, onOpen }) {
  const { t } = useI18n()
  const isOff = isLessonOff(lesson)
  const part = selection.kind === 'group' ? lesson.groups.find((group) => group.name === selection.name)?.part : ''
  return (
    <div className={isOff ? 'tt-item tt-item--off' : isNow ? 'tt-item tt-item--now' : `tt-item tt-tint-${tint}`}>
      <span className="sr-only">{getLessonTime(lesson)}</span>
      <LessonChange lesson={lesson} />
      <strong>{lesson.subject}</strong>
      <span className="tt-item__where">
        {selection.kind === 'room' ? null : lesson.rooms.map((room) => <RoomLink key={room} room={room} />)}
        {part ? <em>{part}</em> : null}
      </span>
      <LessonPeople lesson={lesson} kind={selection.kind} />
      {onOpen ? (
        <button type="button" className="tt-item__open" onClick={() => onOpen(lesson)} aria-label={`${t('cabinet.change.open')}: ${lesson.subject}, ${getLessonTime(lesson)}`}>
          {t('cabinet.change.open')}
        </button>
      ) : null}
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

const renderItem = (item, selection, nowMinutes, onOpen) =>
  item.event ? (
    <JoinedEvent event={item.event} />
  ) : (
    <Lesson
      lesson={item.lesson}
      tint={item.tint}
      selection={selection}
      isNow={nowMinutes >= item.from && nowMinutes < item.till}
      onOpen={onOpen}
    />
  )

/** The first and the last period an item takes; one outside the periods goes to the nearest. */
function getPeriodSpan(item, periods) {
  const next = periods.findIndex((period) => toMinutes(period.end) > item.from)
  const first = next < 0 ? periods.length - 1 : next
  const last = periods.filter((period) => toMinutes(period.start) < item.till).length - 1
  return { first, last: Math.max(first, last) }
}

/** The whole week for wide screens: days go down, periods go across, as in EduPage. */
function WeekGrid({ days, periods, selection, todayKey, nowMinutes, onOpenLesson }) {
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
                  {renderItem(item, selection, day.isToday ? nowMinutes : -1, day.key >= todayKey ? onOpenLesson : undefined)}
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
function DayList({ days, dayKey, onPickDay, selection, todayKey, nowMinutes, onOpenLesson }) {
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
              {renderItem(item, selection, day.key === todayKey ? nowMinutes : -1, day.key >= todayKey ? onOpenLesson : undefined)}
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
  const item = items.find(({ lesson, till }) => lesson && !isLessonOff(lesson) && till > nowMinutes)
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

function getDayItems(timetables, date, selection, events, changes) {
  const key = toDateKey(date)
  const items = [
    ...applyChanges(getLessonsOn(timetables, key, selection), changes, key).map((lesson, index) => ({
      id: `lesson-${index}`,
      lesson: { ...lesson, date: key },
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

/** Monday to Sunday of the week that starts on `monday`. */
function getWeek(timetables, monday, selection, events, changes) {
  return addTints([0, 1, 2, 3, 4, 5, 6].map((index) => getDayItems(timetables, addDays(monday, index), selection, events, changes)))
}

const isStillOn = (item) => item.lesson && !isLessonOff(item.lesson)

/**
 * The person's lessons today, set apart from the week. When there are none, or
 * they are over, the nearest day with lessons.
 */
function TodayLessons({ timetables, selection, changes, now, onOpenLesson }) {
  const { languageCode, t } = useI18n()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  // The colours are those of the week below.
  const getDay = (date) => getWeek(timetables, getMonday(date), selection, NONE, changes)[getWeekday(date)]
  const today = getDay(now)
  const isToday = today.items.some((item) => isStillOn(item) && item.till > nowMinutes)
  let day = isToday ? today : null
  for (let ahead = 1; !day && ahead <= NEXT_DAYS; ahead += 1) {
    const other = getDay(addDays(now, ahead))
    if (other.items.some(isStillOn)) day = other
  }
  if (!day) return null

  const next = isToday ? day.items.find((item) => isStillOn(item) && item.till > nowMinutes) : null
  const date = formatDisplayDate(day.date, languageCode, { weekday: 'long', day: 'numeric', month: 'long' })
  const getState = (item) => {
    if (item !== next) return ''
    return item.from <= nowMinutes ? `${t('timetable.now')}, ${t('timetable.minutesLeft', { count: item.till - nowMinutes })}` : t('timetable.next')
  }
  return (
    <section className="tt-today">
      <header>
        <h2>{t(isToday ? 'cabinet.today.title' : 'cabinet.today.next', { date })}</h2>
        {isToday ? null : <span className="tt-quiet">{t(today.items.some(isStillOn) ? 'cabinet.today.over' : 'cabinet.today.none')}</span>}
      </header>
      <ol>
        {day.items.map((item) => (
          <li key={item.id} className={item === next ? 'is-next' : isToday && item.till <= nowMinutes ? 'is-past' : undefined}>
            <span className="tt-today__time">
              <b>{item.start}</b> {item.end}
              {getState(item) ? <em>{getState(item)}</em> : null}
            </span>
            {renderItem(item, selection, isToday ? nowMinutes : -1, onOpenLesson)}
          </li>
        ))}
      </ol>
    </section>
  )
}

/**
 * Lessons of a group, professor or room, week by week: a table on wide screens
 * and one day at a time on phones. `changes` are posts about changed lessons;
 * `onOpenLesson` adds a button to every lesson that is not over yet; `hasToday`
 * puts today's lessons first.
 */
function WeekView({ timetables, selection, events = NONE, changes = NONE, onPickPart, onOpenLesson, hasToday = false }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const now = useNow()
  const [openDay, setOpenDay] = useState(() => getFirstDay(timetables, now))

  const todayKey = toDateKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const { from, to } = getCoverage(timetables)
  const isOver = Boolean(to) && todayKey > to

  const monday = getMonday(openDay)
  const mondayKey = toDateKey(monday)
  // Saturday and Sunday appear only when there is something on them.
  const days = getWeek(timetables, monday, selection, events, changes).filter((day, index) => index < WORK_DAYS || day.items.length)

  const timetable = days.map((day) => getTimetableOn(timetables, day.key)).find(Boolean) ?? timetables.at(-1)
  const isExamWeek = days.some((day) => day.items.some((item) => item.lesson?.isExam))
  const today = days.find((day) => day.key === todayKey)
  const choices = onPickPart ? (timetable.groups.find((group) => group.name === selection.name)?.parts ?? NONE) : NONE

  const canGoBack = mondayKey > from
  const canGoOn = !to || toDateKey(addDays(monday, 7)) <= to
  const homeDay = getFirstDay(timetables, now)
  const isHome = toDateKey(getMonday(homeDay)) === mondayKey

  return (
    <>
      {isOver ? <p className="tt-notice">{t('timetable.notPublished')}</p> : null}
      {/* On a phone the day below already is today, as long as it has lessons to come. */}
      {hasToday && !(isPhone && today?.items.some((item) => isStillOn(item) && item.till > nowMinutes)) ? (
        <TodayLessons timetables={timetables} selection={selection} changes={changes} now={now} onOpenLesson={onOpenLesson} />
      ) : today ? (
        <NowLine items={today.items} nowMinutes={nowMinutes} />
      ) : null}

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
                  <button key={part} type="button" aria-pressed={selection.parts.includes(part)} onClick={() => onPickPart(choice, part)}>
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
          onOpenLesson={onOpenLesson}
        />
      ) : days.some((day) => day.items.length) ? (
        <WeekGrid
          days={days}
          periods={timetable.periods}
          selection={selection}
          todayKey={todayKey}
          nowMinutes={nowMinutes}
          onOpenLesson={onOpenLesson}
        />
      ) : (
        <p className="tt-empty">{t('timetable.noLessonsWeek')}</p>
      )}
      <p className="sr-only">{formatDisplayDate(openDay, languageCode, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </>
  )
}

export default WeekView
