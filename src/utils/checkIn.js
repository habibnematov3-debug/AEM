// The server explains a refused ticket in English; the pages say it in the reader's language.
const PROBLEMS = {
  'Participant is already checked in.': 'checkInScan.already',
  'Only joined participants can be checked in.': 'checkInScan.noPlace',
  'This event has already ended.': 'checkInScan.over',
  'You are not allowed to check in participants for this event.': 'checkInScan.forbidden',
}

/** The translation key for what went wrong. */
export function getCheckInProblem({ status, payload }) {
  return PROBLEMS[payload?.detail] ?? (status === 400 || status === 404 ? 'checkInScan.wrongTicket' : 'checkInScan.failed')
}

/** "09:05" */
export function getClock(value) {
  const date = new Date(value)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
