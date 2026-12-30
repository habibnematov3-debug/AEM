import { useState } from 'react'

import { getCategoryTone } from '../constants/eventCategories'
import { getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText } from '../utils/eventTime'
import TileField from './TileField'
import '../styles/poster.css'

/**
 * The event's picture, or a tile pattern made from the event itself when the
 * organizer did not upload one (or the picture fails to load).
 */
export function EventArt({ event, cols = 4, rows = 3, eager = false }) {
  const [failedUrl, setFailedUrl] = useState('')
  const imageUrl = event.customImageUrl

  return (
    <div className={`event-art tone-${getCategoryTone(event.category)}`}>
      {imageUrl && imageUrl !== failedUrl ? (
        <img
          src={imageUrl}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : (
        <TileField cols={cols} rows={rows} seed={event.title} order={0.62} />
      )}
    </div>
  )
}

function EventPoster({ event, size = 'card', as = 'h3', transitionName, eager = false }) {
  const Heading = as
  const { languageCode } = useI18n()
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)

  return (
    <div
      className={`poster poster--${size} tone-${getCategoryTone(event.category)}`}
      style={transitionName ? { viewTransitionName: transitionName } : undefined}
    >
      <EventArt event={event} cols={4} rows={size === 'card' ? 3 : 4} eager={eager} />
      {day ? (
        <div className="poster__date">
          <strong>{day}</strong>
          <span>{month}</span>
        </div>
      ) : null}
      <div className="poster__foot">
        <Heading className="poster__title">{event.title}</Heading>
        <p className="poster__meta">
          <span>{getTimeText(event)}</span>
          <span>{event.location}</span>
        </p>
      </div>
    </div>
  )
}

export default EventPoster
