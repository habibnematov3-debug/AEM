import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import PageSEO from '../components/PageSEO'
import { useNotice } from '../hooks/useNotice'
import { useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { getCabinetPage, hasCabinet } from '../utils/cabinet'
import CardMenu from './CardMenu'
import CuratorCabinet from './CuratorCabinet'
import FormWindow from './FormWindow'
import Notice from './Notice'
import ProfessorCabinet from './ProfessorCabinet'
import { useCabinet } from './useCabinet'
import '../styles/events-wall.css'
import '../styles/timetable.css'
import '../styles/group-posts.css'
import './cabinet.css'

/**
 * One address for professors and tutors (called curators in the code). Each sees only their own part; a
 * person who is both switches between the two at the top.
 */
function CabinetPage({ currentUser, events, onRefreshUser }) {
  const { t } = useI18n()
  const { isTeacher, teacherName, curatorGroups, tutorRequest } = currentUser
  const isWaiting = Boolean(teacherName || tutorRequest?.length)
  const isOpen = hasCabinet(currentUser)

  useEffect(() => {
    if (!isOpen) onRefreshUser()
  }, [isOpen, onRefreshUser])

  return (
    <div className="tt-page cab-page">
      <PageSEO title={t('cabinet.title')} description={t('cabinet.noneHelp')} path="/cabinet" noindex />
      {isOpen ? (
        <Cabinet user={currentUser} teacherName={isTeacher ? teacherName : ''} curatorGroups={curatorGroups} events={events} />
      ) : (
        <section className="wall-message">
          {/* Somebody who has asked waits for an administrator. */}
          <h1>{t(isWaiting ? 'groupStep.teacherSent' : 'cabinet.none')}</h1>
          <p>{t(isWaiting ? 'groupStep.teacherSentHelp' : 'cabinet.noneHelp')}</p>
        </section>
      )}
    </div>
  )
}

function Cabinet({ user, teacherName, curatorGroups, events }) {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const { timetables, hasFailed: hasNoTimetable, retry: retryTimetable } = useTimetables()
  const cabinet = useCabinet()
  const { notice, say } = useNotice()
  const [leaving, setLeaving] = useState(null)

  const isBoth = Boolean(teacherName) && curatorGroups.length > 0
  const role = !teacherName || (isBoth && searchParams.get('as') === 'curator') ? 'curator' : 'professor'
  const linkedGroup = searchParams.get('group')
  const groupName = curatorGroups.includes(linkedGroup) ? linkedGroup : curatorGroups[0]

  function go(values, { isStep = false } = {}) {
    const next = { ...(role === 'curator' && isBoth ? { as: 'curator' } : {}), ...(linkedGroup ? { group: linkedGroup } : {}), ...values }
    // Opening a survey or homework is a step the browser's Back button can undo.
    setSearchParams(next, { replace: !isStep })
  }

  const renderOwnActions = (post, onEdit) => (
    <CardMenu
      title={post.title}
      items={[
        ...(onEdit ? [{ label: t('cabinet.edit'), onClick: onEdit }] : []),
        { label: t('cabinet.remove'), onClick: () => setLeaving(post), isDanger: true },
      ]}
    />
  )

  const shared = {
    user,
    isBoth,
    timetables,
    events,
    cabinet,
    say,
    renderOwnActions,
    tab: searchParams.get('tab'),
    onChangeTab: (tab) => go({ tab }),
    onOpenSection: (tab) => {
      go({ tab }, { isStep: true })
      window.scrollTo(0, 0)
    },
    taskId: searchParams.get('task') ?? '',
    onOpenTask: (task) => {
      go({ tab: 'tasks', ...(task ? { task } : {}) }, { isStep: true })
      window.scrollTo(0, 0)
    },
    surveyId: searchParams.get('survey') ?? '',
    postId: searchParams.get('post') ?? '',
    onOpenMessage: (post) => go({ tab: 'messages', group: post.audience[0].name, post: post.id }, { isStep: true }),
    onOpenSurvey: (survey, { isStep = true } = {}) => go({ tab: 'surveys', ...(survey ? { survey } : {}) }, { isStep }),
  }

  const isAboutAll = ['home', 'surveys', null].includes(shared.tab)
  // A few groups fit a heading; a tutor may have twenty.
  const hasMany = curatorGroups.length > 3
  const allGroups = hasMany ? user.name : curatorGroups.join(', ')

  return (
    <>
      {/* Phones have the name of the page in the top line, so only the switch between the roles is left here. */}
      <header className={getCabinetPage(searchParams) ? 'tt-head cab-head cab-head--inner' : 'tt-head cab-head'}>
        {/* The first page and surveys are about all of the tutor's groups, the other sections show one. */}
        <h1 className="in-top-line">{role === 'professor' ? teacherName : isAboutAll ? allGroups : groupName}</h1>
        {isBoth ? (
          <div className="segmented tt-head__actions" data-tour="roles" role="group" aria-label={t('cabinet.roles')}>
            {['professor', 'curator'].map((item) => (
              <button key={item} type="button" aria-pressed={role === item} onClick={() => setSearchParams(item === 'curator' ? { as: 'curator' } : {}, { replace: true })}>
                {t(`cabinet.${item}`)}
              </button>
            ))}
          </div>
        ) : (
          <span className="tt-quiet">{role === 'curator' && hasMany ? t('cabinet.curatorOf', { count: curatorGroups.length }) : t(`cabinet.${role}`)}</span>
        )}
      </header>

      {cabinet.hasFailed || hasNoTimetable ? (
        <div className="tt-empty" role="alert">
          <p>{t('cabinet.loadFailed')}</p>
          <button
            type="button"
            className="button button--outline button--small"
            onClick={() => {
              if (hasNoTimetable) retryTimetable()
              cabinet.reload()
            }}
          >
            {t('common.retry')}
          </button>
        </div>
      ) : !cabinet.data || !timetables ? (
        <div className="tt-loading" role="status">
          {t('common.loadingPage')}
        </div>
      ) : role === 'professor' ? (
        <ProfessorCabinet {...shared} teacherName={teacherName} />
      ) : (
        <CuratorCabinet {...shared} groups={curatorGroups} groupName={groupName} onChangeGroup={(group) => go({ group, tab: shared.tab })} onOpenGroup={(group) => go({ group, tab: 'group' }, { isStep: true })} />
      )}

      {leaving ? (
        <FormWindow
          size="md"
          isDanger
          title={t('cabinet.deletePost', { title: leaving.title })}
          subtitle={leaving.counts?.handedIn ? t('cabinet.answer.deleteHelp', { count: leaving.counts.handedIn }) : t('cabinet.deletePostHelp')}
          submitLabel={t('cabinet.remove')}
          onSubmit={async () => {
            await cabinet.remove(leaving)
            say(t('cabinet.deleted'))
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
      <Notice notice={notice} />
    </>
  )
}

export default CabinetPage
