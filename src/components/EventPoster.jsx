import { useState } from 'react'

import { getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText } from '../utils/eventTime'
import { getVenueImage } from '../utils/venue'
import '../styles/poster.css'

/** The event's picture, or a 3D view of the building where it happens. */
export function EventArt({ event, eager = false }) {
  const [failedUrl, setFailedUrl] = useState('')
  const ownImage = event.customImageUrl && event.customImageUrl !== failedUrl ? event.customImageUrl : ''

  return (
    <div className="event-art">
      <img
        src={ownImage || getVenueImage(event)}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onError={ownImage ? () => setFailedUrl(ownImage) : undefined}
      />
    </div>
  )
}

function EventPoster({ event, size = 'card', as = 'h3', transitionName, eager = false }) {
  const Heading = as
  const { languageCode } = useI18n()
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)

  return (
    <div className={`poster poster--${size}`}>
      <div className="poster__cover" style={transitionName ? { viewTransitionName: transitionName } : undefined}>
        <EventArt event={event} eager={eager} />
        {day ? (
          <div className="poster__date">
            <strong>{day}</strong>
            <span>{month}</span>
          </div>
        ) : null}
      </div>
      <div className="poster__text">
        <Heading className="poster__title">{event.title}</Heading>
        {size === 'card' ? (
          <p className="poster__meta">{[getTimeText(event), event.location].filter(Boolean).join(', ')}</p>
        ) : null}
      </div>
    </div>
  )
}

export default EventPoster
