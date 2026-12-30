// Date helpers shared by the events wall, calendar, tickets and event page.

function toTime(date, time) {
  const value = new Date(`${date}T${time || '00:00'}`).getTime()
  return Number.isFinite(value) ? value : null
}

export function getEventStart(event) {
  return event?.eventDate ? toTime(event.eventDate, event.startTime) : null
}

export function getEventEnd(event) {
  return event?.eventDate ? toTime(event.eventDate, event.endTime || event.startTime) : null
}

/** 'upcoming' | 'inProgress' | 'finished' | null when the date is missing. */
export function getEventLifecycle(event, now = Date.now()) {
  const start = getEventStart(event)
  const end = getEventEnd(event)
  if (start === null || end === null) return null
  if (now < start) return 'upcoming'
  if (now > end) return 'finished'
  return 'inProgress'
}

export function compareByStart(a, b) {
  return (getEventStart(a) ?? Infinity) - (getEventStart(b) ?? Infinity)
}

export function toDateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Weeks start on Monday, so "weekend" is the Saturday and Sunday of this week. */
export function getDateRange(when, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const weekday = (today.getDay() + 6) % 7
  const sunday = addDays(today, 6 - weekday)

  switch (when) {
    case 'today':
      return [toDateKey(today), toDateKey(today)]
    case 'week':
      return [toDateKey(today), toDateKey(sunday)]
    case 'weekend':
      return [toDateKey(weekday === 6 ? today : addDays(sunday, -1)), toDateKey(sunday)]
    case 'month':
      return [toDateKey(today), toDateKey(new Date(today.getFullYear(), today.getMonth() + 1, 0))]
    default:
      return null
  }
}

export function isInRange(event, range) {
  return !range || (event.eventDate >= range[0] && event.eventDate <= range[1])
}

export function shortTime(value) {
  return value ? value.slice(0, 5) : ''
}

export function getTimeText(event) {
  const start = shortTime(event.startTime)
  const end = shortTime(event.endTime)
  return start && end && start !== end ? `${start}–${end}` : start
}
