import { useCallback, useEffect, useState } from 'react'

import { downloadAnswerFile, fetchAnswers, gradeAnswer } from '../api/cabinetApi'
import { FileList, PostText } from '../components/GroupPosts'
import SectionTabs from '../components/SectionTabs'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate, formatMoment } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { countAnswers, getErrorText, refuse } from '../utils/cabinet'
import { parseDateKey } from '../utils/timetable'

const FILTERS = {
  waiting: ({ answer }) => answer && !answer.isChecked,
  checked: ({ answer }) => answer?.isChecked,
  missing: ({ answer }) => !answer,
}

function readGrade(text) {
  if (!text.trim()) return null
  const grade = Number(text)
  if (!Number.isInteger(grade) || grade < 0 || grade > 100) refuse('grade_invalid')
  return grade
}

/** One student's homework with the grade beside it. On phones a comment is written only when it is needed. */
function AnswerCard({ student, onSave }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const { answer } = student
  const oldGrade = answer.grade === null ? '' : String(answer.grade)
  const [grade, setGrade] = useState(oldGrade)
  const [feedback, setFeedback] = useState(answer.feedback)
  const [isCommenting, setIsCommenting] = useState(Boolean(answer.feedback))
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const isSame = answer.isChecked && grade.trim() === oldGrade && feedback.trim() === answer.feedback

  async function handleSubmit(event) {
    event.preventDefault()
    setIsBusy(true)
    setProblem('')
    try {
      const value = readGrade(grade)
      if (value === null && !feedback.trim()) refuse('grade_required')
      await onSave(student, { grade: value, feedback })
    } catch (error) {
      setProblem(getErrorText(t, error))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <li className="check">
      <div className="check__work">
        <h3>{student.name}</h3>
        <p className="check__when">
          {student.group}, {formatMoment(answer.submittedAt, languageCode)}
          {answer.isLate ? <em className="answer__late">{t('cabinet.answer.late')}</em> : null}
        </p>
        {answer.note ? <PostText text={answer.note} /> : null}
        <FileList files={answer.files} download={downloadAnswerFile} />
      </div>
      <form className="check__form" noValidate onSubmit={handleSubmit} onChange={() => setProblem('')}>
        <label className="check__grade">
          <span>{t('cabinet.answer.grade')}</span>
          <input type="text" inputMode="numeric" maxLength={3} autoComplete="off" value={grade} onChange={(event) => setGrade(event.target.value)} />
          <span aria-hidden="true">/ 100</span>
        </label>
        {isPhone && !isCommenting ? (
          <button type="button" className="cab-link check__comment" onClick={() => setIsCommenting(true)}>
            {t('cabinet.answer.comment')}
          </button>
        ) : (
          <textarea
            value={feedback}
            maxLength={3000}
            rows={2}
            autoFocus={isPhone && !feedback}
            aria-label={t('cabinet.answer.comment')}
            placeholder={t('cabinet.answer.comment')}
            onChange={(event) => setFeedback(event.target.value)}
          />
        )}
        <button type="submit" className="button button--primary button--small" disabled={isBusy || isSame}>
          {t(isBusy ? 'cabinet.sending' : 'cabinet.save')}
        </button>
        {problem ? (
          <p className="check__problem" role="alert">
            {problem}
          </p>
        ) : null}
      </form>
    </li>
  )
}

function MissingList({ students }) {
  const groups = [...new Set(students.map((student) => student.group))]
  return groups.map((group) => {
    const names = students.filter((student) => student.group === group)
    return (
      <section key={group} className="cab-panel check-missing">
        <h3>
          {group} <small>{names.length}</small>
        </h3>
        <ul>
          {names.map((student) => (
            <li key={student.id}>{student.name}</li>
          ))}
        </ul>
      </section>
    )
  })
}

/** Who has handed homework in and who has not, with grades given on the spot. */
function TaskAnswers({ task, onCounts, onClose, say }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const [students, setStudents] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [picked, setPicked] = useState('')
  const [group, setGroup] = useState('')

  useEffect(() => {
    let isCurrent = true
    fetchAnswers(task.id)
      .then((next) => {
        if (!isCurrent) return
        setStudents(next)
        setHasFailed(false)
        onCounts(task.id, countAnswers(next))
        // Opens on what there is to do; later the list stays where the professor is.
        setPicked((current) => current || Object.keys(FILTERS).find((name) => next.some(FILTERS[name])) || 'waiting')
      })
      .catch(() => isCurrent && setHasFailed(true))
    return () => {
      isCurrent = false
    }
  }, [attempt, onCounts, task.id])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])

  async function save(student, values) {
    try {
      const answer = await gradeAnswer(student.answer.id, { ...values, submittedAt: student.answer.submittedAt })
      const next = students.map((item) => (item.id === student.id ? { ...item, answer } : item))
      setStudents(next)
      onCounts(task.id, countAnswers(next))
      say(t(answer.grade === null ? 'cabinet.answer.commented' : 'cabinet.answer.graded', { name: student.name, grade: answer.grade }))
    } catch (error) {
      // The student has just sent a newer version: show it instead of the old one.
      if (['answer_changed', 'answer_not_found'].includes(error?.payload?.code)) {
        say(getErrorText(t, error), true)
        retry()
        return
      }
      throw error
    }
  }

  const groups = [...new Set(students?.map((student) => student.group))]
  const inGroup = students?.filter((student) => !group || student.group === group) ?? []
  const shown = picked ? inGroup.filter(FILTERS[picked]) : []
  const date = formatDisplayDate(parseDateKey(task.dueOn), languageCode, { day: 'numeric', month: 'long' })

  return (
    <div className="checks">
      <header className="checks__head">
        {isPhone ? null : (
          <button type="button" className="cab-link" onClick={onClose}>
            {t('cabinet.answer.back')}
          </button>
        )}
        <h2>{task.title}</h2>
        <p>{[task.subject, t('cabinet.due.by', { date })].join(', ')}</p>
      </header>

      {hasFailed ? (
        <div className="tt-empty" role="alert">
          <p>{t('cabinet.errors.failed')}</p>
          <button type="button" className="button button--outline button--small" onClick={retry}>
            {t('common.retry')}
          </button>
        </div>
      ) : !students ? (
        <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />
      ) : (
        <>
          <SectionTabs
            label={t('cabinet.answer.show')}
            value={picked}
            onChange={setPicked}
            tabs={Object.keys(FILTERS).map((name) => ({ value: name, label: t(`cabinet.answer.${name}`), count: inGroup.filter(FILTERS[name]).length }))}
          />
          {groups.length > 1 ? (
            <div className="cab-chips" role="group" aria-label={t('cabinet.form.groups')}>
              {['', ...groups].map((name) => (
                <button key={name} type="button" aria-pressed={group === name} onClick={() => setGroup(name)}>
                  {name || t('cabinet.form.allGroups')}
                </button>
              ))}
            </div>
          ) : null}
          {!shown.length ? (
            <p className="tt-empty">{t(students.length ? `cabinet.answer.empty.${picked}` : 'cabinet.answer.empty.students')}</p>
          ) : picked === 'missing' ? (
            <MissingList students={shown} />
          ) : (
            <ul className="posts">
              {shown.map((student) => (
                <AnswerCard key={`${student.id} ${student.answer.submittedAt}`} student={student} onSave={save} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

export default TaskAnswers
