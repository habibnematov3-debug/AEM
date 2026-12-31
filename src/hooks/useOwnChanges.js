import { useEffect, useState } from 'react'

import { fetchCabinet } from '../api/cabinetApi'

/** The professor's own moved and cancelled lessons; null until they are known. */
export function useOwnChanges(isNeeded) {
  const [changes, setChanges] = useState(null)
  useEffect(() => {
    if (!isNeeded) return undefined
    let isCurrent = true
    fetchCabinet()
      .then(({ posts }) => isCurrent && setChanges(posts.filter((post) => post.kind === 'change')))
      .catch(() => {})
    return () => {
      isCurrent = false
    }
  }, [isNeeded])
  return changes
}
