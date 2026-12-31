import { useI18n } from '../i18n/LanguageContext'

/** Stands in for the lists until the timetable is here. */
function GroupStepLoad({ hasFailed, retry }) {
  const { t } = useI18n()
  if (!hasFailed) {
    return (
      <div className="tt-loading" role="status">
        {t('common.loadingPage')}
      </div>
    )
  }
  return (
    <div className="group-step__failed" role="alert">
      <p>{t('groupStep.failed')}</p>
      <button type="button" className="button button--outline button--small" onClick={retry}>
        {t('common.retry')}
      </button>
    </div>
  )
}

export default GroupStepLoad
