import { getLanguageLocale } from './translations'

// Browsers have weak Uzbek date data ("M12 19"), so Uzbek dates are spelled out here.
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr']
const UZ_WEEKDAYS = ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha']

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
  if (options.weekday) text = `${UZ_WEEKDAYS[date.getDay()]}, ${text}`
  return text
}
