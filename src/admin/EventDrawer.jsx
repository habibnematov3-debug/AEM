import { useEffect, useId, useRef, useState } from 'react'

import { checkInParticipant, fetchAdminParticipants, removeAdminParticipant } from '../api/aemApi'
import CardMenu from '../cabinet/CardMenu'
import { EventArt } from '../components/EventPoster'
import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { downloadCsv } from '../utils/csv'
import { getEventLifecycle, toDateKey } from '../utils/eventTime'
import { publicSiteUrl } from '../utils/site'
import { useAdmin } from './AdminContext'
import { getChecks, matchesText } from './adminEvents'
import { Checks, Icon, SearchField, SlimButton, StatusTag } from './parts'
import { useWhenText } from './useWhenText'

const REASONS = ['place', 'details', 'duplicate', 'content']
const MAX_REASON = 500

function RejectForm({ event, onDone }) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  const { reject } = useAdmin()
  const [reason, setReason] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const fieldRef = useRef(null)

  // The keyboard of a phone would hide the ready answers.
  useEffect(() => {
    if (!isPhone) fieldRef.current.focus()
  }, [isPhone])

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault()
    setIsBusy(true)
    const ok = await reject(event, reason.trim())
    setIsBusy(false)
    if (ok) onDone()
  }

  return (
    <form className="adm-reject" onSubmit={handleSubmit}>
      <h3>{t('admin.reject.title')}</h3>
      <p className="adm-quiet">{t('admin.reject.help')}</p>
      <div className="adm-reject__presets">
        {REASONS.map((key) => {
          const text = t(`admin.reject.presets.${key}`)
          return (
            <button key={key} type="button" aria-pressed={reason === text} onClick={() => setReason(text)}>
              {text}
            </button>
          )
        })}
      </div>
      <textarea
        ref={fieldRef}
        rows={3}
        maxLength={MAX_REASON}
        value={reason}
        onChange={(changeEvent) => setReason(changeEvent.target.value)}
        placeholder={t('admin.reject.placeholder')}
        aria-label={t('admin.reject.placeholder')}
      />
      <div className="adm-actions">
        <button type="submit" className="adm-button adm-button--danger" disabled={isBusy || !reason.trim()}>
          {t('admin.reject.send')}
        </button>
        <button type="button" className="adm-button" disabled={isBusy} onClick={onDone}>
          {t('admin.cancel')}
        </button>
      </div>
    </form>
  )
}

