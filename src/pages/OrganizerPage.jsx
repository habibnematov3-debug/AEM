import { useCallback, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import CreateEventForm from '../components/CreateEventForm'
import { EventArt } from '../components/EventPoster'
import PageSEO from '../components/PageSEO'
import { useI18n } from '../i18n/LanguageContext'
import Modal from '../components/Modal'
import '../styles/organizer-events.css'
import { formatDisplayDate } from '../i18n/formatDate'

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

function OrganizerEventRow({ event, status, languageCode, t, onEdit, onDelete }) {
  const dateText =
    formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { weekday: 'short', day: 'numeric', month: 'short' }) ||
    event.eventDate
  const timeText = event.startTime ? event.startTime.slice(0, 5) : ''

  let signups
  if (status === 'finished' && (event.checkedInCount || event.noShowCount)) {
    signups = t('organizerPage.row.attended', { attended: event.checkedInCount, total: event.joinedCount })
  } else if (event.capacity) {
    signups = t('organizerPage.row.signupsOf', { count: event.joinedCount, capacity: event.capacity })
  } else {
    signups = t('organizerPage.row.signups', { count: event.joinedCount })
  }
  if (event.waitlistCount > 0 && status !== 'finished') {
    signups += `, ${t('organizerPage.row.waitlist', { count: event.waitlistCount })}`
  }

  return (
    <article className={`organizer-row organizer-row--${status}`}>
      <Link to={`/events/${event.id}`} className="organizer-row__thumb" tabIndex={-1} aria-hidden="true">
        <EventArt event={event} cols={4} rows={3} />
      </Link>

      <div className="organizer-row__body">
        <span className={`organizer-row__status organizer-row__status--${status}`}>
          {t(`organizerPage.status.${status}`)}
        </span>
        <h3 className="organizer-row__title">
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p className="organizer-row__meta">
          {dateText}
          {timeText ? `, ${timeText}` : ''}, {event.location}
        </p>
        {status !== 'pending' && status !== 'rejected' ? (
          <p className="organizer-row__signups">{signups}</p>
        ) : null}

        {status === 'rejected' ? (
          <div className="organizer-row__notice organizer-row__notice--rejected">
            <strong>{t('organizerPage.row.rejectedReason')}</strong>{' '}
            {event.rejectionReason || t('organizerPage.row.noReason')}
            <span>{t('organizerPage.row.rejectedHelp')}</span>
          </div>
        ) : null}
        {status === 'pending' ? (
          <p className="organizer-row__notice organizer-row__notice--pending">{t('organizerPage.row.pendingHelp')}</p>
        ) : null}
      </div>

      <div className="organizer-row__actions">
        <Link to={`/events/${event.id}`} className="organizer-row__button">
          {t('organizerPage.row.open')}
        </Link>
        {status !== 'finished' ? (
          <button type="button" className="organizer-row__button" onClick={() => onEdit(event)}>
            {t('eventCard.edit')}
          </button>
        ) : null}
        <button
          type="button"
          className="organizer-row__button organizer-row__button--danger"
          onClick={() => onDelete(event)}
          aria-label={`${t('eventCard.delete')}: ${event.title}`}
        >
          {t('eventCard.delete')}
        </button>
      </div>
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
  const { languageCode, t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  // "Create an event" links elsewhere on the site open the form straight away.
  const [isCreateFormOpen, setIsCreateFormOpen] = useState(() => searchParams.has('create'))
  const [editingEvent, setEditingEvent] = useState(null)
  const [eventPendingDelete, setEventPendingDelete] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [formFeedback, setFormFeedback] = useState({ type: '', message: '' })
  const formDirtyRef = useRef(false)
  const handleDirtyChange = useCallback((dirty) => {
    formDirtyRef.current = dirty
  }, [])

  const ownedEvents = useMemo(
    () => events.filter((event) => event.creatorId === currentUser?.id),
    [currentUser, events],
  )

  const userEvents = useMemo(() => {
    const query = searchValue.trim().toLowerCase()

    if (!query) {
      return ownedEvents
    }

    return ownedEvents.filter((event) => {
      const haystack = `${event.title} ${event.location} ${event.category}`.toLowerCase()
      return haystack.includes(query)
    })
  }, [ownedEvents, searchValue])

  const hasAccountEvents = ownedEvents.length > 0
  const searchActive = searchValue.trim().length > 0
  const { activeEvents, pastEvents, statusCounts } = useMemo(() => {
    const withStatus = userEvents.map((event) => ({ event, status: getOrganizerStatus(event) }))
    const active = withStatus
      .filter((row) => row.status !== 'finished')
      .sort(
        (a, b) =>
          STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
          eventStartKey(a.event).localeCompare(eventStartKey(b.event)),
      )
    const past = withStatus
      .filter((row) => row.status === 'finished')
      .sort((a, b) => eventStartKey(b.event).localeCompare(eventStartKey(a.event)))
    const counts = { pending: 0, live: 0, rejected: 0, finished: 0 }
    ownedEvents.forEach((event) => {
      const status = getOrganizerStatus(event)
      counts[status === 'now' ? 'live' : status] += 1
    })
    return { activeEvents: active, pastEvents: past, statusCounts: counts }
  }, [ownedEvents, userEvents])

  const summaryChips = [
    { key: 'pending', value: statusCounts.pending },
    { key: 'live', value: statusCounts.live },
    { key: 'rejected', value: statusCounts.rejected },
    { key: 'finished', value: statusCounts.finished },
  ].filter((chip) => chip.value > 0)

  async function handleCreate(formData) {
    const createdEvent = await onCreateEvent(formData)
    formDirtyRef.current = false
    forgetCreateLink()
    setFormFeedback({ type: 'success', message: t('organizerPage.createdSuccess') })
    setEditingEvent(null)
    setIsCreateFormOpen(false)
    return createdEvent
  }

  function handleEdit(event) {
    setFormFeedback({ type: '', message: '' })
    setEventPendingDelete(null)
    setIsCreateFormOpen(false)
    setEditingEvent(event)
  }

  async function handleUpdate(formData) {
    if (!editingEvent) {
      return null
    }

    const updatedEvent = await onUpdateEvent(editingEvent.id, formData)
    formDirtyRef.current = false
    setFormFeedback({ type: 'success', message: t('organizerPage.updatedSuccess') })
    setEditingEvent(null)
    setIsCreateFormOpen(false)
    return updatedEvent
  }

  function forgetCreateLink() {
    if (searchParams.has('create')) setSearchParams({}, { replace: true })
  }

  function handleCancelForm() {
    // Closing by Esc, the backdrop or a button must not silently throw away typed text.
    if (formDirtyRef.current && !window.confirm(t('eventForm.discardConfirm'))) {
      return
    }
    formDirtyRef.current = false
    forgetCreateLink()
    setFormFeedback({ type: '', message: '' })
    setEditingEvent(null)
    setIsCreateFormOpen(false)
  }

  function handleRequestDelete(event) {
    setFormFeedback({ type: '', message: '' })
    setEditingEvent(null)
    setIsCreateFormOpen(false)
    setEventPendingDelete(event)
  }

  function handleCancelDelete() {
    if (isDeleting) {
      return
    }
    setEventPendingDelete(null)
  }

  async function handleConfirmDelete() {
    if (!eventPendingDelete) {
      return
    }

    setIsDeleting(true)

    try {
      await onDeleteEvent(eventPendingDelete.id)
      setFormFeedback({ type: 'success', message: t('organizerPage.deletedSuccess') })
      setEventPendingDelete(null)
    } catch (error) {
      setFormFeedback({
        type: 'error',
        message: error.message || t('organizerPage.deleteError'),
      })
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section className="organizer-events-page">
      <PageSEO
        title={t('organizerPage.title')}
        description={t('organizerPage.subtitle')}
        path="/organizer"
      />
      <div className="organizer-events-page__topbar">
        <div className="organizer-events-page__intro" data-tour="organizer-intro">
          <p className="organizer-events-page__eyebrow">{t('organizerPage.eyebrow')}</p>
          <h1>{t('organizerPage.title')}</h1>
          <p>{t('organizerPage.subtitle')}</p>
          <p className="organizer-events-page__note">{t('organizerPage.reviewSummary')}</p>
        </div>

        <button
          type="button"
          className="organizer-events-page__create-button"
          data-tour="organizer-create-event"
          onClick={() => {
            setFormFeedback({ type: '', message: '' })
            setEditingEvent(null)
            setEventPendingDelete(null)
            setIsCreateFormOpen(true)
          }}
        >
          {t('organizerPage.createEvent')}
        </button>
      </div>

      {formFeedback.message ? (
        <div
          className={
            formFeedback.type === 'error'
              ? 'organizer-events-page__feedback organizer-events-page__feedback--error'
              : 'organizer-events-page__feedback organizer-events-page__feedback--success'
          }
        >
          {formFeedback.message}
        </div>
      ) : null}

      {summaryChips.length ? (
        <ul className="organizer-summary" aria-label={t('organizerPage.summaryLabel')}>
          {summaryChips.map((chip) => (
            <li key={chip.key} className={`organizer-summary__chip organizer-summary__chip--${chip.key}`}>
              <strong>{chip.value}</strong> {t(`organizerPage.summaryChip.${chip.key}`)}
            </li>
          ))}
        </ul>
      ) : null}

      {isCreateFormOpen ? (
        <Modal size="lg" onClose={handleCancelForm} labelledBy="create-event-title">
          <CreateEventForm
            mode="create"
            initialValues={null}
            currentUserId={currentUser?.id}
            onCancel={handleCancelForm}
            onSubmit={handleCreate}
            onDirtyChange={handleDirtyChange}
            titleId="create-event-title"
          />
        </Modal>
      ) : null}

      {editingEvent ? (
        <Modal size="lg" onClose={handleCancelForm} labelledBy="edit-event-title">
          <CreateEventForm
            mode="edit"
            initialValues={editingEvent}
            currentUserId={currentUser?.id}
            onCancel={handleCancelForm}
            onSubmit={handleUpdate}
            onDirtyChange={handleDirtyChange}
            titleId="edit-event-title"
          />
        </Modal>
      ) : null}

      {eventsLoading ? (
        <div className="organizer-events-grid organizer-events-grid--skeleton" aria-hidden>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={`og-sk-${index}`} className="organizer-events-skeleton-card" />
          ))}
        </div>
      ) : userEvents.length ? (
        <div className="organizer-lists">
          {activeEvents.length ? (
            <div className="organizer-list">
              {activeEvents.map(({ event, status }) => (
                <OrganizerEventRow
                  key={event.id}
                  event={event}
                  status={status}
                  languageCode={languageCode}
                  t={t}
                  onEdit={handleEdit}
                  onDelete={handleRequestDelete}
                />
              ))}
            </div>
          ) : null}
          {pastEvents.length ? (
            <section className="organizer-list organizer-list--past" aria-labelledby="organizer-past-title">
              <h2 id="organizer-past-title" className="organizer-list__title">
                {t('organizerPage.pastTitle', { count: pastEvents.length })}
              </h2>
              {pastEvents.map(({ event, status }) => (
                <OrganizerEventRow
                  key={event.id}
                  event={event}
                  status={status}
                  languageCode={languageCode}
                  t={t}
                  onEdit={handleEdit}
                  onDelete={handleRequestDelete}
                />
              ))}
            </section>
          ) : null}
        </div>
      ) : (
        <div className="organizer-events-empty">
          <h2>
            {hasAccountEvents ? t('organizerPage.noResultsTitle') : t('organizerPage.noEventsTitle')}
          </h2>
          <p>
            {hasAccountEvents
              ? t('organizerPage.noResultsDescription')
              : t('organizerPage.noEventsDescription')}
          </p>
          {hasAccountEvents && searchActive ? (
            <button type="button" className="organizer-events-empty__action" onClick={onClearSearch}>
              {t('students.clearSearch')}
            </button>
          ) : null}
        </div>
      )}

      {eventPendingDelete ? (
        <Modal onClose={handleCancelDelete} labelledBy="delete-event-title">
          <div className="organizer-events-dialog">
            <div className="organizer-events-dialog__copy">
              <p className="organizer-events-dialog__eyebrow">{t('organizerPage.deleteEyebrow')}</p>
              <h2 id="delete-event-title">{t('organizerPage.deleteTitle')}</h2>
              <p>{t('organizerPage.deleteDescription', { title: eventPendingDelete.title })}</p>
            </div>

            <div className="organizer-events-dialog__actions">
              <button
                type="button"
                className="create-event-form__secondary"
                onClick={handleCancelDelete}
                disabled={isDeleting}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="organizer-events-dialog__delete-button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                {isDeleting ? t('organizerPage.deleting') : t('organizerPage.delete')}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}

export default OrganizerPage
