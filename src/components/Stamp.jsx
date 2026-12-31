import { useId } from 'react'

import { getCategoryKey } from '../constants/eventCategories'
import { getTopicLook } from '../constants/topicLooks'
import { getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import '../styles/stamp.css'

const MAX_TITLE = 21

/** The mark an attended event leaves: on its ticket and in the profile. */
function Stamp({ event, isNew = false, isPlain = false }) {
  const id = useId()
  const { languageCode, t } = useI18n()
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)
  const look = getTopicLook(getCategoryKey(event.category))
  const title = event.title.length > MAX_TITLE ? `${event.title.slice(0, MAX_TITLE - 1).trim()}…` : event.title

  return (
    <svg
      className={isNew ? 'stamp stamp--new' : 'stamp'}
      viewBox="0 0 120 120"
      aria-hidden="true"
      style={{ '--turn': `${((Number(event.id) * 7) % 25) - 12}deg`, color: isPlain ? '#fff' : look.base }}
    >
      <defs>
        <path id={`${id}top`} d="M16.500 60a43.500 43.500 0 0 1 87 0" />
        <path id={`${id}bottom`} d="M9 60a51 51 0 0 0 102 0" />
      </defs>
      <circle cx="60" cy="60" r="57" className="stamp__edge" />
      <circle cx="60" cy="60" r="37" />
      <path d={look.sign} transform="translate(46.200 29) scale(1.150)" />
      <text x="60" y="76" className="stamp__came">
        {t('stamps.came')}
      </text>
      <text>
        <textPath href={`#${id}top`} startOffset="50%">
          {title}
        </textPath>
      </text>
      <text>
        <textPath href={`#${id}bottom`} startOffset="50%">
          {day} {month}
        </textPath>
      </text>
    </svg>
  )
}

export default Stamp