function People({ event }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const { ask, attempt, reload, say } = useAdmin()
  const [people, setPeople] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState('')
  // The server counts a person as here only until the event ends.
  const canCheckIn = event.eventDate === toDateKey(new Date()) && getEventLifecycle(event) !== 'finished'

  useEffect(() => {
    let isCurrent = true
    fetchAdminParticipants(event.id)
      .then((list) => isCurrent && setPeople(list))
      .catch(() => isCurrent && setHasFailed(true))
    return () => {
      isCurrent = false
    }
  }, [event.id])

  if (hasFailed) return <p className="adm-quiet">{t('admin.loadError')}</p>
  if (!people) return <p className="adm-quiet">{t('common.loadingPage')}</p>
  const active = people.filter((person) => person.status !== 'cancelled')
  if (!active.length) return <p className="adm-quiet">{t('admin.people.none')}</p>

  async function handleCheckIn(person) {
    setBusyId(person.id)
    await attempt(async () => {
      await checkInParticipant(event.id, person.id)
      setPeople((list) =>
        list.map((row) => (row.id === person.id ? { ...row, status: 'attended', checkedInAt: new Date().toISOString() } : row)),
      )
      say(t('admin.people.checkedIn', { name: person.name }))
    })
    setBusyId('')
  }

  function handleRemove(person) {
    ask({
      title: t('admin.people.removeTitle', { name: person.name }),
      text: <p>{t('admin.people.removeText')}</p>,
      action: t('admin.people.remove'),
      danger: true,
      onConfirm: () =>
        attempt(async () => {
          await removeAdminParticipant(event.id, person.id)
          setPeople((list) => list.filter((row) => row.id !== person.id))
          say(t('admin.people.removed', { name: person.name }))
          reload()
        }),
    })
  }

  function handleDownload() {
    const time = (value) => (value ? new Date(value).toLocaleString('sv-SE').slice(0, 16) : '')
    downloadCsv(`aem-${event.id}-${event.eventDate}.csv`, [
      ['name', 'group', 'email', 'status', 'joined', 'checkedIn'].map((key) => t(`admin.people.columns.${key}`)),
      ...active.map((person) => [
        person.name,
        person.studyGroup,
        person.email,
        t(`admin.people.${person.status}`),
        time(person.joinedAt),
        time(person.checkedInAt),
      ]),
    ])
  }

  const shown = active.filter((person) => matchesText([person.name, person.email, person.studyGroup], query))

  return (
    <>
      <div className="adm-people-tools">
        {active.length > 8 ? <SearchField value={query} onChange={setQuery} placeholder={t('admin.people.search')} /> : null}
        <SlimButton icon="download" label={t('admin.downloadList')} onClick={handleDownload} />
      </div>
      {shown.length ? (
        <ul className="adm-people">
          {shown.map((person) => (
            <li key={person.id}>
              <span>
                <strong>{person.name}</strong>
                <span className="adm-quiet">{[person.studyGroup, person.email].filter(Boolean).join(', ')}</span>
              </span>
              <span className="adm-people__side">
                {canCheckIn && person.status === 'joined' ? (
                  <button type="button" className="adm-button" disabled={busyId === person.id} onClick={() => handleCheckIn(person)}>
                    {t(isPhone ? 'eventDetails.checkIn' : 'admin.people.checkIn')}
                  </button>
                ) : (
                  <span className="adm-quiet" title={formatDisplayDate(person.joinedAt, languageCode, { day: 'numeric', month: 'long' })}>
                    {t(`admin.people.${person.status}`)}
                  </span>
                )}
                {isPhone ? (
                  <CardMenu title={person.name} items={[{ label: t('admin.people.remove'), onClick: () => handleRemove(person), isDanger: true }]} />
                ) : (
                  <button
                    type="button"
                    className="adm-icon-button"
                    onClick={() => handleRemove(person)}
                    aria-label={`${t('admin.people.remove')}: ${person.name}`}
                    title={t('admin.people.remove')}
                  >
                    <Icon name="close" />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="adm-quiet">{t('admin.nothingFound')}</p>
      )}
    </>
  )
}

/** One event with everything an admin can do to it, over the current page. */
function EventDrawer({ event, startMode, onClose, paused }) {
  const { t } = useI18n()
  const whenText = useWhenText()
  const titleId = useId()
  const closeRef = useRef(null)
  const panelRef = useRef(null)
  const isPhone = useIsPhone()
  const { approve, askDelete, editEvent, events, timetables } = useAdmin()
  const [isRejecting, setIsRejecting] = useState(startMode === 'reject')
  const [isBusy, setIsBusy] = useState(false)
  const peopleCount = event.joinedCount + event.waitlistCount

  useEffect(() => {
    const previous = document.activeElement
    if (startMode !== 'reject') closeRef.current?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [startMode])

  useEffect(() => {
    if (paused) return undefined
    function handleKey(keyEvent) {
      // A menu that is open over the event takes the keys.
      if (document.querySelector('.modal-shell')) return
      if (keyEvent.key === 'Escape') onClose()
      if (keyEvent.key !== 'Tab') return
      const stops = panelRef.current.querySelectorAll('a[href], button:not(:disabled), input, textarea')
      const last = stops[stops.length - 1]
      if (keyEvent.shiftKey && document.activeElement === stops[0]) {
        keyEvent.preventDefault()
        last.focus()
      } else if (!keyEvent.shiftKey && document.activeElement === last) {
        keyEvent.preventDefault()
        stops[0].focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, paused])

  async function handleApprove() {
    setIsBusy(true)
    await approve(event)
    setIsBusy(false)
  }

  const status = event.moderationStatus
  const actions = [
    status !== 'approved' && { label: t('admin.event.approve'), kind: 'adm-button--primary', onClick: handleApprove },
    { label: t('admin.event.edit'), kind: '', onClick: () => editEvent(event) },
    status !== 'rejected' && { label: t('admin.event.reject'), kind: '', onClick: () => setIsRejecting(true) },
    { label: t('admin.event.delete'), kind: 'adm-button--danger-quiet', isDanger: true, onClick: () => askDelete([event], onClose) },
  ].filter(Boolean)
  // On phones the answer to a request is under the thumb; the rest is behind three dots.
  const main = !isPhone ? actions : status === 'pending' ? [actions[2], actions[0]] : status === 'rejected' ? [actions[1], actions[0]] : [actions[0]]

  return (
    <div className="adm-drawer" onClick={onClose}>
      <aside
        ref={panelRef}
        className="adm-drawer__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(clickEvent) => clickEvent.stopPropagation()}
      >
        <div className="adm-drawer__art">
          <EventArt event={event} eager />
          <button ref={closeRef} type="button" className="adm-drawer__close" onClick={onClose} aria-label={t('admin.close')}>
            <Icon name="close" />
          </button>
        </div>

        <div className="adm-drawer__body">
          <StatusTag event={event} />
          <h2 id={titleId}>{event.title}</h2>
          <p className="adm-drawer__when">
            {whenText(event)}
            <br />
            {event.location}
          </p>
          <Checks checks={getChecks(event, events ?? [], timetables)} />

          {isRejecting ? (
            <RejectForm event={event} onDone={() => setIsRejecting(false)} />
          ) : (
            <>
              <div className="adm-actions adm-drawer__actions">
                {isPhone ? <CardMenu title={event.title} items={actions.filter((action) => !main.includes(action))} /> : null}
                {main.map(({ label, kind, onClick }) => (
                  <button key={label} type="button" className={`adm-button ${kind}`} disabled={isBusy} onClick={onClick}>
                    {label}
                  </button>
                ))}
              </div>
              {/* On a phone the button it speaks about is at the bottom of the screen. */}
              {peopleCount && !isPhone ? <p className="adm-quiet">{t('admin.event.editNote')}</p> : null}
            </>
          )}

          {status === 'rejected' && event.rejectionReason ? (
            <p className="adm-reason">
              <strong>{t('admin.event.rejectedBecause')}</strong>
              {event.rejectionReason}
            </p>
          ) : null}

          <p className="adm-drawer__description">{event.description}</p>
          <p className="adm-quiet">
            {t('admin.event.organizer')}: {event.creatorName}
          </p>
          {status === 'approved' ? (
            <a className="adm-link" href={`${publicSiteUrl}/events/${event.id}`} target="_blank" rel="noreferrer">
              {t('admin.event.openOnSite')}
            </a>
          ) : null}

          <section className="adm-drawer__people">
            <h3>
              {t('admin.people.title')}{' '}
              <span className="adm-quiet">{event.capacity ? `${event.joinedCount} / ${event.capacity}` : event.joinedCount}</span>
            </h3>
            <People event={event} />
          </section>
        </div>
      </aside>
    </div>
  )
}

export default EventDrawer
