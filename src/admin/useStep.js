import { useCallback } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

/**
 * What opens over a page is a step of its own, so the Back button closes it.
 * Closing it by hand takes the same step back instead of adding one more.
 * `change` gets the search params of the address, as in `setSearchParams`.
 */
export function useStep() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const [, setSearchParams] = useSearchParams()
  const isInside = Boolean(state?.isStep)

  const open = useCallback(
    (change, { replace = false } = {}) => setSearchParams(change, { replace, state: { isStep: !replace || isInside } }),
    [isInside, setSearchParams],
  )
  const close = useCallback(
    (change) => (isInside ? navigate(-1) : setSearchParams(change, { replace: true })),
    [isInside, navigate, setSearchParams],
  )
  return { open, close }
}
