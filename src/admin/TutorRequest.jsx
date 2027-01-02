import { useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { compareWithTimetable, describeTaken } from './tutors'

/** Somebody asks to be the tutor of some groups; the super admin may leave groups out. */
function TutorRequest({ user, users, tutors, onAnswer }) {
  const { t } = useI18n()
  const [groups, setGroups] = useState(user.tutorRequest)
  const [isBusy, setIsBusy] = useState(false)
  const taken = describeTaken(users, user, groups)
  const planned = compareWithTimetable(tutors, user, groups)
  const dropped = user.curatorGroups.filter((name) => !groups.includes(name))

  async function answer(names) {
    setIsBusy(true)
    await onAnswer(user, { tutorGroups: names })
    setIsBusy(false)
  }

  return (
    <li>
      <div className="adm-requests__tutor">
        <strong>{user.name}</strong>
        <p>{t('admin.users.tutorText', { email: user.email })}</p>
        {planned.name && planned.name !== user.name ? <p>{t('study.planned', { name: planned.name })}</p> : null}
        <div className="adm-groups" role="group" aria-label={t('admin.users.curator')}>
          {user.tutorRequest.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={groups.includes(name)}
              onClick={() => setGroups((list) => (list.includes(name) ? list.filter((item) => item !== name) : [...list, name]))}
            >
              {name}
            </button>
          ))}
        </div>
        {taken.length ? <p>{t('admin.users.takesOver', { list: taken.join(', ') })}</p> : null}
        {planned.others.length ? <p>{t('study.plannedOthers', { list: planned.others.join(', ') })}</p> : null}
        {groups.length && dropped.length ? <p>{t('admin.users.tutorDrops', { groups: dropped.join(', ') })}</p> : null}
      </div>
      <div className="adm-requests__actions">
        <button type="button" className="adm-button" disabled={isBusy} onClick={() => answer([])}>
          {t('admin.users.decline')}
        </button>
        <button type="button" className="adm-button adm-button--primary" disabled={isBusy || !groups.length} onClick={() => answer(groups)}>
          {t('admin.users.confirmGroups', { count: groups.length })}
        </button>
      </div>
    </li>
  )
}

export default TutorRequest
