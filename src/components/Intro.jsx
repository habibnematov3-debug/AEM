import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useI18n } from '../i18n/LanguageContext'
import { closeOnBack } from '../utils/closeOnBack'
import '../styles/intro.css'

const STORAGE_KEY = 'aem-intro-seen'
const GAP = 14
const EDGE = 12
// Room for the card next to what it explains.
const CARD_SPACE = 250

function readSeen() {
  try {
    const seen = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(seen) ? seen : []
  } catch {
    return []
  }
}

function remember(id) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...new Set([...readSeen(), id])]))
  } catch {
    // Without storage the introduction only comes back on the next visit.
  }
}

/** The element a step is about: the first one on the screen, as phones and computers have different menus. */
const findTarget = (step) =>
  [...document.querySelectorAll(step.target ?? `[data-tour="${step.key}"]`)].find((element) => element.getClientRects().length)

function measure(element) {
  const { left, top, right, bottom } = element.getBoundingClientRect()
  // A long list is shown from its top, so the card still has room above or below it.
  const room = top - 8 >= CARD_SPACE ? Infinity : Math.max(120, window.innerHeight - CARD_SPACE - GAP - 8 - top)
  const end = Math.min(bottom, top + Math.min(window.innerHeight * 0.45, room))
  const box = {
    left: Math.max(left - 8, 4),
    top: Math.max(top - 8, 4),
    right: Math.min(right + 8, window.innerWidth - 4),
    bottom: Math.min(end + 8, window.innerHeight - 4),
  }
  return { ...box, isBelow: window.innerHeight - box.bottom >= CARD_SPACE || box.top < CARD_SPACE }
}

function Welcome() {
  return (
    <svg className="intro__sky" viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle className="intro__sun" cx="308" cy="50" r="26" />
      <path className="intro__cloud" d="M58 92a17 17 0 0 1 3-34 25 25 0 0 1 47-6 20 20 0 0 1 29 18 11 11 0 0 1 0 22z" />
      <path className="intro__cloud intro__cloud--far" d="M282 104a12 12 0 0 1 2-24 18 18 0 0 1 34-4 14 14 0 0 1 21 13 8 8 0 0 1 0 15z" />
      <path className="intro__hill" d="M0 132q100-34 200-12t200-14v44H0z" />
    </svg>
  )
}

function Tour({ name, user, steps, onClose }) {
  const { t } = useI18n()
  const [index, setIndex] = useState(0)
  const [box, setBox] = useState(null)
  const dialog = useRef(null)
  const step = steps[index]
  const isLast = index === steps.length - 1
  const close = useEffectEvent(() => onClose())

  useEffect(() => closeOnBack(() => close()), [])

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    const { overflow } = document.documentElement.style
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = overflow
      element.close()
    }
  }, [])

  useLayoutEffect(() => {
    const target = step ? findTarget(step) : null
    const update = () => setBox(target?.isConnected ? measure(target) : null)
    if (target) {
      const { top, bottom, height } = target.getBoundingClientRect()
      const hasRoom = top - 8 >= CARD_SPACE || window.innerHeight - bottom >= CARD_SPACE
      const isInView = top >= 72 && bottom <= window.innerHeight - 72 && hasRoom
      const isFixed = Boolean(target.closest('header, nav, aside'))
      if (!isInView && !isFixed) {
        const wanted = Math.max(90, (window.innerHeight - Math.min(height, window.innerHeight * 0.45)) / 3)
        window.scrollBy({ top: top - wanted, behavior: 'instant' })
      }
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
      observer.disconnect()
    }
  }, [step])

  // The next button keeps the focus, so Enter goes on.
  useEffect(() => {
    dialog.current.querySelector('.intro__next').focus({ preventScroll: true })
  }, [index])

  const move = (by) => setIndex((current) => Math.min(Math.max(current + by, 0), steps.length - 1))
  const [firstName] = (user.name ?? '').trim().split(/\s+/)
  const text = `intro.${name}.${step.key}`
  const place = !box
    ? undefined
    : {
        '--card-left': `${Math.max(EDGE, box.left)}px`,
        ...(box.isBelow ? { top: Math.min(box.bottom + GAP, window.innerHeight - CARD_SPACE) } : { bottom: window.innerHeight - box.top + GAP }),
      }

  return createPortal(
    <dialog
      ref={dialog}
      className="intro"
      aria-labelledby="intro-title"
      aria-describedby="intro-text"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') move(1)
        if (event.key === 'ArrowLeft') move(-1)
      }}
    >
      <div
        className={box ? 'intro__light' : 'intro__light intro__light--none'}
        style={box ? { left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top } : undefined}
      />
      <div className={box ? 'intro__card' : 'intro__card intro__card--center'} style={place}>
        {index === 0 ? <Welcome /> : null}
        <div className="intro__text" key={index} aria-live="polite">
          <h2 id="intro-title">{t(`${text}.title`, { name: firstName })}</h2>
          <p id="intro-text">{t(`${text}.text`)}</p>
        </div>
        <footer className="intro__foot">
          {index === 0 ? (
            <button type="button" className="intro__quiet" onClick={onClose}>
              {t('intro.skip')}
            </button>
          ) : (
            <>
              <span className="intro__dots" role="img" aria-label={t('intro.step', { step: index, count: steps.length - 1 })}>
                {steps.slice(1).map(({ key }, number) => (
                  <i key={key} className={number === index - 1 ? 'is-on' : undefined} />
                ))}
              </span>
              <button type="button" className="intro__quiet" onClick={() => move(-1)}>
                {t('intro.back')}
              </button>
            </>
          )}
          <button type="button" className="button button--primary intro__next" onClick={() => (isLast ? onClose() : move(1))}>
            {t(index === 0 ? 'intro.start' : isLast ? 'intro.done' : 'intro.next')}
          </button>
        </footer>
        {index === 0 ? null : (
          <button type="button" className="intro__close" onClick={onClose} aria-label={t('intro.skip')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
    </dialog>,
    document.body,
  )
}

/**
 * A short walk through a cabinet. It starts by itself the first time a person
 * comes in and can be opened again from the link this leaves on the page.
 * `steps`: [{ key, target }], where `target` is a selector and by default the
 * element marked with `data-tour`. Steps that are not on the page are left out.
 */
function Intro({ name, user, steps, className = 'intro-again' }) {
  const { t } = useI18n()
  const id = `${user.id}:${name}`
  const [shown, setShown] = useState(null)

  const start = () => setShown([{ key: 'welcome', target: ':not(*)' }, ...steps.filter(findTarget)])

  useEffect(() => {
    if (readSeen().includes(id)) return undefined
    // The page settles first; a link that opens something else goes before it.
    const timer = window.setTimeout(() => {
      if (!document.querySelector('[role="dialog"], dialog[open]')) start()
    }, 700)
    return () => window.clearTimeout(timer)
    // Only the first look at the page matters, not later changes of the steps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  return (
    <>
      <button type="button" className={className} onClick={start}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2.9-1.2 1.8M12 16.8h.01" />
        </svg>
        <span>{t('intro.again')}</span>
      </button>
      {shown ? (
        <Tour
          name={name}
          user={user}
          steps={shown}
          onClose={() => {
            remember(id)
            setShown(null)
            window.scrollTo({ top: 0 })
          }}
        />
      ) : null}
    </>
  )
}

export default Intro
