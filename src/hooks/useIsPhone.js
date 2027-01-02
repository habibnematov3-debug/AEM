import { useSyncExternalStore } from 'react'

// The same width at which the styles move the menu to the bottom.
const phone = window.matchMedia('(max-width: 900px)')

function subscribe(onChange) {
  phone.addEventListener('change', onChange)
  return () => phone.removeEventListener('change', onChange)
}

export const useIsPhone = () => useSyncExternalStore(subscribe, () => phone.matches)
