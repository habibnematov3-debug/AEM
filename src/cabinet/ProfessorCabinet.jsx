import { useMemo, useState } from 'react'

import { MaterialList, TaskList } from '../components/GroupPosts'
import SectionTabs from '../components/SectionTabs'
import WeekView from '../components/WeekView'
import { useI18n } from '../i18n/LanguageContext'
import SurveyDesk from '../surveys/SurveyDesk'
import { getAudienceName, getTeaching } from '../utils/cabinet'
import FreeRooms from './FreeRooms'
import LessonForm from './LessonForm'
import PostForm from './PostForm'
import TaskAnswers from './TaskAnswers'

const TABS = ['lessons', 'tasks', 'files', 'surveys', 'rooms']
const KIND = { tasks: 'task', files: 'material' }

/** Lessons, homework, files and free rooms of one professor. */
function ProfessorCabinet({ teacherName, tab: linkedTab, onChangeTab, taskId, onOpenTask, surveyId, onOpenSurvey, timetables, events, cabinet, renderOwnActions, say }) {
  const { t } = useI18n()
  const { posts, memberCounts, roomChanges } = cabinet.data
  const [form, setForm] = useState(null)
  const [lesson, setLesson] = useState(null)
  const tab = TABS.includes(linkedTab) ? linkedTab : 'lessons'
  const kind = KIND[tab]

  const teaching = useMemo(() => getTeaching(timetables, teacherName), [timetables, teacherName])
  const audience = useMemo(
    () => [...new Map(teaching.flatMap((item) => item.groups).map((group) => [getAudienceName(group), group])).values()],
    [teaching],
  )
  const selection = useMemo(() => ({ kind: 'teacher', name: teacherName }), [teacherName])
  const changes = posts.filter((post) => post.kind === 'change')
  const shown = posts.filter((post) => post.kind === kind)
  const waiting = posts.reduce((sum, post) => sum + (post.counts?.waiting ?? 0), 0)
  const openTask = tab === 'tasks' && posts.find((post) => post.counts && String(post.id) === taskId)
  const renderActions = (post) => renderOwnActions(post, () => setForm({ kind: post.kind, post }))

  async function save(post, id) {
    await cabinet.save(post, id)
    say(t(id ? 'cabinet.saved' : post.kind === 'change' ? 'cabinet.change.done' : 'cabinet.sent'))
  }

  return (
    <>
      <div className="cab-bar">
        <SectionTabs
          label={t('cabinet.sections')}
          value={tab}
          onChange={onChangeTab}
          tabs={TABS.map((value) => ({ value, label: t(`cabinet.tabs.${value}`), count: value === 'tasks' ? waiting : 0 }))}
        />
        {kind && teaching.length && !openTask ? (
          <button type="button" className="button button--primary" onClick={() => setForm({ kind })}>
            {t(`cabinet.${tab}.add`)}
          </button>
        ) : null}
        {tab === 'surveys' && audience.length && !surveyId ? (
          <button type="button" className="button button--primary" onClick={() => onOpenSurvey('new')}>
            {t('surveys.staff.add')}
          </button>
        ) : null}
      </div>

      {tab === 'lessons' ? <WeekView timetables={timetables} selection={selection} changes={changes} onOpenLesson={setLesson} hasToday /> : null}
      {openTask ? (
        <TaskAnswers key={openTask.id} task={openTask} onCounts={cabinet.setCounts} onClose={() => onOpenTask('')} say={say} />
      ) : tab === 'tasks' ? (
        <TaskList tasks={shown} renderActions={renderActions} onOpen={(task) => onOpenTask(task.id)} />
      ) : null}
      {tab === 'files' ? <MaterialList materials={shown} isOwn renderActions={renderActions} /> : null}
      {tab === 'surveys' ? (
        <SurveyDesk role="teacher" audience={audience} memberCounts={memberCounts} openId={surveyId} onOpen={onOpenSurvey} say={say} />
      ) : null}
      {tab === 'rooms' ? <FreeRooms timetables={timetables} events={events} roomChanges={roomChanges} /> : null}

      {form ? (
        <PostForm
          kind={form.kind}
          post={form.post}
          teaching={teaching}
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
          onClose={() => setLesson(null)}
        />
      ) : null}
    </>
  )
}

export default ProfessorCabinet
