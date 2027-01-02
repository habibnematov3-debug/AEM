// Every group has one Future Hour a week, and its own tutor holds it. So the
// timetable names the tutor of each group. Tutors teach nothing and give no homework.
const isTutorLesson = (lesson) => /^\s*future\s+hour\s*$/i.test(lesson.subject)
const getRegular = (timetables) => timetables.filter((timetable) => !timetable.is_exam)

/** [{ name, groups }]: who the tutors are. A newer timetable wins over an older one. */
export function getTutors(timetables) {
  const byGroup = new Map()
  for (const { lessons } of getRegular(timetables).sort((a, b) => a.from.localeCompare(b.from))) {
    for (const { teachers, groups } of lessons.filter(isTutorLesson)) {
      if (teachers.length) groups.forEach((group) => byGroup.set(group.name, teachers[0]))
    }
  }
  const tutors = new Map()
  for (const [group, name] of byGroup) tutors.set(name, [...(tutors.get(name) ?? []), group])
  return [...tutors]
    .map(([name, groups]) => ({ name, groups: groups.sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export const getTutorOf = (tutors, group) => tutors.find((tutor) => tutor.groups.includes(group))?.name ?? ''

/** Names in the timetable without those whose only lesson is Future Hour. */
export function getProfessors(timetables) {
  const lessons = getRegular(timetables).flatMap((timetable) => timetable.lessons)
  const teachersOf = (list) => new Set(list.flatMap((lesson) => lesson.teachers))
  const tutors = teachersOf(lessons.filter(isTutorLesson))
  const others = teachersOf(lessons.filter((lesson) => !isTutorLesson(lesson)))
  return [...new Set(timetables.flatMap((timetable) => timetable.teachers))]
    .filter((name) => others.has(name) || !tutors.has(name))
    .sort((a, b) => a.localeCompare(b))
}

const getWords = (name) => name.toLowerCase().replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter((word) => word.length > 2)

/** Whether an account and a name in the timetable share a first or last name. */
export function isSameName(accountName, name) {
  const words = getWords(accountName)
  return getWords(name).some((word) => words.includes(word))
}

/**
 * The name an account has in the timetable. Accounts do not keep it, so a shared
 * first or last name decides, and otherwise whoever has most of these groups.
 */
export function findTutorName(accountName, groups, tutors) {
  const alike = tutors.filter((tutor) => isSameName(accountName, tutor.name))
  if (alike.length === 1) return alike[0].name
  const count = (tutor) => tutor.groups.filter((group) => groups.includes(group)).length
  const best = [...tutors].sort((a, b) => count(b) - count(a))[0]
  return best && count(best) ? best.name : ''
}
