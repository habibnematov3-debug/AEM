import { Component } from 'react'

import { getStoredLanguageCode, translateForLanguage } from '../i18n/translations'
import '../styles/event-details.css'

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected application error.',
    }
  }

  componentDidCatch(error) {
    // Keep console diagnostics for local debugging.
    console.error('AppErrorBoundary caught runtime error:', error)
  }

  render() {
    if (this.state.hasError) {
      // This sits above the language provider, so the text is looked up directly.
      const t = (key) => translateForLanguage(getStoredLanguageCode(), key)
      return (
        <main className="page-shell">
          <section className="event-page event-page--message" role="alert">
            <h1>{t('crash.title')}</h1>
            <p>{t('crash.text')}</p>
            <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
              {t('crash.reload')}
            </button>
            <details>
              <summary>{t('crash.details')}</summary>
              <p>{this.state.message}</p>
            </details>
          </section>
        </main>
      )
    }

    return this.props.children
  }
}

export default AppErrorBoundary
