import { useId, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

import Modal from '../components/Modal'
import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import { publicSiteUrl } from '../utils/site'
import { Icon } from './parts'

// A phone has room for four pages; the others wait behind the last item.
const ON_PHONE = 4
const LANGUAGES = { uz: 'O‘zbekcha', ru: 'Русский', en: 'English' }

const Count = ({ value }) => (value ? <b className="adm-nav__count">{value}</b> : null)

/** The pages of the panel: at the side of a computer, at the bottom of a phone. */
function Navigation({ pages, counts, ...account }) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  const { pathname } = useLocation()
  const [isOpen, setIsOpen] = useState(false)

  if (!isPhone) {
    return (
      <nav className="adm-nav" aria-label={t('admin.menu')}>
        {pages.map(({ key, to }) => (
          <NavLink key={key} to={to} end={to === '/'} className="adm-nav__link">
            <Icon name={key} />
            <span>{t(`admin.nav.${key}`)}</span>
            <Count value={counts[key]} />
          </NavLink>
        ))}
      </nav>
    )
  }

  const rest = pages.slice(ON_PHONE)
  const getClass = (isActive) => (isActive ? 'tab-bar__item tab-bar__item--active' : 'tab-bar__item')
  return (
    <nav className="tab-bar adm-tabbar" aria-label={t('admin.menu')}>
      {pages.slice(0, ON_PHONE).map(({ key, to }) => (
        <NavLink key={key} to={to} end={to === '/'} className={({ isActive }) => getClass(isActive)}>
          <span className="tab-bar__icon">
            <Icon name={key} />
            <Count value={counts[key]} />
          </span>
          <span>{t(`admin.nav.${key}`)}</span>
        </NavLink>
      ))}
      <button
        type="button"
        className={getClass(rest.some((page) => page.to === pathname))}
        aria-haspopup="dialog"
        data-tour={rest.length ? 'more' : undefined}
        onClick={() => setIsOpen(true)}
      >
        <span className="tab-bar__icon">
          <Icon name="more" />
        </span>
        <span>{t('admin.more')}</span>
      </button>
      {isOpen ? <MoreSheet pages={rest} {...account} onClose={() => setIsOpen(false)} /> : null}
    </nav>
  )
}

/** Everything that does not fit at the bottom of a phone. */
function MoreSheet({ pages, currentUser, onChangeLanguage, onLogout, onClose }) {
  const { languageCode, t } = useI18n()
  const titleId = useId()
  return (
    <Modal onClose={onClose} labelledBy={titleId}>
      <div className="adm-sheet">
        <h2 id={titleId}>{currentUser.name}</h2>
        <p>{currentUser.email}</p>
        <ul>
          {pages.map(({ key, to }) => (
            <li key={key}>
              {/* The page takes the place of this sheet, so Back does not return to it. */}
              <NavLink to={to} replace onClick={onClose}>
                <Icon name={key} />
                {t(`admin.nav.${key}`)}
              </NavLink>
            </li>
          ))}
          <li>
            <a href={publicSiteUrl}>
              <Icon name="site" />
              {t('admin.openSite')}
            </a>
          </li>
          <li>
            <button type="button" onClick={onLogout}>
              <Icon name="signOut" />
              {t('admin.signOut')}
            </button>
          </li>
        </ul>
        <div className="segmented" role="group" aria-label={t('header.language')}>
          {Object.entries(LANGUAGES).map(([code, name]) => (
            <button key={code} type="button" lang={code} aria-pressed={languageCode === code} onClick={() => onChangeLanguage(code)}>
              {name}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}

export default Navigation
