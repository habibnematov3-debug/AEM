import { useMemo, useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { getFacultyName, groupByFaculty } from '../utils/faculty'
import { getGroups } from '../utils/timetable'

/** Groups nobody looks after yet, by faculty. */
function TutorlessGroups({ users, timetables }) {
  const { t } = useI18n()
  const [opened, setOpened] = useState('')
  const { faculties, total, left } = useMemo(() => {
    const names = getGroups(timetables).map((group) => group.name)
    const looked = new Set(users.filter((user) => user.isActive).flatMap((user) => user.curatorGroups))
    const without = names.filter((name) => !looked.has(name))
    return { faculties: groupByFaculty(without), total: names.length, left: without.length }
  }, [timetables, users])
  const shown = faculties.find((faculty) => faculty.letter === opened)

  if (!left) return null
  return (
    <section className="adm-tutorless">
      <h2>
        {t('admin.users.withoutTutor')} <span className="adm-quiet">{t('groupStep.countOf', { count: left, total })}</span>
      </h2>
      <ul>
        {faculties.map((faculty) => (
          <li key={faculty.letter}>
            <button type="button" aria-expanded={faculty === shown} onClick={() => setOpened(faculty === shown ? '' : faculty.letter)}>
              {getFacultyName(t, faculty.letter)} <b>{faculty.names.length}</b>
            </button>
          </li>
        ))}
      </ul>
      {shown ? <p>{shown.names.join(', ')}</p> : null}
    </section>
  )
}

export default TutorlessGroups
