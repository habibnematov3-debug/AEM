import { useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { getFreeRoomsAt } from '../utils/cabinet'
import { toDateKey } from '../utils/eventTime'
import { addDays, getFirstDay, getTimetableOn, toMinutes } from '../utils/timetable'
import RoomChoice from './RoomChoice'

/** The lesson time going on now, or the first one of the next day when today is over. */
function getStart(timetables, now) {
  const today = toDateKey(now)
  const { periods } = getTimetableOn(timetables, today) ?? timetables.at(-1)
  const minutes = now.getHours() * 60 + now.getMinutes()
  const current = periods.find((period) => toMinutes(period.end) > minutes)
  const date = toDateKey(getFirstDay(timetables, current ? now : addDays(now, 1)))
  return { date, first: (date === today ? current : periods[0]).n }
}

/** Rooms nobody uses on a day and at a time. */
function FreeRooms({ timetables, events, roomChanges }) {
  const { t } = useI18n()
  const [start] = useState(() => getStart(timetables, new Date()))
  const [date, setDate] = useState(start.date)
  const [first, setFirst] = useState(start.first)
  const { periods } = getTimetableOn(timetables, date) ?? timetables.at(-1)
  const [last, setLast] = useState(first)
  const rooms = date ? getFreeRoomsAt({ timetables, events, roomChanges }, { date, first, last }) : null

  function changeFirst(value) {
    setFirst(value)
    setLast((current) => Math.max(current, value))
  }

  return (
    <section className="cab-panel">
      <div className="cab-field__row">
        <label className="cab-field cab-field--wide">
          <span className="cab-field__label">{t('cabinet.rooms.date')}</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className="cab-field">
          <span className="cab-field__label">{t('cabinet.rooms.from')}</span>
          <select value={first} onChange={(event) => changeFirst(Number(event.target.value))}>
            {periods.map((period) => (
              <option key={period.n} value={period.n}>
                {period.start}
              </option>
            ))}
          </select>
        </label>
        <label className="cab-field">
          <span className="cab-field__label">{t('cabinet.rooms.to')}</span>
          <select value={last} onChange={(event) => setLast(Number(event.target.value))}>
            {periods
              .filter((period) => period.n >= first)
              .map((period) => (
                <option key={period.n} value={period.n}>
                  {period.end}
                </option>
              ))}
          </select>
        </label>
      </div>
      {rooms?.length ? <h2 aria-live="polite">{t('cabinet.rooms.count', { count: rooms.length })}</h2> : null}
      <RoomChoice rooms={rooms} />
    </section>
  )
}

export default FreeRooms
