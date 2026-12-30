// The admin panel lives only on its own address, admin.eventajou.uz. The same
// build serves both sites and looks at the address to decide which one it is.
// In development they are admin.localhost and localhost.
const { hostname = '', port = '' } = typeof window === 'undefined' ? {} : window.location
const isLocal = hostname === '127.0.0.1' || /(^|\.)localhost$/.test(hostname)
const localPort = port ? `:${port}` : ''

export const isAdminSite = hostname.startsWith('admin.')
export const adminSiteUrl = isLocal ? `http://admin.localhost${localPort}` : 'https://admin.eventajou.uz'
export const publicSiteUrl = isLocal ? `http://localhost${localPort}` : 'https://www.eventajou.uz'
