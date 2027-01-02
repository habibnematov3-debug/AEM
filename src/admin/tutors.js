import { findTutorName, getTutorOf } from '../utils/tutors'

/** "I24A (Aziz Rahimov)" for each of `groups` that another person looks after now. */
export function describeTaken(users, user, groups) {
  return groups
    .map((name) => ({ name, tutor: users.find((other) => other.id !== user.id && other.curatorGroups.includes(name)) }))
    .filter((item) => item.tutor)
    .map((item) => `${item.name} (${item.tutor.name})`)
}

/** Who the timetable says this account is, and those of `groups` it gives to somebody else. */
export function compareWithTimetable(tutors, user, groups) {
  const name = findTutorName(user.name, groups, tutors)
  const others = groups
    .map((group) => ({ group, tutor: getTutorOf(tutors, group) }))
    .filter((item) => item.tutor && item.tutor !== name)
  return { name, others: others.map((item) => `${item.group} (${item.tutor})`) }
}
