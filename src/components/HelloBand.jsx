import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { fetchCabinet } from '../api/cabinetApi'
import { useGroupFeed } from '../hooks/useGroupFeed'
import { useMyGroup, useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { shortTime, toDateKey } from '../utils/eventTime'
import { getSeason } from '../utils/season'
import { applyChanges, getLessonsOn, getTimetableOn, isLessonOff, toMinutes } from '../utils/timetable'
import SeasonFall from './SeasonFall'
import '../styles/hello.css'

function getGreeting(hour) {
  if (hour >= 5 && hour < 11) return 'hello.morning'
  return hour >= 11 && hour < 17 ? 'hello.day' : 'hello.evening'
}

/** The professor's own moved and cancelled lessons; null until they are known. */
function useOwnChanges(isNeeded) {
  const [changes, setChanges] = useState(null)
  useEffect(() => {
    if (!isNeeded) return undefined
    let isCurrent = true
    fetchCabinet()
      .then(({ posts }) => isCurrent && setChanges(posts.filter((post) => post.kind === 'change')))
      .catch(() => {})
    return () => {
      isCurrent = false
    }
  }, [isNeeded])
  return changes
}

/** The lesson that is on, or the next one today. */
function useNextLesson(currentUser, now) {
  const myGroup = useMyGroup()
  const teacherName = currentUser.isTeacher ? currentUser.teacherName : ''
  const groupName = !teacherName && myGroup?.name === currentUser.studyGroup ? myGroup.name : ''
  const { timetables } = useTimetables(Boolean(teacherName || groupName))
  const today = toDateKey(now)
  const hasLessons = Boolean(timetables && getTimetableOn(timetables, today))
  const feed = useGroupFeed(hasLessons ? groupName : '')
  const ownChanges = useOwnChanges(hasLessons && Boolean(teacherName))

  // A lesson may have been moved: say nothing until that is known.
  const isKnown = teacherName ? Boolean(ownChanges) : feed.isLoaded && !feed.hasFailed
  const minutes = now.getHours() * 60 + now.getMinutes()

  return useMemo(() => {
    if (!hasLessons || !isKnown) return null
    const selection = teacherName ? { kind: 'teacher', name: teacherName } : { kind: 'group', name: groupName, parts: myGroup.parts }
    const changes = ownChanges ?? feed.posts.filter((post) => post.kind === 'change')
    const next = applyChanges(getLessonsOn(timetables, today, selection), changes, today)
      .filter((lesson) => !isLessonOff(lesson) && toMinutes(lesson.end) > minutes)
      .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))[0]
    return next ? { ...next, isOn: toMinutes(next.start) <= minutes } : null
  }, [feed.posts, groupName, hasLessons, isKnown, minutes, myGroup, ownChanges, teacherName, timetables, today])
}

/** A greeting by the time of day, with the person's next lesson. */
function HelloBand({ currentUser }) {
  const { t } = useI18n()
  const [now, setNow] = useState(() => new Date())
  const season = getSeason(now)
  const lesson = useNextLesson(currentUser, now)
  const [firstName] = (currentUser.name ?? '').trim().split(/\s+/)
  const greeting = t(getGreeting(now.getHours()))

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <section className={season === 'winter' ? 'hello hello--winter' : 'hello'}>
      <SeasonFall season={season} />
      <p>{firstName ? `${greeting}, ${firstName}` : greeting}</p>
      {lesson ? (
        <Link to={currentUser.isTeacher ? '/cabinet' : '/timetable'}>
          <b>{lesson.isOn ? t('hello.lessonNow') : t('hello.lessonAt', { time: shortTime(lesson.start) })}</b>{' '}
          {[lesson.subject, lesson.rooms.join(', ')].filter(Boolean).join(', ')}
        </Link>
      ) : null}
    </section>
  )
}

export default HelloBand
