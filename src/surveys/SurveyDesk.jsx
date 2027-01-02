import { useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { getAudienceNames } from '../utils/cabinet'
import { getClosingText, getSizeText, getTelegramUrl } from '../utils/surveys'
import GroupProgress from './GroupProgress'
import SurveyDetail from './SurveyDetail'
import SurveyEditor from './SurveyEditor'
import SurveyPeople from './SurveyPeople'
import { useStaffSurveys } from './useStaffSurveys'
import '../cabinet/cabinet.css'
import '../styles/events-wall.css'
import '../styles/timetable.css'
import './surveys.css'

/**
 * Everything one person does with surveys as `role`: admin, curator or teacher.
 * The same in both cabinets and in the admin panel. `openId` is '', 'new' or a
 * survey's id; the address keeps it, so a survey can be reopened or shared.
 */
function SurveyDesk({ role, audience, memberCounts, openId, onOpen, say }) {
  const { t } = useI18n()
  const list = useStaffSurveys(role)
  const [template, setTemplate] = useState(null)
  const counts = memberCounts ?? list.data?.memberCounts ?? {}

  function open(id, options) {
    setTemplate(null)
    onOpen(id, options)
    window.scrollTo(0, 0)
  }

  const shared = { role, audience, memberCounts: counts, say }

  if (openId === 'new') {
    return (
      <SurveyEditor
        {...shared}
        key={template?.id ?? 'new'}
        template={template}
        onSaved={(survey) => {
          list.reload()
          // The empty form is not a page to come back to.
          open(survey.state === 'draft' ? '' : survey.id, { isStep: false })
        }}
        onClose={() => open('')}
      />
    )
  }
  if (openId) {
    return (
      <SurveyDetail
        {...shared}
        key={openId}
        id={openId}
        onChanged={list.reload}
        onCopy={(survey) => {
          open('new')
          setTemplate(survey)
        }}
        onClose={() => open('')}
      />
    )
  }

  if (!list.data) {
    return list.error ? (
      <div className="tt-empty" role="alert">
        <p>{t('surveys.mine.failed')}</p>
        <button type="button" className="button button--outline button--small" onClick={list.reload}>
          {t('common.retry')}
        </button>
      </div>
    ) : (
      <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />
    )
  }

  const { own, other } = list.data
  const isCurator = role === 'curator'
  return (
    <div className="sv-desk">
      {isCurator && other.length ? (
        <section className="sv-list">
          <h2>{t('surveys.staff.university')}</h2>
          {other.map((survey) => (
            <ReceivedSurvey key={survey.id} survey={survey} onChanged={list.reload} say={say} />
          ))}
        </section>
      ) : null}

      <section className="sv-list">
        {other.length ? <h2>{t(isCurator ? 'surveys.staff.own' : 'surveys.staff.byUniversity')}</h2> : null}
        {own.length ? own.map((survey) => <SurveyRow key={survey.id} survey={survey} onOpen={() => open(survey.id)} />) : <p className="tt-empty">{t('surveys.staff.empty')}</p>}
      </section>

      {!isCurator && other.length ? (
        <section className="sv-list">
          <h2>{t('surveys.staff.others')}</h2>
          {other.map((survey) => (
            <SurveyRow key={survey.id} survey={survey} isOthers onOpen={() => open(survey.id)} />
          ))}
        </section>
      ) : null}
    </div>
  )
}

function SurveyRow({ survey, isOthers = false, onOpen }) {
  const { languageCode, t } = useI18n()
  const { state } = survey
  const people = survey.isForAll ? t('surveys.staff.everybody') : getAudienceNames(survey.audience)
  const time = state === 'draft' ? getSizeText(survey, t) : getClosingText(survey, t, languageCode)
  return (
    <article className="sv-card sv-card--link">
      <div className="sv-card__main">
        <h3>
          <button type="button" onClick={onOpen}>
            {survey.title || t('surveys.staff.untitled')}
          </button>
        </h3>
        <p className="sv-quiet">{[isOthers ? survey.author : '', people, time].filter(Boolean).join('. ')}</p>
        {state === 'open' ? <GroupProgress answered={survey.answered} asked={survey.asked} /> : null}
        {state === 'closed' ? <p className="sv-progress__text">{t('surveys.results.count', { count: survey.answerCount })}</p> : null}
      </div>
      <span className={`sv-tag sv-tag--${state}`}>{t(`surveys.states.${state}`)}</span>
    </article>
  )
}

/** A survey of the university, as the curator of a group sees it: who is left, and two ways to ask them. */
function ReceivedSurvey({ survey, onChanged, say }) {
  const { languageCode, t } = useI18n()
  return (
    <article className="sv-card sv-card--received">
      <div className="sv-card__main">
        <h3>{survey.title}</h3>
        <p className="sv-quiet">
          {survey.author}. {getSizeText(survey, t)}. {getClosingText(survey, t, languageCode)}.
        </p>
      </div>
      <a className="button button--outline button--small" href={getTelegramUrl(survey, t, languageCode)} target="_blank" rel="noreferrer">
        {t('surveys.staff.telegram')}
      </a>
      <SurveyPeople survey={survey} groups={survey.groups} canRemind onChanged={onChanged} say={say} />
    </article>
  )
}

export default SurveyDesk
