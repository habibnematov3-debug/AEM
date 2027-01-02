import { Link } from 'react-router-dom'

import PageSEO from '../components/PageSEO'
import { useI18n } from '../i18n/LanguageContext'
import GroupProgress from '../surveys/GroupProgress'
import { getClosingText, getSizeText } from '../utils/surveys'
import '../styles/events-wall.css'
import '../styles/timetable.css'

/** Surveys that wait for this student, then those they have answered. */
function SurveysPage({ surveys, hasFailed, onRetry }) {
  const { languageCode, t } = useI18n()
  const waiting = surveys?.filter((survey) => survey.state === 'open' && !survey.isAnswered) ?? []
  const done = surveys?.filter((survey) => survey.isAnswered).reverse() ?? []

  return (
    <div className="tt-page sv-page">
      <PageSEO title={t('surveys.title')} description={t('surveys.title')} path="/surveys" noindex />
      <h1 className="in-top-line">{t('surveys.title')}</h1>
      {!surveys ? (
        hasFailed ? (
          <div className="tt-empty" role="alert">
            <p>{t('surveys.mine.failed')}</p>
            <button type="button" className="button button--outline button--small" onClick={onRetry}>
              {t('common.retry')}
            </button>
          </div>
        ) : (
          <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />
        )
      ) : !surveys.length ? (
        <p className="tt-empty">{t('surveys.mine.none')}</p>
      ) : (
        <>
          {waiting.length ? (
            <section className="sv-list">
              <h2>{t('surveys.mine.waiting')}</h2>
              {waiting.map((survey) => (
                <article key={survey.id} className="sv-card">
                  <div className="sv-card__main">
                    <h3>
                      <Link to={`/surveys/${survey.id}`}>{survey.title}</Link>
                    </h3>
                    <p className="sv-quiet">
                      {survey.author}. {getSizeText(survey, t)}. {getClosingText(survey, t, languageCode)}.
                    </p>
                    <GroupProgress {...survey.groupProgress} label={survey.groupProgress.group} />
                  </div>
                  <Link to={`/surveys/${survey.id}`} className="button button--primary">
                    {t('surveys.band.answer')}
                  </Link>
                </article>
              ))}
            </section>
          ) : null}
          {done.length ? (
            <section className="sv-list">
              <h2>{t('surveys.mine.done')}</h2>
              {done.map((survey) => (
                <article key={survey.id} className="sv-card">
                  <div className="sv-card__main">
                    <h3>
                      <Link to={`/surveys/${survey.id}`}>{survey.title}</Link>
                    </h3>
                    <p className="sv-quiet">
                      {survey.author}. {getClosingText(survey, t, languageCode)}.
                    </p>
                    {survey.conclusion ? <p className="sv-conclusion">{survey.conclusion}</p> : null}
                  </div>
                  {survey.state === 'closed' && survey.hasResults ? (
                    <Link to={`/surveys/${survey.id}`} className="button button--outline">
                      {t('surveys.mine.results')}
                    </Link>
                  ) : null}
                </article>
              ))}
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}

export default SurveysPage
