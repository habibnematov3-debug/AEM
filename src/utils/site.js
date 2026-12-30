// The admin panel can live on its own address (admin.eventajou.uz). Until
// VITE_ADMIN_URL is set, it stays at /admin on the main site.
const ADMIN_URL = (import.meta.env.VITE_ADMIN_URL ?? '').replace(/\/$/, '')
const MAIN_URL = 'https://www.eventajou.uz'

export const isAdminSite = typeof window !== 'undefined' && window.location.hostname.startsWith('admin.')

/** Address of the admin panel on another domain, or '' when it is on this one. */
export const externalAdminUrl = isAdminSite ? '' : ADMIN_URL

/** Address of the public site when this is the admin domain. */
export const publicSiteUrl = isAdminSite ? MAIN_URL : ''
