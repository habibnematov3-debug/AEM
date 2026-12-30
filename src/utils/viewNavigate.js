import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'

const POSTER_TRANSITION_NAME = 'event-poster'
const MAX_WAIT_MS = 500

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// The new page can arrive a moment later (lazy chunk), so the browser is held
// on the old frame until the poster exists on the event page.
function waitForElement(selector) {
  return new Promise((resolve) => {
    if (document.querySelector(selector)) {
      resolve()
      return
    }
    const observer = new MutationObserver(() => {
      if (document.querySelector(selector)) finish()
    })
    const timeoutId = window.setTimeout(finish, MAX_WAIT_MS)
    function finish() {
      window.clearTimeout(timeoutId)
      observer.disconnect()
      resolve()
    }
    observer.observe(document.body, { childList: true, subtree: true })
  })
}

/**
 * Opens an event page so that the clicked poster grows into the large one.
 * Browsers without view transitions simply navigate.
 */
export function useOpenEvent() {
  const navigate = useNavigate()

  return useCallback(
    (event, posterElement) => {
      const path = `/events/${event.id}`
      const options = { state: { event } }

      if (!document.startViewTransition || prefersReducedMotion() || !posterElement) {
        navigate(path, options)
        return
      }

      posterElement.style.viewTransitionName = POSTER_TRANSITION_NAME
      const transition = document.startViewTransition(async () => {
        navigate(path, options)
        await waitForElement(`[data-event-page="${event.id}"]`)
        posterElement.style.viewTransitionName = ''
      })
      transition.finished.catch(() => {})
      transition.ready.catch(() => {})
    },
    [navigate],
  )
}

/** True for a plain left click; modified clicks keep their browser meaning. */
export function isPlainClick(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}
