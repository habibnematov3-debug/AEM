import { useCallback, useEffect, useMemo, useState } from 'react'

import { fetchAdminUsers, updateAdminUser } from '../api/aemApi'
import { saveUserCabinet } from '../api/cabinetApi'
import CardMenu from '../cabinet/CardMenu'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getErrorText } from '../utils/cabinet'
import { downloadCsv } from '../utils/csv'
import { useAdmin } from './AdminContext'
import { matchesText } from './adminEvents'
import { getTutors } from '../utils/tutors'
import CabinetWindow from './CabinetWindow'
import { PageHead, SearchField, SlimButton, Tabs } from './parts'
import TutorRequest from './TutorRequest'

const FILTERS = {
  all: () => true,
  admins: (user) => user.role === 'admin',
  filterStaff: (user) => user.isTeacher || user.curatorGroups.length > 0,
  blocked: (user) => !user.isActive,
}
const newest = (field) => (a, b) => String(b[field] ?? '').localeCompare(String(a[field] ?? ''))
const SORTS = {
  sortNew: newest('createdAt'),
  sortActive: newest('lastSeenAt'),
  sortName: (a, b) => a.name.localeCompare(b.name),
}
const PAGE_SIZE = 50

const getAccess = (user) => (user.isSuperAdmin ? 'superAdmin' : user.role === 'admin' ? 'admin' : 'user')
// What each choice is called on the server, and the question asked before it.
const ACCESS = {
  user: { role: 'student', question: 'removeAdmin' },
  admin: { role: 'admin', question: 'makeAdmin' },
  superAdmin: { role: 'super_admin', question: 'makeSuperAdmin' },
}

/** Who it is: photo, name, group, email and the cabinets they have. */
function Person({ user, tags, children }) {
  const { t } = useI18n()
  return (
    <div className="adm-person">
      {user.profileImageUrl ? <img src={user.profileImageUrl} alt="" /> : <span aria-hidden="true">{user.name.trim().charAt(0).toUpperCase() || '?'}</span>}
      <div>
        <strong>{user.name}</strong> {user.studyGroup ? <span className="adm-tag">{user.studyGroup}</span> : null} {tags}
        <span className="adm-quiet">{user.email}</span>
        {user.isTeacher ? (
          <span className="adm-quiet">
            {t('admin.users.tagTeacher')}: {user.teacherName}
          </span>
        ) : null}
        {user.curatorGroups.length ? (
          <span className="adm-quiet">{t('admin.users.tagCurator', { groups: user.curatorGroups.join(', ') })}</span>
        ) : null}
        {children}
      </div>
    </div>
  )
}

