import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { useIsPhone } from '../hooks/useIsPhone'
import { useNow } from '../hooks/useNow'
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
const NONE = []

const viewPath = (kind, name) => `/timetable?${new URLSearchParams({ [kind]: name })}`

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.2 12 21 12 21zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z" />
    </svg>
  )
}

export function RoomLink({ room }) {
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

/** `minutesLeft` is for the list of one day: it says there what the line above the table says. */
function Lesson({ lesson, tint, selection, isNow, isPast = false, minutesLeft, onOpen }) {
  const { t } = useI18n()
  const isOff = isLessonOff(lesson)
  const look = isOff ? 'tt-item--off' : isNow ? 'tt-item--now' : isPast ? `tt-item--past tt-tint-${tint}` : `tt-tint-${tint}`
  const part = selection.kind === 'group' ? lesson.groups.find((group) => group.name === selection.name)?.part : ''
  return (
    <div className={`tt-item ${look}`}>
      <span className="sr-only">{getLessonTime(lesson)}</span>
      {isNow && !isOff && minutesLeft ? (
        <span className="tt-item__left">
          {t('timetable.now')}, {t('timetable.minutesLeft', { count: minutesLeft })}
        </span>
      ) : null}
      <LessonChange lesson={lesson} />
      <strong>{lesson.subject}</strong>
      <span className="tt-item__where">
        {selection.kind === 'room' ? null : lesson.rooms.map((room) => <RoomLink key={room} room={room} />)}
        {part ? <em>{part}</em> : null}
      </span>
      <LessonPeople lesson={lesson} kind={selection.kind} />
      {onOpen ? (
        <button type="button" className="tt-item__open" onClick={() => onOpen(lesson)} aria-label={`${t('cabinet.change.open')}: ${lesson.subject}, ${getLessonTime(lesson)}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />
          </svg>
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

const renderItem = (item, selection, nowMinutes, onOpen, inList = false) =>
  item.event ? (
    <JoinedEvent event={item.event} />
  ) : (
    <Lesson
      lesson={item.lesson}
      tint={item.tint}
      selection={selection}
      isNow={nowMinutes >= item.from && nowMinutes < item.till}
      isPast={inList && nowMinutes >= item.till}
      minutesLeft={inList ? item.till - nowMinutes : undefined}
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

/** A finger that goes sideways. The edges of the screen belong to the phone itself. */
function useSwipe(onSwipe) {
  const start = useRef(null)
  return {
    onTouchStart(event) {
      const [touch] = event.touches
      const isInside = touch.clientX > 24 && touch.clientX < window.innerWidth - 24
      start.current = event.touches.length === 1 && isInside ? { x: touch.clientX, y: touch.clientY } : null
    },
    onTouchEnd(event) {
      if (!start.current) return
      const [touch] = event.changedTouches
      const x = touch.clientX - start.current.x
      const y = touch.clientY - start.current.y
      if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) onSwipe(x < 0 ? 1 : -1)
    },
  }
}

/** One day as a list, for phones. The arrows of the week stand on both sides of its days. */
function DayList({ days, dayKey, onPickDay, onSwipe, back, forward, selection, todayKey, nowMinutes, onOpenLesson }) {
  const { languageCode, t } = useI18n()
  const weekdays = getWeekdayNames(languageCode)
  const index = Math.max(0, days.findIndex((item) => item.key === dayKey))
  const day = days[index]
  const swipe = useSwipe((step) => onSwipe(step, days[index + step]))

  return (
    <div className="tt-list" {...swipe}>
      <div className="tt-days" role="group" aria-label={t('timetable.days')}>
        {back}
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
        {forward}
      </div>
      {day.items.length ? (
        <ol key={day.key} className="tt-day">
          {day.items.map((item) => (
            <li key={item.id}>
              <span className="tt-day__time">
                <b>{item.start}</b>
                {item.end}
              </span>
              {renderItem(item, selection, day.key === todayKey ? nowMinutes : -1, day.key >= todayKey ? onOpenLesson : undefined, true)}
            </li>
          ))}
        </ol>
      ) : (
        <p className="tt-empty">{t('timetable.noLessonsDay')}</p>
      )}
    </div>
  )
}

function WeekArrow({ isBack = false, ...button }) {
  const { t } = useI18n()
  return (
    <button type="button" className="tt-arrow" aria-label={t(isBack ? 'timetable.previousWeek' : 'timetable.nextWeek')} {...button}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={isBack ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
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

/**
 * Lessons of a group, professor or room, week by week: a table on wide screens
 * and one day at a time on phones. `changes` are posts about changed lessons;
 * `onOpenLesson` makes every lesson that is not over yet open on a click.
 */
function WeekView({ timetables, selection, events = NONE, changes = NONE, overText, onPickPart, onOpenLesson }) {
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
  const back = <WeekArrow isBack onClick={() => setOpenDay(addDays(monday, -7))} disabled={!canGoBack} />
  const forward = <WeekArrow onClick={() => setOpenDay(addDays(monday, 7))} disabled={!canGoOn} />

  /** After Friday comes the next Monday, and before Monday the last Friday. */
  function handleSwipe(step, nextDay) {
    if (nextDay) setOpenDay(nextDay.date)
    else if (step > 0 ? canGoOn : canGoBack) setOpenDay(addDays(monday, step > 0 ? 7 : WORK_DAYS - 8))
  }

  return (
    <>
      {isOver ? <p className="tt-notice">{overText ?? t('timetable.notPublished')}</p> : null}
      {/* A professor has the lesson that is on on the first page of the cabinet. */}
      {today && !onOpenLesson && !isPhone ? <NowLine items={today.items} nowMinutes={nowMinutes} /> : null}

      <div className="tt-bar">
        <div className="tt-bar__week">
          {isPhone ? null : back}
          <strong aria-live="polite">{formatDayRange(monday, addDays(monday, WORK_DAYS - 1), languageCode)}</strong>
          {isPhone ? null : forward}
          {isHome || isOver ? null : (
            <button type="button" className="tt-bar__today" onClick={() => setOpenDay(homeDay)}>
              {t('timetable.toToday')}
            </button>
          )}
          {isExamWeek ? <span className="tt-bar__exams">{t('timetable.exams')}</span> : null}
        </div>
        {onOpenLesson && days.some((day) => day.key >= todayKey && day.items.length) ? <p className="tt-hint">{t('cabinet.change.hint')}</p> : null}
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
          onSwipe={handleSwipe}
          back={back}
          forward={forward}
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
