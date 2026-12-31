import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { fetchMyParticipations } from '../api/aemApi'
import { useI18n } from '../i18n/LanguageContext'
import Stamp from './Stamp'

const ROW = 5
const SEEN_KEY = 'aem-stamps-seen'

function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY)) ?? []
  } catch {
    return []
  }
}

/** One stamp for every event the person came to, and empty places for the next. */
function StampBook({ showsEmpty = true }) {
  const { t } = useI18n()
  const [attended, setAttended] = useState(null)
  // A stamp seen for the first time is pressed in front of the person.
  const [seen] = useState(readSeen)

  useEffect(() => {
    let isCurrent = true
    fetchMyParticipations()
      .then((list) => {
        if (!isCurrent) return
        const came = list
          .filter((item) => item.checkedInAt)
          .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt))
        setAttended(came)
        localStorage.setItem(SEEN_KEY, JSON.stringify(came.map((item) => item.id)))
      })
      // The profile works without the stamps.
      .catch(() => {})
    return () => {
      isCurrent = false
    }
  }, [])

  if (!attended || (!attended.length && !showsEmpty)) return null
  const slots = ROW - (attended.length % ROW)

  return (
    <section className="stamps">
      <h2>
        {t('stamps.title')}
        {attended.length ? <span>{attended.length}</span> : null}
      </h2>
      {attended.length ? null : <p>{t('stamps.empty')}</p>}
      <ul>
        {attended.map(({ id, event }) => (
          <li key={id}>
            <Link to={`/events/${event.id}`}>
              <Stamp event={event} isNew={!seen.includes(id)} />
              {event.title}
            </Link>
          </li>
        ))}
        {Array.from({ length: slots }, (_, index) => (
          <li key={index} aria-hidden="true">
            <div className="stamps__slot" />
          </li>
        ))}
      </ul>
    </section>
  )
}

export default StampBook
