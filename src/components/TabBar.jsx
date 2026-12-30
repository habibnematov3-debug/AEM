import { NavLink, useLocation } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'

const ICONS = {
  events: 'M4 5h7v9H4zM13 5h7v5h-7zM13 12h7v7h-7zM4 16h7v3H4z',
  campus: 'M4 20V9l8-5 8 5v11M4 20h16M9 20v-6h6v6',
  tickets: 'M3 7h18v3.2a1.9 1.9 0 0 0 0 3.6V17H3v-3.2a1.9 1.9 0 0 0 0-3.6zM14 8.5v1.6M14 11.2v1.6M14 13.9v1.6',
  create: 'M5 4h14v16H5zM12 8.5v7M8.5 12h7',
  admin: 'M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6zM9 12l2.2 2.2L15.2 10',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
}

/** Bottom navigation on phones, for people who are signed in. */
function TabBar({ currentUser, adminPendingCount = 0 }) {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const tabs = [
    { to: '/students', icon: 'events', label: t('header.tabEvents'), active: pathname === '/students' || /^\/events\/[^/]+$/.test(pathname) },
    { to: '/campus', icon: 'campus', label: t('header.tabCampus') },
    { to: '/joined-events', icon: 'tickets', label: t('header.tabTickets') },
    { to: '/organizer', icon: 'create', label: t('header.tabCreate') },
    ...(currentUser.role === 'admin'
      ? [{ to: '/admin', icon: 'admin', label: t('header.tabAdmin'), active: pathname.startsWith('/admin'), badge: adminPendingCount }]
      : []),
    { to: '/profile', icon: 'profile', label: t('header.tabProfile') },
  ]

  return (
    <nav className="tab-bar" aria-label={t('header.mobileNavigation')}>
      {tabs.map((tab) => {
        const active = tab.active ?? pathname === tab.to
        return (
          <NavLink key={tab.to} to={tab.to} className={active ? 'tab-bar__item tab-bar__item--active' : 'tab-bar__item'}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONS[tab.icon]} />
            </svg>
            <span>{tab.label}</span>
            {tab.badge ? <b className="tab-bar__badge">{tab.badge > 99 ? '99+' : tab.badge}</b> : null}
          </NavLink>
        )
      })}
    </nav>
  )
}

export default TabBar