function UsersPage() {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const { ask, attempt, currentUser, reload, say, timetables } = useAdmin()
  const tutors = useMemo(() => getTutors(timetables ?? []), [timetables])
  const [users, setUsers] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('sortNew')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [opened, setOpened] = useState(null)

  const load = useCallback(() => {
    fetchAdminUsers()
      .then((list) => {
        setUsers(list)
        setHasFailed(false)
      })
      .catch(() => setHasFailed(true))
  }, [])
  useEffect(load, [load])

  const list = useMemo(
    () =>
      (users ?? [])
        .filter((user) => FILTERS[filter](user) && matchesText([user.name, user.email, user.studyGroup, user.teacherName, ...user.curatorGroups], query))
        .sort(SORTS[sort]),
    [filter, query, sort, users],
  )

  const date = (value) => formatDisplayDate(value, languageCode, { day: 'numeric', month: 'short', year: 'numeric' })
  const roleText = (user) => t(`admin.users.${user.isOwner ? 'owner' : getAccess(user)}`)

  function change(user, updates, titleKey) {
    const save = () =>
      attempt(async () => {
        const result = await updateAdminUser(user.id, updates)
        setUsers((current) => current.map((row) => (row.id === result.user.id ? result.user : row)))
        say(t('admin.users.saved', { name: user.name }))
      })
    if (!titleKey) return save()
    ask({
      title: t(`admin.users.${titleKey}Title`, { name: user.name }),
      text: <p>{t(`admin.users.${titleKey}Text`)}</p>,
      action: t(`admin.users.${titleKey}`),
      danger: !titleKey.startsWith('make'),
      onConfirm: save,
    })
    return undefined
  }

  const active = (users ?? []).filter((user) => user.isActive)
  const requests = active.filter((user) => user.teacherName && !user.isTeacher)
  const tutorRequests = active.filter((user) => user.tutorRequest.length)

  /** Groups may leave another tutor, so the list is read again. */
  async function saveCabinet(user, cabinet) {
    await saveUserCabinet(user.id, cabinet)
    load()
    reload()
    say(t('admin.users.saved', { name: user.name }))
  }

  const answerRequest = (user, answer) =>
    saveCabinet(user, answer).catch((error) => {
      say(getErrorText(t, error), true)
      load()
    })

  function handleDownload() {
    downloadCsv(`aem-users-${new Date().toISOString().slice(0, 10)}.csv`, [
      [t('admin.people.columns.name'), t('admin.people.columns.group'), t('admin.people.columns.email'), t('admin.users.role'), t('admin.users.joinedSite'), t('admin.users.lastSeen')],
      ...list.map((user) => [
        user.name,
        user.studyGroup,
        user.email,
        user.isActive ? roleText(user) : t('admin.users.blockedTag'),
        (user.createdAt ?? '').slice(0, 10),
        (user.lastSeenAt ?? '').slice(0, 10),
      ]),
    ])
  }

  function describe(user) {
    const isMe = user.id === currentUser.id
    const access = getAccess(user)
    const canChange = !isMe && !user.isOwner && (currentUser.isOwner || access !== 'superAdmin')
    return {
      isMe,
      access,
      canChange,
      choices: Object.keys(ACCESS).filter((value) => value !== 'superAdmin' || currentUser.isOwner),
      giveAccess: (value) => change(user, { role: ACCESS[value].role }, ACCESS[value].question),
      block: {
        label: t(user.isActive ? 'admin.users.block' : 'admin.users.unblock'),
        isDanger: user.isActive,
        onClick: () => change(user, { is_active: !user.isActive }, user.isActive ? 'block' : ''),
      },
      accessTag: (
        <span className={access === 'user' ? 'adm-tag' : 'adm-tag adm-tag--live'}>
          {roleText(user)}
          {isMe ? ` (${t('admin.users.you')})` : ''}
        </span>
      ),
      blockedTag: user.isActive ? null : <span className="adm-tag adm-tag--rejected">{t('admin.users.blockedTag')}</span>,
    }
  }

  /** On a phone: one short row, and everything one can do behind three dots. */
  function renderRow(user) {
    const { isMe, access, canChange, choices, giveAccess, block, accessTag, blockedTag } = describe(user)
    const facts = [
      user.isOnline ? t('admin.users.online') : user.lastSeenAt ? t('study.lastSeen', { date: date(user.lastSeenAt) }) : t('study.neverSeen'),
      user.joinedEventsCount ? t('admin.users.joined', { count: user.joinedEventsCount }) : '',
      user.createdEventsCount ? t('admin.users.created', { count: user.createdEventsCount }) : '',
    ]
    return (
      <li key={user.id} className="adm-user">
        <Person
          user={user}
          tags={
            <>
              {access !== 'user' || isMe ? accessTag : null} {blockedTag}
            </>
          }
        >
          <span className="adm-quiet">{facts.filter(Boolean).join(', ')}</span>
        </Person>
        <CardMenu
          title={user.name}
          items={[
            ...(timetables ? [{ label: t('admin.users.workspace'), onClick: () => setOpened(user) }] : []),
            ...(canChange
              ? [
                  ...choices.filter((value) => value !== access).map((value) => ({ label: t(`admin.users.${ACCESS[value].question}`), onClick: () => giveAccess(value) })),
                  block,
                ]
              : []),
          ]}
        />
      </li>
    )
  }

  return (
    <>
      <PageHead title={t('admin.users.title')}>
        <SlimButton icon="download" label={t('admin.downloadList')} disabled={!list.length} onClick={handleDownload} />
      </PageHead>

      {requests.length || tutorRequests.length ? (
        <section className="adm-requests">
          <h2>{t('admin.users.requests')}</h2>
          <ul>
            {requests.map((user) => (
              <li key={user.id}>
                <div>
                  <strong>{user.name}</strong>
                  <p>{t('admin.users.requestText', { email: user.email, teacher: user.teacherName })}</p>
                </div>
                <div className="adm-requests__actions">
                  <button type="button" className="adm-button" onClick={() => answerRequest(user, { teacherName: '' })}>
                    {t('admin.users.decline')}
                  </button>
                  <button type="button" className="adm-button adm-button--primary" onClick={() => answerRequest(user, { teacherName: user.teacherName })}>
                    {t('admin.users.confirm')}
                  </button>
                </div>
              </li>
            ))}
            {tutorRequests.map((user) => (
              <TutorRequest key={`${user.id} ${user.tutorRequest.join()}`} user={user} users={users} tutors={tutors} onAnswer={answerRequest} />
            ))}
          </ul>
        </section>
      ) : null}

      <div className="adm-tools">
        <Tabs
          label={t('admin.users.role')}
          value={filter}
          onChange={setFilter}
          options={Object.keys(FILTERS).map((value) => ({
            value,
            label: t(`admin.users.${value}`),
            count: (users ?? []).filter(FILTERS[value]).length,
          }))}
        />
        <select className="adm-select" value={sort} onChange={(event) => setSort(event.target.value)} aria-label={t('admin.users.sort')}>
          {Object.keys(SORTS).map((key) => (
            <option key={key} value={key}>
              {t(`admin.users.${key}`)}
            </option>
          ))}
        </select>
        <SearchField value={query} onChange={setQuery} placeholder={t('admin.users.search')} />
      </div>
      {currentUser.isOwner || isPhone ? null : <p className="adm-quiet">{t('admin.users.ownerOnly')}</p>}

      {hasFailed ? (
        <div className="adm-failed" role="alert">
          <span>{t('admin.loadError')}</span>
          <button type="button" className="adm-button" onClick={load}>
            {t('admin.retry')}
          </button>
        </div>
      ) : !users ? (
        <div className="adm-skeleton" aria-label={t('common.loadingPage')} />
      ) : list.length && isPhone ? (
        <ul className="adm-list">{list.slice(0, limit).map(renderRow)}</ul>
      ) : list.length ? (
        <table className="adm-table adm-table--users">
          <thead>
            <tr>
              <th>{t('admin.users.person')}</th>
              <th>{t('admin.users.role')}</th>
              <th>{t('admin.users.activity')}</th>
              <th>{t('admin.users.lastSeen')}</th>
              <th>
                <span className="sr-only">{t('admin.menu')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((user) => {
              const { access, canChange, choices, giveAccess, block, accessTag, blockedTag } = describe(user)
              return (
                <tr key={user.id}>
                  <td className="adm-table__main">
                    <Person user={user} />
                  </td>
                  <td>
                    {canChange ? (
                      <select
                        className="adm-select"
                        value={access}
                        aria-label={`${t('admin.users.role')}: ${user.name}`}
                        onChange={(event) => giveAccess(event.target.value)}
                      >
                        {choices.map((value) => (
                          <option key={value} value={value}>
                            {t(`admin.users.${value}`)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      accessTag
                    )}
                    {blockedTag}
                  </td>
                  <td className="adm-table__nowrap">
                    {t('admin.users.joined', { count: user.joinedEventsCount })}
                    <span className="adm-quiet">{t('admin.users.created', { count: user.createdEventsCount })}</span>
                  </td>
                  <td className="adm-table__nowrap">
                    {user.isOnline ? t('admin.users.online') : user.lastSeenAt ? date(user.lastSeenAt) : t('admin.users.never')}
                    <span className="adm-quiet">
                      {t('admin.users.joinedSite')}: {date(user.createdAt)}
                    </span>
                  </td>
                  <td className="adm-table__actions">
                    <button type="button" className="adm-button" disabled={!timetables} onClick={() => setOpened(user)} aria-label={t('admin.users.workspaceOf', { name: user.name })}>
                      {t('admin.users.workspace')}
                    </button>
                    {canChange ? (
                      <button type="button" className={block.isDanger ? 'adm-button adm-button--danger-quiet' : 'adm-button'} onClick={block.onClick}>
                        {block.label}
                      </button>
                    ) : null}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : (
        <p className="adm-empty">{t('admin.nothingFound')}</p>
      )}

      {list.length > limit ? (
        <button type="button" className="adm-button adm-more" onClick={() => setLimit(limit + PAGE_SIZE)}>
          {t('admin.showMore', { count: list.length - limit })}
        </button>
      ) : null}

      {opened ? <CabinetWindow user={opened} users={users} timetables={timetables} onSave={saveCabinet} onClose={() => setOpened(null)} /> : null}
    </>
  )
}

export default UsersPage
