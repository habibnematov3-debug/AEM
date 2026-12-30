import { useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'

import Countdown from '../components/Countdown'
import EventPoster from '../components/EventPoster'
import { OpenSlot } from '../components/EventWallCard'
import PageSEO from '../components/PageSEO'
import TicketShape from '../components/TicketShape'
import TileField from '../components/TileField'
import { useI18n } from '../i18n/LanguageContext'
import { compareByStart, getEventLifecycle, getEventStart, toDateKey } from '../utils/eventTime'
import { signInPath } from '../utils/joinIntent'
import { isPlainClick, useOpenEvent } from '../utils/viewNavigate'
import '../styles/events-wall.css'
import '../styles/landing.css'

const MAX_UPCOMING = 7

function PosterLink({ event, size, eager = false }) {
  const openEvent = useOpenEvent()
  const linkRef = useRef(null)

  return (
    <Link
      to={`/events/${event.id}`}
      ref={linkRef}
      className="wall-card__poster"
      onClick={(clickEvent) => {
        if (!isPlainClick(clickEvent)) return
        clickEvent.preventDefault()
        openEvent(event, linkRef.current?.firstElementChild)
      }}
    >
      <EventPoster event={event} size={size} eager={eager} />
    </Link>
  )
}

function LandingPage({ events, eventsLoading }) {
  const { t } = useI18n()
  const fieldRef = useRef(null)
  const upcoming = useMemo(
    () => events.filter((event) => getEventLifecycle(event) !== 'finished').sort(compareByStart),
    [events],
  )
  const [nextEvent, ...laterEvents] = upcoming
  const isNow = nextEvent && getEventLifecycle(nextEvent) === 'inProgress'
  const sampleEvent = nextEvent ?? {
    title: t('landing.sampleTitle'),
    category: 'academic',
    eventDate: toDateKey(new Date()),
    startTime: '18:00',
    endTime: '20:00',
    location: 'Ajou',
  }

  const steps = [
    { title: t('landing.step1Title'), text: t('landing.step1Text') },
    { title: t('landing.step2Title'), text: t('landing.step2Text') },
    { title: t('landing.step3Title'), text: t('landing.step3Text') },
  ]

  return (
    <div className="landing">
      <PageSEO title={t('landing.seoTitle')} description={t('landing.seoDescription')} path="/" />

      <section className="landing-hero" onPointerMove={(event) => fieldRef.current?.turnAt(event.clientX, event.clientY)}>
        <div className="landing-hero__field tone-ajou">
          <TileField cols={10} rows={10} seed="ajou-tashkent" order={0.94} settle handleRef={fieldRef} />
        </div>
        <div className="landing-hero__inner">
          <div className="landing-hero__copy">
            <h1>{t('landing.title')}</h1>
            <p>{t('landing.lead')}</p>
            <div className="landing-hero__actions">
              <Link to="/students" className="button button--gold">
                {t('landing.browse')}
              </Link>
              <Link to={signInPath('', 'signup')} className="button button--on-blue">
                {t('landing.signUp')}
              </Link>
            </div>
          </div>

          <div className="landing-hero__next">
            {nextEvent ? (
              <>
                <PosterLink event={nextEvent} size="large" eager />
                <p className="landing-hero__countdown">
                  {isNow ? (
                    <b>{t('landing.happeningNow')}</b>
                  ) : (
                    <>
                      {t('landing.startsIn')} <Countdown target={getEventStart(nextEvent)} />
                    </>
                  )}
                </p>
              </>
            ) : eventsLoading ? (
              <div className="wall-skeleton" />
            ) : (
              <div className="landing-hero__empty">
                <p>{t('landing.emptyWall')}</p>
                <Link to={signInPath('/organizer?create=1', 'signup')} className="button button--primary">
                  {t('landing.organizerAction')}
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {laterEvents.length ? (
        <section className="landing-section">
          <h2>{t('landing.upcomingTitle')}</h2>
          <div className="wall-grid">
            {laterEvents.slice(0, MAX_UPCOMING).map((event) => (
              <PosterLink key={event.id} event={event} />
            ))}
            <OpenSlot />
          </div>
        </section>
      ) : null}

      <section className="landing-section landing-steps">
        <div>
          <h2>{t('landing.stepsTitle')}</h2>
          <ol>
            {steps.map((step) => (
              <li key={step.title}>
                <strong>{step.title}</strong>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="landing-steps__ticket">
          <TicketShape
            event={sampleEvent}
            label={t('landing.sampleTicket')}
            code={<TileField cols={6} rows={6} seed="sample-code" order={0.2} />}
          />
        </div>
      </section>

      <section className="landing-organizer tone-gold">
        <div className="landing-organizer__inner">
          <h2>{t('landing.organizerTitle')}</h2>
          <div>
            <p>{t('landing.organizerText')}</p>
            <Link to={signInPath('/organizer?create=1', 'signup')} className="button button--primary">
              {t('landing.organizerAction')}
            </Link>
          </div>
        </div>
      </section>

      <footer className="landing-footer">
        <img src="/logo.png" alt="" width="44" height="44" loading="lazy" />
        <p>{t('landing.footerNote')}</p>
        <Link to="/students">{t('common.events')}</Link>
        <Link to="/auth">{t('header.signIn')}</Link>
      </footer>
    </div>
  )
}

export default LandingPage
