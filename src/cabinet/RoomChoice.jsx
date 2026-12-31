import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'
import { getMapPath, getRoomBlock } from '../utils/venue'

/**
 * Rooms of one block at a time. With `onPick` they are choices, without it links
 * to the 3D map. `near` is a room whose block is shown first.
 */
function RoomChoice({ rooms, value, onPick, near = '' }) {
  const { t } = useI18n()
  const [picked, setPicked] = useState('')
  if (!rooms) return <p className="tt-quiet">{t('cabinet.change.unknownRooms')}</p>
  if (!rooms.length) return <p className="tt-quiet">{t('cabinet.change.noRooms')}</p>
  const blocks = [...new Set(rooms.map((room) => room.block))]
  const block = [picked, getRoomBlock(near), blocks[0]].find((name) => blocks.includes(name))

  return (
    <div className="cab-rooms">
      {blocks.length > 1 ? (
        <div className="cab-blocks" role="group" aria-label={t('cabinet.rooms.block')}>
          {blocks.map((name) => (
            <button key={name} type="button" aria-pressed={name === block} aria-label={t('timetable.block', { block: name })} onClick={() => setPicked(name)}>
              {name} <small>{rooms.filter((room) => room.block === name).length}</small>
            </button>
          ))}
        </div>
      ) : null}
      <ul>
        {rooms
          .filter((room) => room.block === block)
          .map((room) => {
            const label = (
              <>
                {room.name}
                {room.seats ? <small>{t('timetable.seats', { count: room.seats })}</small> : null}
              </>
            )
            return (
              <li key={room.name}>
                {onPick ? (
                  <button type="button" aria-pressed={room.name === value} onClick={() => onPick(room.name)}>
                    {label}
                  </button>
                ) : (
                  <Link to={getMapPath(room.name)} title={t('timetable.showIn3d')}>
                    {label}
                  </Link>
                )}
              </li>
            )
          })}
      </ul>
    </div>
  )
}

export default RoomChoice
