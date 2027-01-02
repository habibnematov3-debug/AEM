import { useId, useMemo, useState } from 'react'

import { saveSurvey } from '../api/surveyApi'
import FormWindow from '../cabinet/FormWindow'
import Modal from '../components/Modal'
import { useI18n } from '../i18n/LanguageContext'
import { surveyTemplates } from '../i18n/surveyTemplates'
import { getAudienceName, getErrorText } from '../utils/cabinet'
import { KINDS, MAX_QUESTIONS, copyQuestion, dropBrokenConditions, findProblem, getDayAfter, newQuestion, parseQuestions, tidyQuestions } from '../utils/surveys'
import QuestionEditor from './QuestionEditor'
import SurveyPlayer from './SurveyPlayer'
import { useSurveyDraft } from './useSurveyDraft'

const PERIODS = [3, 7, 14]
const DEFAULT_DAYS = 7

function getInitial(survey, template, role, groups) {
  const source = survey ?? template
  // A copy or an old draft may name groups the author no longer has.
  const allowed = new Set(groups.map(getAudienceName))
  const audience = source?.audience?.filter((group) => allowed.has(getAudienceName(group)))
  return {
    title: source?.title ?? '',
    description: source?.description ?? '',
    questions: source?.questions ?? [],
    isAnonymous: source?.isAnonymous ?? false,
    isForAll: source?.isForAll ?? role === 'admin',
    // With one group there is nothing to choose.
    audience: audience ?? (groups.length === 1 ? groups : []),
    showResults: source?.showResults ?? true,
    closesOn: survey?.closesOn || getDayAfter(DEFAULT_DAYS),
  }
}

/**
 * Making a survey, or changing `survey`. A sent one keeps its people and its
 * privacy, and once somebody has answered also its questions.
 */
