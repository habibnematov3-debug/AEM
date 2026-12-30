import { Link } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'
import { getMapPath } from '../utils/venue'

/** Rooms, block by block. With `onPick` they are choices, without it links to the 3D map. */
function RoomChoice({ rooms, value, onPick }) {
  const { t } = useI18n()
  if (!rooms) return <p className="tt-quiet">{t('cabinet.change.unknownRooms')}</p>
  if (!rooms.length) return <p className="tt-quiet">{t('cabinet.change.noRooms')}</p>
  const blocks = [...new Set(rooms.map((room) => room.block))]

  return (
    <div className="cab-rooms">
      {blocks.map((block) => (
        <div key={block}>
          <h3>{t('timetable.block', { block })}</h3>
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
      ))}
    </div>
  )
}

export default RoomChoice
