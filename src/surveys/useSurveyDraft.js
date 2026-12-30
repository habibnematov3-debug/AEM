import { useCallback, useState } from 'react'

function read(key, version) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key))
    return saved?.version === version ? saved.draft : null
  } catch {
    return null
  }
}

/**
 * A form that survives leaving the page: every change is kept in this browser
 * until it is saved. `version` says which saved survey the changes belong to.
 */
export function useSurveyDraft(key, version, initial) {
  const [state, setState] = useState(() => {
    const kept = read(key, version)
    return { draft: kept ?? initial, isRestored: Boolean(kept) }
  })

  const forget = useCallback(() => {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Nothing was kept.
    }
  }, [key])

  function change(values) {
    const draft = { ...state.draft, ...values }
    try {
      window.localStorage.setItem(key, JSON.stringify({ version, draft }))
    } catch {
      // The form still works, it only will not survive a reload.
    }
    setState((current) => ({ ...current, draft }))
  }

  function startOver() {
    forget()
    setState({ draft: initial, isRestored: false })
  }

  return { ...state, change, forget, startOver }
}
