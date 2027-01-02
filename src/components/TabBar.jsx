import { NavLink, useLocation } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'
import { hasCabinet } from '../utils/cabinet'
import { signInPath } from '../utils/joinIntent'

const ICONS = {
  events: 'M4 5h7v9H4zM13 5h7v5h-7zM13 12h7v7h-7zM4 16h7v3H4z',
  campus: 'M4 20V9l8-5 8 5v11M4 20h16M9 20v-6h6v6',
  tickets: 'M3 7h18v3.2a1.9 1.9 0 0 0 0 3.6V17H3v-3.2a1.9 1.9 0 0 0 0-3.6zM14 8.5v1.6M14 11.2v1.6M14 13.9v1.6',
  timetable: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3.2 2',
  cabinet: 'M9 7V5.5h6V7M4 7h16v12H4zM4 12.5h16',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
}

/**
 * Bottom navigation on phones. Professors and tutors begin with their cabinet
 * and have their tickets in the profile; visitors can sign in from here.
 */
function TabBar({ user }) {
  const { t } = useI18n()
  const { pathname, search } = useLocation()
  const events = { to: '/students', icon: 'events', label: t('header.tabEvents'), active: pathname === '/students' || /^\/events\/[^/]+$/.test(pathname) }
  const timetable = { to: '/timetable', icon: 'timetable', label: t('header.timetable') }
  const campus = { to: '/campus', icon: 'campus', label: t('header.tabCampus') }
  const profile = { to: '/profile', icon: 'profile', label: t('header.tabProfile'), active: ['/profile', '/organizer'].includes(pathname) || pathname.startsWith('/surveys') }
  const tabs = !user
    ? [events, timetable, campus, { to: signInPath(pathname === '/' ? '' : `${pathname}${search}`), icon: 'profile', label: t('header.signIn'), active: false }]
    : hasCabinet(user)
      ? [{ to: '/cabinet', icon: 'cabinet', label: t('header.tabCabinet') }, timetable, events, campus, { ...profile, active: profile.active || pathname === '/joined-events' }]
      : [events, timetable, campus, { to: '/joined-events', icon: 'tickets', label: t('header.tabTickets') }, profile]

  return (
    <nav className="tab-bar" aria-label={t('header.mobileNavigation')}>
      {tabs.map((tab) => {
        const active = tab.active ?? pathname === tab.to
        return (
          <NavLink key={tab.icon} to={tab.to} className={active ? 'tab-bar__item tab-bar__item--active' : 'tab-bar__item'}>
            <span className="tab-bar__icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={ICONS[tab.icon]} />
              </svg>
            </span>
            <span>{tab.label}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}

export default TabBar
