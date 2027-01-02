import { useMemo } from 'react'
import { Link } from 'react-router-dom'

import CampusScene from '../components/CampusScene'
import EventWallCard, { OpenSlot } from '../components/EventWallCard'
import PageSEO from '../components/PageSEO'
import { useI18n } from '../i18n/LanguageContext'
import { compareByStart, getEventLifecycle } from '../utils/eventTime'
import { signInPath } from '../utils/joinIntent'
import '../styles/events-wall.css'
import '../styles/landing.css'

const MAX_UPCOMING = 7

function LandingPage({ events, eventsLoading }) {
  const { t } = useI18n()
  const upcoming = useMemo(
    () => events.filter((event) => getEventLifecycle(event) !== 'finished').sort(compareByStart),
    [events],
  )

  return (
    <div className="landing">
      <PageSEO title={t('landing.seoTitle')} description={t('landing.seoDescription')} path="/" />

      <section className="landing-hero">
        <div className="landing-hero__copy">
          <h1>{t('landing.title')}</h1>
          <div className="landing-hero__actions">
            <Link to="/students" className="button button--primary">
              {t('landing.browse')}
            </Link>
            {/* On phones these two are in the menu at the bottom. */}
            <Link to="/campus" className="button button--white landing-hero__in-menu">
              {t('header.campus')}
            </Link>
            <Link to="/timetable" className="button button--white landing-hero__in-menu">
              {t('timetable.title')}
            </Link>
          </div>
        </div>
        <CampusScene events={upcoming} />
      </section>

      <section className="landing-events">
        <div className="wall-grid">
          {eventsLoading ? (
            [0, 1, 2].map((index) => <div key={index} className="wall-skeleton" />)
          ) : (
            <>
              {upcoming.slice(0, MAX_UPCOMING).map((event, index) => (
                <EventWallCard key={event.id} event={event} currentUser={null} isLead={index === 0} />
              ))}
              <OpenSlot />
            </>
          )}
        </div>
      </section>

      <footer className="landing-footer">
        <span>AEM, Ajou University in Tashkent</span>
        <Link to={signInPath('')}>{t('header.signIn')}</Link>
      </footer>
    </div>
  )
}

export default LandingPage
