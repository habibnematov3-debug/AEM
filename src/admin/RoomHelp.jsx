import { useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { findRoom, findRoomLessons, getEventsInRooms, getFreeRooms, getLessonTime, getTimetableOn } from '../utils/timetable'
import { useAdmin } from './AdminContext'
import { Icon } from './parts'

/** Under the place field: is that room free at the chosen time, and which ones are. */
function RoomHelp({ form, eventId, onPick }) {
  const { t } = useI18n()
  const { events } = useAdmin()
  const { timetables } = useTimetables()
  if (!timetables || !form.date || !form.startTime) return null

  const draft = { eventDate: form.date, startTime: form.startTime, endTime: form.endTime, location: form.location }
  const others = (events ?? []).filter((event) => event.id !== eventId && event.moderationStatus !== 'rejected')
  const free = getFreeRooms(draft, timetables, others)
  if (!free) return <p className="adm-quiet">{t('admin.rooms.unknown')}</p>

  const room = findRoom(getTimetableOn(timetables, form.date).rooms, form.location)
  const lesson = room ? findRoomLessons(draft, timetables)[0] : null
  const other = room ? getEventsInRooms(draft, timetables, others).find((item) => item.room.name === room.name)?.event : null
  const fitting = free.filter((item) => !form.capacity || !item.seats || item.seats >= Number(form.capacity))
  const blocks = [...new Set(fitting.map((item) => item.block))]

  return (
    <div className="adm-rooms">
      {lesson || other ? (
        <p className="adm-rooms__busy">
          <Icon name="warn" />
          {lesson
            ? t('admin.rooms.busyLesson', {
                room: room.name,
                subject: lesson.subject,
                groups: lesson.groups.map((group) => group.name).join(', '),
                time: getLessonTime(lesson),
              })
            : t('admin.rooms.busyEvent', { room: room.name, title: other.title })}
        </p>
      ) : room ? (
        <p className="adm-rooms__free">{t('admin.rooms.free', { room: room.name })}</p>
      ) : null}
      {fitting.length ? (
        <details>
          <summary>{t('admin.rooms.show', { count: fitting.length })}</summary>
          {blocks.map((block) => (
            <ul key={block} aria-label={t('timetable.block', { block })}>
              {fitting
                .filter((item) => item.block === block)
                .map((item) => (
                  <li key={item.name}>
                    <button type="button" aria-pressed={item === room} onClick={() => onPick(item.name)}>
                      {item.name}
                      {item.seats ? <span>{t('timetable.seats', { count: item.seats })}</span> : null}
                    </button>
                  </li>
                ))}
            </ul>
          ))}
        </details>
      ) : (
        <p className="adm-quiet">{t('admin.rooms.none')}</p>
      )}
    </div>
  )
}

export default RoomHelp
