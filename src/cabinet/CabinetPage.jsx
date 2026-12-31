import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import PageSEO from '../components/PageSEO'
import { useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { hasCabinet } from '../utils/cabinet'
import CuratorCabinet from './CuratorCabinet'
import FormWindow from './FormWindow'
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
        <Cabinet teacherName={isTeacher ? teacherName : ''} curatorGroups={curatorGroups} events={events} />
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

function Cabinet({ teacherName, curatorGroups, events }) {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const { timetables, hasFailed: hasNoTimetable, retry: retryTimetable } = useTimetables()
  const cabinet = useCabinet()
  const [notice, setNotice] = useState(null)
  const [leaving, setLeaving] = useState(null)

  const isBoth = Boolean(teacherName) && curatorGroups.length > 0
  const role = !teacherName || (isBoth && searchParams.get('as') === 'curator') ? 'curator' : 'professor'
  const linkedGroup = searchParams.get('group')
  const groupName = curatorGroups.includes(linkedGroup) ? linkedGroup : curatorGroups[0]

  const say = useCallback((text, isError = false) => setNotice({ text, isError, id: Date.now() }), [])
  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  function go(values, { isStep = false } = {}) {
    const next = { ...(role === 'curator' && isBoth ? { as: 'curator' } : {}), ...(linkedGroup ? { group: linkedGroup } : {}), ...values }
    // Opening a survey is a step the browser's Back button can undo.
    setSearchParams(next, { replace: !isStep })
  }

  const renderOwnActions = (post, onEdit) => (
    <>
      {onEdit ? (
        <button type="button" onClick={onEdit}>
          {t('cabinet.edit')}
        </button>
      ) : null}
      <button type="button" onClick={() => setLeaving(post)}>
        {t('cabinet.remove')}
      </button>
    </>
  )

  const shared = {
    timetables,
    events,
    cabinet,
    say,
    renderOwnActions,
    tab: searchParams.get('tab'),
    onChangeTab: (tab) => go({ tab }),
    surveyId: searchParams.get('survey') ?? '',
    onOpenSurvey: (survey) => go({ tab: 'surveys', ...(survey ? { survey } : {}) }, { isStep: true }),
  }

  return (
    <>
      <header className="tt-head">
        {/* Surveys go to any of the tutor's groups, the other sections show one. */}
        <h1>{role === 'professor' ? teacherName : shared.tab === 'surveys' ? curatorGroups.join(', ') : groupName}</h1>
        {isBoth ? (
          <div className="segmented tt-head__actions" role="group" aria-label={t('cabinet.roles')}>
            {['professor', 'curator'].map((item) => (
              <button key={item} type="button" aria-pressed={role === item} onClick={() => setSearchParams(item === 'curator' ? { as: 'curator' } : {}, { replace: true })}>
                {t(`cabinet.${item}`)}
              </button>
            ))}
          </div>
        ) : (
          <span className="tt-quiet">{t(`cabinet.${role}`)}</span>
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
        <CuratorCabinet {...shared} groups={curatorGroups} groupName={groupName} onChangeGroup={(group) => go({ group, tab: shared.tab ?? 'group' })} />
      )}

      {leaving ? (
        <FormWindow
          size="md"
          isDanger
          title={t('cabinet.deletePost', { title: leaving.title })}
          subtitle={t('cabinet.deletePostHelp')}
          submitLabel={t('cabinet.remove')}
          onSubmit={async () => {
            await cabinet.remove(leaving)
            say(t('cabinet.deleted'))
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
      <div className="cab-notice-area" role="status">
        {notice ? (
          <p key={notice.id} className={notice.isError ? 'cab-notice cab-notice--error' : 'cab-notice'}>
            {notice.text}
          </p>
        ) : null}
      </div>
    </>
  )
}

export default CabinetPage
