import { compareByStart, getEventEnd, getEventLifecycle, getEventStart } from '../utils/eventTime'
import { findRoomLessons, getLessonTime } from '../utils/timetable'
import { findVenue } from '../utils/venue'

const SOON_MS = 48 * 60 * 60 * 1000

/** One status per event: 'pending' | 'live' | 'now' | 'rejected' | 'finished'. */
export function getStatus(event) {
  const lifecycle = getEventLifecycle(event)
  if (event.moderationStatus === 'rejected') return 'rejected'
  // A request that nobody answered in time still needs an answer.
  if (event.moderationStatus === 'pending') return 'pending'
  if (lifecycle === 'finished') return 'finished'
  return lifecycle === 'inProgress' ? 'now' : 'live'
}

export function matchesTab(event, tab) {
  const status = getStatus(event)
  if (tab === 'all') return true
  if (tab === 'live') return status === 'live' || status === 'now'
  return status === tab
}

export function matchesText(values, query) {
  const text = query.trim().toLowerCase()
  return !text || values.some((value) => String(value ?? '').toLowerCase().includes(text))
}

const placeKey = (event) => event.location.trim().toLowerCase().replace(/\s+/g, ' ')

function findClash(event, events) {
  const start = getEventStart(event)
  const end = getEventEnd(event)
  if (start === null || end === null) return null
  return (
    events.find(
      (other) =>
        other.id !== event.id &&
        other.moderationStatus !== 'rejected' &&
        placeKey(other) === placeKey(event) &&
        getEventStart(other) < end &&
        getEventEnd(other) > start,
    ) ?? null
  )
}

/** Things an admin should look at before or after publishing an event. */
export function getChecks(event, events, timetables) {
  const status = getStatus(event)
  if (status === 'rejected' || status === 'finished') return []

  const checks = []
  const start = getEventStart(event)
  if (status === 'pending' && start !== null) {
    if (start <= Date.now()) checks.push({ key: 'late' })
    else if (start - Date.now() < SOON_MS) checks.push({ key: 'soon' })
  }
  const clash = findClash(event, events)
  if (clash) checks.push({ key: 'clash', values: { title: clash.title } })
  const lesson = timetables ? findRoomLessons(event, timetables)[0] : null
  if (lesson) {
    const groups = lesson.groups.map((group) => group.name).join(', ')
    checks.push({ key: 'lesson', values: { subject: lesson.subject, groups, time: getLessonTime(lesson) } })
  }
  if (!findVenue(event)) checks.push({ key: 'place' })
  if (event.waitlistCount > 0) checks.push({ key: 'waitlist', values: { count: event.waitlistCount } })
  return checks
}

export function sortForTab(events, tab) {
  const sorted = [...events].sort(compareByStart)
  return tab === 'finished' || tab === 'all' ? sorted.reverse() : sorted
}
