import { useState } from 'react'

import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { countStudents, describeChange, getAudienceNames, getClashes, getFreeRoomsAt } from '../utils/cabinet'
import { toDateKey } from '../utils/eventTime'
import { getTimetableOn, parseDateKey } from '../utils/timetable'
import FormWindow from './FormWindow'
import RoomChoice from './RoomChoice'

const KINDS = ['room', 'move', 'cancel']
const SUBMIT = { room: 'cabinet.change.submitRoom', move: 'cabinet.change.submitMove', cancel: 'cabinet.change.submitCancel' }

/** The lesson as the timetable has it, also when it is already changed. */
function getPlanned(lesson) {
  const post = lesson.change
  if (!post) return lesson
  return { ...lesson, ...post.change.lesson, date: post.lessonDate, groups: post.audience }
}

/** Another room, another time or no lesson at all. */
function LessonForm({ lesson, timetables, teacherName, events, roomChanges, memberCounts, onSave, onUndo, onSend, onClose }) {
  const { languageCode, t } = useI18n()
  const planned = getPlanned(lesson)
  const length = planned.last - planned.first
  const [kind, setKind] = useState('room')
  const [date, setDate] = useState(planned.date)
  const [first, setFirst] = useState(planned.first)
  const [room, setRoom] = useState('')
  const [note, setNote] = useState('')

  const dayText = formatDisplayDate(parseDateKey(planned.date), languageCode, { weekday: 'long', day: 'numeric', month: 'long' })
  const place = kind === 'move' ? { date, first, last: first + length } : { date: planned.date, first: planned.first, last: planned.last }
  const { periods } = getTimetableOn(timetables, place.date) ?? getTimetableOn(timetables, planned.date)
  const starts = periods.filter((period) => periods.some((other) => other.n === period.n + length))
  const current = lesson.change?.change.to
  const otherChanges = roomChanges.filter(
    (item) => !(current && item.date === current.date && item.first === current.first && item.room === current.room),
  )
  const rooms = date ? getFreeRoomsAt({ timetables, events, roomChanges: otherChanges }, place) : null
  const clashes = kind === 'move' && date ? getClashes(timetables, place, { teacherName, groups: planned.groups, except: planned }) : null
  // A room chosen for one time may be taken at another.
  const chosenRoom = rooms?.some((item) => item.name === room) ? room : ''

  async function handleSubmit() {
    await onSave({
      kind: 'change',
      subject: planned.subject,
      lessonDate: planned.date,
      body: note,
      change: {
        type: { room: 'room', move: 'moved', cancel: 'cancelled' }[kind],
        first: planned.first,
        date,
        to_first: first,
        room: chosenRoom,
      },
    })
  }

  return (
    <FormWindow
      title={planned.subject}
      subtitle={`${dayText}, ${planned.start}–${planned.end}, ${getAudienceNames(planned.groups)}`}
      submitLabel={t(SUBMIT[kind])}
      isDanger={kind === 'cancel'}
      note={t('cabinet.willGet', { count: countStudents(planned.groups, memberCounts) })}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      {(run, isBusy) => (
        <>
          {lesson.change ? (
            <div className="cab-now">
              <strong>{describeChange(lesson.change, t, languageCode).title}</strong>
              <button type="button" className="button button--outline button--small" disabled={isBusy} onClick={() => run(() => onUndo(lesson.change))}>
                {t('cabinet.change.undo')}
              </button>
            </div>
          ) : null}
          <div className="cab-send">
            {['task', 'material'].map((item) => (
              <button key={item} type="button" className="button button--outline" onClick={() => onSend({ kind: item, subject: planned.subject, groups: planned.groups })}>
                {t(item === 'task' ? 'cabinet.tasks.add' : 'cabinet.files.add')}
              </button>
            ))}
          </div>
          <div className="cab-field">
            <span className="cab-field__label">{t('cabinet.change.kinds')}</span>
            <div className="segmented cab-kinds" role="group" aria-label={t('cabinet.change.kinds')}>
              {KINDS.map((item) => (
                <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>
                  {t(`cabinet.change.${item}`)}
                </button>
              ))}
            </div>
          </div>
          {kind === 'move' ? (
            <div className="cab-field__row">
              <label className="cab-field">
                <span className="cab-field__label">{t('cabinet.change.date')}</span>
                <input type="date" value={date} min={toDateKey(new Date())} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label className="cab-field">
                <span className="cab-field__label">{t('cabinet.change.time')}</span>
                <select value={first} onChange={(event) => setFirst(Number(event.target.value))}>
                  {starts.map((period) => (
                    <option key={period.n} value={period.n}>
                      {period.start}–{periods.find((other) => other.n === period.n + length).end}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          {clashes?.own ? <p className="cab-warning">{t('cabinet.change.clashOwn', { subject: clashes.own.subject })}</p> : null}
          {clashes?.others.map((clash) => (
            <p key={`${clash.subject}-${getAudienceNames(clash.groups)}`} className="cab-warning">
              {t('cabinet.change.clashGroup', { groups: getAudienceNames(clash.groups), subject: clash.subject })}
            </p>
          ))}
          {kind === 'cancel' ? null : (
            <div className="cab-field">
              <span className="cab-field__label">{t('cabinet.change.freeRooms')}</span>
              <RoomChoice rooms={rooms} value={chosenRoom} onPick={setRoom} near={planned.rooms?.[0]} />
            </div>
          )}
          <label className="cab-field">
            <span className="cab-field__label">{t('cabinet.change.note')}</span>
            <input type="text" value={note} maxLength={300} placeholder={t('cabinet.change.noteHelp')} onChange={(event) => setNote(event.target.value)} />
          </label>
        </>
      )}
    </FormWindow>
  )
}

export default LessonForm
