import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import PageSEO from '../components/PageSEO'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { compareByStart, getEventLifecycle, shortTime } from '../utils/eventTime'
import { findBlock, findVenue, getRoomBlock } from '../utils/venue'
import '../styles/campus-page.css'

// The 3D campus is a separate site served under this address (see vercel.json),
// so this page can move its camera and hide the controls AEM already has.
const CAMPUS_URL = '/campus-3d/'
const CAMPUS_LANGUAGE_KEY = 'ajou-lang'
const READY_TIMEOUT_MS = 40_000
const HIDDEN_CONTROLS = 'header, #lang { display: none !important; }'
// While one of these is open, or during a walk, the campus needs the space of our event list.
const CAMPUS_PANELS = ['directory', 'settings', 'journey', 'trip']

function CampusPage({ events }) {
  const { languageCode, t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const frameRef = useRef(null)
  const [status, setStatus] = useState('loading')
  const [isCampusBusy, setIsCampusBusy] = useState(false)
  const selectedId = searchParams.get('event') ?? ''
  // The timetable opens this page for one of its rooms.
  const room = selectedId ? '' : (searchParams.get('room') ?? '')
  const roomBlock = getRoomBlock(room)

  const onMap = useMemo(
    () =>
      events
        .filter((event) => getEventLifecycle(event) !== 'finished')
        .map((event) => ({ event, venue: findVenue(event) }))
        .filter((item) => item.venue)
        .sort((a, b) => compareByStart(a.event, b.event)),
    [events],
  )
  const roomPlace = findBlock(roomBlock)?.place
  const selectedPlace = onMap.find((item) => item.event.id === selectedId)?.venue.place ?? roomPlace

  // The campus reads its language when it opens.
  const [frameKey] = useState(() => {
    try {
      window.localStorage.setItem(CAMPUS_LANGUAGE_KEY, languageCode)
    } catch {
      // Without storage the campus picks the language itself.
    }
    return 'campus'
  })

  const getCampusButton = useCallback((id) => {
    try {
      return frameRef.current?.contentDocument?.getElementById(id) ?? null
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    const startedAt = Date.now()
    const id = window.setInterval(() => {
      const doc = frameRef.current?.contentDocument
      const isReady = getCampusButton('place0') && doc?.querySelector('canvas')
      if (isReady) {
        const style = doc.createElement('style')
        style.textContent = HIDDEN_CONTROLS
        doc.head.append(style)
        setStatus('ready')
      } else if (Date.now() - startedAt > READY_TIMEOUT_MS) {
        setStatus('failed')
      } else {
        return
      }
      window.clearInterval(id)
    }, 250)
    return () => window.clearInterval(id)
  }, [getCampusButton])

  useEffect(() => {
    const body = status === 'ready' ? frameRef.current?.contentDocument?.body : null
    if (!body) return undefined
    const panels = CAMPUS_PANELS.map(getCampusButton).filter(Boolean)
    const update = () => setIsCampusBusy(body.classList.contains('walking') || panels.some((panel) => !panel.hidden))
    const observer = new MutationObserver(update)
    observer.observe(body, { attributes: true, attributeFilter: ['class'] })
    panels.forEach((panel) => observer.observe(panel, { attributes: true, attributeFilter: ['hidden'] }))
    update()
    return () => observer.disconnect()
  }, [getCampusButton, status])

  useEffect(() => {
    if (status === 'ready') getCampusButton(`lang-${languageCode}`)?.click()
  }, [getCampusButton, languageCode, status])

  useEffect(() => {
    if (status === 'ready' && selectedPlace !== undefined) getCampusButton(`place${selectedPlace}`)?.click()
  }, [getCampusButton, selectedPlace, status])

  function handleSelect(event, venue) {
    if (event.id === selectedId) getCampusButton(`place${venue.place}`)?.click()
    else setSearchParams({ event: event.id }, { replace: true })
  }

  return (
    <div className="campus-page">
      <PageSEO title={t('campus.title')} description={t('landing.seoDescription')} path="/campus" />
      <h1 className="sr-only">{t('campus.title')}</h1>
      <iframe key={frameKey} ref={frameRef} src={CAMPUS_URL} title={t('campus.title')} allow="fullscreen" />

      {status !== 'ready' ? (
        <div className="campus-page__cover" role="status">
          <img src="/venues/campus-small.webp" alt="" />
          {status === 'failed' ? (
            <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
              {t('common.retry')}
            </button>
          ) : (
            <span>{t('common.loadingPage')}</span>
          )}
        </div>
      ) : null}

      {(onMap.length || roomPlace !== undefined) && !isCampusBusy ? (
        <ul className="campus-events">
          {roomPlace !== undefined ? (
            <li className="campus-events__item campus-events__item--on">
              <button type="button" onClick={() => getCampusButton(`place${roomPlace}`)?.click()}>
                <strong>{room}</strong>
                <span>{t('timetable.block', { block: roomBlock })}</span>
              </button>
            </li>
          ) : null}
          {onMap.map(({ event, venue }) => {
            const isSelected = event.id === selectedId
            return (
              <li key={event.id} className={isSelected ? 'campus-events__item campus-events__item--on' : 'campus-events__item'}>
                <button type="button" onClick={() => handleSelect(event, venue)} aria-pressed={isSelected}>
                  <strong>{event.title}</strong>
                  <span>
                    {formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { day: 'numeric', month: 'short' })},{' '}
                    {shortTime(event.startTime)}
                  </span>
                </button>
                {isSelected ? (
                  <Link to={`/events/${event.id}`} state={{ event }} className="button button--primary button--small">
                    {t('eventDetails.openEvent')}
                  </Link>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

export default CampusPage
