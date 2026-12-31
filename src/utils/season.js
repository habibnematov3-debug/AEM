/** 'winter' while it may snow in Tashkent, 'spring' while trees blossom, else ''. */
export function getSeason(date = new Date()) {
  const month = date.getMonth()
  if (month === 11 || month <= 1) return 'winter'
  return month === 2 || month === 3 ? 'spring' : ''
}
