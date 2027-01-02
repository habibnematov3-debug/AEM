import { Suspense, lazy, useCallback, useEffect, useEffectEvent, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'

import {
  confirmPasswordReset,
  confirmSignUp,
  createEvent,
  deleteEvent,
  fetchCurrentUser,
  fetchEvents,
  fetchMyNotifications,
  fetchOrganizerEvents,
  getStoredCurrentUser,
  likeEvent,
  logoutUser,
  markAllNotificationsRead,
  markNotificationRead,
  participateInEvent,
  requestTeacher,
  requestTutor,
  saveStudyGroup,
  signInUser,
  signInWithGoogleCredential,
  unlikeEvent,
  updateCurrentUserProfile,
  updateEvent,
  warmUpBackend,
} from './api/aemApi'
import Header from './components/Header'
import NoConnection from './components/NoConnection'
import TabBar from './components/TabBar'
import { LanguageProvider, useI18n } from './i18n/LanguageContext'
import { getStoredLanguageCode } from './i18n/translations'
import SurveyBand from './surveys/SurveyBand'
import { useMySurveys } from './surveys/useMySurveys'
import { getHomePath, hasCabinet } from './utils/cabinet'
import { signInPath } from './utils/joinIntent'
import { adminSiteUrl, isAdminSite } from './utils/site'
import { getMyGroup, setMyGroup, subscribeToMyGroup } from './utils/timetable'
import './styles/app.css'
import './styles/pages.css'

const NEW_ACCOUNT_WINDOW_MS = 5 * 60 * 1000
const RECONNECT_MS = 10 * 1000
// These open for anybody, so they do not wait for the account.
const OPEN_PAGES = /^\/(auth|students|campus|timetable|events\/[^/]+)$/
const LandingPage = lazy(() => import('./pages/LandingPage'))
const AuthPage = lazy(() => import('./pages/AuthPage'))
const CampusPage = lazy(() => import('./pages/CampusPage'))
const TimetablePage = lazy(() => import('./pages/TimetablePage'))
const CabinetPage = lazy(() => import('./cabinet/CabinetPage'))
const GroupStep = lazy(() => import('./pages/GroupStep'))
const StudentsPage = lazy(() => import('./pages/StudentsPage'))
const JoinedEventsPage = lazy(() => import('./pages/JoinedEventsPage'))
const OrganizerPage = lazy(() => import('./pages/OrganizerPage'))
const AdminSite = lazy(() => import('./admin/AdminSite'))
const EventCheckInScanPage = lazy(() => import('./pages/EventCheckInScanPage'))
const EventCheckInResultPage = lazy(() => import('./pages/EventCheckInResultPage'))
const EventDetailsPage = lazy(() => import('./pages/EventDetailsPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const SurveysPage = lazy(() => import('./pages/SurveysPage'))
const SurveyPage = lazy(() => import('./pages/SurveyPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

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
    return <Navigate to={getHomePath(currentUser)} replace />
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
  const location = useLocation()

  if (currentUser) {
    return children
  }

  if (!authReady) {
    return <LoadingCard />
  }

  return <Navigate to={signInPath(`${location.pathname}${location.search}`)} replace />
}

// The admin panel has its own address; old /admin links follow it there.
function LeaveForAdminSite() {
  const { pathname, search } = useLocation()

  useEffect(() => {
    window.location.replace(`${adminSiteUrl}${pathname.replace(/^\/admin/, '') || '/'}${search}`)
  }, [pathname, search])

  return <LoadingCard />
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
  // The saved session could not be checked because the site did not answer.
  const [isCutOff, setIsCutOff] = useState(false)
  const [reconnectKey, setReconnectKey] = useState(0)
  const [notifications, setNotifications] = useState([])
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0)
  const location = useLocation()
  const isFullWidthPage = ['/', '/auth', '/campus'].includes(location.pathname)
  const isPublicListPage =
    location.pathname === '/' ||
    location.pathname === '/students' ||
    location.pathname === '/campus' ||
    location.pathname === '/timetable' ||
    location.pathname === '/cabinet' ||
    /^\/events\/[^/]+$/.test(location.pathname)
  // Which list the current page needs: everyone's events or the organizer's own.
  const eventsScope = isAdminSite ? '' : location.pathname === '/organizer' ? 'organizer' : isPublicListPage ? 'public' : ''
  const [loadedScope, setLoadedScope] = useState('')
  const [eventsFailed, setEventsFailed] = useState(false)
  const [eventsReloadKey, setEventsReloadKey] = useState(0)
  const [guestLanguage, setGuestLanguage] = useState(getStoredLanguageCode)
  const [isGroupPostponed, setIsGroupPostponed] = useState(false)
  // Opened from the profile: '', 'student' or 'tutor'.
  const [changingGroup, setChangingGroup] = useState('')
  // Goes up when the server has saved a new group.
  const [groupVersion, setGroupVersion] = useState(0)
  const eventsLoading = Boolean(eventsScope) && loadedScope !== eventsScope
  const pageEvents = eventsLoading ? [] : events

  // The admin address must stay out of search results.
  useEffect(() => {
    if (!isAdminSite) return
    const robots = document.querySelector('meta[name="robots"]')
    robots?.setAttribute('content', 'noindex, nofollow')
  }, [])

  useEffect(() => {
    let isMounted = true
    let nextTry = 0

    async function loadCurrentUser() {
      window.clearTimeout(nextTry)
      nextTry = 0
      try {
        const user = await fetchCurrentUser()
        if (!isMounted) return
        setCurrentUser(user)
      } catch (error) {
        if (!isMounted) return
        // A bad connection does not sign anybody out: the session is still saved.
        if (error.status !== 401 && getStoredCurrentUser()) {
          setIsCutOff(true)
          nextTry = window.setTimeout(loadCurrentUser, RECONNECT_MS)
          return
        }
      }
      setIsCutOff(false)
      setAuthReady(true)
    }

    function handleOnline() {
      if (nextTry) loadCurrentUser()
    }

    // Warm up the backend to reduce initial response delays
    warmUpBackend()

    loadCurrentUser()
    window.addEventListener('online', handleOnline)

    return () => {
      isMounted = false
      window.clearTimeout(nextTry)
      window.removeEventListener('online', handleOnline)
    }
  }, [reconnectKey])

  function handleReconnect() {
    setIsCutOff(false)
    setReconnectKey((key) => key + 1)
  }

  useEffect(() => {
    function handleUnauthorized() {
      setCurrentUser(null)
      setLoadedScope((scope) => (scope === 'organizer' ? '' : scope))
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

    setNotifications([])
    setUnreadNotificationsCount(0)
  }, [currentUser])

  useEffect(() => {
    let isMounted = true
    let refreshIntervalId = 0

    if (isAdminSite || !authReady || !currentUser?.id) {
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

    const refresh = () => {
      if (!document.hidden) loadNotifications()
    }

    loadNotifications()
    refreshIntervalId = window.setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)

    return () => {
      isMounted = false
      window.clearInterval(refreshIntervalId)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [authReady, currentUser?.id])

  const currentUserId = currentUser?.id ?? ''
  const { studyGroup, studyParts } = currentUser ?? {}
  const mySurveys = useMySurveys(isAdminSite || !authReady ? '' : currentUserId, groupVersion)

  // The account's group wins over the one this browser remembers.
  useEffect(() => {
    if (studyGroup == null) return
    setMyGroup(studyGroup ? { name: studyGroup, parts: studyParts } : null)
  }, [studyGroup, studyParts])

  const keepChosenGroup = useEffectEvent(() => {
    const group = getMyGroup()
    if (!currentUser || !group) return
    if (group.name === studyGroup && group.parts.join() === studyParts.join()) return
    handleSaveGroup(group)
  })
  useEffect(() => subscribeToMyGroup(() => keepChosenGroup()), [])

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

  async function signInWith(request, data) {
    try {
      const result = await request(data)
      setCurrentUser(withVisitorLanguage(result.user))
      return result
    } catch (error) {
      return { ok: false, message: error.message, error }
    }
  }

  async function handleProfileUpdate(profileData) {
    const result = await updateCurrentUserProfile(profileData)
    setCurrentUser(result.user)
    return result
  }

  // An administrator may open the cabinet while the person is on the site.
  const refreshCurrentUser = useCallback(() => {
    fetchCurrentUser()
      .then(setCurrentUser)
      .catch(() => {})
  }, [])

  /** `group` null means the person has no study group. */
  function handleSaveGroup(group) {
    const study = { studyGroup: group?.name ?? '', studyParts: group?.parts ?? [] }
    setChangingGroup('')
    setCurrentUser((user) => (user ? { ...user, ...study, tutor: user.studyGroup === study.studyGroup ? user.tutor : null } : user))
    // If this fails, the next visit asks again.
    saveStudyGroup(study)
      .then(({ studyGroup: savedGroup, tutor }) => {
        setGroupVersion((version) => version + 1)
        // Another group has another tutor.
        setCurrentUser((user) => (user?.studyGroup === savedGroup ? { ...user, tutor } : user))
      })
      .catch(() => {})
  }

  async function handleLogout() {
    await logoutUser()
    // A fresh page, so nothing of this person stays in memory.
    window.location.assign('/')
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
  const authPage = (
    <AuthPage
      currentUser={currentUser}
      onSignIn={(credentials) => signInWith(signInUser, credentials)}
      onGoogleSignIn={(credential) => signInWith(signInWithGoogleCredential, credential)}
      onConfirmSignUp={(data) => signInWith(confirmSignUp, data)}
      onConfirmPasswordReset={(data) => signInWith(confirmPasswordReset, data)}
    />
  )

  const isLost = isCutOff && !currentUser && !(isAdminSite ? location.pathname === '/auth' : OPEN_PAGES.test(location.pathname))
  if (isLost) {
    return (
      <LanguageProvider languageCode={activeLanguageCode}>
        <main id="main-content" tabIndex={-1}>
          <NoConnection onRetry={handleReconnect} />
        </main>
      </LanguageProvider>
    )
  }

  if (isAdminSite) {
    return (
      <LanguageProvider languageCode={activeLanguageCode}>
        <SkipToMain />
        <Suspense fallback={<LoadingCard />}>
          <AdminSite
            currentUser={currentUser}
            authReady={authReady}
            authPage={authPage}
            onChangeLanguage={handleChangeLanguage}
            onLogout={handleLogout}
          />
        </Suspense>
      </LanguageProvider>
    )
  }

  // Google sign-up has no form of its own, so everyone is asked here, once. The
  // address stays the same and the page they came for opens afterwards.
  const isGroupMissing =
    currentUser?.studyGroup === null &&
    currentUser.role !== 'admin' &&
    !hasCabinet(currentUser) &&
    !isGroupPostponed &&
    !location.pathname.includes('/check-in')
  if (currentUser && (isGroupMissing || changingGroup)) {
    return (
      <LanguageProvider languageCode={activeLanguageCode}>
        <main id="main-content" tabIndex={-1}>
          <Suspense fallback={<LoadingCard />}>
            <GroupStep
              group={getMyGroup()}
              user={currentUser}
              start={changingGroup || 'student'}
              onAsked={setCurrentUser}
              onSave={handleSaveGroup}
              onLater={isGroupMissing ? () => setIsGroupPostponed(true) : undefined}
              onBack={isGroupMissing ? undefined : () => setChangingGroup('')}
              onChangeLanguage={handleChangeLanguage}
            />
          </Suspense>
        </main>
      </LanguageProvider>
    )
  }

  // Somebody with a saved session should not see the menu of a visitor first.
  const showsTabs = currentUser || (location.pathname !== '/auth' && (authReady || !getStoredCurrentUser()))

  return (
    <LanguageProvider languageCode={activeLanguageCode}>
      <div className={showsTabs ? 'app-shell app-shell--tabs' : 'app-shell'}>
        <SkipToMain />
        <ScrollToTop />
        <Header
          currentUser={currentUser}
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
          {['/students', '/timetable'].includes(location.pathname) ? <SurveyBand surveys={mySurveys.waiting} /> : null}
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
                element={authPage}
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
              <Route path="/campus" element={<CampusPage events={pageEvents} />} />
              <Route path="/timetable" element={<TimetablePage events={pageEvents} isSignedIn={Boolean(currentUser)} groupVersion={groupVersion} tutor={currentUser?.tutor} teacherName={currentUser?.isTeacher ? currentUser.teacherName : ''} />} />
              <Route
                path="/cabinet"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <CabinetPage currentUser={currentUser} events={pageEvents} onRefreshUser={refreshCurrentUser} />
                  </RequireAuth>
                }
              />
              <Route
                path="/joined-events"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <JoinedEventsPage searchValue={studentSearch} />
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
              <Route path="/admin/*" element={<LeaveForAdminSite />} />
              <Route
                path="/events/:eventId/check-in"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <EventCheckInScanPage />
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
                      waitingSurveysCount={mySurveys.waiting.length}
                      onUpdateProfile={handleProfileUpdate}
                      onChangeGroup={() => setChangingGroup('student')}
                      onChangeTutorGroups={() => setChangingGroup('tutor')}
                      onWithdrawTeacher={() => requestTeacher('').then(setCurrentUser)}
                      onWithdrawTutor={() => requestTutor({ groups: [] }).then(setCurrentUser)}
                      onLogout={handleLogout}
                    />
                  </RequireAuth>
                }
              />
              <Route
                path="/surveys"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <SurveysPage surveys={mySurveys.surveys} hasFailed={mySurveys.hasFailed} onRetry={mySurveys.reload} />
                  </RequireAuth>
                }
              />
              <Route
                path="/surveys/:surveyId"
                element={
                  <RequireAuth currentUser={currentUser} authReady={authReady}>
                    <SurveyPage
                      userId={currentUserId}
                      version={groupVersion}
                      waiting={mySurveys.waiting}
                      onAnswered={mySurveys.reload}
                      onChooseGroup={() => setChangingGroup('student')}
                    />
                  </RequireAuth>
                }
              />
              <Route path="/events" element={<Navigate to="/students" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>
        {showsTabs ? <TabBar user={currentUser} /> : null}
      </div>
    </LanguageProvider>
  )
}

export default App
