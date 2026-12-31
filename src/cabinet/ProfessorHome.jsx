import Intro from '../components/Intro'
import { LessonChange, RoomLink } from '../components/WeekView'
import { useNow } from '../hooks/useNow'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getAudienceNames, getDue, splitTasks } from '../utils/cabinet'
import { toDateKey } from '../utils/eventTime'
import { addDays, applyChanges, getCoverage, getLessonsOn, isLessonOff, toMinutes } from '../utils/timetable'
import Todo from './Todo'

// How far ahead the next day with lessons is looked for.
const NEXT_DAYS = 21
const ICONS = {
  task: 'M8 6h11M8 12h11M8 18h7M4 6h.01M4 12h.01M4 18h.01',
  file: 'M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14',
  survey: 'M5 20V11M12 20V4M19 20v-6',
  room: 'M6 20V4h12v16M3 20h18M14 12h.01',
}

function QuickActions({ actions }) {
  const { t } = useI18n()
  return (
    <div className="quick" data-tour="quick">
      {Object.entries(actions).map(([key, onClick]) => (
        <button key={key} type="button" className={`quick__item quick__item--${key}`} onClick={onClick}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICONS[key]} />
          </svg>
          <span>{t(`cabinet.quick.${key}`)}</span>
        </button>
      ))}
    </div>
  )
}

/** Today's lessons; when there are none or they are over, the nearest day with lessons. */
function DayLessons({ timetables, getLessons, onOpenLesson }) {
  const { languageCode, t } = useI18n()
  const now = useNow()
  const minutes = now.getHours() * 60 + now.getMinutes()
  const isStillOn = (lesson) => !isLessonOff(lesson)

  const today = getLessons(now)
  const next = today.find((lesson) => isStillOn(lesson) && toMinutes(lesson.end) > minutes)
  let date = now
  let lessons = today
  for (let ahead = 1; !next && ahead <= NEXT_DAYS; ahead += 1) {
    const other = getLessons(addDays(now, ahead))
    if (other.some(isStillOn)) {
      date = addDays(now, ahead)
      lessons = other
      break
    }
  }
  const isToday = date === now
  const to = getCoverage(timetables)?.to
  const isOver = Boolean(to) && toDateKey(now) > to

  function getState(lesson) {
    if (lesson !== next) return ''
    if (toMinutes(lesson.start) > minutes) return t('timetable.next')
    return `${t('timetable.now')}, ${t('timetable.minutesLeft', { count: toMinutes(lesson.end) - minutes })}`
  }
  const isPast = (lesson) => isToday && toMinutes(lesson.end) <= minutes

  return (
    <section className="cab-panel home__lessons" data-tour="lessons">
      <div>
        <h2>
          {t(isToday ? 'cabinet.today.title' : 'cabinet.today.next', {
            date: formatDisplayDate(date, languageCode, { ...(isToday ? {} : { weekday: 'long' }), day: 'numeric', month: 'long' }),
          })}
        </h2>
        {isToday ? null : <p className="home-calm">{t(today.some(isStillOn) ? 'cabinet.today.over' : 'cabinet.today.none')}</p>}
      </div>
      {lessons.length ? (
        <ol className="day">
          {lessons.map((lesson) => (
            <li
              key={`${lesson.start} ${lesson.subject} ${lesson.rooms} ${lesson.isMoved}`}
              className={['day__lesson', lesson === next ? 'is-next' : '', isPast(lesson) ? 'is-past' : '', isLessonOff(lesson) ? 'is-off' : ''].join(' ')}
            >
              <time>
                <b>{lesson.start}</b>
                {lesson.end}
              </time>
              <div>
                {getState(lesson) ? <em>{getState(lesson)}</em> : null}
                <button type="button" onClick={() => onOpenLesson(lesson)}>
                  {lesson.subject}
                </button>
                <p>
                  {lesson.rooms.map((room) => (
                    <RoomLink key={room} room={room} />
                  ))}
                  <span>{getAudienceNames(lesson.groups)}</span>
                </p>
                <LessonChange lesson={lesson} />
              </div>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </li>
          ))}
        </ol>
      ) : (
        // Between two semesters the university has no timetable yet.
        <p className="home-calm">{t(isOver ? 'cabinet.today.notPublished' : 'cabinet.today.none')}</p>
      )}
    </section>
  )
}

/** The professor's first page: what can be done, the day's lessons and what waits. */
function ProfessorHome({ user, teacherName, isBoth, timetables, tasks, changes, canSend, onAdd, onOpenSection, onOpenTask, onOpenLesson }) {
  const { languageCode, t } = useI18n()

  const getLessons = (date) => {
    const key = toDateKey(date)
    return applyChanges(getLessonsOn(timetables, key, { kind: 'teacher', name: teacherName }), changes, key)
      .map((lesson) => ({ ...lesson, date: key }))
      .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
  }

  const items = splitTasks(tasks)
    .open.filter((task) => task.counts && (task.counts.waiting || getDue(task.dueOn, t, languageCode).state === 'soon'))
    .sort((a, b) => b.counts.waiting - a.counts.waiting)
    .map((task) => {
      const { waiting, total, handedIn } = task.counts
      return {
        key: task.id,
        title: task.title,
        text: waiting
          ? [task.subject, getAudienceNames(task.audience)].join(', ')
          : `${getDue(task.dueOn, t, languageCode).text}. ${t('cabinet.answer.count', { total, count: handedIn })}`,
        action: waiting ? t('cabinet.answer.check', { count: waiting }) : t('cabinet.answer.view'),
        isMain: waiting > 0,
        onClick: () => onOpenTask(task.id),
      }
    })

  return (
    <>
      <QuickActions
        actions={{
          ...(canSend ? { task: () => onAdd({ kind: 'task' }), file: () => onAdd({ kind: 'material' }), survey: () => onOpenSection('surveys') } : {}),
          room: () => onOpenSection('rooms'),
        }}
      />
      <div className="home home--day">
        <DayLessons timetables={timetables} getLessons={getLessons} onOpenLesson={onOpenLesson} />
        <Todo items={items} />
      </div>
      <Intro
        name="professor"
        user={user}
        steps={[{ key: 'quick' }, { key: 'lessons' }, { key: 'todo' }, { key: 'tabs' }, ...(isBoth ? [{ key: 'roles' }] : [])]}
      />
    </>
  )
}

export default ProfessorHome
