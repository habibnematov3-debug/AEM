import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { fetchTutorHome } from '../api/cabinetApi'
import Intro from '../components/Intro'
import { LessonChange } from '../components/WeekView'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getUnseenMessages } from '../utils/cabinet'
import { toDateKey } from '../utils/eventTime'
import { getClosingText } from '../utils/surveys'
import { applyChanges, getLessonsOn, isLessonOff, parseDateKey, toMinutes } from '../utils/timetable'
import Todo from './Todo'

const SHORT_LIST = 8
// With more groups than this, a day is one line that opens on a click.
const FULL_DAYS = 3

/** Today's lessons of every group. Phones and long lists show the nearest one, and the whole day on a tap. */
function Lessons({ timetables, groups, changes }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const now = new Date()
  const today = toDateKey(now)
  const minutes = now.getHours() * 60 + now.getMinutes()
  const isNow = (lesson) => !isLessonOff(lesson) && toMinutes(lesson.start) <= minutes && minutes < toMinutes(lesson.end)
  const days = groups.map((name) => ({
    name,
    lessons: applyChanges(getLessonsOn(timetables, today, { kind: 'group', name }), changes.filter((post) => post.audience.some((item) => item.name === name)), today).sort(
      (a, b) => a.start.localeCompare(b.start),
    ),
  }))
  const busy = days.filter((day) => day.lessons.length)
  const free = days.filter((day) => !day.lessons.length).map((day) => day.name)
  const isShort = isPhone || busy.length > FULL_DAYS
  return (
    <section className="cab-panel home__lessons" data-tour="lessons">
      <h2>{t('cabinet.today.title', { date: formatDisplayDate(now, languageCode, { day: 'numeric', month: 'long' }) })}</h2>
      {busy.map(({ name, lessons }) => {
        const day = (
          <ol>
            {lessons.map((lesson) => (
              <li key={`${lesson.start} ${lesson.subject} ${lesson.rooms} ${lesson.isMoved}`} className={isLessonOff(lesson) ? 'is-off' : undefined}>
                <time>{lesson.start}</time>
                <div>
                  <strong>
                    {lesson.subject}
                    {isNow(lesson) ? <em>{t('timetable.now')}</em> : null}
                  </strong>
                  <span>{[lesson.rooms.join(', '), lesson.teachers.join(', ')].filter(Boolean).join(', ')}</span>
                  <LessonChange lesson={lesson} />
                </div>
              </li>
            ))}
          </ol>
        )
        if (isShort) {
          const next = lessons.find((lesson) => !isLessonOff(lesson) && toMinutes(lesson.end) > minutes)
          return (
            <details key={name} className="home-day home-day--short">
              <summary>
                <h3>{name}</h3>
                {next ? (
                  <p>
                    <strong>{next.subject}</strong>
                    <span>
                      {isNow(next) ? <em>{t('timetable.now')}</em> : next.start}
                      {next.rooms.length ? `, ${next.rooms.join(', ')}` : ''}
                    </span>
                  </p>
                ) : (
                  <p>{t('cabinet.today.over')}</p>
                )}
              </summary>
              {day}
            </details>
          )
        }
        return (
          <div key={name} className="home-day">
            <h3>
              <Link to={`/timetable?${new URLSearchParams({ group: name })}`}>{name}</Link>
            </h3>
            {day}
          </div>
        )
      })}
      {free.length ? <p className="home-free">{busy.length ? t('cabinet.home.freeGroups', { groups: free.join(', ') }) : t('cabinet.home.noLessons')}</p> : null}
    </section>
  )
}

function Student({ student, hasGroup }) {
  const { languageCode, t } = useI18n()
  const { missed, unseen } = student
  const getDate = (key) => formatDisplayDate(parseDateKey(key), languageCode, { day: 'numeric', month: 'long' })
  return (
    <li>
      <details>
        <summary>
          <strong>
            {student.name}
            {hasGroup ? <small> {student.group}</small> : null}
          </strong>
          <span className="home-tags">
            {missed.length ? <em className="is-late">{t('cabinet.home.missed', { count: missed.length })}</em> : null}
            {unseen.length ? <em>{t('cabinet.home.unseen', { count: unseen.length })}</em> : null}
          </span>
        </summary>
        <div className="home-why">
          {missed.length ? (
            <ul>
              {missed.map((task) => (
                <li key={`${task.title} ${task.dueOn} ${task.subject}`}>
                  {task.title}
                  <small>{[t('cabinet.due.by', { date: getDate(task.dueOn) }), task.subject].join(', ')}</small>
                </li>
              ))}
            </ul>
          ) : null}
          {unseen.length ? (
            <p>
              {t('cabinet.home.unseenList')}: {unseen.map((post) => post.title).join(', ')}
            </p>
          ) : null}
          <a href={`mailto:${student.email}`}>{student.email}</a>
        </div>
      </details>
    </li>
  )
}

