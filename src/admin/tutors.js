/** "I24A (Aziz Rahimov)" for each of `groups` that another person looks after now. */
export function describeTaken(users, user, groups) {
  return groups
    .map((name) => ({ name, tutor: users.find((other) => other.id !== user.id && other.curatorGroups.includes(name)) }))
    .filter((item) => item.tutor)
    .map((item) => `${item.name} (${item.tutor.name})`)
}
