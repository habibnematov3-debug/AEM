import { useEffect, useRef, useState } from 'react'

import { fetchReaders, remindReaders } from '../api/cabinetApi'
import { useI18n } from '../i18n/LanguageContext'
import GroupProgress from '../surveys/GroupProgress'
import { getErrorText } from '../utils/cabinet'

function Names({ title, students, hasGroups }) {
  if (!students.length) return null
  return (
    <div className="readers__names">
      <h4>
        {title} <small>{students.length}</small>
      </h4>
      <ul>
        {students.map((student) => (
          <li key={student.id}>
            {student.name}
            {hasGroups ? <small> {student.group}</small> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** How many students have opened a message; the names and a reminder are inside. */
function MessageReaders({ post, isLinked, onReads, say }) {
  const { t } = useI18n()
  const { reads } = post
  const [isOpen, setIsOpen] = useState(isLinked)
  const [students, setStudents] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const box = useRef(null)

  // Once the names are there, the page is long enough to bring the message to the top.
  const isLoaded = Boolean(students)
  useEffect(() => {
    if (isLinked && isLoaded) box.current.closest('.post').scrollIntoView({ block: 'start' })
  }, [isLinked, isLoaded])

  useEffect(() => {
    if (!isOpen) return undefined
    let isCurrent = true
    fetchReaders(post.id)
      .then((next) => {
        if (!isCurrent) return
        setStudents(next.students)
        setHasFailed(false)
        onReads(post.id, next.reads)
      })
      .catch(() => isCurrent && setHasFailed(true))
    return () => {
      isCurrent = false
    }
  }, [isOpen, onReads, post.id])

  const left = students?.filter((student) => !student.hasSeen) ?? []
  const done = students?.filter((student) => student.hasSeen) ?? []
  const hasGroups = post.audience.length > 1

  async function remind() {
    setIsBusy(true)
    try {
      const next = await remindReaders(post.id)
      setStudents(next.students)
      onReads(post.id, next.reads)
      say(next.reminded ? t('cabinet.readers.remindDone', { count: next.reminded }) : t('cabinet.readers.reminded'))
    } catch (error) {
      say(getErrorText(t, error), true)
    } finally {
      setIsBusy(false)
    }
  }

  /** A message ready for the group's chat. */
  async function copyNames() {
    const text = [`${post.title}. ${t('cabinet.readers.left')}:`, ...left.map((student, index) => `${index + 1}. ${student.name}`)].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      say(t('surveys.staff.namesCopied'))
    } catch {
      window.prompt(t('surveys.staff.copyNames'), text)
    }
  }

  return (
    <details ref={box} className="readers" open={isOpen} onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary>
        <GroupProgress answered={reads.seen} asked={reads.total} text={t('cabinet.readers.count', { total: reads.total, count: reads.seen })} />
      </summary>
      {hasFailed ? <p className="post__problem">{t('cabinet.errors.failed')}</p> : null}
      <Names title={t('cabinet.readers.left')} students={left} hasGroups={hasGroups} />
      {left.length ? (
        <div className="readers__actions">
          {reads.canRemind ? (
            <button type="button" className="button button--primary button--small" disabled={isBusy} onClick={remind}>
              {t('surveys.staff.remind')}
            </button>
          ) : (
            <span className="tt-quiet">{t('surveys.staff.reminded')}</span>
          )}
          <button type="button" className="cab-link" onClick={copyNames}>
            {t('surveys.staff.copyNames')}
          </button>
        </div>
      ) : null}
      <Names title={t('cabinet.readers.done')} students={done} hasGroups={hasGroups} />
    </details>
  )
}

export default MessageReaders
