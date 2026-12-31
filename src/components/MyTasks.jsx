import { useState } from 'react'

import { downloadAnswerFile } from '../api/cabinetApi'
import Notice from '../cabinet/Notice'
import { useNotice } from '../hooks/useNotice'
import { formatMoment } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { isPastDue, needsNewAnswer, sortMyTasks } from '../utils/cabinet'
import AnswerForm from './AnswerForm'
import { FileList, PostCard, PostText } from './GroupPosts'

/** What the student handed in and what the professor said about it. */
function MyAnswer({ task, onOpen }) {
  const { languageCode, t } = useI18n()
  const { answer } = task

  if (!answer) {
    return (
      <div className="answer-start">
        <button type="button" className="button button--primary button--small" onClick={onOpen}>
          {t('cabinet.answer.submit')}
        </button>
        {isPastDue(task) ? <span>{t('cabinet.answer.overdue')}</span> : null}
      </div>
    )
  }

  const isGraded = answer.grade !== null
  return (
    <div className="answer">
      <div className="answer__head">
        <p>
          <strong>{t('cabinet.answer.sentAt', { when: formatMoment(answer.submittedAt, languageCode) })}</strong>
          {answer.isLate ? <em className="answer__late">{t('cabinet.answer.late')}</em> : null}
        </p>
        {isGraded ? (
          <p className="answer__grade" aria-label={t('cabinet.answer.gradeOf', { grade: answer.grade })}>
            {answer.grade}
            <small> / 100</small>
          </p>
        ) : (
          <button type="button" className={`button button--small ${needsNewAnswer(answer) ? 'button--primary' : 'button--outline'}`} onClick={onOpen}>
            {t(needsNewAnswer(answer) ? 'cabinet.answer.again' : 'cabinet.answer.replace')}
          </button>
        )}
      </div>
      {answer.note ? <PostText text={answer.note} /> : null}
      <FileList files={answer.files} download={downloadAnswerFile} />
      {answer.feedback ? (
        <div className="answer__feedback">
          <strong>{t('cabinet.answer.feedback')}</strong>
          <PostText text={answer.feedback} />
        </div>
      ) : null}
    </div>
  )
}

/** A student's homework: what is still to do, what is handed in, and the rest folded away. */
function MyTasks({ tasks, onAnswer }) {
  const { t } = useI18n()
  const [openId, setOpenId] = useState(null)
  const { notice, say } = useNotice()
  const { todo, done, past } = sortMyTasks(tasks)
  const openTask = tasks.find((task) => task.id === openId)

  function handleSent(answer) {
    onAnswer(openTask.id, answer)
    say(t('cabinet.answer.sent'))
  }

  const renderList = (list) => (
    <ul className="posts">
      {list.map((task) => (
        <PostCard key={task.id} post={task}>
          {task.takesAnswers ? <MyAnswer task={task} onOpen={() => setOpenId(task.id)} /> : null}
        </PostCard>
      ))}
    </ul>
  )

  if (!tasks.length) return <p className="tt-empty">{t('cabinet.tasks.empty')}</p>
  return (
    <>
      {todo.length ? renderList(todo) : <p className="tt-empty">{t('cabinet.tasks.emptyOpen')}</p>}
      {done.length ? (
        <details className="posts-past" open>
          <summary>{t('cabinet.answer.done', { count: done.length })}</summary>
          {renderList(done)}
        </details>
      ) : null}
      {past.length ? (
        <details className="posts-past">
          <summary>{t('cabinet.tasks.past', { count: past.length })}</summary>
          {renderList(past)}
        </details>
      ) : null}
      {openTask ? <AnswerForm key={openTask.id} task={openTask} onSent={handleSent} onClose={() => setOpenId(null)} /> : null}
      <Notice notice={notice} />
    </>
  )
}

export default MyTasks
