import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'

import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import { formatDisplayDate } from '../i18n/formatDate'
import { getCabinetPage, getHomePath, hasCabinet } from '../utils/cabinet'
import { closeOnBack } from '../utils/closeOnBack'
import { signInPath } from '../utils/joinIntent'
import LanguageSelect from './LanguageSelect'
import '../styles/header.css'

const SEARCHABLE_PATHS = ['/students', '/joined-events', '/organizer']

function formatBadge(count) {
  return count > 99 ? '99+' : String(count)
}

/** Pages inside the cabinet: `above` is the page their arrow leads to, with the same role and group. */
function getPhoneCabinet(search, t) {
  const params = new URLSearchParams(search)
  const kept = ['as', 'group'].filter((name) => params.has(name)).map((name) => [name, params.get(name)])
  const getPath = (...values) => `/cabinet?${new URLSearchParams([...kept, ...values])}`
  const pages = {
    surveys: { title: t('cabinet.tabs.surveys'), parent: getPath(), above: '' },
    survey: { title: t(params.get('survey') === 'new' ? 'surveys.staff.add' : 'cabinet.tabs.surveys'), parent: getPath(['tab', 'surveys']), above: 'surveys' },
    rooms: { title: t('cabinet.quick.room'), parent: getPath(), above: '' },
    task: { title: t('cabinet.tabs.tasks'), parent: getPath(['tab', 'tasks']), above: '' },
  }
  return pages[getCabinetPage(params)] ?? { title: t('header.cabinet') }
}

/**
 * What the top line of a phone says on each page. A page that is not in the
 * bottom menu has an arrow; `parent` is where it leads when nothing is behind.
 */
function getPhonePage({ pathname, search }, t, user) {
  const pages = {
    '/students': { title: t('header.tabEvents') },
    '/timetable': { title: t('header.timetable') },
    '/campus': { title: t('header.campus') },
    '/profile': { title: t('header.tabProfile') },
    '/joined-events': { title: t('header.tabTickets'), parent: hasCabinet(user) ? '/profile' : '' },
    '/organizer': { title: t('common.myEvents'), parent: '/profile' },
    '/surveys': { title: t('surveys.title'), parent: '/profile' },
    '/auth': { title: t('common.appName'), parent: '/' },
  }
  const [, section, id, page] = pathname.split('/')
  if (section === 'cabinet') return getPhoneCabinet(search, t)
  if (section === 'surveys' && id) return { title: t('surveys.title'), parent: '/surveys' }
  if (section === 'events' && page) return { title: t('header.scanner'), parent: `/events/${id}` }
  if (section === 'events') return { title: t('header.tabEvents'), parent: '/students' }
  return pages[pathname] ?? { title: t('common.appName') }
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3L20 20" />
    </svg>
  )
}

function SearchForm({ value, onChange, onSubmit, autoFocus = false }) {
  const { t } = useI18n()
  return (
    <form className="site-header__search" role="search" onSubmit={onSubmit}>
      <SearchIcon />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('header.searchPlaceholder')}
        aria-label={t('header.searchLabel')}
        enterKeyHint="search"
        autoFocus={autoFocus}
      />
    </form>
  )
}

