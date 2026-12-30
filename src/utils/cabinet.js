// Helpers for what professors and curators send to groups.
import { formatDisplayDate } from '../i18n/formatDate'
import { toDateKey } from './eventTime'
import { addDays, getFreeRooms, getLessonsOn, getTimetableOn, getWhenText, parseDateKey } from './timetable'

// How far ahead the next lesson is looked for.
const NEXT_LESSON_DAYS = 21

export const hasCabinet = (user) => Boolean(user && (user.isTeacher || user.curatorGroups?.length))

/** The words for a refusal of the cabinet or survey API. */
export function getErrorText(t, error) {
  const keys = ['cabinet', 'surveys'].map((section) => `${section}.errors.${error?.payload?.code}`)
  const key = keys.find((item) => t(item) !== item)
  return t(key ?? 'cabinet.errors.failed')
}

/** "2.4 MB", "2,4 MB": the decimal mark follows the language. */
export function formatSize(bytes, languageCode) {
  const isSmall = bytes < 1024 * 1024
  const value = isSmall ? Math.max(1, Math.round(bytes / 1024)) : bytes / 1024 / 1024
  return `${value.toLocaleString(languageCode, { maximumFractionDigits: isSmall ? 0 : 1 })} ${isSmall ? 'KB' : 'MB'}`
}

export const getAudienceName = ({ name, part }) => (part ? `${name} (${part})` : name)

export const getAudienceNames = (audience) => audience.map(getAudienceName).join(', ')

/** How soon homework is due: { state, text }. States: past, soon, later. */
export function getDue(dueOn, t, languageCode, now = new Date()) {
  const days = Math.round((parseDateKey(dueOn) - parseDateKey(toDateKey(now))) / 86_400_000)
  const date = formatDisplayDate(parseDateKey(dueOn), languageCode, { day: 'numeric', month: 'long' })
  if (days < 0 || days > 6) return { state: days < 0 ? 'past' : 'later', text: t('cabinet.due.by', { date }) }
  if (days < 2) return { state: 'soon', text: t(days ? 'cabinet.due.tomorrow' : 'cabinet.due.today') }
  return { state: 'later', text: t('cabinet.due.days', { count: days }) }
}

/** Homework still to be handed in, the nearest first, and homework past its date. */
export function splitTasks(tasks, today = toDateKey(new Date())) {
  const byDue = [...tasks].sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  return { open: byDue.filter((task) => task.dueOn >= today), past: byDue.filter((task) => task.dueOn < today).reverse() }
}

/** [[subject, posts]] in the order of the alphabet. */
export function groupBySubject(posts) {
  const subjects = [...new Set(posts.map((post) => post.subject))].sort((a, b) => a.localeCompare(b))
  return subjects.map((subject) => [subject, posts.filter((post) => post.subject === subject)])
}

/** A lesson change in words: what happened and when the lesson was planned. */
export function describeChange({ subject, lessonDate, change }, t, languageCode) {
  const planned = getWhenText({ date: lessonDate, start: change.lesson.start }, languageCode)
  if (change.type === 'cancelled') return { title: t('cabinet.change.sentenceCancelled', { subject }), details: planned }
  if (change.type === 'room') return { title: t('cabinet.change.sentenceRoom', { subject, room: change.to.room }), details: planned }
  return {
    title: t('cabinet.change.sentenceMoved', { subject, room: change.to.room, when: getWhenText(change.to, languageCode) }),
    details: t('cabinet.change.was', { when: planned }),
  }
}

/** What a professor teaches: [{ subject, groups: [{ name, part }] }]. */
export function getTeaching(timetables, teacherName) {
  const subjects = new Map()
  for (const lesson of timetables.flatMap((timetable) => timetable.lessons)) {
    if (!lesson.teachers.includes(teacherName)) continue
    const groups = subjects.get(lesson.subject) ?? new Map()
    lesson.groups.forEach((group) => groups.set(getAudienceName(group), group))
    subjects.set(lesson.subject, groups)
  }
  return [...subjects]
    .map(([subject, groups]) => ({
      subject,
      groups: [...groups.values()].sort((a, b) => getAudienceName(a).localeCompare(getAudienceName(b))),
    }))
    .sort((a, b) => a.subject.localeCompare(b.subject))
}

/** The date of the next lesson of this subject after today, or ''. With `audience`, a lesson of these groups. */
export function getNextLessonDate(timetables, teacherName, subject, audience, now = new Date()) {
  const isTheirs = (lesson) => !audience.length || lesson.groups.some((group) => audience.some((item) => item.name === group.name))

  for (let days = 1; days <= NEXT_LESSON_DAYS; days += 1) {
    const key = toDateKey(addDays(now, days))
    const lessons = getLessonsOn(timetables, key, { kind: 'teacher', name: teacherName })
    if (lessons.some((lesson) => lesson.subject === subject && isTheirs(lesson))) return key
  }
  return ''
}

/** How many students of the site are in these groups. */
export function countStudents(audience, memberCounts) {
  return [...new Set(audience.map((item) => item.name))].reduce((sum, name) => sum + (memberCounts[name] ?? 0), 0)
}

const overlaps = (item, first, last) => item.first <= last && item.last >= first

/**
 * Rooms nobody uses on a date from period `first` to `last`: no lesson, event or
 * moved lesson. Null when that day has no timetable yet.
 */
export function getFreeRoomsAt({ timetables, events, roomChanges }, { date, first, last }) {
  const timetable = getTimetableOn(timetables, date)
  const start = timetable?.periods.find((period) => period.n === first)?.start
  const end = timetable?.periods.find((period) => period.n === last)?.end
  if (!start || !end) return null
  const taken = new Set(roomChanges.filter((item) => item.date === date && overlaps(item, first, last)).map((item) => item.room))
  return getFreeRooms({ eventDate: date, startTime: start, endTime: end }, timetables, events).filter((room) => !taken.has(room.name))
}

/** Lessons that get in the way of a lesson moved to `date`: the professor's own and the groups'. */
export function getClashes(timetables, { date, first, last }, { teacherName, groups, except }) {
  const isSame = (lesson) =>
    date === except.date && lesson.first === except.first && lesson.subject === except.subject && lesson.teachers.includes(teacherName)
  const lessons = getLessonsOn(timetables, date).filter((lesson) => overlaps(lesson, first, last) && !isSame(lesson))
  const own = lessons.find((lesson) => lesson.teachers.includes(teacherName))
  const others = lessons
    .filter((lesson) => lesson !== own)
    .map((lesson) => ({
      subject: lesson.subject,
      groups: groups.filter((group) =>
        lesson.groups.some((other) => other.name === group.name && (!other.part || !group.part || other.part === group.part)),
      ),
    }))
    .filter((clash) => clash.groups.length)
  return { own, others }
}
