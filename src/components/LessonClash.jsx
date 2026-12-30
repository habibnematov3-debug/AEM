import { useMyLessonsDuring } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { getEventLifecycle } from '../utils/eventTime'
import { getLessonTime } from '../utils/timetable'
import '../styles/lesson-clash.css'

/** Tells a student who chose a group that the event falls on their lesson. */
function LessonClash({ event, isShort = false }) {
  const { t } = useI18n()
  const lessons = useMyLessonsDuring(event)
  if (!lessons.length || getEventLifecycle(event) === 'finished') return null

  return (
    <p className={isShort ? 'lesson-clash lesson-clash--short' : 'lesson-clash'}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3.2 2" />
      </svg>
      <span>
        {isShort
          ? t('timetable.clashShort', { subject: lessons[0].subject })
          : lessons.map((lesson) => (
              <span key={`${lesson.subject}-${lesson.start}`}>
                {t(lesson.isExam ? 'timetable.clashExam' : 'timetable.clashLesson', { subject: lesson.subject, time: getLessonTime(lesson) })}
              </span>
            ))}
      </span>
    </p>
  )
}

export default LessonClash
