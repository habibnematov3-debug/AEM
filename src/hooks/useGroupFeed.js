import { useCallback, useEffect, useState } from 'react'

import { fetchGroupFeed } from '../api/cabinetApi'

const NONE = []

/** What professors and the curator sent to this student's group. `groupName` '' asks for nothing. */
export function useGroupFeed(groupName) {
  const [state, setState] = useState({ groupName: '', posts: NONE, hasFailed: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!groupName) return undefined
    let isCurrent = true
    fetchGroupFeed()
      .then((posts) => isCurrent && setState({ groupName, posts, hasFailed: false }))
      .catch(() => isCurrent && setState({ groupName, posts: NONE, hasFailed: true }))
    return () => {
      isCurrent = false
    }
  }, [attempt, groupName])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  const isLoaded = Boolean(groupName) && state.groupName === groupName
  return { posts: isLoaded ? state.posts : NONE, hasFailed: isLoaded && state.hasFailed, isLoaded, retry }
}