/** Students with homework not handed in or messages not opened, the worst first. */
function Students({ students, groups, hasPeople }) {
  const { t } = useI18n()
  const [group, setGroup] = useState('')
  const [isAll, setIsAll] = useState(false)
  const names = groups.filter((name) => students.some((student) => student.group === name))
  const inGroup = students.filter((student) => !group || student.group === group)
  const shown = isAll ? inGroup : inGroup.slice(0, SHORT_LIST)

  return (
    <section className="cab-panel home__students" data-tour="students">
      <div className="cab-panel__head">
        <h2>{t('cabinet.home.students')}</h2>
        {names.length > 1 ? (
          <div className="cab-chips" role="group" aria-label={t('cabinet.group.pick')}>
            {['', ...names].map((name) => (
              <button key={name} type="button" aria-pressed={group === name} onClick={() => setGroup(name)}>
                {name || t('cabinet.home.allGroups')}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {shown.length ? (
        <ul className="home-students">
          {shown.map((student) => (
            <Student key={student.id} student={student} hasGroup={groups.length > 1 && !group} />
          ))}
        </ul>
      ) : (
        <p className="home-calm">{t(hasPeople ? 'cabinet.home.allGood' : 'cabinet.home.noStudents')}</p>
      )}
      {inGroup.length > shown.length ? (
        <button type="button" className="cab-link home-more" onClick={() => setIsAll(true)}>
          {t('cabinet.home.more', { count: inGroup.length - shown.length })}
        </button>
      ) : null}
    </section>
  )
}

/** The tutor's first page: what to do, today's lessons and who needs a word. */
function TutorHome({ user, isBoth, groups, posts, timetables, onOpenGroup, onOpenMessage, onOpenSurvey }) {
  const { languageCode, t } = useI18n()
  const [home, setHome] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)

  const load = useCallback(() => {
    setHasFailed(false)
    fetchTutorHome()
      .then(setHome)
      .catch(() => setHasFailed(true))
  }, [])
  useEffect(() => {
    fetchTutorHome()
      .then(setHome)
      .catch(() => setHasFailed(true))
  }, [])

  if (hasFailed) {
    return (
      <div className="tt-empty" role="alert">
        <p>{t('cabinet.errors.failed')}</p>
        <button type="button" className="button button--outline button--small" onClick={load}>
          {t('common.retry')}
        </button>
      </div>
    )
  }
  if (!home) return <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />

  const items = [
    ...home.groups
      .filter((group) => group.unconfirmed)
      .map((group) => ({
        key: `group ${group.name}`,
        title: t('cabinet.home.newStudents', { group: group.name }),
        text: t('cabinet.group.unconfirmed', { count: group.unconfirmed }),
        action: t('cabinet.home.check'),
        onClick: () => onOpenGroup(group.name),
      })),
    ...getUnseenMessages(posts).map((post) => ({
      key: `post ${post.id}`,
      title: post.title,
      text: t('cabinet.home.notOpened', { count: post.reads.total - post.reads.seen }),
      action: t('cabinet.home.who'),
      onClick: () => onOpenMessage(post),
    })),
    ...home.surveys.map((survey) => ({
      key: `survey ${survey.id}`,
      title: survey.title,
      text: `${t('cabinet.home.notAnswered', { count: survey.waiting })} ${getClosingText({ ...survey, state: 'open' }, t, languageCode)}.`,
      action: t('cabinet.home.who'),
      onClick: () => onOpenSurvey(survey.id),
    })),
  ]

  return (
    <>
      <div className="home">
        <Todo items={items} />
        <Lessons timetables={timetables} groups={groups} changes={home.changes} />
        <Students students={home.students} groups={groups} hasPeople={home.groups.some((group) => group.students)} />
      </div>
      <Intro
        name="tutor"
        user={user}
        steps={[{ key: 'todo' }, { key: 'students' }, { key: 'write', target: '[data-tour="write"], [data-tour="message"]' }, { key: 'tabs' }, ...(isBoth ? [{ key: 'roles' }] : [])]}
      />
    </>
  )
}

export default TutorHome
