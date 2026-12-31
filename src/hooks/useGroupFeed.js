import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { fetchGroupFeed, markPostsRead } from '../api/cabinetApi'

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

  // Messages seen just now keep their "new" mark until the page is opened again.
  const [seen, setSeen] = useState(() => new Set())
  const sent = useRef(new Set())
  const markSeen = useCallback((id) => {
    if (sent.current.has(id)) return
    sent.current.add(id)
    setSeen((current) => new Set(current).add(id))
    markPostsRead([id]).catch(() => sent.current.delete(id))
  }, [])
  // One function per message, the same on every render.
  const { posts: loaded } = state
  const seers = useMemo(() => new Map(loaded.filter((post) => !post.isRead).map((post) => [post.id, () => markSeen(post.id)])), [loaded, markSeen])
  const newCount = [...seers.keys()].filter((id) => !seen.has(id)).length

  const isLoaded = Boolean(groupName) && state.groupName === groupName
  return { posts: isLoaded ? state.posts : NONE, hasFailed: isLoaded && state.hasFailed, isLoaded, retry, setAnswer, newCount: isLoaded ? newCount : 0, getOnSeen: (post) => seers.get(post.id) }
}
