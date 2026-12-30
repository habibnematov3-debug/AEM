import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'
import { toDateKey } from '../utils/eventTime'
import { getClosingText, getSizeText } from '../utils/surveys'
import './surveys.css'

const LATER_KEY = 'aem-surveys-later'

function readLater() {
  try {
    return window.localStorage.getItem(LATER_KEY)
  } catch {
    return null
  }
}

/** Asks for an answer above the pages students open every day. "Later" hides it until tomorrow. */
function SurveyBand({ surveys }) {
  const { languageCode, t } = useI18n()
  const [later, setLater] = useState(readLater)
  const today = toDateKey(new Date())
  const [survey] = surveys
  if (!survey || later === today) return null

  function postpone() {
    try {
      window.localStorage.setItem(LATER_KEY, today)
    } catch {
      // Private windows may refuse storage; the band then hides until the page is reloaded.
    }
    setLater(today)
  }

  return (
    <section className="sv-band" aria-label={t('surveys.title')}>
      <div className="sv-band__text">
        <strong>{survey.title}</strong>
        <span>
          {getSizeText(survey, t)}. {getClosingText(survey, t, languageCode)}.
        </span>
      </div>
      <div className="sv-band__actions">
        {surveys.length > 1 ? (
          <Link to="/surveys" className="sv-link">
            {t('surveys.band.more', { count: surveys.length - 1 })}
          </Link>
        ) : null}
        <button type="button" className="sv-link sv-link--quiet" onClick={postpone}>
          {t('surveys.band.later')}
        </button>
        <Link to={`/surveys/${survey.id}`} className="button button--primary">
          {t('surveys.band.answer')}
        </Link>
      </div>
    </section>
  )
}

export default SurveyBand
