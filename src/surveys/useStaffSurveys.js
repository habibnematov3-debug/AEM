import { useCallback, useEffect, useState } from 'react'

import { fetchStaffSurvey, fetchStaffSurveys } from '../api/surveyApi'

/** Loads again when `load` changes or `reload` is called; the old data stays until then. */
function useLoaded(load) {
  const [state, setState] = useState({ load, data: null, error: null })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let isCurrent = true
    load()
      .then((data) => isCurrent && setState({ load, data, error: null }))
      .catch((error) => isCurrent && setState((current) => ({ load, data: current.load === load ? current.data : null, error })))
    return () => {
      isCurrent = false
    }
  }, [attempt, load])

  const reload = useCallback(() => setAttempt((count) => count + 1), [])
  const setData = useCallback((data) => setState({ load, data, error: null }), [load])
  const isCurrent = state.load === load
  return { data: isCurrent ? state.data : null, error: isCurrent ? state.error : null, reload, setData }
}

export function useStaffSurveys(role) {
  return useLoaded(useCallback(() => fetchStaffSurveys(role), [role]))
}

export function useStaffSurvey(id) {
  return useLoaded(useCallback(() => fetchStaffSurvey(id), [id]))
}
