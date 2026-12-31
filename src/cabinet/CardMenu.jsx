import { useEffect, useRef, useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'

/** The author's own actions on a card, behind three dots. `items`: [{ label, onClick, isDanger }]. */
function CardMenu({ title, items }) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  const menu = useRef(null)

  useEffect(() => {
    if (!isOpen) return undefined
    const closeOutside = (event) => !menu.current.contains(event.target) && setIsOpen(false)
    const closeOnEscape = (event) => event.key === 'Escape' && setIsOpen(false)
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isOpen])

  return (
    <div className="cab-menu" ref={menu}>
      <button type="button" className="cab-menu__open" aria-expanded={isOpen} aria-label={`${t('cabinet.actions')}: ${title}`} onClick={() => setIsOpen(!isOpen)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h.01M12 12h.01M19 12h.01" />
        </svg>
      </button>
      {isOpen ? (
        <div className="cab-menu__items">
          {items.map(({ label, onClick, isDanger }) => (
            <button
              key={label}
              type="button"
              className={isDanger ? 'is-danger' : undefined}
              onClick={() => {
                setIsOpen(false)
                onClick()
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export default CardMenu
