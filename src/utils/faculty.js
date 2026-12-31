// The timetable has no faculties; the first letter of a group's name tells them apart.

/** [{ letter, names }] in the order of the alphabet. */
export function groupByFaculty(names) {
  const faculties = new Map()
  for (const name of [...names].sort((a, b) => a.localeCompare(b))) {
    faculties.set(name[0], [...(faculties.get(name[0]) ?? []), name])
  }
  return [...faculties].map(([letter, list]) => ({ letter, names: list })).sort((a, b) => a.letter.localeCompare(b.letter))
}

/** A letter nobody has named yet stays a letter. */
export function getFacultyName(t, letter) {
  const key = `faculties.${letter}`
  const name = t(key)
  return name === key ? letter : name
}
