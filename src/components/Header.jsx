import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'
import { formatDisplayDate } from '../i18n/formatDate'
import { useWebSocket } from '../hooks/useWebSocket'
import { signInPath } from '../utils/joinIntent'
import { externalAdminUrl, isAdminSite, publicSiteUrl } from '../utils/site'
import LanguageSelect from './LanguageSelect'
import '../styles/header.css'

const SEARCHABLE_PATHS = ['/students', '/joined-events', '/organizer']

function formatBadge(count) {
  return count > 99 ? '99+' : String(count)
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
            // Live messages use the API's field names, loaded ones are normalized.
            const link = notification.linkUrl || notification.link_url
            const isRead = notification.readAt || notification.read_at
            const className = isRead
              ? 'site-header__notifications-item'
              : 'site-header__notifications-item site-header__notifications-item--unread'
            const content = (
              <>
                <div className="site-header__notifications-item-copy">
                  <strong>{notification.title}</strong>
                  <p>{notification.message}</p>
                </div>
                <span>{formatTimestamp(notification.createdAt || notification.created_at)}</span>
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
  adminPendingCount = 0,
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
  const { newNotifications, unreadCount: liveUnreadCount, clearNewNotifications } = useWebSocket(currentUser)
  const location = useLocation()
  const navigate = useNavigate()
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false)
  const notificationsRef = useRef(null)

  const { pathname } = location
  const isSignedIn = Boolean(currentUser?.id)
  const isAdmin = currentUser?.role === 'admin'
  const isEventPage = /^\/events\/[^/]+$/.test(pathname)
  const showSearch = SEARCHABLE_PATHS.includes(pathname) || isEventPage
  const unreadTotal = unreadNotificationsCount + liveUnreadCount
  const allNotifications = [...newNotifications, ...notifications]
  const profileImageUrl = currentUser?.profileImageUrl ?? ''
  const profileLabel = currentUser?.name || t('header.profile')

  const adminItem = { to: '/admin', label: t('common.adminPanel'), active: pathname === '/admin', badge: adminPendingCount }
  const navItems = isAdminSite
    ? isAdmin
      ? [adminItem, { to: '/admin/users', label: t('common.users') }]
      : []
    : [
        { to: '/students', label: t('common.events'), active: pathname === '/students' || pathname.startsWith('/events/') },
        { to: '/campus', label: t('header.campus') },
        ...(isSignedIn
          ? [
              { to: '/joined-events', label: t('header.tabTickets') },
              { to: '/organizer', label: t('common.myEvents') },
            ]
          : []),
        ...(isAdmin ? [{ ...adminItem, active: pathname.startsWith('/admin'), href: externalAdminUrl }] : []),
      ]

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

  function closeNotifications() {
    setIsNotificationsOpen(false)
    clearNewNotifications()
  }

  function handleSearchSubmit(event) {
    event.preventDefault()
    // Results live on the events wall, so a search from an event page goes there.
    if (isEventPage) navigate('/students')
  }

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link to={isAdminSite ? '/admin' : isSignedIn ? '/students' : '/'} className="site-header__brand">
          <img src="/logo.png" alt="" width="40" height="40" />
          <span>{isAdminSite ? 'AEM Admin' : t('common.appName')}</span>
        </Link>

        <nav className="site-header__nav" aria-label={t('header.mainNavigation')}>
          {navItems.map((item) => {
            const className =
              item.active ?? pathname === item.to ? 'site-header__link site-header__link--active' : 'site-header__link'
            const content = (
              <>
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="site-header__badge" aria-label={t('header.pendingAdminBadge', { count: item.badge })}>
                    {formatBadge(item.badge)}
                  </span>
                ) : null}
              </>
            )
            return item.href ? (
              <a key={item.to} href={item.href} className={className}>
                {content}
              </a>
            ) : (
              <NavLink key={item.to} to={item.to} className={className}>
                {content}
              </NavLink>
            )
          })}
          {isAdminSite ? (
            <a href={publicSiteUrl} className="site-header__link">
              {t('adminSite.back')}
            </a>
          ) : null}
        </nav>

        {showSearch ? (
          <form className="site-header__search" role="search" onSubmit={handleSearchSubmit}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3L20 20" />
            </svg>
            <input
              type="search"
              value={searchValue}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder={t('header.searchPlaceholder')}
              aria-label={t('header.searchLabel')}
              enterKeyHint="search"
            />
          </form>
        ) : (
          <div className="site-header__spacer" />
        )}

        <div className="site-header__actions">
          <LanguageSelect onChange={onChangeLanguage} />

          {isSignedIn ? (
            <>
              <div className="site-header__notifications" ref={notificationsRef}>
                <button
                  type="button"
                  className="site-header__notifications-toggle"
                  onClick={() => (isNotificationsOpen ? closeNotifications() : setIsNotificationsOpen(true))}
                  aria-label={t('header.notifications')}
                  aria-expanded={isNotificationsOpen}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6.5 16.5V10a5.5 5.5 0 0 1 11 0v6.5L19 18H5zM10 20.5h4" />
                  </svg>
                  {unreadTotal > 0 ? (
                    <span className="site-header__notifications-badge">{formatBadge(unreadTotal)}</span>
                  ) : null}
                </button>
                {isNotificationsOpen ? (
                  <NotificationsPanel
                    notifications={allNotifications}
                    loading={notificationsLoading}
                    hasUnread={unreadNotificationsCount > 0}
                    onMarkRead={onMarkNotificationRead}
                    onMarkAllRead={onMarkAllNotificationsRead}
                    onClose={closeNotifications}
                  />
                ) : null}
              </div>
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
