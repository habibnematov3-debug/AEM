// The university timetable: which lessons are on a date, for whom and where.
import { fetchTimetables } from '../api/aemApi'
import { shortTime } from './eventTime'

const KEEP_MS = 30 * 60 * 1000
const GROUP_KEY = 'aem-my-group'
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

// The student's own group stays in this browser.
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

/** The first and the last date any timetable covers; `to` is '' when open. */
export function getCoverage(timetables) {
  if (!timetables.length) return null
  return {
    from: timetables.map((timetable) => timetable.from).sort()[0],
    to: timetables.some((timetable) => !timetable.to) ? '' : timetables.map((timetable) => timetable.to).sort().at(-1),
  }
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

/**
 * Puts items that are on at the same time side by side: every item gets its
 * `lane` and the number of `lanes` it shares the width with.
 */
export function layOutDay(items) {
  const sorted = [...items].sort((a, b) => a.from - b.from || b.till - a.till)
  const placed = []
  let cluster = []
  let clusterEnd = -1
  const closeCluster = () => {
    const lanes = Math.max(0, ...cluster.map((item) => item.lane + 1))
    placed.push(...cluster.map((item) => ({ ...item, lanes })))
    cluster = []
  }
  for (const item of sorted) {
    if (item.from >= clusterEnd) closeCluster()
    const taken = new Set(cluster.filter((other) => other.till > item.from).map((other) => other.lane))
    let lane = 0
    while (taken.has(lane)) lane += 1
    cluster.push({ ...item, lane })
    clusterEnd = Math.max(clusterEnd, item.till)
  }
  closeCluster()
  return placed
}

export function getLessonTime(lesson) {
  return `${shortTime(lesson.start)}–${shortTime(lesson.end)}`
}

