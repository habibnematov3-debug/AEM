import { useState } from 'react'

import { fetchSurveyPeople, remindSurvey } from '../api/surveyApi'
import { useI18n } from '../i18n/LanguageContext'
import { getErrorText } from '../utils/cabinet'
import { getSurveyUrl } from '../utils/surveys'
import GroupProgress from './GroupProgress'

/** Every group with its progress, the names behind it and a reminder for those who are left. */
function SurveyPeople({ survey, groups, canRemind, onChanged, say }) {
  // The groups with the most people left come first.
  const sorted = [...groups].sort((a, b) => b.asked - b.answered - (a.asked - a.answered) || a.group.localeCompare(b.group))
  return (
    <ul className="sv-groups-list">
      {sorted.map((group) => (
        <Group key={group.group} survey={survey} group={group} canRemind={canRemind && survey.state === 'open'} onChanged={onChanged} say={say} />
      ))}
    </ul>
  )
}

function Group({ survey, group, canRemind, onChanged, say }) {
  const { t } = useI18n()
  const [people, setPeople] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const left = group.asked - group.answered

  function load(event) {
    if (!event.currentTarget.open) return
    setHasFailed(false)
    fetchSurveyPeople(survey.id, group.group)
      .then(setPeople)
      .catch(() => setHasFailed(true))
  }

  async function remind() {
    setIsBusy(true)
    try {
      say(t('surveys.staff.remindDone', { count: await remindSurvey(survey.id, group.group) }))
      onChanged()
    } catch (error) {
      say(getErrorText(t, error), true)
    } finally {
      setIsBusy(false)
    }
  }

  /** A message ready for the group's chat. */
  async function copyWaiting() {
    const names = waiting.map((person, index) => `${index + 1}. ${person.name}`)
    const text = [`${survey.title}. ${t('surveys.staff.waiting')} (${group.group}):`, ...names, '', getSurveyUrl(survey)].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      say(t('surveys.staff.namesCopied'))
    } catch {
      window.prompt(t('surveys.staff.copyNames'), text)
    }
  }

  const waiting = people?.filter((person) => !person.hasAnswered) ?? []
  const done = people?.filter((person) => person.hasAnswered) ?? []

  return (
    <li>
      <details onToggle={load}>
        <summary>
          <GroupProgress answered={group.answered} asked={group.asked} label={group.group} />
        </summary>
        {hasFailed ? <p className="sv-problem">{t('cabinet.errors.failed')}</p> : null}
        {waiting.length ? (
          <Names title={t('surveys.staff.waiting')} people={waiting}>
            {survey.state === 'open' ? (
              <button type="button" className="sv-link" onClick={copyWaiting}>
                {t('surveys.staff.copyNames')}
              </button>
            ) : null}
          </Names>
        ) : null}
        {done.length ? <Names title={t('surveys.staff.answered')} people={done} isQuiet /> : null}
      </details>
      {canRemind && left ? (
        group.isReminded ? (
          <span className="sv-reminded">{t('surveys.staff.reminded')}</span>
        ) : (
          <button type="button" className="button button--primary button--small" disabled={isBusy} onClick={remind}>
            {t('surveys.staff.remind')}
          </button>
        )
      ) : null}
    </li>
  )
}

function Names({ title, people, isQuiet = false, children }) {
  return (
    <div className={isQuiet ? 'sv-names sv-names--quiet' : 'sv-names'}>
      <h4>{title}</h4>
      <p>{people.map((person) => person.name).join(', ')}</p>
      {children}
    </div>
  )
}

export default SurveyPeople
