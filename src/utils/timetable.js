// The university timetable: which lessons are on a date, for whom and where.
import { fetchTimetables } from '../api/aemApi'
import { formatDisplayDate } from '../i18n/formatDate'
import { shortTime, toDateKey } from './eventTime'

const KEEP_MS = 30 * 60 * 1000
const GROUP_KEY = 'aem-my-group'
export const WORK_DAYS = 5
// Used for events that have no end time.
const DEFAULT_EVENT_MINUTES = 60

let request = null
let requestedAt = 0

/** All published timetables; asked once and shared by every page. */
export function loadTimetables() {
  if (!request || Date.now() - requestedAt > KEEP_MS) {
    requestedAt = Date.now()
    const current = fetchTimetables()
    request = current
    current.catch(() => {
      if (request === current) request = null
    })
  }
  return request
}

// The student's own group. Pages read it from this browser; for people who are
// signed in, App.jsx keeps it the same as the group in their account.
const listeners = new Set()

function readMyGroup() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(GROUP_KEY))
    return saved?.name ? { name: String(saved.name), parts: Array.isArray(saved.parts) ? saved.parts : [] } : null
  } catch {
    return null
  }
}

let myGroup = readMyGroup()

export const getMyGroup = () => myGroup

export function setMyGroup(group) {
  myGroup = group
  try {
    window.localStorage.setItem(GROUP_KEY, JSON.stringify(group))
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
  listeners.forEach((listener) => listener())
}

export function subscribeToMyGroup(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Every group with its halves, from all published timetables. */
export function getGroups(timetables) {
  const groups = new Map()
  for (const { name, parts } of timetables.flatMap((timetable) => timetable.groups)) {
    if (!groups.get(name)?.parts.length) groups.set(name, { name, parts })
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function getTeachers(timetables) {
  return [...new Set(timetables.flatMap((timetable) => timetable.teachers))].sort((a, b) => a.localeCompare(b))
}

export function toMinutes(time) {
  const [hours, minutes] = String(time).split(':').map(Number)
  return hours * 60 + minutes
}

export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function parseDateKey(key) {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export const getWeekday = (date) => (date.getDay() + 6) % 7
export const getMonday = (date) => addDays(date, -getWeekday(date))

/** The timetable in force on a date; the newest one when two overlap. */
export function getTimetableOn(timetables, dateKey) {
  return (
    [...timetables]
      .sort((a, b) => b.from.localeCompare(a.from))
      .find((timetable) => timetable.from <= dateKey && (!timetable.to || dateKey <= timetable.to)) ?? null
  )
}

/**
 * Lessons and exams apart. Days of a midterm stay in the lessons as days
 * without any, because the ordinary timetable goes on after them.
 */
export function splitExams(timetables) {
  const exams = timetables.filter((timetable) => timetable.is_exam)
  const regular = timetables.filter((timetable) => !timetable.is_exam)
  if (!exams.length || !regular.length) return { lessons: timetables, exams: [] }
  const { to } = getCoverage(regular)
  const breaks = exams.filter((exam) => !to || exam.from <= to).map((exam) => ({ ...exam, lessons: [] }))
  return { lessons: [...regular, ...breaks], exams }
}

/** Exams come first from a week before they start until they are over. */
export function areExamsNear(exams, now) {
  return exams.some((exam) => toDateKey(addDays(now, 7)) >= exam.from && (!exam.to || toDateKey(now) <= exam.to))
}

/** The first and the last date any timetable covers; `to` is '' when open. */
export function getCoverage(timetables) {
  if (!timetables.length) return null
  return {
    from: timetables.map((timetable) => timetable.from).sort()[0],
    to: timetables.some((timetable) => !timetable.to) ? '' : timetables.map((timetable) => timetable.to).sort().at(-1),
  }
}

/** Where to open: today, Monday when it is a weekend, or the last known week. */
export function getFirstDay(timetables, now) {
  const { from, to } = getCoverage(timetables)
  const today = getWeekday(now) >= WORK_DAYS ? addDays(getMonday(now), 7) : now
  const key = toDateKey(today)
  if (key < from) return parseDateKey(from)
  return to && toDateKey(now) > to ? getMonday(parseDateKey(to)) : today
}

function isMyPart(lesson, timetable, name, chosen) {
  const part = lesson.groups.find((group) => group.name === name)?.part
  if (!part || !chosen?.length) return true
  const choice = timetable.groups.find((group) => group.name === name)?.parts.find((parts) => parts.includes(part))
  return !choice?.some((other) => chosen.includes(other)) || chosen.includes(part)
}

function matches(lesson, timetable, { kind, name, parts }) {
  if (kind === 'teacher') return lesson.teachers.includes(name)
  if (kind === 'room') return lesson.rooms.includes(name)
  return lesson.groups.some((group) => group.name === name) && isMyPart(lesson, timetable, name, parts)
}

/** Lessons of a group, teacher or room (all of them without a filter) on a date. */
export function getLessonsOn(timetables, dateKey, filter) {
  const timetable = getTimetableOn(timetables, dateKey)
  if (!timetable) return []
  const weekday = getWeekday(parseDateKey(dateKey))
  const period = (number) => timetable.periods.find((item) => item.n === number)
  return timetable.lessons
    .filter((lesson) => lesson.day === weekday && (!filter || matches(lesson, timetable, filter)))
    .map((lesson) => ({
      ...lesson,
      start: period(lesson.first)?.start ?? '',
      end: period(lesson.last)?.end ?? '',
      isExam: timetable.is_exam,
    }))
    .filter((lesson) => lesson.start && lesson.end)
}

/**
 * Puts professors' changes (posts of the "change" kind) into the lessons of a
 * day. A lesson that moved stays in its old place, crossed out, and also appears
 * in the new one.
 */
export function applyChanges(lessons, changes, dateKey) {
  const stay = lessons.map((lesson) => {
    const change = changes.find(
      (post) =>
        post.lessonDate === dateKey &&
        post.subject === lesson.subject &&
        post.change.lesson.first === lesson.first &&
        lesson.teachers.includes(post.author),
    )
    if (!change) return lesson
    return { ...lesson, change, rooms: change.change.type === 'room' ? [change.change.to.room] : lesson.rooms }
  })
  const arrive = changes
    .filter((post) => post.change.type === 'moved' && post.change.to.date === dateKey)
    .map((change) => ({
      ...change.change.to,
      subject: change.subject,
      teachers: [change.author],
      rooms: [change.change.to.room],
      groups: change.audience,
      isMoved: true,
      change,
    }))
  return [...stay, ...arrive]
}

/** The lesson does not take place at this time: cancelled or moved away. */
export function isLessonOff(lesson) {
  return Boolean(lesson.change) && !lesson.isMoved && lesson.change.change.type !== 'room'
}

/** "23-dekabr, 14:00" for { date, start }. */
export function getWhenText({ date, start }, languageCode) {
  return `${formatDisplayDate(parseDateKey(date), languageCode, { day: 'numeric', month: 'long' })}, ${shortTime(start)}`
}

function getEventMinutes(event) {
  if (!event?.eventDate || !event.startTime) return null
  const start = toMinutes(event.startTime)
  const end = event.endTime ? toMinutes(event.endTime) : start
  return { start, end: end > start ? end : start + DEFAULT_EVENT_MINUTES }
}

const overlaps = (lesson, minutes) => toMinutes(lesson.start) < minutes.end && toMinutes(lesson.end) > minutes.start

/** The student's lessons that are on while the event is. */
export function findMyLessonsDuring(event, timetables, group) {
  const minutes = getEventMinutes(event)
  if (!minutes || !group) return []
  return getLessonsOn(timetables, event.eventDate, { kind: 'group', ...group }).filter((lesson) => overlaps(lesson, minutes))
}

const roomKey = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\d]/gu, '')

/** The timetable room an event's place names: "A208 xona" and "208-A" are A-208. */
export function findRoom(rooms, place) {
  const exact = rooms.find((room) => roomKey(room.name) === roomKey(place))
  if (exact) return exact
  const text = String(place ?? '').toLowerCase()
  const match = text.match(/(?:^|[^\p{L}\d])([a-f])[\s-]?(\d{3})(?!\d)/u)
  const reversed = match ? null : text.match(/(?:^|\D)(\d{3})[\s-]?([a-f])(?![\p{L}\d])/u)
  const name = match ? `${match[1]}-${match[2]}` : reversed ? `${reversed[2]}-${reversed[1]}` : ''
  return rooms.find((room) => room.name.toLowerCase() === name) ?? null
}

/** Lessons in the room the event names, at the event's time. */
export function findRoomLessons(event, timetables) {
  const minutes = getEventMinutes(event)
  const timetable = minutes ? getTimetableOn(timetables, event.eventDate) : null
  const room = timetable ? findRoom(timetable.rooms, event.location) : null
  if (!room) return []
  return getLessonsOn(timetables, event.eventDate, { kind: 'room', name: room.name }).filter((lesson) => overlaps(lesson, minutes))
}

/** Other events that take a timetable room while `event` is on. */
export function getEventsInRooms(event, timetables, otherEvents) {
  const minutes = getEventMinutes(event)
  const timetable = minutes ? getTimetableOn(timetables, event.eventDate) : null
  if (!timetable) return []
  return otherEvents
    .filter((other) => {
      const time = other.eventDate === event.eventDate ? getEventMinutes(other) : null
      return time && time.start < minutes.end && time.end > minutes.start
    })
    .map((other) => ({ event: other, room: findRoom(timetable.rooms, other.location) }))
    .filter((item) => item.room)
}

/**
 * Rooms without a lesson or another event during `event`. Null when no
 * timetable covers that day yet, so nobody can tell.
 */
export function getFreeRooms(event, timetables, otherEvents = []) {
  const minutes = getEventMinutes(event)
  const timetable = minutes ? getTimetableOn(timetables, event.eventDate) : null
  if (!timetable) return null
  const busy = new Set(
    getLessonsOn(timetables, event.eventDate)
      .filter((lesson) => overlaps(lesson, minutes))
      .flatMap((lesson) => lesson.rooms),
  )
  getEventsInRooms(event, timetables, otherEvents).forEach(({ room }) => busy.add(room.name))
  return timetable.rooms.filter((room) => room.block && !busy.has(room.name))
}

export function getLessonTime(lesson) {
  return `${shortTime(lesson.start)}–${shortTime(lesson.end)}`
}

