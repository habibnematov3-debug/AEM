import { createContext, useContext } from 'react'

/** What every admin page shares: the events, the numbers and the actions. */
export const AdminContext = createContext(null)

export function useAdmin() {
  return useContext(AdminContext)
}
