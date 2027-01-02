// Helpers for what professors and curators send to groups.
import { formatDisplayDate } from '../i18n/formatDate'
import { toDateKey } from './eventTime'
import { isAdminSite } from './site'
import { addDays, getFreeRooms, getLessonsOn, getTimetableOn, getWhenText, parseDateKey } from './timetable'

// How long homework that was not handed in stays among what is to do.
const OVERDUE_DAYS = 14
// A message asks for the tutor's attention from the second day, for a month.
const UNSEEN_FROM = 86_400_000
const UNSEEN_TILL = 30 * UNSEEN_FROM
// How far ahead the next lesson is looked for.
const NEXT_LESSON_DAYS = 21

export const hasCabinet = (user) => Boolean(user && (user.isTeacher || user.curatorGroups?.length))

/** The page a signed-in person starts with. */
export const getHomePath = (user) => (isAdminSite ? '/' : hasCabinet(user) ? '/cabinet' : '/students')

/** The page inside the cabinet an address opens: surveys, survey, rooms or task. '' stands for its sections. */
export function getCabinetPage(params) {
  const tab = params.get('tab')
  if (tab === 'surveys') return params.get('survey') ? 'survey' : 'surveys'
  if (tab === 'tasks') return params.get('task') ? 'task' : ''
  return tab === 'rooms' ? 'rooms' : ''
}

/** The words for a refusal of the cabinet or survey API. */
export function getErrorText(t, error) {
  const keys = ['cabinet', 'surveys'].map((section) => `${section}.errors.${error?.payload?.code}`)
  const key = keys.find((item) => t(item) !== item)
  return t(key ?? 'cabinet.errors.failed')
}

/** A form's own refusal, in the shape the API uses. */
export function refuse(code) {
  throw Object.assign(new Error(code), { payload: { code } })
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

/** A professor's homework: before its date or with answers to check, and the rest. */
export function splitTasks(tasks, today = toDateKey(new Date())) {
  const byDue = [...tasks].sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  const isOpen = (task) => task.dueOn >= today || task.counts?.waiting > 0
  return { open: byDue.filter(isOpen), past: byDue.filter((task) => !isOpen(task)).reverse() }
}

export const isPastDue = (task, today = toDateKey(new Date())) => task.dueOn < today

/** The professor wrote a comment and gave no grade. */
export const needsNewAnswer = (answer) => answer.isChecked && answer.grade === null

/** A student's homework: still to do, handed in, and past its date. */
export function sortMyTasks(tasks, now = new Date()) {
  const today = toDateKey(now)
  const lastDay = toDateKey(addDays(now, -OVERDUE_DAYS))
  const isDone = ({ answer }) => answer && !needsNewAnswer(answer)
  const isTodo = (task) => !isDone(task) && (Boolean(task.answer) || task.dueOn >= (task.takesAnswers ? lastDay : today))
  const byDue = [...tasks].sort((a, b) => a.dueOn.localeCompare(b.dueOn))
  return {
    todo: byDue.filter(isTodo),
    done: byDue.filter(isDone).reverse(),
    past: byDue.filter((task) => !isDone(task) && !isTodo(task)).reverse(),
  }
}

/** The numbers on a professor's homework card. */
export function countAnswers(students) {
  const answers = students.map((student) => student.answer).filter(Boolean)
  return { total: students.length, handedIn: answers.length, waiting: answers.filter((answer) => !answer.isChecked).length }
}

/** The tutor's messages that some students have not opened, though they had a day. */
export function getUnseenMessages(posts, now = Date.now()) {
  return posts.filter((post) => {
    const age = now - new Date(post.createdAt)
    return post.reads && post.reads.seen < post.reads.total && age >= UNSEEN_FROM && age <= UNSEEN_TILL
  })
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
