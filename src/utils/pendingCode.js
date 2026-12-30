// The sign-up or password reset that waits for a code from an email. Phones
// often reload the page while someone reads the email, so it is kept in this
// tab. The code itself and the password are never stored.
const KEY = 'aem-pending-code'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

export function readPendingCode() {
  try {
    const pending = JSON.parse(window.sessionStorage.getItem(KEY))
    return pending?.verificationId && Date.now() - pending.sentAt < MAX_AGE_MS ? pending : null
  } catch {
    return null
  }
}

export function rememberPendingCode(pending) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(pending))
  } catch {
    // Storage can be blocked; the code then has to be entered without a reload.
  }
}

export function forgetPendingCode() {
  try {
    window.sessionStorage.removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}
