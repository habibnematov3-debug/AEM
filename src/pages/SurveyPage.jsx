import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { fetchSurvey, submitSurvey } from '../api/surveyApi'
import PageSEO from '../components/PageSEO'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import GroupProgress from '../surveys/GroupProgress'
import SurveyPlayer from '../surveys/SurveyPlayer'
import SurveySummary from '../surveys/SurveySummary'
import { getErrorText } from '../utils/cabinet'
import { getClosingText, getFinalAnswers } from '../utils/surveys'
import { parseDateKey } from '../utils/timetable'
import '../styles/events-wall.css'
import '../styles/timetable.css'

function readDraft(key) {
  try {
    return JSON.parse(window.localStorage.getItem(key)) ?? {}
  } catch {
    return {}
  }
}

function writeDraft(key, answers) {
  try {
    if (answers) window.localStorage.setItem(key, JSON.stringify(answers))
    else window.localStorage.removeItem(key)
  } catch {
    // Without storage the answers live as long as the page.
  }
}

/**
 * One survey: its questions, then a thank-you, and the results after it ends.
 * `version` changes once a newly chosen group is saved.
 */
function SurveyPage({ userId, version, waiting, onAnswered, onChooseGroup }) {
  const { surveyId } = useParams()
  return (
    // Another survey starts from its own first question.
    <Survey
      key={surveyId}
      surveyId={surveyId}
      userId={userId}
      version={version}
      waiting={waiting}
      onAnswered={onAnswered}
      onChooseGroup={onChooseGroup}
    />
  )
}

function Survey({ surveyId, userId, version, waiting, onAnswered, onChooseGroup }) {
  const { t } = useI18n()
  const draftKey = `aem-survey-answers-${userId}-${surveyId}`
  const [survey, setSurvey] = useState(null)
  const [error, setError] = useState(null)
  const [answers, setAnswers] = useState(() => readDraft(draftKey))
  const [isSending, setIsSending] = useState(false)
  const [problem, setProblem] = useState('')
  const [isJustSent, setIsJustSent] = useState(false)
  // Corrected questions start again from the first one; the answers stay.
  const [round, setRound] = useState(0)

  const load = useCallback(
    () =>
      fetchSurvey(surveyId).then((data) => {
        setSurvey(data)
        setError(null)
      }, setError),
    [surveyId],
  )
  useEffect(() => {
    load()
  }, [load, version])

  function changeAnswers(next) {
    setAnswers(next)
    setProblem('')
    writeDraft(draftKey, next)
  }

  async function send() {
    setIsSending(true)
    setProblem('')
    try {
      setSurvey(await submitSurvey(surveyId, getFinalAnswers(survey.questions, answers)))
      setIsJustSent(true)
      writeDraft(draftKey, null)
      window.scrollTo(0, 0)
      onAnswered()
    } catch (refusal) {
      const code = refusal.payload?.code
      setProblem(getErrorText(t, refusal))
      if (code === 'questions_changed' || code === 'already_answered' || code === 'survey_closed') {
        if (code === 'questions_changed') {
          setAnswers({})
          setRound((count) => count + 1)
        }
        await load()
      }
    } finally {
      setIsSending(false)
    }
  }

  const refusalCode = error?.payload?.code
  if (error) {
    return (
      <div className="sv-page sv-page--narrow">
        <PageSEO title={t('surveys.title')} description={t('surveys.title')} path={`/surveys/${surveyId}`} noindex />
        <section className="wall-message" role="alert">
          <h1>{getErrorText(t, error)}</h1>
          {refusalCode === 'group_needed' ? (
            <button type="button" className="button button--primary" onClick={onChooseGroup}>
              {t('groupStep.choose')}
            </button>
          ) : refusalCode ? (
            <Link to="/surveys" className="button button--primary">
              {t('surveys.title')}
            </Link>
          ) : (
            <button type="button" className="button button--primary" onClick={load}>
              {t('common.retry')}
            </button>
          )}
        </section>
      </div>
    )
  }
  if (!survey) return <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />

  return (
    <div className="sv-page sv-page--narrow">
      <PageSEO title={survey.title} description={t('surveys.title')} path={`/surveys/${surveyId}`} noindex />
      {survey.isAnswered ? (
        <Answered survey={survey} isJustSent={isJustSent} next={waiting.find((item) => item.id !== survey.id)} />
      ) : (
        <>
          <header className="sv-head">
            <h1>{survey.title}</h1>
            <p>{survey.author}</p>
            {survey.description ? <p className="sv-head__why">{survey.description}</p> : null}
          </header>
          <SurveyPlayer
            key={round}
            questions={survey.questions}
            answers={answers}
            onChange={changeAnswers}
            onSubmit={send}
            isSending={isSending}
            problem={problem}
          />
          <p className="sv-privacy">
            {survey.isAnonymous
              ? t('surveys.player.anonymous')
              : t(survey.role === 'admin' ? 'surveys.player.namedUniversity' : 'surveys.player.named', { author: survey.author })}
          </p>
        </>
      )}
    </div>
  )
}

function Answered({ survey, isJustSent, next }) {
  const { languageCode, t } = useI18n()
  const { groupProgress, results } = survey
  const isEverybody = groupProgress && groupProgress.answered === groupProgress.asked && groupProgress.asked > 1
  const date = formatDisplayDate(parseDateKey(survey.closesOn), languageCode, { day: 'numeric', month: 'long' })

  if (survey.state === 'closed') {
    return (
      <>
        <header className="sv-head">
          <h1>{survey.title}</h1>
          <p>
            {survey.author}. {getClosingText(survey, t, languageCode)}.
          </p>
        </header>
        {survey.conclusion ? (
          <section className="sv-panel sv-panel--accent">
            <h2>{t('surveys.results.conclusion')}</h2>
            <p className="sv-words">{survey.conclusion}</p>
          </section>
        ) : null}
        {results ? (
          <section className="sv-panel">
            <h2>{t('surveys.results.count', { count: results.count })}</h2>
            <SurveySummary questions={survey.questions} summary={results.summary} />
          </section>
        ) : (
          <p className="tt-empty">{t('surveys.results.hidden')}</p>
        )}
      </>
    )
  }

  return (
    <section className="sv-done">
      <svg viewBox="0 0 48 48" aria-hidden="true" className={isJustSent ? 'sv-done__mark is-new' : 'sv-done__mark'}>
        <circle cx="24" cy="24" r="24" />
        <path d="M14 25l7 7 14-15" />
      </svg>
      <h1>{t('surveys.done.title')}</h1>
      <p>{t('surveys.done.text')}</p>
      {isEverybody ? <strong className="sv-done__all">{t('surveys.done.everybody', { group: groupProgress.group })}</strong> : null}
      <GroupProgress {...groupProgress} label={groupProgress.group} />
      {survey.hasResults === false ? null : <p className="sv-quiet">{t('surveys.done.results', { date })}</p>}
      <div className="sv-done__actions">
        {next ? (
          <Link to={`/surveys/${next.id}`} className="button button--primary">
            {t('surveys.done.next')}
          </Link>
        ) : null}
        <Link to="/students" className={next ? 'button button--outline' : 'button button--primary'}>
          {t('surveys.done.home')}
        </Link>
      </div>
    </section>
  )
}

export default SurveyPage
