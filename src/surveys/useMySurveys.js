import { useCallback, useEffect, useState } from 'react'

import { fetchMySurveys } from '../api/surveyApi'

const NONE = []

/**
 * The signed-in student's surveys. `version` changes when their group does.
 * A failure is quiet everywhere but on the page of surveys itself.
 */
export function useMySurveys(userId, version) {
  const [state, setState] = useState({ userId: '', surveys: null, hasFailed: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!userId) return undefined
    let isCurrent = true
    fetchMySurveys()
      .then((surveys) => isCurrent && setState({ userId, surveys, hasFailed: false }))
      .catch(() => isCurrent && setState((current) => ({ ...current, userId, hasFailed: true })))
    return () => {
      isCurrent = false
    }
  }, [attempt, userId, version])

  const reload = useCallback(() => setAttempt((count) => count + 1), [])
  const isMine = Boolean(userId) && state.userId === userId
  const surveys = isMine ? state.surveys : null

  return {
    surveys,
    waiting: surveys?.filter((survey) => survey.state === 'open' && !survey.isAnswered) ?? NONE,
    hasFailed: isMine && state.hasFailed,
    reload,
  }
}
