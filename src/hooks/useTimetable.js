import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import { findMyLessonsDuring, getMyGroup, loadTimetables, subscribeToMyGroup } from '../utils/timetable'

const NONE = []

/** The published timetables. `isNeeded` false keeps the page from asking. */
export function useTimetables(isNeeded = true) {
  const [state, setState] = useState({ timetables: null, hasFailed: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isNeeded) return undefined
    let isCurrent = true
    loadTimetables()
      .then((timetables) => isCurrent && setState({ timetables, hasFailed: false }))
      .catch(() => isCurrent && setState({ timetables: null, hasFailed: true }))
    return () => {
      isCurrent = false
    }
  }, [attempt, isNeeded])

  const retry = useCallback(() => {
    setState({ timetables: null, hasFailed: false })
    setAttempt((count) => count + 1)
  }, [])

  return { ...state, retry }
}

export function useMyGroup() {
  return useSyncExternalStore(subscribeToMyGroup, getMyGroup)
}

/** The lessons of the student's own group that an event falls on. */
export function useMyLessonsDuring(event) {
  const myGroup = useMyGroup()
  const { timetables } = useTimetables(Boolean(myGroup))
  return useMemo(
    () => (event && myGroup && timetables ? findMyLessonsDuring(event, timetables, myGroup) : NONE),
    [event, myGroup, timetables],
  )
}
