import { useCallback, useEffect, useState } from 'react'

import { fetchGroupFeed } from '../api/cabinetApi'

const NONE = []

/**
 * What professors and the curator sent to this student's group. `groupName` ''
 * asks for nothing. `version` changes when the account has a new group or half,
 * and the feed is asked for again.
 */
export function useGroupFeed(groupName, version) {
  const [state, setState] = useState({ groupName: '', posts: NONE, hasFailed: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!groupName) return undefined
    let isCurrent = true
    fetchGroupFeed()
      // Right after a switch the server may still answer for the old group.
      .then(({ group, posts }) => isCurrent && group === groupName && setState({ groupName, posts, hasFailed: false }))
      .catch(() => isCurrent && setState({ groupName, posts: NONE, hasFailed: true }))
    return () => {
      isCurrent = false
    }
  }, [attempt, groupName, version])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  /** Homework handed in just now. */
  const setAnswer = useCallback((taskId, answer) => {
    setState((current) => ({ ...current, posts: current.posts.map((post) => (post.id === taskId ? { ...post, answer } : post)) }))
  }, [])
  const isLoaded = Boolean(groupName) && state.groupName === groupName
  return { posts: isLoaded ? state.posts : NONE, hasFailed: isLoaded && state.hasFailed, isLoaded, retry, setAnswer }
}
