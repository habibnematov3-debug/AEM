import { useId, useMemo, useState } from 'react'

import Modal from '../components/Modal'
import { useI18n } from '../i18n/LanguageContext'
import { getErrorText } from '../utils/cabinet'
import { getGroups, getTeachers } from '../utils/timetable'
import { SearchField } from './parts'

/** Makes a person a professor (their name in the timetable), a curator of groups, or both. */
function CabinetWindow({ user, users, timetables, onSave, onClose }) {
  const { t } = useI18n()
  const titleId = useId()
  const [teacherName, setTeacherName] = useState(user.teacherName)
  const [groups, setGroups] = useState(user.curatorGroups)
  const [query, setQuery] = useState('')
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  // A name or a group from an old semester stays in the list while it is chosen.
  const teachers = useMemo(() => [...new Set([...getTeachers(timetables), user.teacherName])].filter(Boolean), [timetables, user])
  const groupNames = useMemo(
    () => [...new Set([...user.curatorGroups, ...getGroups(timetables).map((group) => group.name)])],
    [timetables, user],
  )
  const text = query.toLowerCase().replace(/[\s-]/g, '')
  const shown = groupNames.filter((name) => groups.includes(name) || name.toLowerCase().replaceAll('-', '').includes(text))
  const taken = groups
    .map((name) => ({ name, curator: users.find((other) => other.id !== user.id && other.curatorGroups.includes(name)) }))
    .filter((item) => item.curator)
    .map((item) => `${item.name} (${item.curator.name})`)

  async function handleSubmit(event) {
    event.preventDefault()
    setIsBusy(true)
    setProblem('')
    try {
      await onSave(user, { teacherName, curatorGroups: groups })
      onClose()
    } catch (error) {
      setProblem(getErrorText(t, error))
      setIsBusy(false)
    }
  }

  return (
    <Modal size="md" onClose={isBusy ? () => {} : onClose} labelledBy={titleId}>
      <form className="adm-cabinet" onSubmit={handleSubmit}>
        <h2 id={titleId}>{t('admin.users.workspaceOf', { name: user.name })}</h2>
        <div className="adm-cabinet__body">
          <section>
            <h3>{t('admin.users.teacher')}</h3>
            <p className="adm-quiet">{t('admin.users.teacherHelp')}</p>
            <select className="adm-select" value={teacherName} onChange={(event) => setTeacherName(event.target.value)} aria-label={t('admin.users.teacher')}>
              <option value="">{t('admin.users.notTeacher')}</option>
              {teachers.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </section>
          <section>
            <h3>{t('admin.users.curator')}</h3>
            <p className="adm-quiet">{t('admin.users.curatorHelp')}</p>
            <SearchField value={query} onChange={setQuery} placeholder={t('admin.users.curatorSearch')} />
            <div className="adm-groups" role="group" aria-label={t('admin.users.curator')}>
              {shown.map((name) => (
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
            {taken.length ? <p className="adm-warning">{t('admin.users.takesOver', { list: taken.join(', ') })}</p> : null}
          </section>
          {problem ? (
            <p className="adm-error" role="alert">
              {problem}
            </p>
          ) : null}
        </div>
        <div className="adm-confirm__actions">
          <button type="button" className="adm-button" disabled={isBusy} onClick={onClose}>
            {t('admin.cancel')}
          </button>
          <button type="submit" className="adm-button adm-button--primary" disabled={isBusy}>
            {t('admin.users.save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default CabinetWindow
