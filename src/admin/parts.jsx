import { useEffect, useId, useRef, useState } from 'react'

import Modal from '../components/Modal'
import { EventArt } from '../components/EventPoster'
import { useI18n } from '../i18n/LanguageContext'
import { getStatus } from './adminEvents'
import { useWhenText } from './useWhenText'

const ICONS = {
  today: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  events: 'M4 5h16M4 12h16M4 19h10',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.4 3.2-5.2 6.5-5.2s5.9 1.8 6.5 5.2M16 4.4a3.5 3.5 0 0 1 0 6.2M18 15.3c1.9.8 3.1 2.4 3.5 4.7',
  announcements: 'M4 10v4h3l8 4.5v-13L7 10zM18.5 9.5a4 4 0 0 1 0 5',
  study: 'M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.6V17c3 2.4 8 2.4 11 0v-5.4',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 3.5v4h-4',
  surveys: 'M9 4h6v3H9zM9 5.5H5V21h14V5.5h-4M8.5 13.5l2.4 2.4 4.6-4.8',
  history: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4M12 8v4.5l3 1.8',
  site: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  signOut: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3L20 20',
  warn: 'M12 4l9 16H3zM12 10v4.5M12 17.2v.1',
  download: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  back: 'M15 5l-7 7 7 7',
}

export function Icon({ name }) {
  return (
    <svg className="adm-icon" viewBox="0 0 24 24" aria-hidden="true" data-icon={name}>
      <path d={ICONS[name]} />
    </svg>
  )
}

/** A button that on phones shows only its picture; the words stay for screen readers. */
export function SlimButton({ icon, label, isPrimary = false, ...props }) {
  return (
    <button type="button" className={isPrimary ? 'adm-button adm-button--slim adm-button--primary' : 'adm-button adm-button--slim'} {...props}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  )
}

export function SearchField({ value, onChange, placeholder }) {
  return (
    <label className="adm-search">
      <Icon name="search" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  )
}

/** A row of choices where one is on. `options`: [{ value, label, count }]. `isPages`: they are parts of the page, not filters. */
export function Tabs({ options, value, onChange, label, isPages = false }) {
  const rowRef = useRef(null)

  // On a phone the row is longer than the screen: the chosen one comes into view.
  useEffect(() => {
    const row = rowRef.current
    const chosen = row.querySelector('[aria-pressed="true"]')?.getBoundingClientRect()
    const { left, width } = row.getBoundingClientRect()
    if (chosen) row.scrollLeft += chosen.left + chosen.width / 2 - left - width / 2
  }, [value])

  return (
    <div ref={rowRef} className={isPages ? 'adm-tabs adm-tabs--pages' : 'adm-tabs'} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="adm-tabs__item"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count === undefined ? null : <span>{option.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function StatusTag({ event }) {
  const { t } = useI18n()
  const status = getStatus(event)
  return <span className={`adm-tag adm-tag--${status}`}>{t(`admin.status.${status}`)}</span>
}

export function Checks({ checks }) {
  const { t } = useI18n()
  if (!checks.length) return null
  return (
    <ul className="adm-checks">
      {checks.map((check) => (
        <li key={check.key}>
          <Icon name="warn" />
          {t(`admin.check.${check.key}`, check.values)}
        </li>
      ))}
    </ul>
  )
}

/**
 * Picture, title and the facts of an event, with its own buttons on the right.
 * `mark` is a checkbox over the picture, `note` the last line.
 */
export function EventLine({ event, checks = [], mark, note = event.creatorName, onOpen, children }) {
  const whenText = useWhenText()
  return (
    <li className="adm-line">
      <div className="adm-line__art">
        <EventArt event={event} />
        {mark}
      </div>
      <div className="adm-line__text">
        <h3>
          <button type="button" className="adm-link" onClick={onOpen}>
            {event.title}
          </button>
        </h3>
        <p>
          {whenText(event)}, {event.location}
        </p>
        <p className="adm-quiet">{note}</p>
        <Checks checks={checks} />
      </div>
      {children ? <div className="adm-line__actions">{children}</div> : null}
    </li>
  )
}

/** Asks before something that cannot be taken back. `onConfirm` may be async. */
export function Confirm({ title, text, action, danger = false, onConfirm, onClose }) {
  const { t } = useI18n()
  const titleId = useId()
  const [isBusy, setIsBusy] = useState(false)
  const cancelRef = useRef(null)

  useEffect(() => {
    const previous = document.activeElement
    cancelRef.current?.focus()
    return () => previous?.focus?.()
  }, [])

  async function handleConfirm() {
    setIsBusy(true)
    try {
      await onConfirm()
    } finally {
      setIsBusy(false)
      onClose()
    }
  }

  return (
    <Modal onClose={isBusy ? () => {} : onClose} labelledBy={titleId}>
      <div className="adm-confirm">
        <h2 id={titleId}>{title}</h2>
        {text}
        <div className="adm-confirm__actions">
          <button ref={cancelRef} type="button" className="adm-button" disabled={isBusy} onClick={onClose}>
            {t('admin.cancel')}
          </button>
          <button
            type="button"
            className={danger ? 'adm-button adm-button--danger' : 'adm-button adm-button--primary'}
            disabled={isBusy}
            onClick={handleConfirm}
          >
            {action}
          </button>
        </div>
      </div>
    </Modal>
  )
}

/** The name of a page and its main button. On phones it is the line at the top of the screen. */
export function PageHead({ title, onBack, children }) {
  const { t } = useI18n()
  return (
    <header className="adm-head">
      {onBack ? (
        <button type="button" className="adm-head__back" onClick={onBack} aria-label={t('common.back')}>
          <Icon name="back" />
        </button>
      ) : null}
      <h1>{title}</h1>
      <div className="adm-head__side">{children}</div>
    </header>
  )
}
