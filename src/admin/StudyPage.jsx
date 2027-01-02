import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { fetchAdminStudy, fetchAdminUsers, refreshAdminTimetable } from '../api/aemApi'
import { saveUserCabinet } from '../api/cabinetApi'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { downloadCsv } from '../utils/csv'
import { toDateKey } from '../utils/eventTime'
import { getFacultyName, groupByFaculty } from '../utils/faculty'
import { parseDateKey } from '../utils/timetable'
import { findTutorName, getTutorOf, getTutors, isSameName } from '../utils/tutors'
import { useAdmin } from './AdminContext'
import { matchesText } from './adminEvents'
import { Icon, PageHead, SearchField, SlimButton, Tabs } from './parts'
import PersonPicker from './PersonPicker'

const TABS = ['teachers', 'groups', 'timetable']
const DAY = { day: 'numeric', month: 'short' }

const TEACHER_FILTERS = {
  all: () => true,
  open: (teacher) => teacher.user,
  closed: (teacher) => !teacher.user,
  missing: (teacher) => !teacher.isInTimetable,
}
const GROUP_FILTERS = {
  all: () => true,
  withoutTutor: (group) => !group.tutor,
  empty: (group) => !group.students,
}

const getFileName = (name) => `aem-${name}-${toDateKey(new Date())}.csv`
const countGroups = (teacher) => new Set(teacher.subjects.flatMap((subject) => subject.groups)).size

function useDay() {
  const { languageCode } = useI18n()
  return (value) => formatDisplayDate(value, languageCode, DAY)
}

function FilterTabs({ filters, rows, value, onChange, hidesEmpty = [] }) {
  const { t } = useI18n()
  const options = Object.keys(filters)
    .map((key) => ({ value: key, label: t(`study.${key}`), count: rows.filter(filters[key]).length }))
    .filter((option) => option.count || option.value === value || !hidesEmpty.includes(option.value))
  return <Tabs label={t('study.title')} value={value} onChange={onChange} options={options} />
}

/** What to do with a row: in full on a computer, one short word on a phone. */
function RowButton({ label, shortLabel, isNew, onClick }) {
  const isPhone = useIsPhone()
  return (
    <button type="button" className="adm-button" aria-label={label} onClick={onClick}>
      {isPhone && isNew ? <Icon name="plus" /> : null}
      {isPhone ? shortLabel : label}
    </button>
  )
}

