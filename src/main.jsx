import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'

import App from './App'
import AppErrorBoundary from './components/AppErrorBoundary'
import '@fontsource-variable/sofia-sans'
import '@fontsource-variable/sofia-sans-extra-condensed'
import './styles/global.css'

// After a new release an open tab can ask for files that no longer exist.
// One reload brings the current version; the pause prevents a reload loop.
const CHUNK_RELOAD_KEY = 'aem-chunk-reload'
window.addEventListener('vite:preloadError', (event) => {
  const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY)) || 0
  if (Date.now() - lastReload < 30_000) {
    return
  }
  event.preventDefault()
  window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
  window.location.reload()
})

window.aemBooted?.()
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <HelmetProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </HelmetProvider>
    </AppErrorBoundary>
  </StrictMode>,
)
