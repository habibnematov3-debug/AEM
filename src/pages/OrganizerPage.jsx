import { useCallback, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import CardMenu from '../cabinet/CardMenu'
import FormWindow from '../cabinet/FormWindow'
import Notice from '../cabinet/Notice'
import CreateEventForm from '../components/CreateEventForm'
import { EventArt } from '../components/EventPoster'
import Modal from '../components/Modal'
import PageSEO from '../components/PageSEO'
import { useIsPhone } from '../hooks/useIsPhone'
import { useNotice } from '../hooks/useNotice'
import { formatDisplayDate, getDayAndMonth } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { getTimeText } from '../utils/eventTime'
import '../styles/poster.css'
import '../styles/organizer-events.css'

function getEventLifecycle(event) {
  if (!event?.eventDate) {
    return null
  }

  const startTime = event.startTime || '00:00'
  const endTime = event.endTime || startTime
  const start = new Date(`${event.eventDate}T${startTime}`).getTime()
  const end = new Date(`${event.eventDate}T${endTime}`).getTime()
  const now = Date.now()

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null
  }

  if (now < start) {
    return 'upcoming'
  }

  if (now > end) {
    return 'finished'
  }

  return 'inProgress'
}

// One plain status per event, in the order an organiser cares about.
function getOrganizerStatus(event) {
  const lifecycle = getEventLifecycle(event)
  if (event.moderationStatus === 'rejected') return 'rejected'
  if (lifecycle === 'finished') return 'finished'
  if (event.moderationStatus === 'pending') return 'pending'
  if (lifecycle === 'inProgress') return 'now'
  return 'live'
}

const STATUS_ORDER = { rejected: 0, pending: 1, now: 2, live: 3, finished: 4 }

function eventStartKey(event) {
  return `${event.eventDate || '9999-12-31'}T${event.startTime || '00:00'}`
}

function OwnEvent({ event, status, onEdit, onDelete }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const { day, month } = getDayAndMonth(event.eventDate, languageCode)
  // The picture already carries the date.
  const [weekday] = formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { weekday: isPhone ? 'short' : 'long' }).split(',')

  let people
  if (status === 'finished' && (event.checkedInCount || event.noShowCount)) {
    people = t('organizerPage.row.attended', { attended: event.checkedInCount, total: event.joinedCount })
  } else if (event.capacity) {
    people = t('organizerPage.row.signupsOf', { count: event.joinedCount, capacity: event.capacity })
  } else {
    people = t('organizerPage.row.signups', { count: event.joinedCount })
  }
  if (event.waitlistCount > 0 && status !== 'finished') {
    people += `, ${t('organizerPage.row.waitlist', { count: event.waitlistCount })}`
  }

  const canEdit = status !== 'finished'
  const isRejected = status === 'rejected'
  const editButton = (
    <button type="button" className="button button--outline button--small" onClick={() => onEdit(event)}>
      {t('eventCard.edit')}
    </button>
  )
  const menu = [
    ...(isPhone && canEdit ? [{ label: t('eventCard.edit'), onClick: () => onEdit(event) }] : []),
    { label: t('eventCard.delete'), onClick: () => onDelete(event), isDanger: true },
  ]

  return (
    <article className={`own-event own-event--${status}`}>
      <Link to={`/events/${event.id}`} className="own-event__art" tabIndex={-1} aria-hidden="true">
        <EventArt event={event} />
        <span className="poster__date">
          <strong>{day}</strong>
          <span>{month}</span>
        </span>
      </Link>

      <div className="own-event__body">
        <span className={`own-event__status own-event__status--${status}`}>{t(`organizerPage.status.${status}`)}</span>
        <h3>
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p>
          {[weekday, getTimeText(event)].filter(Boolean).join(', ')}
          <br />
          {event.location}
        </p>
        {status === 'pending' || isRejected ? null : (
          <p>
            <b>{people}</b>
          </p>
        )}
      </div>

      <div className="own-event__actions">
        {canEdit && !isPhone && !isRejected ? editButton : null}
        <CardMenu title={event.title} items={menu} />
      </div>

      {isRejected ? (
        <div className="own-event__note">
          <p>
            <strong>{t('organizerPage.row.rejectedReason')}</strong> {event.rejectionReason || t('organizerPage.row.noReason')}
          </p>
          {editButton}
        </div>
      ) : null}
    </article>
  )
}

