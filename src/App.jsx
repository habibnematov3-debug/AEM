import { Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'

import {
  createEvent,
  deleteEvent,
  fetchAdminDashboard,
  fetchCurrentUser,
  fetchEvents,
  fetchMyNotifications,
  fetchOrganizerEvents,
  getDefaultRouteForRole,
  getStoredCurrentUser,
  likeEvent,
  logoutUser,
  markAllNotificationsRead,
  markNotificationRead,
  moderateAdminEvent,
  participateInEvent,
  signInUser,
  signInWithGoogleCredential,
  signUpUser,
  unlikeEvent,
  updateCurrentUserProfile,
  updateEvent,
  warmUpBackend,
} from './api/aemApi'
import Header from './components/Header'
import TabBar from './components/TabBar'
import { LanguageProvider, useI18n } from './i18n/LanguageContext'
import { getStoredLanguageCode } from './i18n/translations'
import { signInPath } from './utils/joinIntent'
import './styles/app.css'
import './styles/pages.css'

const ONBOARDING_STORAGE_KEY_PREFIX = 'aem-onboarding-v1'
const NEW_ACCOUNT_WINDOW_MS = 5 * 60 * 1000
const LandingPage = lazy(() => import('./pages/LandingPage'))
const AuthPage = lazy(() => import('./pages/AuthPage'))
const StudentsPage = lazy(() => import('./pages/StudentsPage'))
const JoinedEventsPage = lazy(() => import('./pages/JoinedEventsPage'))
const OrganizerPage = lazy(() => import('./pages/OrganizerPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'))
const EventCheckInScanPage = lazy(() => import('./pages/EventCheckInScanPage'))
const EventCheckInResultPage = lazy(() => import('./pages/EventCheckInResultPage'))
const EventDetailsPage = lazy(() => import('./pages/EventDetailsPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const OnboardingTour = lazy(() => import('./components/OnboardingTour'))

function getOnboardingStorageKey(user) {
  if (!user?.id) {
    return ''
  }

  return `${ONBOARDING_STORAGE_KEY_PREFIX}:${user.id}:${user.role}`
}

function hasSeenOnboarding(user) {
  if (!user?.id || typeof window === 'undefined' || !window.localStorage) {
    return false
  }

  return window.localStorage.getItem(getOnboardingStorageKey(user)) === 'done'
}

function markOnboardingSeen(user) {
  if (!user?.id || typeof window === 'undefined' || !window.localStorage) {
    return
  }

  window.localStorage.setItem(getOnboardingStorageKey(user), 'done')
}

function LoadingCard() {
  const { t } = useI18n()

  return (
    <div className="route-card" role="status">
      <h2>{t('common.loadingPage')}</h2>
    </div>
  )
}

// New pages open at the top; Back returns to where the reader was.
function ScrollToTop() {
  const { pathname } = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => {
    if (navigationType !== 'POP') {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [navigationType, pathname])

  return null
}

function HomeRoute({ currentUser, authReady, children }) {
  const location = useLocation()
  const redirect = new URLSearchParams(location.search).get('redirect')

  if (currentUser) {
    return <Navigate to={getDefaultRouteForRole(currentUser.role)} replace />
  }
  // Older links open the sign-in form at "/?redirect=...".
  if (redirect) {
    return <Navigate to={signInPath(redirect)} replace />
  }
  // Someone with a saved session should not see the visitor page flash by.
  if (!authReady && getStoredCurrentUser()) {
    return <LoadingCard />
  }

  return children
}

function RequireAuth({ currentUser, authReady, children }) {
  const { t } = useI18n()
  const location = useLocation()

  if (!authReady) {
    return (
      <section className="page">
        <div className="route-card">
          <h2>{t('common.loadingProfileTitle')}</h2>
          <p>{t('common.loadingProfileDescription')}</p>
        </div>
      </section>
    )
  }

  if (!currentUser) {
    return <Navigate to={signInPath(`${location.pathname}${location.search}`)} replace />
  }

  return children
}

function RequireRole({ currentUser, authReady, allowedRoles, children }) {
  const { t } = useI18n()
  const location = useLocation()

  if (!authReady) {
    return (
      <section className="page">
        <div className="route-card">
          <h2>{t('common.loadingAccessTitle')}</h2>
          <p>{t('common.loadingAccessDescription')}</p>
        </div>
      </section>
    )
  }

  if (!currentUser) {
    return <Navigate to={signInPath(`${location.pathname}${location.search}`)} replace />
  }

  if (!allowedRoles.includes(currentUser.role)) {
    return <Navigate to={getDefaultRouteForRole(currentUser.role)} replace />
  }

  return children
}

function SkipToMain() {
  const { t } = useI18n()

  function handleActivate(event) {
    event.preventDefault()
    const main = document.getElementById('main-content')
    main?.focus({ preventScroll: false })
    const instant =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    main?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <a className="skip-link" href="#main-content" onClick={handleActivate}>
      {t('common.skipToContent')}
    </a>
  )
}

function App() {
  const [studentSearch, setStudentSearch] = useState('')
  const [currentUser, setCurrentUser] = useState(null)
  const [events, setEvents] = useState([])
  const [authReady, setAuthReady] = useState(false)
  const [adminPendingCount, setAdminPendingCount] = useState(0)
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0)
  const location = useLocation()
  const isFullWidthPage = location.pathname === '/' || location.pathname === '/auth'
  const isPublicListPage =
    location.pathname === '/' ||
    location.pathname === '/students' ||
    /^\/events\/[^/]+$/.test(location.pathname)
  // Which list the current page needs: everyone's events or the organizer's own.
  const eventsScope = location.pathname === '/organizer' ? 'organizer' : isPublicListPage ? 'public' : ''
  const [loadedScope, setLoadedScope] = useState('')
  const [eventsFailed, setEventsFailed] = useState(false)
  const [eventsReloadKey, setEventsReloadKey] = useState(0)
  const [guestLanguage, setGuestLanguage] = useState(getStoredLanguageCode)
  const eventsLoading = Boolean(eventsScope) && loadedScope !== eventsScope
  const pageEvents = eventsLoading ? [] : events
  const onboardingRole = currentUser?.role === 'admin' ? 'admin' : 'student'
  const onboardingStartPath = currentUser ? getDefaultRouteForRole(currentUser.role) : '/students'

  useEffect(() => {
    if (typeof document === 'undefined') {
      return
    }

    const pathname = location.pathname
    const baseTitle = 'AEM | Ajou University Event Manager and Activities Platform'
    let nextTitle = baseTitle
    let nextDescription =
      'AEM helps Ajou University students discover campus events, join activities, track participation, and manage organizer workflows from one modern event management platform.'

    if (pathname === '/students') {
      nextTitle = 'Student Events Dashboard | AEM Ajou University'
      nextDescription =
        'Browse upcoming Ajou University events, discover recommended activities, and join student programs from the AEM dashboard.'
    } else if (pathname === '/joined-events') {
      nextTitle = 'My Joined Events | AEM Ajou University'
      nextDescription =
        'Track your joined Ajou University events, participation status, and activity history in one place with AEM.'
    } else if (pathname === '/organizer') {
      nextTitle = 'Organizer Workspace | AEM Ajou University'
      nextDescription =
        'Create, manage, and monitor Ajou University events with organizer tools for registrations, updates, and participant engagement.'
    } else if (pathname === '/admin') {
      nextTitle = 'Admin Event Moderation | AEM Ajou University'
      nextDescription =
        'Review, moderate, and manage university event operations securely through the AEM administrative dashboard.'
    } else if (pathname === '/profile') {
      nextTitle = 'User Profile Settings | AEM Ajou University'
      nextDescription =
        'Manage your AEM profile, preferences, and account settings for a personalized Ajou University event experience.'
    } else if (pathname.startsWith('/events/')) {
      nextTitle = 'Event Details | AEM Ajou University'
      nextDescription =
        'Read complete event details, dates, locations, and participation options for Ajou University activities on AEM.'
    }

    document.title = nextTitle

    const descriptionNode = document.querySelector('meta[name="description"]')
    if (descriptionNode) {
      descriptionNode.setAttribute('content', nextDescription)
    }

    const ogTitleNode = document.querySelector('meta[property="og:title"]')
    if (ogTitleNode) {
      ogTitleNode.setAttribute('content', nextTitle)
    }

    const ogDescriptionNode = document.querySelector('meta[property="og:description"]')
    if (ogDescriptionNode) {
      ogDescriptionNode.setAttribute('content', nextDescription)
    }

    const twitterTitleNode = document.querySelector('meta[name="twitter:title"]')
    if (twitterTitleNode) {
      twitterTitleNode.setAttribute('content', nextTitle)
    }

    const twitterDescriptionNode = document.querySelector('meta[name="twitter:description"]')
    if (twitterDescriptionNode) {
      twitterDescriptionNode.setAttribute('content', nextDescription)
    }
  }, [location.pathname])

  useEffect(() => {
    let isMounted = true

    async function loadCurrentUser() {
      try {
        const user = await fetchCurrentUser()
        if (isMounted) {
          setCurrentUser(user)
        }
      } catch (error) {
        if (isMounted && error.status === 401) {
          setCurrentUser(null)
        }
      } finally {
        if (isMounted) {
          setAuthReady(true)
        }
      }
    }

    // Warm up the backend to reduce initial response delays
    warmUpBackend()

    loadCurrentUser()

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    function handleUnauthorized() {
      setCurrentUser(null)
      setLoadedScope((scope) => (scope === 'organizer' ? '' : scope))
      setAdminPendingCount(0)
      setAuthReady(true)
    }

    window.addEventListener('aem:unauthorized', handleUnauthorized)

    return () => {
      window.removeEventListener('aem:unauthorized', handleUnauthorized)
    }
  }, [])

  useEffect(() => {
    // Dark mode is switched off until every page supports it.
    document.documentElement.dataset.theme = 'light'
  }, [])

  useEffect(() => {
    if (currentUser) {
      return
    }

    setIsOnboardingOpen(false)
    setNotifications([])
    setUnreadNotificationsCount(0)
  }, [currentUser])

  useEffect(() => {
    let isMounted = true
    let refreshIntervalId = 0

    if (!authReady || !currentUser?.id) {
      setNotifications([])
      setUnreadNotificationsCount(0)
      setNotificationsLoading(false)
      return undefined
    }

    async function loadNotifications() {
      if (isMounted) {
        setNotificationsLoading(true)
      }

      try {
        const payload = await fetchMyNotifications(12)
        if (!isMounted) {
          return
        }

        setNotifications(payload.notifications)
        setUnreadNotificationsCount(payload.unreadCount)
      } catch {
        if (!isMounted) {
          return
        }

        setNotifications([])
        setUnreadNotificationsCount(0)
      } finally {
        if (isMounted) {
          setNotificationsLoading(false)
        }
      }
    }

    loadNotifications()
    refreshIntervalId = window.setInterval(loadNotifications, 60000)

    return () => {
      isMounted = false
      window.clearInterval(refreshIntervalId)
    }
  }, [authReady, currentUser?.id])

  useEffect(() => {
    if (!authReady || !currentUser || isOnboardingOpen) {
      return
    }

    if (location.pathname !== onboardingStartPath || hasSeenOnboarding(currentUser)) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setIsOnboardingOpen(true)
    }, 260)

    return () => window.clearTimeout(timeoutId)
  }, [
    authReady,
    currentUser,
    isOnboardingOpen,
    location.pathname,
    onboardingStartPath,
  ])

  useEffect(() => {
    let isMounted = true
    let refreshIntervalId = 0

    if (!authReady || currentUser?.role !== 'admin') {
      setAdminPendingCount(0)
      return undefined
    }

    async function refreshAdminPendingCount() {
      try {
        const dashboard = await fetchAdminDashboard()
        if (isMounted) {
          setAdminPendingCount(dashboard.stats.pending)
        }
      } catch {
        if (isMounted) {
          setAdminPendingCount(0)
        }
      }
    }

    refreshAdminPendingCount()
    refreshIntervalId = window.setInterval(refreshAdminPendingCount, 60000)

    return () => {
      isMounted = false
      window.clearInterval(refreshIntervalId)
    }
  }, [authReady, currentUser?.role])

  const currentUserId = currentUser?.id ?? ''

  useEffect(() => {
    if (!eventsScope || (eventsScope === 'organizer' && !currentUserId)) {
      return undefined
    }

    let isMounted = true

    async function loadEvents() {
      try {
        const fetchedEvents = eventsScope === 'organizer' ? await fetchOrganizerEvents() : await fetchEvents()
        if (isMounted) {
          setEvents(fetchedEvents)
          setEventsFailed(false)
          setLoadedScope(eventsScope)
        }
      } catch {
        if (isMounted) {
          // A list that is already on screen stays there if a refresh fails.
          setLoadedScope((scope) => {
            if (scope !== eventsScope) {
              setEvents([])
              setEventsFailed(true)
            }
            return eventsScope
          })
        }
      }
    }

    loadEvents()
    return () => {
      isMounted = false
    }
  }, [currentUserId, eventsReloadKey, eventsScope])

  function handleRetryEvents() {
    setLoadedScope('')
    setEventsFailed(false)
    setEventsReloadKey((key) => key + 1)
  }

  // New accounts start in English on the server; keep the language the person
  // was already reading the site in.
  function withVisitorLanguage(user) {
    const isNewAccount = user.createdAt && Date.now() - new Date(user.createdAt).getTime() < NEW_ACCOUNT_WINDOW_MS
    if (!isNewAccount || user.settings.languageCode === guestLanguage) {
      return user
    }
    saveLanguage(user, guestLanguage).catch(() => {})
    return { ...user, settings: { ...user.settings, languageCode: guestLanguage } }
  }

  function saveLanguage(user, languageCode) {
    return updateCurrentUserProfile({
      fullName: user.name,
      theme: user.settings.theme,
      notificationsEnabled: user.settings.notificationsEnabled,
      profileImageUrl: user.profileImageUrl,
      languageCode,
    })
  }

  async function handleChangeLanguage(languageCode) {
    setGuestLanguage(languageCode)
    if (!currentUser) {
      return
    }

    const previousUser = currentUser
    setCurrentUser({ ...currentUser, settings: { ...currentUser.settings, languageCode } })
    try {
      const result = await saveLanguage(previousUser, languageCode)
      setCurrentUser(result.user)
    } catch {
      setCurrentUser(previousUser)
    }
  }

  async function handleSignIn(credentials) {
    try {
      const result = await signInUser(credentials)
      setCurrentUser(withVisitorLanguage(result.user))
      return result
    } catch (error) {
      return {
        ok: false,
        message: error.message,
      }
    }
  }

  async function handleGoogleSignIn(credential) {
    try {
      const result = await signInWithGoogleCredential(credential)
      setCurrentUser(withVisitorLanguage(result.user))
      return result
    } catch (error) {
      return {
        ok: false,
        message: error.message,
      }
    }
  }

  async function handleSignUp(payload) {
    try {
      const result = await signUpUser(payload)
      setCurrentUser(withVisitorLanguage(result.user))
      return result
    } catch (error) {
      return {
        ok: false,
        message: error.message,
      }
    }
  }

  async function handleProfileUpdate(profileData) {
    const result = await updateCurrentUserProfile(profileData)
    setCurrentUser(result.user)
    return result
  }

  async function handleLogout() {
    await logoutUser()
    setCurrentUser(null)
    setAdminPendingCount(0)
  }

  async function handleCreateEvent(eventData) {
    const createdEvent = await createEvent(eventData)
    setEvents((currentEvents) => [createdEvent, ...currentEvents])
    return createdEvent
  }

  function applyEventUpdate(updatedEvent) {
    setEvents((currentEvents) =>
      currentEvents.map((event) => (event.id === updatedEvent.id ? updatedEvent : event)),
    )
    return updatedEvent
  }

  async function handleUpdateEvent(eventId, eventData) {
    const updatedEvent = await updateEvent(eventId, eventData)
    setEvents((currentEvents) =>
      currentEvents.map((event) => (event.id === updatedEvent.id ? updatedEvent : event)),
    )
    return updatedEvent
  }

  async function handleDeleteEvent(eventId) {
    const result = await deleteEvent(eventId)
    setEvents((currentEvents) =>
      currentEvents.filter((event) => event.id !== result.deletedEventId),
    )
    return result
  }

  async function handleModerateEvent(eventId, moderationStatus, rejectionReason = '') {
    const result = await moderateAdminEvent(eventId, moderationStatus, rejectionReason)
    setEvents((currentEvents) =>
      currentEvents.map((event) => (event.id === result.event.id ? result.event : event)),
    )
    setAdminPendingCount(result.stats.pending)
    return result
  }

  async function handleToggleEventLike(event) {
    const result = event.isLiked ? await unlikeEvent(event.id) : await likeEvent(event.id)
    applyEventUpdate(result.event)
    return result
  }

  async function handleParticipateInEvent(eventId) {
    const result = await participateInEvent(eventId)
    applyEventUpdate(result.event)
    return result
  }

  function handleCloseOnboarding() {
    if (currentUser) {
      markOnboardingSeen(currentUser)
    }

    setIsOnboardingOpen(false)
  }

  async function handleMarkNotificationRead(notificationId) {
    try {
      const result = await markNotificationRead(notificationId)
      setNotifications((currentNotifications) =>
        currentNotifications.map((notification) =>
          notification.id === String(notificationId)
            ? { ...notification, readAt: result.notification.readAt || notification.readAt }
            : notification,
        ),
      )
      setUnreadNotificationsCount(result.unreadCount)
    } catch {
      // Ignore notification mark failures in the shell; the next refresh will resync state.
    }
  }

  async function handleMarkAllNotificationsRead() {
    try {
      await markAllNotificationsRead()
      setNotifications((currentNotifications) =>
        currentNotifications.map((notification) =>
          notification.readAt ? notification : { ...notification, readAt: new Date().toISOString() },
        ),
      )
      setUnreadNotificationsCount(0)
    } catch {
      // Ignore notification mark failures in the shell; the next refresh will resync state.
    }
  }

  const activeLanguageCode = currentUser?.settings?.languageCode ?? guestLanguage

  return (
    <LanguageProvider languageCode={activeLanguageCode}>
      <div className={currentUser ? 'app-shell app-shell--tabs' : 'app-shell'}>
        <SkipToMain />
        <ScrollToTop />
        <Header
          currentUser={currentUser}
          adminPendingCount={adminPendingCount}
          searchValue={studentSearch}
          onSearchChange={setStudentSearch}
          onChangeLanguage={handleChangeLanguage}
          notifications={notifications}
          notificationsLoading={notificationsLoading}
          unreadNotificationsCount={unreadNotificationsCount}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        />
        <main
          id="main-content"
          className={isFullWidthPage ? 'page-shell page-shell--full' : 'page-shell'}
          tabIndex={-1}
        >
          <Suspense fallback={<LoadingCard />}>
            <Routes>
              <Route
                path="/"
                element={
                  <HomeRoute currentUser={currentUser} authReady={authReady}>
                    <LandingPage events={pageEvents} eventsLoading={eventsLoading} />
                  </HomeRoute>
                }
              />
              <Route
                path="/auth"
                element={
                  <AuthPage
                    currentUser={currentUser}
                    onSignIn={handleSignIn}
                    onGoogleSignIn={handleGoogleSignIn}
                    onSignUp={handleSignUp}
                  />
                }
              />
              <Route
                path="/students"
                element={
                  <StudentsPage
                    currentUser={currentUser}
                    events={pageEvents}
                    eventsLoading={eventsLoading}
                    eventsFailed={eventsFailed}
                    onRetry={handleRetryEvents}
                    searchValue={studentSearch}
                    onClearSearch={() => setStudentSearch('')}
                    onToggleEventLike={handleToggleEventLike}
                    onParticipateEvent={handleParticipateInEvent}
                  />
                }
              />
              <Route
                path="/joined-events"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <JoinedEventsPage
                      currentUser={currentUser}
                      searchValue={studentSearch}
                    />
                  </RequireAuth>
                }
              />
              <Route
                path="/organizer"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <OrganizerPage
                      currentUser={currentUser}
                      events={pageEvents}
                      eventsLoading={eventsLoading}
                      searchValue={studentSearch}
                      onCreateEvent={handleCreateEvent}
                      onUpdateEvent={handleUpdateEvent}
                      onDeleteEvent={handleDeleteEvent}
                      onClearSearch={() => setStudentSearch('')}
                    />
                  </RequireAuth>
                }
              />
              <Route
                path="/admin"
                element={
                  <RequireRole currentUser={currentUser} authReady={authReady} allowedRoles={['admin']}>
                    <AdminPage
                      currentUser={currentUser}
                      onModerateEvent={handleModerateEvent}
                      onLoadStats={fetchAdminDashboard}
                    />
                  </RequireRole>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <RequireRole currentUser={currentUser} authReady={authReady} allowedRoles={['admin']}>
                    <AdminUsersPage currentUser={currentUser} />
                  </RequireRole>
                }
              />
              <Route
                path="/events/:eventId/check-in"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <EventCheckInScanPage currentUser={currentUser} />
                  </RequireAuth>
                }
              />
              <Route
                path="/events/:eventId/check-in/result"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <EventCheckInResultPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/events/:eventId"
                element={
                  <EventDetailsPage
                    currentUser={currentUser}
                    authReady={authReady}
                    events={pageEvents}
                    onEventChange={applyEventUpdate}
                    onToggleEventLike={handleToggleEventLike}
                  />
                }
              />
              <Route
                path="/profile"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <ProfilePage
                      currentUser={currentUser}
                      onUpdateProfile={handleProfileUpdate}
                      onLogout={handleLogout}
                    />
                  </RequireAuth>
                }
              />
              <Route path="/events" element={<Navigate to="/students" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
        {currentUser ? <TabBar currentUser={currentUser} adminPendingCount={adminPendingCount} /> : null}
        {isOnboardingOpen ? (
          <Suspense fallback={null}>
            <OnboardingTour
              key={`${currentUser?.id ?? 'guest'}-${onboardingRole}`}
              role={onboardingRole}
              onClose={handleCloseOnboarding}
              onComplete={handleCloseOnboarding}
            />
          </Suspense>
        ) : null}
      </div>
    </LanguageProvider>
  )
}

export default App
