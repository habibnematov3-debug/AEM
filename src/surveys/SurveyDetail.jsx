import { useEffect, useState } from 'react'

import { closeSurvey, deleteSurvey, fetchSurveyResults, remindSurvey, reopenSurvey, saveConclusion } from '../api/surveyApi'
import CardMenu from '../cabinet/CardMenu'
import FormWindow from '../cabinet/FormWindow'
import SectionTabs from '../components/SectionTabs'
import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import { getAudienceNames, getErrorText } from '../utils/cabinet'
import { downloadCsv } from '../utils/csv'
import { describeAnswer, getClosingText, getDayAfter, getSizeText, getSurveyUrl, getTelegramUrl } from '../utils/surveys'
import GroupProgress from './GroupProgress'
import SurveyEditor, { QuestionList } from './SurveyEditor'
import SurveyPeople from './SurveyPeople'
import SurveyScreen from './SurveyScreen'
import SurveySummary from './SurveySummary'
import { useStaffSurvey } from './useStaffSurveys'

const REOPEN_DAYS = 3

/** One survey for the person who sent it: who has answered, what they said, and what to do next. */
function SurveyDetail({ id, role, audience, memberCounts, onChanged, onCopy, onClose, say }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const { data: survey, error, reload, setData } = useStaffSurvey(id)
  const [tab, setTab] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const [question, setQuestion] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const back = (
    <button type="button" className="sv-link sv-back" onClick={onClose}>
      {t('surveys.staff.back')}
    </button>
  )
  if (!survey) {
    return (
      <div className="sv-desk">
        {back}
        {error ? (
          <p className="tt-empty" role="alert">
            {getErrorText(t, error)}
          </p>
        ) : (
          <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />
        )}
      </div>
    )
  }

  const { state, isOwn } = survey
  function update(next) {
    setData(next)
    onChanged()
  }

  const removeWindow =
    question === 'remove' ? (
      <FormWindow
        size="md"
        isDanger
        title={t('surveys.staff.removeTitle', { title: survey.title })}
        subtitle={survey.answerCount ? t('surveys.staff.removeHelp', { count: survey.answerCount }) : ''}
        submitLabel={t('surveys.staff.remove')}
        onSubmit={async () => {
          await deleteSurvey(id)
          onChanged()
          say(t('surveys.staff.removed'))
          onClose()
        }}
        onClose={() => setQuestion('')}
      />
    ) : null

  if (isOwn && (isEditing || state === 'draft')) {
    return (
      <>
        <SurveyEditor
          role={role}
          survey={survey}
          audience={audience}
          memberCounts={memberCounts}
          say={say}
          onSaved={(next) => {
            update(next)
            setIsEditing(false)
            if (next.state === 'draft') onClose()
          }}
          onRemove={state === 'draft' ? () => setQuestion('remove') : undefined}
          onClose={() => (state === 'draft' ? onClose() : setIsEditing(false))}
        />
        {removeWindow}
      </>
    )
  }

  async function remindAll() {
    setIsBusy(true)
    try {
      say(t('surveys.staff.remindDone', { count: await remindSurvey(id) }))
      reload()
    } catch (refusal) {
      say(getErrorText(t, refusal), true)
    } finally {
      setIsBusy(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(getSurveyUrl(survey))
      say(t('surveys.staff.linkCopied'))
    } catch {
      window.prompt(t('surveys.staff.copyLink'), getSurveyUrl(survey))
    }
  }

  const tabs = isOwn ? ['results', 'people', 'questions'] : ['people', 'questions']
  const openTab = tab || (isOwn && (state === 'closed' || !survey.isAnonymous) && survey.answerCount ? 'results' : 'people')
  const people = survey.isForAll ? t('surveys.staff.everybody') : getAudienceNames(survey.audience)
  const left = survey.asked - survey.answered
  const isEverybodyReminded = survey.groups.every((group) => group.isReminded || group.asked === group.answered)
  const isOpen = isOwn && state === 'open'
  const showScreen = { label: t('surveys.staff.screen'), onClick: () => setQuestion('screen') }
  const copy = { label: t('surveys.staff.copyLink'), onClick: copyLink }
  const rest = [
    isOpen && { label: t('surveys.staff.edit'), onClick: () => setIsEditing(true) },
    isOpen && { label: t('surveys.staff.close'), onClick: () => setQuestion('close') },
    isOwn && survey.canReopen && { label: t('surveys.staff.reopen'), onClick: () => setQuestion('reopen') },
    isOwn && { label: t('surveys.staff.copy'), onClick: () => onCopy(survey) },
    (isOwn || role === 'admin') && { label: t('surveys.staff.remove'), onClick: () => setQuestion('remove'), isDanger: true },
  ].filter(Boolean)
  // On phones everything but the two main buttons waits behind three dots.
  const menu = isOpen ? [showScreen, copy, ...rest] : rest

  return (
    <div className="sv-desk">
      <header className="sv-detail__head">
        {back}
        <div className="sv-detail__title">
          <h2>{survey.title}</h2>
          <span className={`sv-tag sv-tag--${state}`}>{t(`surveys.states.${state}`)}</span>
          {isPhone && menu.length ? <CardMenu title={survey.title} items={menu} /> : null}
        </div>
        <p className="sv-quiet">
          {[isOwn ? '' : survey.author, people, getSizeText(survey, t), getClosingText(survey, t, languageCode), t(survey.isAnonymous ? 'surveys.editor.anonymous' : 'surveys.editor.named')]
            .filter(Boolean)
            .join('. ')}
        </p>
        {state === 'open' ? <GroupProgress answered={survey.answered} asked={survey.asked} /> : null}
      </header>

      {isOpen || (!isPhone && rest.length) ? (
        <div className="sv-actions">
          {isOpen ? (
            <>
              {left ? (
                <button type="button" className="button button--primary" disabled={isBusy || isEverybodyReminded} onClick={remindAll}>
                  {t(isEverybodyReminded ? 'surveys.staff.reminded' : 'surveys.staff.remind')}
                </button>
              ) : null}
              {isPhone ? null : <ActionButton {...showScreen} />}
              <a className="button button--outline" href={getTelegramUrl(survey, t, languageCode)} target="_blank" rel="noreferrer">
                {t('surveys.staff.telegram')}
              </a>
              {isPhone ? null : <ActionButton {...copy} />}
            </>
          ) : null}
          {isPhone ? null : (
            <span className="sv-actions__more">
              {rest.map(({ label, onClick, isDanger }) => (
                <button key={label} type="button" className={isDanger ? 'sv-link sv-link--quiet' : 'sv-link'} onClick={onClick}>
                  {label}
                </button>
              ))}
            </span>
          )}
        </div>
      ) : null}

      {isOwn && state === 'closed' && survey.answerCount ? <Conclusion key={survey.updatedAt} survey={survey} onSaved={update} say={say} /> : null}

      <SectionTabs label={t('cabinet.sections')} value={openTab} onChange={setTab} tabs={tabs.map((value) => ({ value, label: t(`surveys.staff.tabs.${value}`) }))} />
      {openTab === 'results' ? <Results key={`${survey.updatedAt}-${survey.answerCount}`} survey={survey} /> : null}
      {openTab === 'people' ? (
        <section className="sv-panel">
          <SurveyPeople survey={survey} groups={survey.groups} canRemind={isOwn && survey.groups.length > 1} onChanged={reload} say={say} />
        </section>
      ) : null}
      {openTab === 'questions' ? (
        <section className="sv-panel">
          <QuestionList questions={survey.questions} />
        </section>
      ) : null}

      {question === 'screen' ? <SurveyScreen survey={survey} reload={reload} onClose={() => setQuestion('')} /> : null}
      {question === 'close' ? (
        <FormWindow
          size="md"
          title={t('surveys.staff.closeTitle', { title: survey.title })}
          subtitle={t('surveys.staff.closeHelp')}
          submitLabel={t('surveys.staff.close')}
          onSubmit={async () => update(await closeSurvey(id))}
          onClose={() => setQuestion('')}
        />
      ) : null}
      {question === 'reopen' ? <ReopenWindow onSubmit={async (day) => update(await reopenSurvey(id, day))} onClose={() => setQuestion('')} /> : null}
      {removeWindow}
    </div>
  )
}

const ActionButton = ({ label, onClick }) => (
  <button type="button" className="button button--outline" onClick={onClick}>
    {label}
  </button>
)

function ReopenWindow({ onSubmit, onClose }) {
  const { t } = useI18n()
  const [day, setDay] = useState(() => getDayAfter(REOPEN_DAYS))
  return (
    <FormWindow size="md" title={t('surveys.staff.reopen')} submitLabel={t('surveys.staff.reopen')} onSubmit={() => onSubmit(day)} onClose={onClose}>
      <label className="cab-field">
        <span className="cab-field__label">{t('surveys.editor.until')}</span>
        <input type="date" min={getDayAfter(0)} max={getDayAfter(120)} value={day} onChange={(event) => setDay(event.target.value)} />
      </label>
    </FormWindow>
  )
}

/** What the author tells students once the survey is over. */
function Conclusion({ survey, onSaved, say }) {
  const { t } = useI18n()
  const [text, setText] = useState(survey.conclusion)
  const [showResults, setShowResults] = useState(survey.showResults)
  const [isBusy, setIsBusy] = useState(false)
  const isChanged = text !== survey.conclusion || showResults !== survey.showResults
  // Students hear about the first text only; later changes are just saved.
  const willTell = !survey.conclusion && (Boolean(text) || !isChanged)

  async function handleSubmit(event) {
    event.preventDefault()
    setIsBusy(true)
    try {
      onSaved(await saveConclusion(survey.id, text, showResults))
      say(t(willTell ? 'surveys.editor.sent' : 'cabinet.saved'))
    } catch (error) {
      say(getErrorText(t, error), true)
      setIsBusy(false)
    }
  }

  return (
    <form className="sv-panel sv-panel--accent" onSubmit={handleSubmit}>
      <label className="cab-field">
        <span className="cab-field__label">{t('surveys.staff.conclusionTitle')}</span>
        <textarea rows={2} maxLength={2000} value={text} placeholder={t('surveys.staff.conclusionHint')} onChange={(event) => setText(event.target.value)} />
        {survey.conclusion ? null : <span className="sv-quiet">{t('surveys.staff.conclusionHelp')}</span>}
      </label>
      <div className="sv-conclusion-foot">
        <label className="sv-check">
          <input type="checkbox" checked={showResults} onChange={(event) => setShowResults(event.target.checked)} />
          {t('surveys.staff.showResults')}
        </label>
        <button type="submit" className="button button--primary" disabled={isBusy || !isChanged}>
          {t(willTell ? 'surveys.staff.conclusionSend' : 'surveys.editor.save')}
        </button>
      </div>
    </form>
  )
}

function Results({ survey }) {
  const { t } = useI18n()
  const [group, setGroup] = useState('')
  const [loaded, setLoaded] = useState(null)
  const [groups, setGroups] = useState([])
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    let isCurrent = true
    fetchSurveyResults(survey.id, group)
      .then((data) => {
        if (!isCurrent) return
        setLoaded({ ...data, group })
        setHasFailed(false)
        if (data.groups) setGroups(data.groups)
      })
      .catch(() => isCurrent && setHasFailed(true))
    return () => {
      isCurrent = false
    }
  }, [group, survey.id])

  if (hasFailed) return <p className="tt-empty" role="alert">{t('cabinet.errors.failed')}</p>
  if (!loaded) return <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />
  if (loaded.locked) return <p className="tt-empty">{t(loaded.locked === 'open' ? 'surveys.staff.lockedOpen' : 'surveys.staff.lockedFew', { count: loaded.count })}</p>
  if (!loaded.count) return <p className="tt-empty">{t('surveys.staff.noAnswers')}</p>

  function download() {
    const { questions, isAnonymous } = survey
    const names = isAnonymous ? [] : [t('surveys.staff.name'), t('surveys.staff.email'), t('surveys.staff.group')]
    const rows = loaded.rows.map((row) => [
      ...(isAnonymous ? [] : [row.name, row.email, row.group]),
      ...questions.map((question) => describeAnswer(question, row.answers[question.id])),
    ])
    downloadCsv(`${survey.title}.csv`, [[...names, ...questions.map((question) => question.text)], ...rows])
  }

  return (
    <section className="sv-panel">
      <div className="sv-results__bar">
        <h3>{t('surveys.results.count', { count: loaded.count })}</h3>
        {groups.length ? (
          <select value={group} aria-label={t('surveys.staff.group')} onChange={(event) => setGroup(event.target.value)}>
            <option value="">{t('surveys.staff.allGroups')}</option>
            {groups.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        ) : null}
        <button type="button" className="sv-link" onClick={download}>
          {t('surveys.staff.download')}
        </button>
      </div>
      <SurveySummary questions={survey.questions} summary={loaded.summary} rows={loaded.rows} averages={loaded.averages} />
    </section>
  )
}

export default SurveyDetail
