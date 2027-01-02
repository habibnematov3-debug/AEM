import { useI18n } from '../i18n/LanguageContext'

/** In place of a page when the site does not answer. It is tried again by itself as well. */
function NoConnection({ onRetry }) {
  const { t } = useI18n()

  return (
    <section className="no-connection" role="alert">
      <svg viewBox="0 0 120 72" aria-hidden="true">
        <path className="no-connection__cloud" d="M32 60a18 18 0 0 1 2-36 27 27 0 0 1 50-6 21 21 0 0 1 4 42z" />
        <path className="no-connection__line" d="M46 29l28 24M74 29L46 53" />
      </svg>
      <h1>{t('common.noConnection')}</h1>
      <p>{t('common.noConnectionHelp')}</p>
      <button type="button" className="button button--primary" onClick={onRetry}>
        {t('common.retry')}
      </button>
    </section>
  )
}

export default NoConnection
