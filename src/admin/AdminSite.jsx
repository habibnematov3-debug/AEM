import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'

import {
  createEvent,
  deleteAdminEvent,
  deleteAdminEvents,
  fetchAdminDashboard,
  fetchAdminEvents,
  moderateAdminEvent,
  updateEvent,
} from '../api/aemApi'
import CreateEventForm from '../components/CreateEventForm'
import LanguageSelect from '../components/LanguageSelect'
import Modal from '../components/Modal'
import { useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { signInPath } from '../utils/joinIntent'
import { publicSiteUrl } from '../utils/site'
import { AdminContext } from './AdminContext'
import AnnouncementsPage from './AnnouncementsPage'
import EventDrawer from './EventDrawer'
import EventsPage from './EventsPage'
import HistoryPage from './HistoryPage'
import Navigation from './Navigation'
import { Confirm, Icon } from './parts'
import RoomHelp from './RoomHelp'
import StudyPage from './StudyPage'
import SurveysPage from './SurveysPage'
import TodayPage from './TodayPage'
import UsersPage from './UsersPage'
import { useStep } from './useStep'
import '../styles/header.css'
import '../styles/organizer-events.css'
import './admin.css'

const REFRESH_MS = 60_000
const PAGES = [
  { to: '/', key: 'today' },
  { to: '/events', key: 'events' },
  { to: '/users', key: 'users', isForSuperAdmins: true },
  { to: '/study', key: 'study', isForSuperAdmins: true },
  { to: '/surveys', key: 'surveys', isForSuperAdmins: true },
  { to: '/announcements', key: 'announcements', isForSuperAdmins: true },
  { to: '/history', key: 'history', isForSuperAdmins: true },
]

function Workspace({ currentUser, onChangeLanguage, onLogout }) {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const [searchParams] = useSearchParams()
  const { open: openStep, close: closeStep } = useStep()
  const [events, setEvents] = useState(null)
  const [dashboard, setDashboard] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [notice, setNotice] = useState(null)
  const [drawerMode, setDrawerMode] = useState('view')
  const [form, setForm] = useState(null)
  const [isFormDirty, setIsFormDirty] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const { timetables } = useTimetables()

  const say = useCallback((text, isError = false) => setNotice({ text, isError, id: Date.now() }), [])

  const reload = useCallback(
    () =>
      Promise.all([fetchAdminEvents(), fetchAdminDashboard()])
        .then(([nextEvents, nextDashboard]) => {
          setEvents(nextEvents)
          setDashboard(nextDashboard)
          setHasFailed(false)
        })
        .catch(() => setHasFailed(true)),
    [],
  )

  useEffect(() => {
    reload()
    const refresh = () => {
      if (!document.hidden) reload()
    }
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reload])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(null), notice.isError ? 8000 : 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const pendingCount = events ? events.filter((event) => event.moderationStatus === 'pending').length : 0
  // Plain admins look after events; people and announcements are for super admins.
  const pages = PAGES.filter((item) => currentUser.isSuperAdmin || !item.isForSuperAdmins)
  const page = pages.find((item) => item.to === pathname) ?? pages[0]
  useEffect(() => {
    document.title = `${pendingCount ? `(${pendingCount}) ` : ''}${t(`admin.nav.${page.key}`)} | ${t('admin.brand')}`
  }, [page.key, pendingCount, t])

  const openEvent = useCallback(
    (id, mode = 'view') => {
      setDrawerMode(mode)
      openStep((params) => {
        params.set('event', id)
        return params
      })
    },
    [openStep],
  )

  const closeEvent = useCallback(
    () =>
      closeStep((params) => {
        params.delete('event')
        return params
      }),
    [closeStep],
  )

  const context = useMemo(() => {
    const replace = (updated) =>
      setEvents((list) => list?.map((event) => (event.id === updated.id ? updated : event)) ?? list)

    /** Runs a change, reports a problem in words and says whether it worked. */
    async function attempt(change) {
      try {
        await change()
        return true
      } catch (error) {
        say(error.message || t('admin.failed'), true)
        return false
      }
    }

    return {
      currentUser,
      dashboard,
      events,
      timetables,
      say,
      attempt,
      reload,
      replace,
      openEvent,
      ask: setConfirm,
      addEvent: (date = '') => setForm({ mode: 'create', initial: date ? { date } : null }),
      editEvent: (event) => setForm({ mode: 'edit', initial: event }),
      approve: (event) =>
        attempt(async () => {
          const result = await moderateAdminEvent(event.id, 'approved')
          replace(result.event)
          say(t('admin.event.approved', { title: event.title }))
        }),
      approveMany: async (list) => {
        let done = 0
        await attempt(async () => {
          for (const event of list) {
            const result = await moderateAdminEvent(event.id, 'approved')
            replace(result.event)
            done += 1
          }
          say(t('admin.event.approvedMany', { count: done }))
        })
      },
      reject: (event, reason) =>
        attempt(async () => {
          const result = await moderateAdminEvent(event.id, 'rejected', reason)
          replace(result.event)
          say(t('admin.event.rejected', { title: event.title }))
        }),
      askDelete: (list, onDone = () => {}) => {
        const people = list.reduce((sum, event) => sum + event.joinedCount + event.waitlistCount, 0)
        setConfirm({
          title:
            list.length === 1
              ? t('admin.event.deleteTitle', { title: list[0].title })
              : t('admin.event.deleteManyTitle', { count: list.length }),
          text: (
            <>
              {people ? <p>{t('admin.event.deletePeople', { count: people })}</p> : null}
              <p>{t('admin.event.deleteText')}</p>
            </>
          ),
          action: t('admin.event.delete'),
          danger: true,
          onConfirm: async () => {
            const ok = await attempt(async () => {
              const ids = list.map((event) => event.id)
              if (ids.length === 1) await deleteAdminEvent(ids[0])
              else await deleteAdminEvents(ids.map(Number))
              setEvents((current) => current?.filter((event) => !ids.includes(event.id)) ?? current)
              say(t('admin.event.deleted', { count: ids.length }))
            })
            // The question goes away first: on phones it is a step in the history too.
            if (ok) window.setTimeout(onDone, 100)
          },
        })
      },
    }
  }, [currentUser, dashboard, events, openEvent, reload, say, t, timetables])

  function closeForm() {
    if (isFormDirty && !window.confirm(t('eventForm.discardConfirm'))) return
    setForm(null)
    setIsFormDirty(false)
  }

  // Errors go back to the form, which shows them next to the field.
  async function submitForm(data) {
    if (form.mode === 'edit') {
      const updated = await updateEvent(form.initial.id, data)
      context.replace(updated)
      say(t('admin.event.saved'))
    } else {
      const created = await createEvent(data)
      try {
        // An admin's own event does not wait for an admin.
        await moderateAdminEvent(created.id, 'approved')
        say(t('admin.event.created', { title: created.title }))
      } catch {
        say(t('admin.event.createdNotPublished'), true)
      }
    }
    setForm(null)
    setIsFormDirty(false)
    reload()
  }

  const openId = searchParams.get('event')
  const openedEvent = openId ? events?.find((event) => event.id === openId) : null

  return (
    <AdminContext.Provider value={context}>
      <div className="adm">
        <aside className="adm-side">
          <NavLink to="/" className="adm-brand">
            <img src="/logo.png" alt="" width="36" height="36" />
            <span>{t('admin.brand')}</span>
          </NavLink>
          <Navigation
            pages={pages}
            counts={{ today: pendingCount, users: dashboard?.cabinetRequests, study: dashboard?.timetableProblems }}
            currentUser={currentUser}
            onChangeLanguage={onChangeLanguage}
            onLogout={onLogout}
          />
          <div className="adm-side__foot">
            <a className="adm-nav__link" href={publicSiteUrl} aria-label={t('admin.openSite')} title={t('admin.openSite')}>
              <Icon name="site" />
              <span>{t('admin.openSite')}</span>
            </a>
            <button type="button" className="adm-nav__link" onClick={onLogout} aria-label={t('admin.signOut')} title={currentUser.email}>
              <Icon name="signOut" />
              <span>{t('admin.signOut')}</span>
            </button>
            <LanguageSelect onChange={onChangeLanguage} />
          </div>
        </aside>

        <main id="main-content" className="adm-main" tabIndex={-1}>
          {hasFailed ? (
            <div className="adm-failed" role="alert">
              <span>{t('admin.loadError')}</span>
              <button type="button" className="adm-button" onClick={reload}>
                {t('admin.retry')}
              </button>
            </div>
          ) : null}
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:eventId" element={<OpenEventLink />} />
            {currentUser.isSuperAdmin ? (
              <>
                <Route path="/users" element={<UsersPage />} />
                <Route path="/study" element={<StudyPage />} />
                <Route path="/surveys" element={<SurveysPage />} />
                <Route path="/announcements" element={<AnnouncementsPage />} />
                <Route path="/history" element={<HistoryPage />} />
              </>
            ) : null}
            <Route path="/admin/users" element={<Navigate to="/users" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        {openedEvent ? (
          <EventDrawer key={openedEvent.id} event={openedEvent} startMode={drawerMode} onClose={closeEvent} paused={Boolean(form || confirm)} />
        ) : null}

        {form ? (
          <Modal size="lg" onClose={closeForm} labelledBy="admin-event-form">
            <CreateEventForm
              mode={form.mode}
              initialValues={form.initial}
              currentUserId={currentUser.id}
              onCancel={closeForm}
              onSubmit={submitForm}
              onDirtyChange={setIsFormDirty}
              titleId="admin-event-form"
              renderPlaceHelp={(values, setPlace) => (
                <RoomHelp form={values} eventId={form.mode === 'edit' ? form.initial.id : ''} onPick={setPlace} />
              )}
            />
          </Modal>
        ) : null}

        {confirm ? <Confirm {...confirm} onClose={() => setConfirm(null)} /> : null}

        <div className="adm-notice-area" role="status">
          {notice ? (
            <p key={notice.id} className={notice.isError ? 'adm-notice adm-notice--error' : 'adm-notice'}>
              {notice.text}
            </p>
          ) : null}
        </div>
      </div>
    </AdminContext.Provider>
  )
}

function OpenEventLink() {
  const { eventId } = useParams()
  return <Navigate to={`/events?tab=all&event=${encodeURIComponent(eventId)}`} replace />
}

/** Everything at admin.eventajou.uz: sign-in, then the panel for admins only. */
function AdminSite({ currentUser, authReady, authPage, onChangeLanguage, onLogout }) {
  const { t } = useI18n()
  const { pathname, search } = useLocation()

  // The address must stay out of search results, and the bar of a phone's browser takes the color of the panel.
  useEffect(() => {
    document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, nofollow')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#10243f')
  }, [])

  if (pathname === '/auth') {
    return (
      <div className="adm-signin">
        <header className="adm-signin__bar">
          <span className="adm-brand">
            <img src="/logo.png" alt="" width="36" height="36" />
            <span>{t('admin.brand')}</span>
          </span>
          <LanguageSelect onChange={onChangeLanguage} />
        </header>
        <main id="main-content" tabIndex={-1}>
          {authPage}
        </main>
      </div>
    )
  }

  if (!authReady) return <p className="adm-wait">{t('common.loadingPage')}</p>
  if (!currentUser) return <Navigate to={signInPath(pathname === '/' ? '' : `${pathname}${search}`)} replace />

  if (currentUser.role !== 'admin') {
    return (
      <main id="main-content" className="adm-denied" tabIndex={-1}>
        <h1>{t('admin.onlyAdmins')}</h1>
        <p>{t('admin.onlyAdminsHelp', { email: currentUser.email })}</p>
        <div>
          <button type="button" className="adm-button adm-button--primary" onClick={onLogout}>
            {t('admin.signOut')}
          </button>
          <a className="adm-button" href={publicSiteUrl}>
            {t('admin.openSite')}
          </a>
        </div>
      </main>
    )
  }

  return <Workspace currentUser={currentUser} onChangeLanguage={onChangeLanguage} onLogout={onLogout} />
}

export default AdminSite
