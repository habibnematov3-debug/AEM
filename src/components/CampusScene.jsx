import { useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'

import { getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getPin } from '../utils/venue'
import '../styles/campus-scene.css'

// Pins closer than the gap (in percent of the picture) would cover each other.
const WIDE = { count: 5, x: 17, y: 11 }
const NARROW = { count: 3, x: 34, y: 21 }

/** The campus with upcoming events pinned to the buildings where they happen. */
function CampusScene({ events }) {
  const { languageCode } = useI18n()
  const sceneRef = useRef(null)
  const pins = useMemo(() => {
    const limit = window.matchMedia('(max-width: 900px)').matches ? NARROW : WIDE
    const placed = []
    for (const event of events) {
      const pin = { event, ...getPin(event) }
      const isFree = placed.every(
        (other) => Math.abs(other.x - pin.x) > limit.x || Math.abs(other.y - pin.y) > limit.y,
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
        src="/venues/campus.webp"
        srcSet="/venues/campus-small.webp 900w, /venues/campus.webp 1760w"
        sizes="(max-width: 900px) 135vw, 1280px"
        width="1760"
        height="894"
        alt=""
        fetchPriority="high"
      />
      {pins.map(({ event, x, y }, index) => {
        const { day, month } = getDayAndMonth(event.eventDate, languageCode)
        return (
          <Link
            key={event.id}
            to={`/events/${event.id}`}
            state={{ event }}
            className="campus-pin"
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
