// The Back button of a phone closes what is open on top of the page instead of
// leaving the page: an open sheet adds one step to the history, and the step
// goes away with the sheet.
const sheets = []
let isOwnBack = false

const isMarked = () => Boolean(window.history.state?.sheet)
const addStep = () => window.history.pushState({ ...window.history.state, sheet: true }, '')

window.addEventListener('popstate', () => {
  const wasOwnBack = isOwnBack
  isOwnBack = false
  if (!sheets.length || isMarked()) return
  // A sheet that opened while the step of the one before it was going away stays.
  if (!wasOwnBack) sheets.at(-1)()
  // There was a sheet under this one, or it stayed open because of unsaved text.
  window.setTimeout(() => {
    if (sheets.length && !isMarked()) addStep()
  }, 50)
})

/** Returns what to call when the sheet is gone. */
export function closeOnBack(onBack) {
  sheets.push(onBack)
  if (!isMarked()) addStep()
  return () => {
    sheets.splice(sheets.indexOf(onBack), 1)
    // A link inside the sheet may be opening another page at this moment.
    window.setTimeout(() => {
      if (sheets.length || !isMarked()) return
      isOwnBack = true
      window.history.back()
    }, 0)
  }
}
