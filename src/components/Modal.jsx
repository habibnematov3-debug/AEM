import { useEffect, useEffectEvent, useRef } from 'react'
import { createPortal } from 'react-dom'

import { closeOnBack } from '../utils/closeOnBack'
import '../styles/modal.css'

// The width at which modal.css turns the window into a sheet.
const phone = window.matchMedia('(max-width: 700px)')
const FAR_PX = 110
const FAST_PX_PER_MS = 0.6
const SLIDE_MS = 180

/** Lets a finger pull the sheet down by its top. */
function usePullDown(shellRef, onClose) {
  const pull = useRef(null)

  function handleDown(event) {
    const isTop = event.target.closest('.modal-grip, header') && !event.target.closest('button, a, input, select')
    if (!phone.matches || !isTop || pull.current) return
    pull.current = { id: event.pointerId, from: event.clientY, since: event.timeStamp, by: 0 }
    shellRef.current.setPointerCapture(event.pointerId)
    shellRef.current.style.transition = 'none'
  }

  function handleMove(event) {
    if (pull.current?.id !== event.pointerId) return
    pull.current.by = Math.max(0, event.clientY - pull.current.from)
    shellRef.current.style.transform = `translateY(${pull.current.by}px)`
  }

  function handleUp(event) {
    if (pull.current?.id !== event.pointerId) return
    const { by, since } = pull.current
    const shell = shellRef.current
    pull.current = null
    shell.style.transition = ''
    const isPulled = by > FAR_PX || (by > 30 && by / (event.timeStamp - since) > FAST_PX_PER_MS)
    if (event.type === 'pointercancel' || !isPulled) {
      shell.style.transform = ''
      return
    }
    shell.style.transform = 'translateY(100%)'
    window.setTimeout(() => {
      onClose()
      // It comes back if the person chose to keep what they typed.
      window.setTimeout(() => shellRef.current && (shellRef.current.style.transform = ''), 80)
    }, SLIDE_MS)
  }

  return { onPointerDown: handleDown, onPointerMove: handleMove, onPointerUp: handleUp, onPointerCancel: handleUp }
}

/** A window in the middle of the screen. On phones it is a sheet that comes up from below. */
function Modal({ children, onClose, size = 'md', labelledBy }) {
  const shellRef = useRef(null)
  const pullDown = usePullDown(shellRef, onClose)
  const close = useEffectEvent(() => onClose())

  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = overflow
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        close()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => (phone.matches ? closeOnBack(() => close()) : undefined), [])

  return createPortal(
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={shellRef}
        className={`modal-shell modal-shell--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(event) => event.stopPropagation()}
        {...pullDown}
      >
        <span className="modal-grip" aria-hidden="true" />
        {children}
      </div>
    </div>,
    document.body,
  )
}

export default Modal
