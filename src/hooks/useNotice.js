import { useCallback, useEffect, useState } from 'react'

/** A short message about what has just happened, shown by <Notice> for five seconds. */
export function useNotice() {
  const [notice, setNotice] = useState(null)
  const say = useCallback((text, isError = false) => setNotice({ text, isError, id: Date.now() }), [])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  return { notice, say }
}
