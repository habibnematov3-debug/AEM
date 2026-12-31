import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { downloadFile } from '../api/cabinetApi'
import { formatDisplayDate, getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { describeChange, formatSize, getAudienceNames, getDue, getErrorText, groupBySubject, splitTasks } from '../utils/cabinet'
import { getWhenText, parseDateKey } from '../utils/timetable'
import '../styles/group-posts.css'

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/

export function PostText({ text }) {
  return (
    <p className="post__text">
      {text.split(LINK).map((part, index) =>
        // Every second piece is what LINK matched.
        index % 2 ? (
          <a key={index} href={part} target="_blank" rel="noreferrer">
            {part.replace(/^https?:\/\/(www\.)?/, '')}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  )
}

function FileButton({ file, download }) {
  const { languageCode, t } = useI18n()
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  async function handleClick() {
    setIsBusy(true)
    setProblem('')
    try {
      await download(file.id)
    } catch (error) {
      setProblem(getErrorText(t, error))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <li>
      <button type="button" className="post__file" onClick={handleClick} disabled={isBusy} aria-label={t('cabinet.files.open', { name: file.name })}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" />
        </svg>
        <span>{file.name}</span>
        <small>{formatSize(file.size, languageCode)}</small>
      </button>
      {problem ? (
        <p className="post__problem" role="alert">
          {problem}
        </p>
      ) : null}
    </li>
  )
}

export function FileList({ files, download = downloadFile }) {
  if (!files.length) return null
  return (
    <ul className="post__files">
      {files.map((file) => (
        <FileButton key={file.id} file={file} download={download} />
      ))}
    </ul>
  )
}

function DueDate({ dueOn }) {
  const { languageCode, t } = useI18n()
  const { day, month } = getDayAndMonth(dueOn, languageCode)
  const { state } = getDue(dueOn, t, languageCode)
  return (
    <span className={`post__date post__date--${state}`} aria-hidden="true">
      <b>{day}</b>
      {month}
    </span>
  )
}

function getEventText({ eventDate, startTime, location }, languageCode) {
  const when = startTime
    ? getWhenText({ date: eventDate, start: startTime }, languageCode)
    : formatDisplayDate(parseDateKey(eventDate), languageCode, { day: 'numeric', month: 'long' })
  return [when, location].filter(Boolean).join(', ')
}

/** Where the post comes from; its author sees instead who got it and when. */
function getSource(post, isOwn, t, languageCode, hasSubject) {
  const date = formatDisplayDate(post.createdAt, languageCode, { day: 'numeric', month: 'long' })
  const parts = isOwn
    ? [t('cabinet.forGroups', { groups: getAudienceNames(post.audience) }), t('cabinet.sentOn', { date })]
    : // The date it was sent matters only when the post has no date of its own.
      [post.author, post.dueOn || post.change || post.event ? '' : date]
  return [hasSubject ? post.subject : '', ...parts].filter(Boolean).join(', ')
}

/** Calls `onSeen` once the element has been on the screen long enough to be noticed. */
function useSeen(element, onSeen) {
  useEffect(() => {
    if (!onSeen) return undefined
    let timer
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer)
      if (entry.isIntersecting) timer = window.setTimeout(onSeen, 1000)
    }, { threshold: 0.9 })
    observer.observe(element.current)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
    }
  }, [element, onSeen])
}

/** A title that tells when a student has seen the message. */
function NewTitle({ onSeen, children }) {
  const { t } = useI18n()
  const element = useRef(null)
  useSeen(element, onSeen)
  return (
    <h3 ref={element}>
      {children}
      <em className="post__new">{t('cabinet.messages.new')}</em>
    </h3>
  )
}

/**
 * One homework, file set, message or lesson change. `actions` are the author's
 * own buttons, `children` what belongs to homework: the answers to it.
 */
export function PostCard({ post, isOwn = false, hasSubject = true, actions, onSeen, children }) {
  const { languageCode, t } = useI18n()
  const special = post.change
    ? describeChange(post, t, languageCode)
    : post.event && { title: t('cabinet.events.invitation', { title: post.title }), details: getEventText(post.event, languageCode) }
  const title = special?.title ?? post.title
  const due = post.dueOn ? getDue(post.dueOn, t, languageCode) : null
  const heading = post.event ? <Link to={`/events/${post.event.id}`}>{title}</Link> : title

  return (
    <li className={due ? 'post post--dated' : 'post'}>
      {due ? <DueDate dueOn={post.dueOn} /> : null}
      <div className="post__main">
        {onSeen ? <NewTitle onSeen={onSeen}>{heading}</NewTitle> : <h3>{heading}</h3>}
        {due ? <p className={`post__due post__due--${due.state}`}>{due.text}</p> : null}
        <p className="post__source">
          {special ? `${special.details}, ` : ''}
          {getSource(post, isOwn, t, languageCode, hasSubject && !special)}
        </p>
        {post.body ? <PostText text={post.body} /> : null}
        <FileList files={post.files} />
        {children}
      </div>
      {actions ? <div className="post__actions">{actions}</div> : null}
    </li>
  )
}

/** Nothing here yet, with the way to add the first one. */
function EmptyList({ text, children }) {
  return (
    <div className="tt-empty">
      <p>{text}</p>
      {children}
    </div>
  )
}

/** The professor's homework: what is still due or to be checked, and older ones folded away. */
export function TaskList({ tasks, renderActions, onOpen, emptyAction }) {
  const { t } = useI18n()
  const { open, past } = splitTasks(tasks)
  const renderTask = (task) => (
    <PostCard key={task.id} post={task} isOwn actions={renderActions(task)}>
      {task.counts ? (
        <div className="answer-start">
          <button type="button" className={`button button--small ${task.counts.waiting ? 'button--primary' : 'button--outline'}`} onClick={() => onOpen(task)}>
            {task.counts.waiting ? t('cabinet.answer.check', { count: task.counts.waiting }) : t('cabinet.answer.view')}
          </button>
          <span>{t('cabinet.answer.count', { total: task.counts.total, count: task.counts.handedIn })}</span>
        </div>
      ) : null}
    </PostCard>
  )
  if (!tasks.length) return <EmptyList text={t('cabinet.tasks.empty')}>{emptyAction}</EmptyList>
  return (
    <>
      {open.length ? <ul className="posts">{open.map(renderTask)}</ul> : <p className="tt-empty">{t('cabinet.tasks.emptyOpen')}</p>}
      {past.length ? (
        <details className="posts-past">
          <summary>{t('cabinet.tasks.past', { count: past.length })}</summary>
          <ul className="posts">{past.map(renderTask)}</ul>
        </details>
      ) : null}
    </>
  )
}

/** Lesson files, subject by subject. */
export function MaterialList({ materials, isOwn, renderActions, emptyAction }) {
  const { t } = useI18n()
  if (!materials.length) return <EmptyList text={t('cabinet.files.empty')}>{emptyAction}</EmptyList>
  return groupBySubject(materials).map(([subject, posts]) => (
    <section key={subject} className="posts-subject">
      <h2>{subject}</h2>
      <ul className="posts">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} isOwn={isOwn} hasSubject={false} actions={renderActions?.(post)} />
        ))}
      </ul>
    </section>
  ))
}

/**
 * Curator's messages and invitations; students also see lesson changes here.
 * `getOnSeen` is for students, `renderReaders` for the author.
 */
export function MessageList({ messages, isOwn, renderActions, renderReaders, getOnSeen }) {
  const { t } = useI18n()
  if (!messages.length) return <p className="tt-empty">{t('cabinet.messages.empty')}</p>
  return (
    <ul className="posts">
      {messages.map((post) => (
        <PostCard key={post.id} post={post} isOwn={isOwn} actions={renderActions?.(post)} onSeen={getOnSeen?.(post)}>
          {renderReaders?.(post)}
        </PostCard>
      ))}
    </ul>
  )
}
