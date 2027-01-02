import { useMemo, useState } from 'react'

import { MaterialList, TaskList } from '../components/GroupPosts'
import SectionTabs from '../components/SectionTabs'
import WeekView from '../components/WeekView'
import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import SurveyDesk from '../surveys/SurveyDesk'
import { getAudienceName, getTeaching } from '../utils/cabinet'
import FreeRooms from './FreeRooms'
import LessonForm from './LessonForm'
import PostForm from './PostForm'
import ProfessorHome from './ProfessorHome'
import TaskAnswers from './TaskAnswers'

const TABS = ['home', 'lessons', 'tasks', 'files']
// Opened from the first page; they are needed too seldom for a tab.
const PAGES = ['surveys', 'rooms']
const KIND = { tasks: 'task', files: 'material' }
const LABELS = { lessons: 'cabinet.tabs.week' }

/** The first page, the week, homework and files of one professor. */
function ProfessorCabinet({ user, isBoth, teacherName, tab: linkedTab, onChangeTab, onOpenSection, taskId, onOpenTask, surveyId, onOpenSurvey, timetables, events, cabinet, renderOwnActions, say }) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  const { posts, memberCounts, roomChanges } = cabinet.data
  const [form, setForm] = useState(null)
  const [lesson, setLesson] = useState(null)
  const tab = [...TABS, ...PAGES].includes(linkedTab) ? linkedTab : 'home'
  const kind = KIND[tab]

  const teaching = useMemo(() => getTeaching(timetables, teacherName), [timetables, teacherName])
  const audience = useMemo(
    () => [...new Map(teaching.flatMap((item) => item.groups).map((group) => [getAudienceName(group), group])).values()],
    [teaching],
  )
  const selection = useMemo(() => ({ kind: 'teacher', name: teacherName }), [teacherName])
  const changes = posts.filter((post) => post.kind === 'change')
  const tasks = posts.filter((post) => post.kind === 'task')
  const waiting = posts.reduce((sum, post) => sum + (post.counts?.waiting ?? 0), 0)
  const openTask = tab === 'tasks' && posts.find((post) => post.counts && String(post.id) === taskId)
  const canSend = teaching.length > 0
  const renderActions = (post) => renderOwnActions(post, () => setForm({ kind: post.kind, post }))
  const addButton = kind && canSend ? (
    <button type="button" className="button button--primary" onClick={() => setForm({ kind })}>
      {t(`cabinet.${tab}.add`)}
    </button>
  ) : null

  async function save(post, id) {
    await cabinet.save(post, id)
    say(t(id ? 'cabinet.saved' : post.kind === 'change' ? 'cabinet.change.done' : 'cabinet.sent'))
  }

  return (
    <>
      {/* Homework being checked and an open survey have a way back of their own. */}
      {openTask || (tab === 'surveys' && surveyId) ? null : PAGES.includes(tab) ? (
        <div className="cab-bar">
          {/* On phones the top line has the name and the arrow. */}
          {isPhone ? null : (
            <div className="cab-sub">
              <button type="button" className="cab-back" onClick={() => onChangeTab('home')} aria-label={t('cabinet.back')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </button>
              <h2>{t(tab === 'rooms' ? 'cabinet.quick.room' : 'cabinet.tabs.surveys')}</h2>
            </div>
          )}
          {tab === 'surveys' && audience.length ? (
            <button type="button" className="button button--primary" onClick={() => onOpenSurvey('new')}>
              {t('surveys.staff.add')}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="cab-bar">
          <SectionTabs
            label={t('cabinet.sections')}
            value={tab}
            onChange={onChangeTab}
            tabs={TABS.map((value) => ({ value, label: t(LABELS[value] ?? `cabinet.tabs.${value}`), count: value === 'tasks' ? waiting : 0 }))}
          />
          {(tab === 'tasks' && tasks.length) || (tab === 'files' && posts.some((post) => post.kind === 'material')) ? addButton : null}
        </div>
      )}

      {tab === 'home' ? (
        <ProfessorHome
          user={user}
          teacherName={teacherName}
          isBoth={isBoth}
          timetables={timetables}
          tasks={tasks}
          changes={changes}
          canSend={canSend}
          onAdd={setForm}
          onOpenSection={onOpenSection}
          onOpenTask={onOpenTask}
          onOpenLesson={setLesson}
        />
      ) : null}
      {tab === 'lessons' ? <WeekView timetables={timetables} selection={selection} changes={changes} onOpenLesson={setLesson} /> : null}
      {openTask ? (
        <TaskAnswers key={openTask.id} task={openTask} onCounts={cabinet.setCounts} onClose={() => onOpenTask('')} say={say} />
      ) : tab === 'tasks' ? (
        <TaskList tasks={tasks} renderActions={renderActions} onOpen={(task) => onOpenTask(task.id)} emptyAction={addButton} />
      ) : null}
      {tab === 'files' ? (
        <MaterialList materials={posts.filter((post) => post.kind === 'material')} isOwn renderActions={renderActions} emptyAction={addButton} />
      ) : null}
      {tab === 'surveys' ? (
        <SurveyDesk role="teacher" audience={audience} memberCounts={memberCounts} openId={surveyId} onOpen={onOpenSurvey} say={say} />
      ) : null}
      {tab === 'rooms' ? <FreeRooms timetables={timetables} events={events} roomChanges={roomChanges} /> : null}

      {form ? (
        <PostForm
          kind={form.kind}
          post={form.post}
          teaching={teaching}
          startSubject={form.subject}
          startGroups={form.groups}
          timetables={timetables}
          teacherName={teacherName}
          memberCounts={memberCounts}
          onSave={save}
          onClose={() => setForm(null)}
        />
      ) : null}
      {lesson ? (
        <LessonForm
          lesson={lesson}
          timetables={timetables}
          teacherName={teacherName}
          events={events}
          roomChanges={roomChanges}
          memberCounts={memberCounts}
          onSave={save}
          onUndo={async (post) => {
            await cabinet.remove(post)
            say(t('cabinet.change.done'))
          }}
          onSend={(values) => {
            setLesson(null)
            setForm(values)
          }}
          onClose={() => setLesson(null)}
        />
      ) : null}
    </>
  )
}

export default ProfessorCabinet
