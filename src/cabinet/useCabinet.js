import { useCallback, useEffect, useState } from 'react'

import { deletePost, fetchCabinet, savePost } from '../api/cabinetApi'

/** The person's own posts, the size of their groups and the rooms taken by changed lessons. */
export function useCabinet() {
  const [data, setData] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let isCurrent = true
    fetchCabinet()
      .then((next) => {
        if (!isCurrent) return
        setData(next)
        setHasFailed(false)
      })
      .catch(() => isCurrent && setHasFailed(true))
    return () => {
      isCurrent = false
    }
  }, [attempt])

  const reload = useCallback(() => setAttempt((count) => count + 1), [])

  const save = useCallback(
    async (post, id) => {
      const saved = await savePost(post, id)
      setData((current) => ({ ...current, posts: [saved, ...current.posts.filter((item) => item.id !== saved.id)] }))
      // A new change replaces the old one of that lesson and takes a room.
      if (saved.kind === 'change') reload()
    },
    [reload],
  )

  const remove = useCallback(
    async (post) => {
      await deletePost(post.id)
      setData((current) => ({ ...current, posts: current.posts.filter((item) => item.id !== post.id) }))
      if (post.kind === 'change') reload()
    },
    [reload],
  )

  const change = useCallback((id, values) => {
    setData((current) => ({ ...current, posts: current.posts.map((post) => (post.id === id ? { ...post, ...values } : post)) }))
  }, [])
  /** Numbers of a homework or a message that changed while it was open. */
  const setCounts = useCallback((id, counts) => change(id, { counts }), [change])
  const setReads = useCallback((id, reads) => change(id, { reads }), [change])

  return { data, hasFailed, reload, save, remove, setCounts, setReads }
}