function OrganizerPage({
  currentUser,
  events = [],
  eventsLoading = false,
  searchValue = '',
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onClearSearch = () => {},
}) {
  const { t } = useI18n()
  const { notice, say } = useNotice()
  const [searchParams, setSearchParams] = useSearchParams()
  // { event } to change one and {} for a new one. "Create an event" links
  // elsewhere on the site open the form straight away.
  const [form, setForm] = useState(() => (searchParams.has('create') ? {} : null))
  const [eventToDelete, setEventToDelete] = useState(null)
  const isFormDirty = useRef(false)
  const handleDirtyChange = useCallback((isDirty) => {
    isFormDirty.current = isDirty
  }, [])

  const ownEvents = useMemo(() => events.filter((event) => event.creatorId === currentUser?.id), [currentUser, events])

  const { active, past } = useMemo(() => {
    const query = searchValue.trim().toLowerCase()
    const rows = ownEvents
      .filter((event) => `${event.title} ${event.location} ${event.category}`.toLowerCase().includes(query))
      .map((event) => ({ event, status: getOrganizerStatus(event) }))
    return {
      active: rows
        .filter((row) => row.status !== 'finished')
        .sort(
          (a, b) =>
            STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || eventStartKey(a.event).localeCompare(eventStartKey(b.event)),
        ),
      past: rows
        .filter((row) => row.status === 'finished')
        .sort((a, b) => eventStartKey(b.event).localeCompare(eventStartKey(a.event))),
    }
  }, [ownEvents, searchValue])

  function closeForm() {
    isFormDirty.current = false
    setForm(null)
    if (searchParams.has('create')) setSearchParams({}, { replace: true })
  }

  function handleCancelForm() {
    // Closing by Esc, the backdrop or a button must not silently throw away typed text.
    if (isFormDirty.current && !window.confirm(t('eventForm.discardConfirm'))) return
    closeForm()
  }

  // Errors go back to the form, which shows them next to the field.
  async function handleSubmit(formData) {
    if (form.event) await onUpdateEvent(form.event.id, formData)
    else await onCreateEvent(formData)
    say(t(form.event ? 'organizerPage.updatedSuccess' : 'organizerPage.createdSuccess'))
    closeForm()
  }

  const createButton = (
    <button type="button" className="button button--primary" onClick={() => setForm({})}>
      {t('organizerPage.createEvent')}
    </button>
  )

  const renderRow = ({ event, status }) => (
    <OwnEvent key={event.id} event={event} status={status} onEdit={() => setForm({ event })} onDelete={setEventToDelete} />
  )

  return (
    <section className="own-events">
      <PageSEO title={t('organizerPage.title')} description={t('organizerPage.subtitle')} path="/organizer" />
      <div className="own-events__head">
        <h1 className="in-top-line">{t('organizerPage.title')}</h1>
        {ownEvents.length ? createButton : null}
      </div>

      {eventsLoading ? (
        <div className="own-events__list" aria-hidden="true">
          <div className="own-events__loading" />
          <div className="own-events__loading" />
        </div>
      ) : active.length || past.length ? (
        <>
          {active.length ? <div className="own-events__list">{active.map(renderRow)}</div> : null}
          {past.length ? (
            <section className="own-events__list" aria-labelledby="own-past-title">
              <h2 id="own-past-title">{t('organizerPage.pastTitle', { count: past.length })}</h2>
              {past.map(renderRow)}
            </section>
          ) : null}
        </>
      ) : ownEvents.length ? (
        <div className="own-events__empty">
          <h2>{t('organizerPage.noResultsTitle')}</h2>
          <button type="button" className="button button--outline" onClick={onClearSearch}>
            {t('students.clearSearch')}
          </button>
        </div>
      ) : (
        <div className="own-events__empty">
          <h2>{t('organizerPage.noEventsTitle')}</h2>
          <p>{t('organizerPage.noEventsDescription')}</p>
          {createButton}
        </div>
      )}

      {form ? (
        <Modal size="lg" onClose={handleCancelForm} labelledBy="event-form-title">
          <CreateEventForm
            mode={form.event ? 'edit' : 'create'}
            initialValues={form.event ?? null}
            currentUserId={currentUser?.id}
            onCancel={handleCancelForm}
            onSubmit={handleSubmit}
            onDirtyChange={handleDirtyChange}
            titleId="event-form-title"
          />
        </Modal>
      ) : null}

      {eventToDelete ? (
        <FormWindow
          title={t('organizerPage.deleteTitle')}
          submitLabel={t('organizerPage.delete')}
          size="md"
          isDanger
          onSubmit={async () => {
            await onDeleteEvent(eventToDelete.id)
            say(t('organizerPage.deletedSuccess'))
          }}
          onClose={() => setEventToDelete(null)}
        >
          <p>{t('organizerPage.deleteDescription', { title: eventToDelete.title })}</p>
        </FormWindow>
      ) : null}

      <Notice notice={notice} />
    </section>
  )
}

export default OrganizerPage
