import { useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'

import { getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getSeason } from '../utils/season'
import { getPin } from '../utils/venue'
import SeasonFall from './SeasonFall'
import '../styles/campus-scene.css'

// Labels closer than the gap (in percent of the picture) would cover each other.
const WIDE = { count: 5, x: 17, y: 15 }
// On a phone the picture is wider than the screen: labels of the eastern
// buildings grow to the left of their pin, or the screen would cut them.
const NARROW = { count: 3, x: 34, y: 30, eastFrom: 70, eastShift: 12 }

/** The campus with upcoming events pinned to the buildings where they happen. */
function CampusScene({ events }) {
  const { languageCode } = useI18n()
  const sceneRef = useRef(null)
  const season = getSeason()
  const picture = season === 'winter' ? 'campus-winter' : 'campus'
  const pins = useMemo(() => {
    const limit = window.matchMedia('(max-width: 900px)').matches ? NARROW : WIDE
    const placed = []
    for (const event of events) {
      const { x, y } = getPin(event)
      const isEast = x > limit.eastFrom
      const pin = { event, x, y, isEast, labelX: isEast ? x - limit.eastShift : x }
      const isFree = placed.every(
        (other) => Math.abs(other.labelX - pin.labelX) > limit.x || Math.abs(other.y - pin.y) > limit.y,
      )
      if (isFree) placed.push(pin)
      if (placed.length === limit.count) break
    }
    // Pins lower on the picture stand in front.
    return placed.sort((a, b) => a.y - b.y)
  }, [events])

  function handlePointerMove(event) {
    if (event.pointerType !== 'mouse') return
    const box = sceneRef.current.getBoundingClientRect()
    sceneRef.current.style.setProperty('--px', ((event.clientX - box.left) / box.width - 0.5).toFixed(3))
    sceneRef.current.style.setProperty('--py', ((event.clientY - box.top) / box.height - 0.5).toFixed(3))
  }

  return (
    <div className="campus-scene" ref={sceneRef} onPointerMove={handlePointerMove}>
      <img
        className="campus-scene__image"
        src={`/venues/${picture}.webp`}
        srcSet={`/venues/${picture}-small.webp 900w, /venues/${picture}.webp 1760w`}
        sizes="(max-width: 900px) 135vw, 1280px"
        width="1760"
        height="894"
        alt=""
        fetchPriority="high"
      />
      <SeasonFall season={season} />
      {pins.map(({ event, x, y, isEast }, index) => {
        const { day, month } = getDayAndMonth(event.eventDate, languageCode)
        return (
          <Link
            key={event.id}
            to={`/events/${event.id}`}
            state={{ event }}
            className={isEast ? 'campus-pin campus-pin--east' : 'campus-pin'}
            style={{ left: `${x}%`, top: `${y}%`, '--order': index }}
          >
            <span>
              <b>
                {day} {month}
              </b>
              <em>{event.title}</em>
            </span>
          </Link>
        )
      })}
    </div>
  )
}

export default CampusScene
