import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  deleteAdminEvent,
  deleteAdminEvents,
  fetchAdminBroadcasts,
  fetchAdminBroadcastDetail,
  fetchAdminEvents,
  sendAdminReminderBatch,
} from '../api/aemApi'
import AdminOverview from '../components/admin/AdminOverview'
import MessageAnalytics from '../components/admin/MessageAnalytics'
import MessageComposer from '../components/admin/MessageComposer'
import MessageHistory from '../components/admin/MessageHistory'
import RejectionModal from '../components/admin/RejectionModal'
import ParticipantModal from '../components/admin/ParticipantModal'
import { getLanguageLocale } from '../i18n/translations'
import { useI18n } from '../i18n/LanguageContext'
import { EventArt } from '../components/EventPoster'
import '../styles/admin.css'
import '../styles/admin-broadcast.css'
import '../styles/rejection-modal.css'
import '../styles/participant-modal.css'

function eventSortKey(event) {
  return `${event.eventDate || '9999-12-31'}T${event.startTime || '23:59'}`
}

function formatEventDate(eventDate, fallback, languageCode) {
  if (!eventDate) {
    return fallback
  }

  const parsedDate = new Date(`${eventDate}T00:00:00`)
  if (Number.isNaN(parsedDate.getTime())) {
    return fallback || eventDate
  }

  return parsedDate.toLocaleDateString(getLanguageLocale(languageCode), {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function AdminPage({ currentUser, onModerateEvent, onLoadStats }) {
  const { languageCode, t } = useI18n()
  const [stats, setStats] = useState(null)
  const [events, setEvents] = useState([])
  const [recentEvents, setRecentEvents] = useState([])
  const [recentUsers, setRecentUsers] = useState([])
  const [recentParticipations, setRecentParticipations] = useState([])
  const [activityTimeline, setActivityTimeline] = useState([])
  const [statusFilter, setStatusFilter] = useState('pending')
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearchQuery = useDeferredValue(searchQuery)
  const [isDashboardLoading, setIsDashboardLoading] = useState(true)
  const [areEventsLoading, setAreEventsLoading] = useState(true)
  const [feedback, setFeedback] = useState({ type: '', message: '' })
  const [moderatingEventId, setModeratingEventId] = useState('')
  const [deletingEventId, setDeletingEventId] = useState('')
  const [selectedEventIds, setSelectedEventIds] = useState(new Set())
  const [isSendingReminders, setIsSendingReminders] = useState(false)
  const [broadcasts, setBroadcasts] = useState([])
  const [broadcastsLoading, setBroadcastsLoading] = useState(true)
  const [selectedBroadcastId, setSelectedBroadcastId] = useState('')
  const [broadcastAnalytics, setBroadcastAnalytics] = useState({
    broadcast: null,
    analytics: { deliveries: 0, readReceipts: 0, emailsSent: 0 },
  })
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState('')
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false)
  const [rejectionEventId, setRejectionEventId] = useState(null)
  const [rejectionEventTitle, setRejectionEventTitle] = useState('')
  const [participantModalOpen, setParticipantModalOpen] = useState(false)
  const [participantModalEvent, setParticipantModalEvent] = useState(null)
  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const pendingCount = stats?.pending ?? 0
  const selectedCount = selectedEventIds.size
  // Pending events are reviewed soonest-first, so nothing starts before it is approved.
  const sortedEvents = useMemo(
    () =>
      statusFilter === 'pending'
        ? [...events].sort((a, b) => eventSortKey(a).localeCompare(eventSortKey(b)))
        : events,
    [events, statusFilter],
  )
  const selectedPendingIds = events
    .filter((event) => selectedEventIds.has(event.id) && event.moderationStatus === 'pending')
    .map((event) => event.id)
  const selectedPendingCount = selectedPendingIds.length
  const allEventsSelected = events.length > 0 && events.every((event) => selectedEventIds.has(event.id))
  const pendingBadgeLabel = pendingCount > 99 ? '99+' : String(pendingCount)

  const loadBroadcasts = useCallback(async () => {
    setBroadcastsLoading(true)
    setAnalyticsError('')
    try {
      const rows = await fetchAdminBroadcasts()
      setBroadcasts(rows)
    } catch (error) {
      setFeedback({
        type: 'error',
        message: `${t('adminPage.broadcast.loadError')} ${error.message || ''}`.trim(),
      })
    } finally {
      setBroadcastsLoading(false)
    }
  }, [t])

  useEffect(() => {
    loadBroadcasts()
  }, [loadBroadcasts])

  useEffect(() => {
    let isMounted = true

    if (!selectedBroadcastId) {
      setBroadcastAnalytics({
        broadcast: null,
        analytics: { deliveries: 0, readReceipts: 0, emailsSent: 0 },
      })
      setAnalyticsLoading(false)
      setAnalyticsError('')
      return undefined
    }

    async function loadAnalytics() {
      setAnalyticsLoading(true)
      setAnalyticsError('')
      try {
        const detail = await fetchAdminBroadcastDetail(selectedBroadcastId)
        if (!isMounted) {
          return
        }
        setBroadcastAnalytics(detail)
      } catch (error) {
        if (!isMounted) {
          return
        }
        setAnalyticsError(error.message || t('adminPage.broadcast.loadError'))
      } finally {
        if (isMounted) {
          setAnalyticsLoading(false)
        }
      }
    }

    loadAnalytics()

    return () => {
      isMounted = false
    }
  }, [selectedBroadcastId, t])

  useEffect(() => {
    let isMounted = true

    async function loadDashboardData() {
      setIsDashboardLoading(true)

      try {
        const dashboardData = await onLoadStats()

        if (!isMounted) {
          return
        }

        setStats(dashboardData.stats)
        setActivityTimeline(dashboardData.activityTimeline)
        setRecentEvents(dashboardData.recentEvents)
        setRecentUsers(dashboardData.recentUsers)
        setRecentParticipations(dashboardData.recentParticipations)
      } catch (error) {
        if (!isMounted) {
          return
        }

        setFeedback({
          type: 'error',
          message: `${t('adminPage.loadError')} ${error.message || ''}`.trim(),
        })
      } finally {
        if (isMounted) {
          setIsDashboardLoading(false)
        }
      }
    }

    loadDashboardData()

    return () => {
      isMounted = false
    }
  }, [onLoadStats, t])

  useEffect(() => {
    let isMounted = true

    async function loadAdminEvents() {
      setAreEventsLoading(true)

      try {
        const adminEvents = await fetchAdminEvents({
          status: statusFilter === 'all' ? '' : statusFilter,
          query: deferredSearchQuery,
        })

        if (!isMounted) {
          return
        }

        setEvents(adminEvents)
        setSelectedEventIds(new Set())
      } catch (error) {
        if (!isMounted) {
          return
        }

        setFeedback({
          type: 'error',
          message: `${t('adminPage.loadError')} ${error.message || ''}`.trim(),
        })
      } finally {
        if (isMounted) {
          setAreEventsLoading(false)
        }
      }
    }

    loadAdminEvents()

    return () => {
      isMounted = false
    }
  }, [deferredSearchQuery, statusFilter, t])


  async function handleModeration(eventId, moderationStatus) {
    // If rejecting, show the rejection modal first
    if (moderationStatus === 'rejected') {
      const event = events.find((e) => e.id === eventId)
      if (event) {
        setRejectionEventId(eventId)
        setRejectionEventTitle(event.title)
        setRejectionModalOpen(true)
      }
      return
    }

    // For approval, proceed directly
    setModeratingEventId(eventId)
    setFeedback({ type: '', message: '' })

    try {
      const result = await onModerateEvent(eventId, moderationStatus, '')
      setStats(result.stats)
      setEvents((currentEvents) =>
        currentEvents.map((event) => (event.id === result.event.id ? result.event : event)),
      )
      setRecentEvents((currentEvents) =>
        currentEvents.map((event) => (event.id === result.event.id ? result.event : event)),
      )
      setSelectedEventIds((currentSelected) => {
        const next = new Set(currentSelected)
        next.delete(eventId)
        return next
      })
      setFeedback({
        type: 'success',
        message: t('adminPage.approveSuccess'),
      })

      if (statusFilter !== 'all' && statusFilter !== moderationStatus) {
        setEvents((currentEvents) => currentEvents.filter((event) => event.id !== eventId))
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || t('adminPage.moderationError'),
      })
    } finally {
      setModeratingEventId('')
    }
  }

  async function handleConfirmRejection(rejectionReason) {
    setModeratingEventId(rejectionEventId)
    setFeedback({ type: '', message: '' })

    try {
      const result = await onModerateEvent(rejectionEventId, 'rejected', rejectionReason)
      setStats(result.stats)
      setEvents((currentEvents) =>
        currentEvents.map((event) => (event.id === result.event.id ? result.event : event)),
      )
      setRecentEvents((currentEvents) =>
        currentEvents.map((event) => (event.id === result.event.id ? result.event : event)),
      )
      setSelectedEventIds((currentSelected) => {
        const next = new Set(currentSelected)
        next.delete(rejectionEventId)
        return next
      })
      setFeedback({
        type: 'success',
        message: t('adminPage.rejectSuccess'),
      })

      if (statusFilter !== 'all' && statusFilter !== 'rejected') {
        setEvents((currentEvents) =>
          currentEvents.filter((event) => event.id !== rejectionEventId),
        )
      }

      setRejectionModalOpen(false)
      setRejectionEventId(null)
      setRejectionEventTitle('')
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || t('adminPage.moderationError'),
      })
    } finally {
      setModeratingEventId('')
    }
  }

  async function handleDeleteEvent(eventId) {
    const eventToDelete = events.find((e) => e.id === eventId)
    if (!eventToDelete) {
      return
    }

    // Build confirmation message
    const hasParticipants = (eventToDelete.joinedCount || 0) > 0 || (eventToDelete.waitlistedCount || 0) > 0
    const participantWarning = hasParticipants 
      ? `\n⚠️  WARNING: This event has ${eventToDelete.joinedCount || 0} participant(s) and ${eventToDelete.waitlistedCount || 0} waitlisted.\nThey will be notified of the deletion.`
      : ''

    const confirmMsg = `Are you sure you want to delete this event?\n\n` +
      `Event: ${eventToDelete.title}\n` +
      `Date: ${eventToDelete.eventDate}\n` +
      `Status: ${eventToDelete.moderationStatus}${participantWarning}\n\n` +
      `This action cannot be undone.`

    if (!window.confirm(confirmMsg)) {
      return
    }

    setDeletingEventId(eventId)
    setFeedback({ type: '', message: '' })

    try {
      const result = await deleteAdminEvent(eventId)
      setStats(result.stats)
      setEvents((currentEvents) => currentEvents.filter((event) => event.id !== eventId))
      setRecentEvents((currentEvents) => currentEvents.filter((event) => event.id !== eventId))
      setSelectedEventIds((currentSelected) => {
        const next = new Set(currentSelected)
        next.delete(eventId)
        return next
      })
      setFeedback({
        type: 'success',
        message: t('adminPage.deleteSuccess'),
      })
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || t('adminPage.deleteError'),
      })
    } finally {
      setDeletingEventId('')
    }
  }

  function handleOpenParticipantModal(event) {
    setParticipantModalEvent(event)
    setParticipantModalOpen(true)
  }

  async function handleSendReminders() {
    setIsSendingReminders(true)
    setFeedback({ type: '', message: '' })

    try {
      const result = await sendAdminReminderBatch({ hoursAhead: 24 })
      setFeedback({
        type: 'success',
        message: result.message || t('adminPage.remindersSuccess', { count: result.sentCount }),
      })
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || t('adminPage.remindersError'),
      })
    } finally {
      setIsSendingReminders(false)
    }
  }

  function handleToggleEventSelection(eventId) {
    setSelectedEventIds((currentSelected) => {
      const next = new Set(currentSelected)
      if (next.has(eventId)) {
        next.delete(eventId)
      } else {
        next.add(eventId)
      }
      return next
    })
  }

  function handleToggleSelectAll() {
    setSelectedEventIds((currentSelected) => {
      if (events.length > 0 && events.every((event) => currentSelected.has(event.id))) {
        return new Set()
      }
      return new Set(events.map((event) => event.id))
    })
  }

  async function handleBulkApprove() {
    const ids = selectedPendingIds
    if (!ids.length) {
      return
    }

    setModeratingEventId('bulk')
    setFeedback({ type: '', message: '' })
    let approved = 0

    try {
      for (const eventId of ids) {
        const result = await onModerateEvent(eventId, 'approved', '')
        approved += 1
        setStats(result.stats)
        setEvents((currentEvents) =>
          statusFilter === 'pending'
            ? currentEvents.filter((event) => event.id !== eventId)
            : currentEvents.map((event) => (event.id === result.event.id ? result.event : event)),
        )
      }
      setSelectedEventIds(new Set())
      setFeedback({ type: 'success', message: t('adminPage.approveSelectedSuccess', { count: approved }) })
    } catch (error) {
      setFeedback({
        type: 'error',
        message: `${t('adminPage.moderationError')} ${error.message || ''}`.trim(),
      })
    } finally {
      setModeratingEventId('')
    }
  }

  async function handleBulkDelete() {
    if (!selectedCount) {
      return
    }

    if (!window.confirm(t('adminPage.deleteSelectedConfirm', { count: selectedCount }))) {
      return
    }

    setDeletingEventId('bulk')
    setFeedback({ type: '', message: '' })

    try {
      const result = await deleteAdminEvents(Array.from(selectedEventIds))
      setStats(result.stats)
      setEvents((currentEvents) => currentEvents.filter((event) => !selectedEventIds.has(event.id)))
      setRecentEvents((currentEvents) =>
        currentEvents.filter((event) => !selectedEventIds.has(event.id)),
      )
      setSelectedEventIds(new Set())
      setFeedback({
        type: 'success',
        message: t('adminPage.deleteSelectedSuccess', { count: selectedCount }),
      })
    } catch (error) {
      // Check if it's a bulk delete error with blocked events
      const payload = error.payload || {}
      if (payload.blocked_events && payload.blocked_events.length > 0) {
        const blockedCount = payload.blocked_events.length
        const blockedTitles = payload.blocked_events.slice(0, 3).map((e) => `"${e.title}"`).join(', ')
        const moreText = blockedCount > 3 ? ` and ${blockedCount - 3} more` : ''
        setFeedback({
          type: 'error',
          message: `Cannot delete ${blockedCount} active event(s): ${blockedTitles}${moreText}. Please wait until they are finished.`,
        })
      } else {
        setFeedback({
          type: 'error',
          message: error.message || t('adminPage.deleteSelectedError'),
        })
      }
    } finally {
      setDeletingEventId('')
    }
  }

  return (
    <section className="admin-page">
      <div className="admin-page__intro" data-tour="admin-intro">
        <div>
          <p className="admin-page__eyebrow">{t('adminPage.eyebrow')}</p>
          <h1>{t('adminPage.title')}</h1>
          <p>{t('adminPage.subtitle', { name: currentUser?.name ?? 'Admin' })}</p>
        </div>

        <div className="admin-page__intro-actions">
          <button
            type="button"
            className="admin-page__action-button admin-page__action-button--ghost"
            onClick={handleSendReminders}
            disabled={isSendingReminders}
          >
            {isSendingReminders ? t('adminPage.sendingReminders') : t('adminPage.sendReminders')}
          </button>
          <Link
            to="/admin/users"
            className="admin-page__action-button"
            data-tour="admin-manage-users"
          >
            {t('adminPage.manageUsers')}
          </Link>
        </div>
      </div>

      {feedback.message ? (
        <div
          className={
            feedback.type === 'error'
              ? 'admin-page__feedback admin-page__feedback--error'
              : 'admin-page__feedback admin-page__feedback--success'
          }
        >
          {feedback.message}
        </div>
      ) : null}

      <div className="admin-page__panel" id="moderation-queue">
        <div className="admin-page__panel-top" data-tour="admin-moderation">
          <div>
            <p className="admin-page__section-label">{t('adminPage.moderationEyebrow')}</p>
            <div className="admin-page__panel-heading">
              <h2>{t('adminPage.moderationTitle')}</h2>
              {pendingCount > 0 ? (
                <span className="admin-page__pending-pill">
                  {t('adminPage.pendingAlert', { count: pendingBadgeLabel })}
                </span>
              ) : null}
            </div>
          </div>

          <div className="admin-page__controls">
            <label className="admin-page__search">
              <span className="sr-only">{t('common.search')}</span>
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t('adminPage.searchPlaceholder')}
              />
            </label>

            <div className="admin-page__filters">
              {['pending', 'approved', 'rejected', 'all'].map((filterValue) => (
                <button
                  key={filterValue}
                  type="button"
                  className={
                    filterValue === statusFilter
                      ? 'admin-page__filter admin-page__filter--active'
                      : 'admin-page__filter'
                  }
                  onClick={() => setStatusFilter(filterValue)}
                >
                  <span>{t(`adminPage.filters.${filterValue}`)}</span>
                  {filterValue === 'pending' && pendingCount > 0 ? (
                    <span className="admin-page__filter-badge">{pendingBadgeLabel}</span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        </div>

        {events.length ? (
          <div className="admin-page__bulk-actions">
            <label className="admin-page__bulk-select">
              <input
                type="checkbox"
                checked={allEventsSelected}
                onChange={handleToggleSelectAll}
              />
              <span>{t('adminPage.selectAll')}</span>
            </label>

            {selectedPendingCount > 0 ? (
              <button
                type="button"
                className="admin-page__approve-button"
                disabled={moderatingEventId === 'bulk'}
                onClick={handleBulkApprove}
              >
                {moderatingEventId === 'bulk'
                  ? t('adminPage.moderating')
                  : t('adminPage.approveSelected', { count: selectedPendingCount })}
              </button>
            ) : null}

            <button
              type="button"
              className="admin-page__delete-selected-button"
              disabled={selectedCount === 0 || deletingEventId === 'bulk'}
              onClick={handleBulkDelete}
            >
              {deletingEventId === 'bulk'
                ? t('adminPage.deleting')
                : t('adminPage.deleteSelected', { count: selectedCount })}
            </button>
          </div>
        ) : null}

        {areEventsLoading ? (
          <div className="admin-page__empty">
            <h3>{t('adminPage.loadingTitle')}</h3>
            <p>{t('adminPage.loadingDescription')}</p>
          </div>
        ) : events.length ? (
          <div className="admin-page__events">
            {sortedEvents.map((event) => (
              <article
                key={event.id}
                className={`admin-page__event-card ${selectedEventIds.has(event.id) ? 'admin-page__event-card--selected' : ''}`}
              >
                <div className="admin-page__event-media">
                  <EventArt event={event} cols={4} rows={3} />
                </div>

                <div className="admin-page__event-content">
                  <div className="admin-page__event-topline">
                    <label className="admin-page__event-select">
                      <input
                        type="checkbox"
                        checked={selectedEventIds.has(event.id)}
                        onChange={() => handleToggleEventSelection(event.id)}
                      />
                      <span>{t('adminPage.selectEvent')}</span>
                    </label>
                    <span className="admin-page__event-category">{event.category}</span>
                    <span className={`admin-page__event-status admin-page__event-status--${event.moderationStatus}`}>
                      {t(`adminPage.statuses.${event.moderationStatus}`)}
                    </span>
                  </div>

                  <h3>{event.title}</h3>
                  <p className="admin-page__event-description">{event.description}</p>

                  <dl className="admin-page__event-meta">
                    <div>
                      <dt>{t('common.organizer')}</dt>
                      <dd>{event.creatorName}</dd>
                    </div>
                    <div>
                      <dt>{t('common.date')}</dt>
                      <dd>
                        {formatEventDate(event.eventDate, event.date, languageCode)}
                        {event.startTime ? `, ${event.startTime.slice(0, 5)}` : ''}
                      </dd>
                    </div>
                    {event.capacity ? (
                      <div>
                        <dt>{t('adminPage.capacityLabel')}</dt>
                        <dd>{event.capacity}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{t('common.location')}</dt>
                      <dd>{event.location}</dd>
                    </div>
                  </dl>

                  <div className="admin-page__event-actions">
                    <Link to={`/events/${event.id}`} className="admin-page__view-button">
                      {t('eventCard.view')}
                    </Link>

                    <button
                      type="button"
                      className="admin-page__approve-button"
                      disabled={
                        moderatingEventId === event.id ||
                        deletingEventId === event.id ||
                        event.moderationStatus === 'approved'
                      }
                      onClick={() => handleModeration(event.id, 'approved')}
                    >
                      {moderatingEventId === event.id
                        ? t('adminPage.moderating')
                        : t('adminPage.approve')}
                    </button>

                    <button
                      type="button"
                      className="admin-page__reject-button"
                      disabled={
                        moderatingEventId === event.id ||
                        deletingEventId === event.id ||
                        event.moderationStatus === 'rejected'
                      }
                      onClick={() => handleModeration(event.id, 'rejected')}
                    >
                      {moderatingEventId === event.id
                        ? t('adminPage.moderating')
                        : t('adminPage.reject')}
                    </button>

                    {event.moderationStatus === 'approved' ? (
                      <button
                        type="button"
                        className="admin-page__participants-button"
                        onClick={() => handleOpenParticipantModal(event)}
                      >
                        {t('adminPage.participants')}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className="admin-page__delete-button"
                      disabled={moderatingEventId === event.id || deletingEventId === event.id}
                      onClick={() => handleDeleteEvent(event.id)}
                    >
                      {deletingEventId === event.id
                        ? t('adminPage.deleting')
                        : t('adminPage.delete')}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="admin-page__empty">
            <h3>{t('adminPage.emptyTitle')}</h3>
            <p>{t('adminPage.emptyDescription')}</p>
          </div>
        )}
      </div>

      {isDashboardLoading && !stats ? (
        <div className="admin-page__empty admin-page__empty--analytics">
          <h3>{t('adminPage.loadingTitle')}</h3>
          <p>{t('adminPage.loadingDescription')}</p>
        </div>
      ) : (
        <AdminOverview
          stats={stats}
          activityTimeline={activityTimeline}
          recentEvents={recentEvents}
          recentUsers={recentUsers}
          recentParticipations={recentParticipations}
          languageCode={languageCode}
          t={t}
          onReviewPending={() => {
            setStatusFilter('pending')
            document.getElementById('moderation-queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }}
        />
      )}

      <div className="admin-broadcast" data-tour="admin-broadcast">
        <div className="admin-broadcast__header admin-broadcast__header--row">
          <div>
            <p className="admin-page__section-label">{t('adminPage.broadcast.sectionEyebrow')}</p>
            <h2>{t('adminPage.broadcast.sectionTitle')}</h2>
            <p>{t('adminPage.broadcast.sectionSubtitle')}</p>
          </div>
          <button
            type="button"
            className="admin-page__action-button"
            aria-expanded={isComposerOpen}
            onClick={() => setIsComposerOpen((open) => !open)}
          >
            {isComposerOpen ? t('adminPage.broadcast.hideComposer') : t('adminPage.broadcast.newAnnouncement')}
          </button>
        </div>
        <div className="admin-broadcast__layout">
          {isComposerOpen ? (
            <MessageComposer
              t={t}
              onSent={async () => {
                setFeedback({ type: 'success', message: t('adminPage.broadcast.sentSuccess') })
                setIsComposerOpen(false)
                await loadBroadcasts()
              }}
            />
          ) : null}
          <div className="admin-broadcast__side">
            <MessageHistory
              t={t}
              broadcasts={broadcasts}
              selectedId={selectedBroadcastId}
              onSelect={(id) => setSelectedBroadcastId(String(id))}
              isLoading={broadcastsLoading}
            />
            <MessageAnalytics
              t={t}
              detail={broadcastAnalytics.broadcast}
              analytics={broadcastAnalytics.analytics}
              isLoading={analyticsLoading}
              errorMessage={analyticsError}
            />
          </div>
        </div>
      </div>

      <RejectionModal
        isOpen={rejectionModalOpen}
        eventTitle={rejectionEventTitle}
        onConfirm={handleConfirmRejection}
        onCancel={() => {
          setRejectionModalOpen(false)
          setRejectionEventId(null)
          setRejectionEventTitle('')
        }}
        isLoading={moderatingEventId === rejectionEventId}
      />

      <ParticipantModal
        isOpen={participantModalOpen}
        event={participantModalEvent}
        onClose={() => {
          setParticipantModalOpen(false)
          setParticipantModalEvent(null)
        }}
        onRemoveParticipant={() => {
          // Optionally refresh event data after removing participant
        }}
      />
    </section>
  )
}

export default AdminPage