function Teachers({ teachers, sent, users, onSave }) {
  const { t } = useI18n()
  const day = useDay()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [opened, setOpened] = useState(null)

  const rows = useMemo(
    () =>
      teachers.map((teacher) => {
        const people = users.filter((user) => user.isActive && user.teacherName === teacher.name)
        const user = people.find((person) => person.isTeacher)
        return { ...teacher, user, isWaiting: !user && people.length > 0, sent: user && sent[user.id] }
      }),
    [sent, teachers, users],
  )
  const list = rows.filter(
    (row) =>
      TEACHER_FILTERS[filter](row) &&
      matchesText([row.name, row.user?.name, row.user?.email, ...row.subjects.flatMap((subject) => [subject.name, ...subject.groups])], query),
  )

  function handleDownload() {
    downloadCsv(getFileName('teachers'), [
      [t('study.tabs.teachers'), t('admin.people.columns.email'), t('admin.users.lastSeen'), t('cabinet.form.subject'), t('study.tabs.groups')],
      ...list.flatMap((row) =>
        (row.subjects.length ? row.subjects : [{ name: '', groups: [] }]).map((subject) => [
          row.name,
          row.user?.email ?? '',
          (row.user?.lastSeenAt ?? '').slice(0, 10),
          subject.name,
          subject.groups.join(', '),
        ]),
      ),
    ])
  }

  return (
    <>
      <div className="adm-tools">
        <FilterTabs filters={TEACHER_FILTERS} rows={rows} value={filter} onChange={setFilter} hidesEmpty={['missing']} />
        <SearchField value={query} onChange={setQuery} placeholder={t('study.searchTeachers')} />
        <SlimButton icon="download" label={t('admin.downloadList')} disabled={!list.length} onClick={handleDownload} />
      </div>
      {list.length ? null : <p className="adm-empty">{t('admin.nothingFound')}</p>}
      <ul className="adm-list">
        {list.map((row) => (
          <li key={row.name} className="adm-row">
            <div className="adm-row__main">
              <strong>{row.name}</strong>
              {row.isInTimetable ? null : <span className="adm-tag adm-tag--pending">{t('study.missing')}</span>}
              {row.user ? <span className="adm-quiet">{row.user.email}</span> : null}
              {row.subjects.length ? (
                <details>
                  <summary>{t('study.subjects', { subjects: row.subjects.length, groups: countGroups(row) })}</summary>
                  <dl>
                    {row.subjects.map((subject) => (
                      <div key={subject.name}>
                        <dt>{subject.name}</dt>
                        <dd>{subject.groups.join(', ')}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ) : null}
            </div>
            {row.user ? (
              <div className="adm-row__fact">
                {row.sent ? t('study.sent', row.sent) : t('study.neverSent')}
                <span className="adm-quiet">{row.user.lastSeenAt ? t('study.lastSeen', { date: day(row.user.lastSeenAt) }) : t('study.neverSeen')}</span>
              </div>
            ) : (
              <div className="adm-row__actions">
                {row.isWaiting ? (
                  <Link to="/users" className="adm-button adm-button--primary">
                    {t('study.waits')}
                  </Link>
                ) : (
                  <RowButton isNew label={t('study.openFor')} shortLabel={t('admin.users.workspace')} onClick={() => setOpened(row)} />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {opened ? (
        <PersonPicker
          title={t('study.pickTeacher', { name: opened.name })}
          // One account is one professor.
          users={users.filter((user) => !user.isTeacher)}
          onPick={(user) => onSave(user, { teacherName: opened.name }, opened.name)}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </>
  )
}

function Groups({ groups, users, onSave }) {
  const { t } = useI18n()
  const { timetables } = useAdmin()
  const [filter, setFilter] = useState('all')
  const [faculty, setFaculty] = useState('')
  const [query, setQuery] = useState('')
  const [opened, setOpened] = useState(null)

  const rows = useMemo(() => {
    const tutors = getTutors(timetables ?? [])
    return groups.map((group) => {
      const tutor = users.find((user) => user.isActive && user.curatorGroups.includes(group.name))
      const planned = getTutorOf(tutors, group.name)
      return {
        ...group,
        tutor,
        planned,
        isOther: Boolean(tutor && planned) && findTutorName(tutor.name, tutor.curatorGroups, tutors) !== planned,
        people: users.filter((user) => user.isActive && user.studyGroup === group.name).sort((a, b) => a.name.localeCompare(b.name)),
      }
    })
  }, [groups, timetables, users])
  const inFaculty = rows.filter((row) => !faculty || row.name[0] === faculty)
  const list = inFaculty.filter(
    (row) => GROUP_FILTERS[filter](row) && matchesText([row.name, row.tutor?.name, row.planned, ...row.people.map((person) => person.name)], query),
  )

  function handleDownload() {
    downloadCsv(getFileName('groups'), [
      [t('study.tabs.groups'), t('study.faculty'), t('study.studentCount'), t('study.tutorName'), t('admin.people.columns.email'), t('study.plannedTutor')],
      ...list.map((row) => [row.name, getFacultyName(t, row.name[0]), row.students, row.tutor?.name ?? '', row.tutor?.email ?? '', row.planned]),
    ])
  }

  function save(user) {
    const { name, tutor } = opened
    return user
      ? onSave(user, { curatorGroups: [...new Set([...user.curatorGroups, name])] }, name)
      : onSave(tutor, { curatorGroups: tutor.curatorGroups.filter((item) => item !== name) }, name)
  }

  return (
    <>
      <div className="adm-tools">
        <FilterTabs filters={GROUP_FILTERS} rows={inFaculty} value={filter} onChange={setFilter} />
        <select className="adm-select adm-select--short" value={faculty} onChange={(event) => setFaculty(event.target.value)} aria-label={t('study.faculty')}>
          <option value="">{t('study.allFaculties')}</option>
          {groupByFaculty(groups.map((group) => group.name)).map(({ letter }) => (
            <option key={letter} value={letter}>
              {getFacultyName(t, letter)}
            </option>
          ))}
        </select>
        <SearchField value={query} onChange={setQuery} placeholder={t('study.searchGroups')} />
        <SlimButton icon="download" label={t('admin.downloadList')} disabled={!list.length} onClick={handleDownload} />
      </div>
      {list.length ? null : <p className="adm-empty">{t('admin.nothingFound')}</p>}
      <ul className="adm-list">
        {list.map((row) => (
          <li key={row.name} className="adm-row">
            <div className="adm-row__main">
              <strong>{row.name}</strong>
              {row.tutor ? null : <span className="adm-tag adm-tag--pending">{t('study.noTutor')}</span>}
              <span className="adm-quiet">{getFacultyName(t, row.name[0])}</span>
              {row.tutor ? <span className="adm-quiet">{t('study.tutor', { name: row.tutor.name })}</span> : null}
              {row.planned && !(row.tutor && isSameName(row.tutor.name, row.planned)) ? (
                <span className={row.isOther ? 'adm-tag adm-tag--pending' : 'adm-quiet'}>{t('study.planned', { name: row.planned })}</span>
              ) : null}
            </div>
            <div className="adm-row__fact">
              {row.people.length ? (
                <details>
                  <summary>{t('study.students', { count: row.students })}</summary>
                  {row.people.map((person) => person.name).join(', ')}
                </details>
              ) : (
                t('study.empty')
              )}
              {row.students ? <span className="adm-quiet">{t('study.confirmed', { count: row.confirmed })}</span> : null}
            </div>
            <div className="adm-row__actions">
              <RowButton
                isNew={!row.tutor}
                label={t(row.tutor ? 'study.changeTutor' : 'study.assign')}
                shortLabel={t(row.tutor ? 'admin.event.edit' : 'study.tutorName')}
                onClick={() => setOpened(row)}
              />
            </div>
          </li>
        ))}
      </ul>
      {opened ? (
        <PersonPicker
          title={t('study.pickTutor', { name: opened.name })}
          users={users.filter((user) => user.id !== opened.tutor?.id)}
          nobodyText={opened.tutor ? t('study.takeAway') : ''}
          onPick={save}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </>
  )
}

function TimetableState({ study, onRefreshed }) {
  const { languageCode, t } = useI18n()
  const { say } = useAdmin()
  const day = useDay()
  const [isBusy, setIsBusy] = useState(false)
  const { fetchedAt, problems, items } = study.timetable
  const missing = study.teachers.filter((teacher) => !teacher.isInTimetable).map((teacher) => teacher.name)
  const today = toDateKey(new Date())
  const time = (value) => {
    const clock = new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    return `${formatDisplayDate(value, languageCode, { day: 'numeric', month: 'long' })}, ${clock}`
  }

  async function handleRefresh() {
    setIsBusy(true)
    try {
      onRefreshed(await refreshAdminTimetable())
      say(t('study.refreshed'))
    } catch (error) {
      say(t(error.payload?.code === 'edupage_down' ? 'study.edupageDown' : 'admin.failed'), true)
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <>
      <section className="adm-state">
        <div>
          <strong>{fetchedAt ? t('study.updated', { date: time(fetchedAt) }) : t('study.neverUpdated')}</strong>
          <p className="adm-quiet">{t('study.auto')}</p>
        </div>
        <button type="button" className="adm-button adm-button--primary" disabled={isBusy} onClick={handleRefresh}>
          <Icon name="refresh" />
          {t(isBusy ? 'study.refreshing' : 'study.refresh')}
        </button>
      </section>
      <ul className="adm-problems">
        {problems.map((code) => (
          <li key={code} className="adm-warning">
            {t(`study.problems.${code}`)}
          </li>
        ))}
        {missing.length ? <li className="adm-warning">{t('study.missingTeachers', { names: missing.join(', ') })}</li> : null}
        {problems.length || missing.length ? null : <li className="adm-quiet">{t('study.allFine')}</li>}
      </ul>
      <ul className="adm-list">
        {[...items].reverse().map((item) => {
          const isOver = Boolean(item.to) && item.to < today
          return (
            <li key={item.id} className="adm-row">
              <div className="adm-row__main">
                <strong>{item.title}</strong>
                <span className={item.isExam ? 'adm-tag adm-tag--pending' : 'adm-tag adm-tag--live'}>{t(item.isExam ? 'study.exams' : 'study.classes')}</span>
                <span className="adm-quiet">{t('study.contents', item)}</span>
              </div>
              <div className="adm-row__fact">
                {day(parseDateKey(item.from))} – {item.to ? day(parseDateKey(item.to)) : t('study.until')}
                {isOver || item.from <= today ? <span className="adm-quiet">{t(isOver ? 'study.over' : 'study.now')}</span> : null}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Professors, groups and the timetable they come from. */
function StudyPage() {
  const { t } = useI18n()
  const { reload, say } = useAdmin()
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const tab = TABS.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'teachers'

  const load = useCallback(
    () =>
      Promise.all([fetchAdminStudy(), fetchAdminUsers()])
        .then(([study, users]) => {
          setData({ study, users })
          setHasFailed(false)
        })
        .catch(() => setHasFailed(true)),
    [],
  )
  useEffect(() => {
    load()
  }, [load])

  async function save(user, cabinet, name) {
    await saveUserCabinet(user.id, cabinet)
    await load()
    reload()
    say(t('study.done', { name }))
  }

  return (
    <>
      <PageHead title={t('study.title')} />
      <div className="adm-tools">
        <Tabs
          isPages
          label={t('study.title')}
          value={tab}
          onChange={(value) => setSearchParams({ tab: value }, { replace: true })}
          options={TABS.map((value) => ({ value, label: t(`study.tabs.${value}`) }))}
        />
      </div>
      {hasFailed ? (
        <div className="adm-failed" role="alert">
          <span>{t('admin.loadError')}</span>
          <button type="button" className="adm-button" onClick={load}>
            {t('admin.retry')}
          </button>
        </div>
      ) : !data ? (
        <div className="adm-skeleton" aria-label={t('common.loadingPage')} />
      ) : tab === 'teachers' ? (
        <Teachers teachers={data.study.teachers} sent={data.study.sent} users={data.users} onSave={save} />
      ) : tab === 'groups' ? (
        <Groups groups={data.study.groups} users={data.users} onSave={save} />
      ) : (
        <TimetableState
          study={data.study}
          onRefreshed={(study) => {
            setData({ ...data, study })
            reload()
          }}
        />
      )}
    </>
  )
}

export default StudyPage
