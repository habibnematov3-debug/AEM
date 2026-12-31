import { getLanguageLocale } from './translations'

// Browsers have weak Uzbek date data ("M12 19"), so Uzbek dates are spelled out here.
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const UZ_WEEKDAYS = ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha']
const UZ_WEEKDAYS_LONG = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba']

/**
 * Formats a date for display. `options` uses the Intl names; for Uzbek only
 * weekday, day, month and year are honoured.
 */
export function formatDisplayDate(value, languageCode, options) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  if (languageCode !== 'uz') {
    return date.toLocaleDateString(getLanguageLocale(languageCode), options)
  }
  const month = options.month === 'long' ? UZ_MONTHS[date.getMonth()] : UZ_MONTHS[date.getMonth()].slice(0, 3)
  let text = `${date.getDate()}-${month}`
  if (options.year) text = `${date.getFullYear()}-yil ${text}`
  if (options.weekday) text = `${(options.weekday === 'long' ? UZ_WEEKDAYS_LONG : UZ_WEEKDAYS)[date.getDay()]}, ${text}`
  return text
}

/** "31-dekabr, 22:40" */
export function formatMoment(value, languageCode) {
  const date = new Date(value)
  const time = [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':')
  return `${formatDisplayDate(date, languageCode, { day: 'numeric', month: 'long' })}, ${time}`
}

/** Day number and short month for the date block on posters and tickets. */
export function getDayAndMonth(isoDate, languageCode) {
  const date = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(date.getTime())) {
    return { day: '', month: '' }
  }
  const month =
    languageCode === 'uz'
      ? UZ_MONTHS[date.getMonth()].slice(0, 3)
      : date.toLocaleDateString(getLanguageLocale(languageCode), { month: 'short' }).replace('.', '')
  return { day: String(date.getDate()), month }
}

/** "March 2027", "март 2027", "Mart 2027" for the calendar heading. */
export function formatMonthTitle(date, languageCode) {
  const month =
    languageCode === 'uz'
      ? UZ_MONTHS[date.getMonth()]
      : date.toLocaleDateString(getLanguageLocale(languageCode), { month: 'long' })
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${date.getFullYear()}`
}

/** Short weekday names, Monday first. */
export function getWeekdayNames(languageCode) {
  return Array.from({ length: 7 }, (_, index) => {
    // 4 January 2027 is a Monday.
    const date = new Date(2027, 0, 4 + index)
    return languageCode === 'uz'
      ? UZ_WEEKDAYS[date.getDay()]
      : date.toLocaleDateString(getLanguageLocale(languageCode), { weekday: 'short' })
  })
}

/** "21–25-dekabr", "21–25 декабря", "December 21 – 25". */
export function formatDayRange(start, end, languageCode) {
  if (languageCode !== 'uz') {
    return new Intl.DateTimeFormat(getLanguageLocale(languageCode), { day: 'numeric', month: 'long' }).formatRange(start, end)
  }
  const last = `${end.getDate()}-${UZ_MONTHS[end.getMonth()]}`
  return start.getMonth() === end.getMonth() ? `${start.getDate()}–${last}` : `${start.getDate()}-${UZ_MONTHS[start.getMonth()]} – ${last}`
}