function NotificationsPanel({ notifications, loading, hasUnread, onMarkRead, onMarkAllRead, onClose }) {
  const { languageCode, t } = useI18n()

  function formatTimestamp(value) {
    const date = new Date(value)
    if (!value || Number.isNaN(date.getTime())) return ''
    const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
    return `${formatDisplayDate(date, languageCode, { month: 'short', day: 'numeric' })}, ${time}`
  }

  return (
    <div className="site-header__notifications-panel">
      <div className="site-header__notifications-top">
        <div>
          <strong>{t('header.notifications')}</strong>
          <p>{t('header.notificationsSubtitle')}</p>
        </div>
        {hasUnread ? (
          <button type="button" className="site-header__notifications-action" onClick={onMarkAllRead}>
            {t('header.markAllRead')}
          </button>
        ) : null}
        <button type="button" className="site-header__notifications-close" onClick={onClose} aria-label={t('common.close')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {loading && !notifications.length ? (
        <p className="site-header__notifications-empty">{t('header.notificationsLoading')}</p>
      ) : notifications.length ? (
        <div className="site-header__notifications-list">
          {notifications.map((notification) => {
            const link = notification.linkUrl
            const className = notification.readAt
              ? 'site-header__notifications-item'
              : 'site-header__notifications-item site-header__notifications-item--unread'
            const content = (
              <>
                <div className="site-header__notifications-item-copy">
                  <strong>{notification.title}</strong>
                  <p>{notification.message}</p>
                </div>
                <span>{formatTimestamp(notification.createdAt)}</span>
              </>
            )

            return link ? (
              <Link
                key={notification.id}
                to={link}
                className={className}
                onClick={() => {
                  onMarkRead(notification.id)
                  onClose()
                }}
              >
                {content}
              </Link>
            ) : (
              <button key={notification.id} type="button" className={className} onClick={() => onMarkRead(notification.id)}>
                {content}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="site-header__notifications-empty">{t('header.notificationsEmpty')}</p>
      )}
    </div>
  )
}

function Header({
  currentUser,
  searchValue = '',
  onSearchChange = () => {},
  onChangeLanguage = () => {},
  notifications = [],
  notificationsLoading = false,
  unreadNotificationsCount = 0,
  onMarkNotificationRead = () => {},
  onMarkAllNotificationsRead = () => {},
}) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  const location = useLocation()
  const navigate = useNavigate()
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  // On phones the search is an icon until it is needed.
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const notificationsRef = useRef(null)
  // The addresses opened so far, by their place in the browser's history.
  const trail = useRef([])

  const { pathname } = location
  const isSignedIn = Boolean(currentUser?.id)
  const isEventPage = /^\/events\/[^/]+$/.test(pathname)
  const isSearchable = SEARCHABLE_PATHS.includes(pathname)
  const phonePage = getPhonePage(location, t, currentUser)
  const isSearching = isPhone && isSearchable && (isSearchOpen || Boolean(searchValue))
  const profileImageUrl = currentUser?.profileImageUrl ?? ''
  const profileLabel = currentUser?.name || t('header.profile')

  const navItems = [
    { to: '/students', label: t('common.events'), active: pathname === '/students' || pathname.startsWith('/events/') },
    { to: '/timetable', label: t('header.timetable') },
    { to: '/campus', label: t('header.campus') },
    ...(hasCabinet(currentUser) ? [{ to: '/cabinet', label: t('header.cabinet') }] : []),
    ...(isSignedIn
      ? [
          { to: '/joined-events', label: t('header.tabTickets') },
          { to: '/organizer', label: t('common.myEvents') },
        ]
      : []),
  ]

  useEffect(() => {
    trail.current[window.history.state?.idx ?? 0] = `${location.pathname}${location.search}`
  }, [location])

  useEffect(() => {
    if (!isNotificationsOpen) {
      return undefined
    }

    function handlePointerDown(event) {
      if (!notificationsRef.current?.contains(event.target)) {
        setIsNotificationsOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsNotificationsOpen(false)
      }
    }

    window.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isNotificationsOpen])

  // The list covers the whole screen of a phone, so Back closes it.
  useEffect(() => (isPhone && isNotificationsOpen ? closeOnBack(() => setIsNotificationsOpen(false)) : undefined), [isNotificationsOpen, isPhone])

  function handleSearchSubmit(event) {
    event.preventDefault()
    // The keyboard of a phone would stay over the results.
    event.currentTarget.querySelector('input').blur()
    // Results live on the events wall, so a search from an event page goes there.
    if (isEventPage) navigate('/students')
  }

  function handleSearchClose() {
    onSearchChange('')
    setIsSearchOpen(false)
  }

  function handleBack() {
    const [path, query] = (trail.current[(window.history.state?.idx ?? 0) - 1] ?? '').split('?')
    // A shared link has no page of ours behind it; inside the cabinet the arrow goes one level up.
    const canGoBack =
      phonePage.above === undefined ? location.key !== 'default' : path === '/cabinet' && getCabinetPage(new URLSearchParams(query)) === phonePage.above
    if (canGoBack) {
      navigate(-1)
      return
    }
    navigate(phonePage.parent, { replace: true })
    window.scrollTo(0, 0)
  }

  const notificationsButton = (
    <div className="site-header__notifications" ref={notificationsRef}>
      <button
        type="button"
        className="site-header__notifications-toggle"
        onClick={() => setIsNotificationsOpen((isOpen) => !isOpen)}
        aria-label={t('header.notifications')}
        aria-expanded={isNotificationsOpen}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.5 16.5V10a5.5 5.5 0 0 1 11 0v6.5L19 18H5zM10 20.5h4" />
        </svg>
        {unreadNotificationsCount > 0 ? (
          <span className="site-header__notifications-badge">{formatBadge(unreadNotificationsCount)}</span>
        ) : null}
      </button>
      {isNotificationsOpen ? (
        <NotificationsPanel
          notifications={notifications}
          loading={notificationsLoading}
          hasUnread={unreadNotificationsCount > 0}
          onMarkRead={onMarkNotificationRead}
          onMarkAllRead={onMarkAllNotificationsRead}
          onClose={() => setIsNotificationsOpen(false)}
        />
      ) : null}
    </div>
  )

  if (isSearching) {
    return (
      <header className="site-header">
        <div className="site-header__inner">
          <button type="button" className="site-header__icon" onClick={handleSearchClose} aria-label={t('common.close')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <SearchForm value={searchValue} onChange={onSearchChange} onSubmit={handleSearchSubmit} autoFocus={isSearchOpen} />
        </div>
      </header>
    )
  }

  if (isPhone) {
    return (
      <header className="site-header">
        <div className="site-header__inner">
          {phonePage.parent ? (
            <button type="button" className="site-header__icon" onClick={handleBack} aria-label={t('common.back')}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          ) : (
            <Link to={isSignedIn ? getHomePath(currentUser) : '/'} className="site-header__brand" aria-label={t('common.appName')}>
              <img src="/logo.png" alt="" width="32" height="32" />
            </Link>
          )}
          {/* Every page has its own heading, which screen readers use. */}
          <span className="site-header__page" aria-hidden="true">
            {phonePage.title}
          </span>
          <div className="site-header__actions">
            {isSearchable ? (
              <button type="button" className="site-header__icon" onClick={() => setIsSearchOpen(true)} aria-label={t('header.searchLabel')}>
                <SearchIcon />
              </button>
            ) : null}
            {isSignedIn ? notificationsButton : <LanguageSelect onChange={onChangeLanguage} />}
          </div>
        </div>
      </header>
    )
  }

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link to={isSignedIn ? getHomePath(currentUser) : '/'} className="site-header__brand">
          <img src="/logo.png" alt="" width="40" height="40" />
          <span>{t('common.appName')}</span>
        </Link>

        <nav className="site-header__nav" aria-label={t('header.mainNavigation')}>
          {navItems.map((item) => {
            const className =
              item.active ?? pathname === item.to ? 'site-header__link site-header__link--active' : 'site-header__link'
            return (
              <NavLink key={item.to} to={item.to} className={className}>
                {item.label}
              </NavLink>
            )
          })}
        </nav>

        {isSearchable || isEventPage ? (
          <SearchForm value={searchValue} onChange={onSearchChange} onSubmit={handleSearchSubmit} />
        ) : (
          <div className="site-header__spacer" />
        )}

        <div className="site-header__actions">
          <LanguageSelect onChange={onChangeLanguage} />

          {isSignedIn ? (
            <>
              {notificationsButton}
              <NavLink to="/profile" className="site-header__profile" aria-label={profileLabel} title={profileLabel}>
                {profileImageUrl ? (
                  <img src={profileImageUrl} alt="" />
                ) : (
                  <span>{profileLabel.trim().charAt(0).toUpperCase()}</span>
                )}
              </NavLink>
            </>
          ) : pathname === '/auth' ? null : (
            <Link to={signInPath(pathname === '/' ? '' : `${pathname}${location.search}`)} className="button button--primary site-header__signin">
              {t('header.signIn')}
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}

export default Header
