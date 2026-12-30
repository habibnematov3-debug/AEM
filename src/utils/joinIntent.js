// Remembers which event a visitor wanted to join, so that signing in finishes
// the action. It lives in this tab only: a link can never join someone.
const KEY = 'aem-join-intent'

export function rememberJoinIntent(eventId) {
  try {
    window.sessionStorage.setItem(KEY, String(eventId))
  } catch {
    // Storage can be blocked; the visitor then taps Join once more.
  }
}

export function takeJoinIntent(eventId) {
  try {
    if (window.sessionStorage.getItem(KEY) !== String(eventId)) return false
    window.sessionStorage.removeItem(KEY)
    return true
  } catch {
    return false
  }
}

export function signInPath(redirect, mode = 'signin') {
  const params = new URLSearchParams()
  if (mode === 'signup') params.set('mode', 'signup')
  if (redirect) params.set('redirect', redirect)
  const query = params.toString()
  return query ? `/auth?${query}` : '/auth'
}
