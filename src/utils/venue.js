// Places on the campus map. `place` is the building's number in the 3D campus,
// x and y are its spot on /venues/campus.webp in percent.
const VENUES = {
  a: { place: 0, x: 32.6, y: 51.9 },
  b: { place: 1, x: 44.5, y: 55.3 },
  c: { place: 2, x: 36.4, y: 64.8 },
  d: { place: 3, x: 68.8, y: 27.6 },
  e: { place: 4, x: 79.7, y: 30.1 },
  f: { place: 5, x: 73.4, y: 39.2 },
  stadium: { place: 9, x: 57.6, y: 15.6 },
  tennis: { place: 14, x: 46.1, y: 32.4 },
  football: { place: 16, x: 53.6, y: 44 },
  courts: { place: 17, x: 58, y: 52 },
  fountain: { place: 19, x: 59.5, y: 38.1 },
  cafe: { place: 20, x: 54, y: 68 },
  gate: { place: 6, x: 72.4, y: 56.6 },
}

// Organizers type the place by hand in three languages. The first match wins, so
// named halls come before single letters.
const PATTERNS = [
  ['d', /suwon|сувон/],
  ['b', /daewoo|деу|дэу/],
  ['a', /kutubxona|library|библиотек/],
  ['stadium', /stadion|stadium|стадион|yugurish/],
  ['tennis', /tennis|теннис/],
  ['football', /futbol|football|soccer|футбол/],
  ['courts', /basketbol|basketball|баскетбол|voleybol|volleyball|волейбол|sport maydon|sport zal|gym|спортзал|спортивн/],
  ['fountain', /favvora|fountain|фонтан/],
  ['cafe', /kafe|cafe|кафе|oshxona|canteen|столов/],
  ['c', /asosiy zal|main hall|главн|konferens|conference|конференц|majlislar|актов/],
  ['gate', /darvoza|kirish|gate|entrance|вход|ворота/],
]
// Rooms carry their block: "A208", "b-104", "208-A", "DS 101-1 (E)".
const ROOM = /(?:^|[^\p{L}\d])([a-f])[\s-]?\d{3}(?!\d)|(?:^|\D)\d{3}[\s-]?([a-f])(?![\p{L}\d])|\(([a-f])\)$/u
const BLOCK = /(?:^|[^\p{L}])([a-f])[\s-]*(?:blok|block|bino|building|korpus|блок|корпус|здани)|(?:blok|block|bino|building|korpus|блок|корпус)[\s-]*([a-f])(?![\p{L}])/u

// Offered while typing the place of a new event; each one is found on the map.
const PLACE_NAMES = {
  uz: ['A blok, kutubxona', 'B blok, Daewoo zali', 'C blok, asosiy zal', 'D blok, Suwon zali', 'E blok', 'F blok', 'Stadion', 'Tennis korti', 'Mini futbol maydoni', 'Basketbol maydoni', 'Ajou favvorasi', 'Kampus kafesi'],
  ru: ['Блок A, библиотека', 'Блок B, зал Daewoo', 'Блок C, главный зал', 'Блок D, зал Suwon', 'Блок E', 'Блок F', 'Стадион', 'Теннисный корт', 'Мини-футбольное поле', 'Баскетбольная площадка', 'Фонтан Ajou', 'Кафе кампуса'],
  en: ['Block A, library', 'Block B, Daewoo Hall', 'Block C, main hall', 'Block D, Suwon Hall', 'Block E', 'Block F', 'Stadium', 'Tennis court', 'Mini football pitch', 'Basketball court', 'Ajou Fountain', 'Campus cafe'],
}

export function getPlaceNames(languageCode) {
  return PLACE_NAMES[languageCode] ?? PLACE_NAMES.en
}

const firstGroup = (match) => match?.slice(1).find(Boolean)

/** The building where the event happens, or null when the text does not name one. */
export function findVenue(event) {
  const text = String(event?.location ?? '').toLowerCase()
  const named = PATTERNS.find(([, pattern]) => pattern.test(text))?.[0]
  const key = named ?? firstGroup(text.match(BLOCK)) ?? firstGroup(text.trim().match(ROOM))
  return key ? VENUES[key] : null
}

/** The building of a timetable room such as "A-203" or "Sport hall (C)". */
export function getRoomBlock(room) {
  const match = String(room ?? '').match(/^([A-F])-|\(([A-F])\)$/)
  return match?.[1] ?? match?.[2] ?? ''
}

/** The campus map with this room marked. */
export const getMapPath = (room) => `/campus?${new URLSearchParams({ room })}`

export function findBlock(letter) {
  return /^[a-f]$/i.test(letter ?? '') ? VENUES[letter.toLowerCase()] : null
}

/** Where to pin an event on the campus picture; unknown places go to the entrance. */
export function getPin(event) {
  return findVenue(event) ?? VENUES.gate
}