function SurveyEditor({ role, survey, template, audience, memberCounts, onSaved, onRemove, onClose, say }) {
  const { languageCode, t } = useI18n()
  const isSent = Boolean(survey) && survey.state !== 'draft'
  const areQuestionsLocked = isSent && survey.answerCount > 0
  const initial = useMemo(() => getInitial(survey, template, role, audience), [survey, template, role, audience])
  const { draft, isRestored, change, forget, startOver } = useSurveyDraft(
    `aem-survey-${role}-${survey?.id ?? (template ? `copy-${template.id}` : 'new')}`,
    survey?.updatedAt ?? '',
    initial,
  )
  const [openId, setOpenId] = useState(null)
  const [problem, setProblem] = useState(null)
  const [isBusy, setIsBusy] = useState(false)
  const [openWindow, setWindow] = useState('')
  const { questions } = draft
  const isEmpty = !draft.title && !questions.length

  const count = draft.isForAll
    ? Object.values(memberCounts).reduce((sum, item) => sum + item, 0)
    : [...new Set(draft.audience.map((item) => item.name))].reduce((sum, name) => sum + (memberCounts[name] ?? 0), 0)

  function update(values) {
    setProblem(null)
    change(values)
  }

  const setQuestions = (list) => update({ questions: dropBrokenConditions(list) })

  function add(added, at = questions.length) {
    setQuestions([...questions.slice(0, at), ...added, ...questions.slice(at)].slice(0, MAX_QUESTIONS))
    setOpenId(added.length === 1 ? added[0].id : null)
  }

  function move(index, step) {
    const list = [...questions]
    const [moved] = list.splice(index, 1)
    list.splice(index + step, 0, moved)
    setQuestions(list)
  }

  function applyTemplate(item) {
    update({
      title: item.title,
      isAnonymous: item.isAnonymous,
      questions: item.questions.map(([kind, text, options]) => newQuestion(kind, t, text, options)),
    })
    setOpenId(null)
  }

  /** Shows what is missing where it is missing. Says whether everything is there. */
  function check() {
    const found = findProblem(draft)
    setProblem(found)
    if (!found) return true
    if (found.questionId) setOpenId(found.questionId)
    // The question opens first.
    window.setTimeout(() => {
      document.getElementById(found.questionId ? `sv-${found.questionId}` : `sv-field-${found.code}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return false
  }

  async function save(willSend) {
    const data = { ...draft, questions: areQuestionsLocked ? undefined : tidyQuestions(questions) }
    const saved = await saveSurvey(role, data, { id: survey?.id, isSent: willSend })
    forget()
    onSaved(saved)
    say(t(isSent ? 'cabinet.saved' : willSend ? 'surveys.editor.sent' : 'surveys.editor.draftSaved'))
  }

  async function handleSave() {
    if (isSent && !check()) return
    setIsBusy(true)
    try {
      await save(false)
    } catch (error) {
      say(getErrorText(t, error), true)
      setIsBusy(false)
    }
  }

  const getProblem = (code) => (problem?.code === code && !problem.questionId ? getErrorText(t, { payload: { code } }) : '')

  return (
    <div className="sv-editor">
      <header className={survey ? 'sv-editor__head' : 'sv-editor__head sv-editor__head--new'}>
        <button type="button" className={isSent ? 'sv-link' : 'sv-link sv-back'} onClick={onClose}>
          {t(survey ? 'surveys.player.back' : 'surveys.staff.back')}
        </button>
        <h2>{survey ? survey.title || t('surveys.staff.untitled') : t('surveys.editor.newTitle')}</h2>
      </header>

      {isRestored ? (
        <p className="sv-restored">
          {t('surveys.editor.restored')}
          <button type="button" className="sv-link" onClick={startOver}>
            {t('surveys.editor.clear')}
          </button>
        </p>
      ) : null}

      {!survey && isEmpty ? (
        <section className="sv-start" aria-label={t('surveys.editor.start')}>
          <h3>{t('surveys.editor.start')}</h3>
          <div className="cab-chips">
            {(surveyTemplates[languageCode] ?? surveyTemplates.en).map((item) => (
              <button key={item.name} type="button" onClick={() => applyTemplate(item)}>
                {item.name}
              </button>
            ))}
            <button type="button" onClick={() => setWindow('paste')}>
              {t('surveys.editor.paste')}
            </button>
          </div>
        </section>
      ) : null}

      <div className="sv-editor__main">
        <section className="sv-panel">
          <label className="cab-field" id="sv-field-title_required">
            <span className="cab-field__label">{t('surveys.editor.title')}</span>
            <input type="text" maxLength={200} value={draft.title} placeholder={t('surveys.editor.titleHint')} onChange={(event) => update({ title: event.target.value })} />
            <Problem text={getProblem('title_required')} />
          </label>
          <label className="cab-field">
            <span className="cab-field__label">{t('surveys.editor.description')}</span>
            <textarea rows={2} maxLength={2000} value={draft.description} placeholder={t('surveys.editor.descriptionHint')} onChange={(event) => update({ description: event.target.value })} />
          </label>
        </section>

        <section className="sv-questions" id="sv-field-questions_required">
          <h3>{t('surveys.editor.questions')}</h3>
          {areQuestionsLocked ? (
            <>
              <p className="sv-quiet">{t('surveys.editor.locked')}</p>
              <QuestionList questions={questions} />
            </>
          ) : (
            <>
              <ol className="sv-edits">
                {questions.map((question, index) => (
                  <QuestionEditor
                    key={question.id}
                    question={question}
                    index={index}
                    count={questions.length}
                    earlier={questions.slice(0, index)}
                    isOpen={question.id === openId}
                    problem={problem?.questionId === question.id ? getErrorText(t, { payload: { code: problem.code } }) : ''}
                    onOpen={() => setOpenId(question.id)}
                    onChange={(next) => setQuestions(questions.map((item) => (item.id === next.id ? next : item)))}
                    onMove={(step) => move(index, step)}
                    onDuplicate={() => add([copyQuestion(question)], index + 1)}
                    onRemove={() => {
                      setQuestions(questions.filter((item) => item.id !== question.id))
                      setOpenId(null)
                    }}
                  />
                ))}
              </ol>
              <Problem text={getProblem('questions_required')} />
              {questions.length < MAX_QUESTIONS ? (
                <div className="sv-add" role="group" aria-label={t('surveys.editor.add')}>
                  <span>{t('surveys.editor.add')}</span>
                  {KINDS.map((kind) => (
                    <button key={kind} type="button" onClick={() => add([newQuestion(kind, t)])}>
                      {t(`surveys.editor.kinds.${kind}`)}
                    </button>
                  ))}
                  {isEmpty ? null : (
                    <button type="button" onClick={() => setWindow('paste')}>
                      {t('surveys.editor.paste')}
                    </button>
                  )}
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      <section className="sv-panel sv-editor__side">
        {isSent ? null : (
          <div className="cab-field" id="sv-field-groups_required">
            <span className="cab-field__label">{t('surveys.editor.to')}</span>
            <Audience role={role} draft={draft} groups={audience} memberCounts={memberCounts} onChange={update} />
            <Problem text={getProblem('groups_required')} />
            {count ? <span className="sv-quiet">{t('surveys.editor.students', { count })}</span> : null}
          </div>
        )}

        <div className="cab-field" id="sv-field-closing_required">
          <label className="cab-field__label" htmlFor="sv-closes">
            {t('surveys.editor.until')}
          </label>
          <div className="cab-field__row">
            <input id="sv-closes" type="date" min={getDayAfter(0)} max={getDayAfter(120)} value={draft.closesOn} onChange={(event) => update({ closesOn: event.target.value })} />
            <div className="cab-chips">
              {PERIODS.map((days) => (
                <button key={days} type="button" aria-pressed={draft.closesOn === getDayAfter(days)} onClick={() => update({ closesOn: getDayAfter(days) })}>
                  {t(`surveys.editor.days.${days}`)}
                </button>
              ))}
            </div>
          </div>
          <Problem text={getProblem('closing_required')} />
        </div>

        {isSent ? null : (
          <div className="cab-field">
            <span className="cab-field__label">{t('surveys.editor.privacy')}</span>
            <div className="segmented sv-segmented" role="group" aria-label={t('surveys.editor.privacy')}>
              {[false, true].map((isAnonymous) => (
                <button key={String(isAnonymous)} type="button" aria-pressed={draft.isAnonymous === isAnonymous} onClick={() => update({ isAnonymous })}>
                  {t(isAnonymous ? 'surveys.editor.anonymous' : 'surveys.editor.named')}
                </button>
              ))}
            </div>
            <span className="sv-quiet">{t(draft.isAnonymous ? 'surveys.editor.anonymousHelp' : 'surveys.editor.namedHelp')}</span>
          </div>
        )}

        <label className="sv-check">
          <input type="checkbox" checked={draft.showResults} onChange={(event) => update({ showResults: event.target.checked })} />
          {t('surveys.staff.showResults')}
        </label>
      </section>

      <footer className="sv-editor__foot">
        <button type="button" className="button button--outline" disabled={!questions.length} onClick={() => setWindow('preview')}>
          {t('surveys.editor.preview')}
        </button>
        {onRemove ? (
          <button type="button" className="sv-link sv-link--quiet" onClick={onRemove}>
            {t('surveys.staff.remove')}
          </button>
        ) : null}
        <button type="button" className={isSent ? 'button button--primary' : 'button button--outline'} disabled={isBusy || (!isSent && isEmpty)} onClick={handleSave}>
          {t(isSent ? 'surveys.editor.save' : 'surveys.editor.saveDraft')}
        </button>
        {isSent ? null : (
          <button type="button" className="button button--primary" disabled={isBusy} onClick={() => check() && setWindow('send')}>
            {t('surveys.editor.send')}
          </button>
        )}
      </footer>

      {openWindow === 'paste' ? <PasteWindow onAdd={add} onClose={() => setWindow('')} /> : null}
      {openWindow === 'preview' ? <PreviewWindow draft={draft} onClose={() => setWindow('')} /> : null}
      {openWindow === 'send' ? (
        <FormWindow
          size="md"
          title={t('surveys.editor.sendTitle')}
          subtitle={t('surveys.editor.sendHelp', { count })}
          submitLabel={t('surveys.editor.send')}
          onSubmit={() => save(true)}
          onClose={() => setWindow('')}
        />
      ) : null}
    </div>
  )
}

function Problem({ text }) {
  return text ? (
    <span className="sv-problem" role="alert">
      {text}
    </span>
  ) : null
}

function Audience({ role, draft, groups, memberCounts, onChange }) {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const chosen = new Set(draft.audience.map(getAudienceName))
  const text = query.toLowerCase().replace(/[\s-]/g, '')
  const matching = groups.filter((group) => group.name.toLowerCase().replaceAll('-', '').includes(text))
  // Chosen groups stay on screen while another one is looked for.
  const shown = groups.filter((group) => matching.includes(group) || chosen.has(getAudienceName(group)))

  const toggle = (group) => {
    const name = getAudienceName(group)
    onChange({ audience: chosen.has(name) ? draft.audience.filter((item) => getAudienceName(item) !== name) : [...draft.audience, group] })
  }

  return (
    <>
      {role === 'admin' ? (
        <div className="segmented sv-segmented" role="group" aria-label={t('surveys.editor.to')}>
          {[true, false].map((isForAll) => (
            <button key={String(isForAll)} type="button" aria-pressed={draft.isForAll === isForAll} onClick={() => onChange({ isForAll })}>
              {t(isForAll ? 'surveys.editor.toAll' : 'surveys.editor.toGroups')}
            </button>
          ))}
        </div>
      ) : null}
      {draft.isForAll ? null : (
        <>
          {role === 'admin' ? (
            <div className="cab-field__row">
              <input className="sv-search" type="search" value={query} placeholder={t('surveys.editor.search')} aria-label={t('surveys.editor.search')} onChange={(event) => setQuery(event.target.value)} />
              <button
                type="button"
                className="sv-link"
                onClick={() => onChange({ audience: [...draft.audience, ...matching.filter((group) => !chosen.has(getAudienceName(group)))] })}
              >
                {t('surveys.editor.pickAll')}
              </button>
            </div>
          ) : null}
          <div className="cab-chips sv-groups">
            {shown.map((group) => (
              <button key={getAudienceName(group)} type="button" aria-pressed={chosen.has(getAudienceName(group))} onClick={() => toggle(group)}>
                {getAudienceName(group)}
                {memberCounts[group.name] ? <small>{memberCounts[group.name]}</small> : null}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}

/** The questions as plain text, for reading. */
export function QuestionList({ questions }) {
  const { t } = useI18n()
  return (
    <ol className="sv-read">
      {questions.map((question) => (
        <li key={question.id}>
          <strong>{question.text}</strong>
          <span>
            {question.type === 'choice'
              ? [...question.options.map((option) => option.text), ...(question.other ? [t('surveys.player.other')] : [])].join(', ')
              : t(`surveys.editor.kinds.${question.type}`)}
          </span>
        </li>
      ))}
    </ol>
  )
}

function PasteWindow({ onAdd, onClose }) {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const found = useMemo(() => (text.trim() ? parseQuestions(text, t) : []), [text, t])
  return (
    <FormWindow
      title={t('surveys.editor.pasteTitle')}
      subtitle={t('surveys.editor.pasteHelp')}
      submitLabel={found.length ? t('surveys.editor.pasteDone', { count: found.length }) : ''}
      isDirty={Boolean(found.length)}
      onSubmit={() => onAdd(found)}
      onClose={onClose}
    >
      <label className="cab-field">
        <span className="sr-only">{t('surveys.editor.paste')}</span>
        <textarea rows={10} autoFocus value={text} placeholder={t('surveys.editor.pasteHint')} onChange={(event) => setText(event.target.value)} />
      </label>
      {found.length ? <QuestionList questions={found} /> : null}
    </FormWindow>
  )
}

function PreviewWindow({ draft, onClose }) {
  const { t } = useI18n()
  const titleId = useId()
  const [answers, setAnswers] = useState({})
  const [isOver, setIsOver] = useState(false)
  return (
    <Modal size="md" onClose={onClose} labelledBy={titleId}>
      <div className="cab-window">
        <header className="cab-window__head">
          <div>
            <h2 id={titleId}>{draft.title || t('surveys.staff.untitled')}</h2>
            {draft.description ? <p>{draft.description}</p> : null}
          </div>
          <button type="button" className="cab-window__close" onClick={onClose} aria-label={t('cabinet.close')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <div className="cab-window__body">
          {isOver ? (
            <p className="tt-empty">{t('surveys.editor.previewEnd')}</p>
          ) : (
            <SurveyPlayer questions={tidyQuestions(draft.questions)} answers={answers} onChange={setAnswers} onSubmit={() => setIsOver(true)} />
          )}
        </div>
      </div>
    </Modal>
  )
}

export default SurveyEditor
