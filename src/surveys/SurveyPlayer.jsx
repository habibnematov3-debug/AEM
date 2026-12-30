import { useEffect, useRef, useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { RATINGS, getVisibleQuestions, isAnswered } from '../utils/surveys'
import './surveys.css'

// Long enough to see the choice being marked.
const NEXT_DELAY_MS = 260

/**
 * A survey one question at a time. Tapping the only possible answer opens the
 * next question; the last one always waits for the "Send" button.
 */
function SurveyPlayer({ questions, answers, onChange, onSubmit, submitLabel, isSending = false, problem = '' }) {
  const { t } = useI18n()
  const [currentId, setCurrentId] = useState(null)
  const [isMissing, setIsMissing] = useState(false)
  const headingRef = useRef(null)
  const timerRef = useRef(0)
  // With arrow keys people move through the options, so only a tap goes on.
  const isTapRef = useRef(false)

  const visible = getVisibleQuestions(questions, answers)
  const index = Math.max(0, visible.findIndex((question) => question.id === currentId))
  const question = visible[index]
  const answer = answers[question.id]
  const isLast = index === visible.length - 1
  const hasAnswer = isAnswered(question, answer)

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  // Screen readers read the new question; the first one is not pulled into view.
  useEffect(() => {
    if (currentId) headingRef.current?.focus({ preventScroll: true })
  }, [currentId])

  function goTo(id) {
    window.clearTimeout(timerRef.current)
    setIsMissing(false)
    setCurrentId(id)
  }

  function change(value, isComplete = false) {
    const next = { ...answers, [question.id]: value }
    onChange(next)
    setIsMissing(false)
    window.clearTimeout(timerRef.current)
    if (!isComplete || !isTapRef.current) return
    const following = getVisibleQuestions(questions, next)[index + 1]
    if (following) timerRef.current = window.setTimeout(() => goTo(following.id), NEXT_DELAY_MS)
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (isSending) return
    if (question.required && !hasAnswer) {
      setIsMissing(true)
      return
    }
    if (isLast) onSubmit()
    else goTo(visible[index + 1].id)
  }

  return (
    <form
      className="sv-player"
      noValidate
      onSubmit={handleSubmit}
      onPointerDown={() => (isTapRef.current = true)}
      onKeyDown={() => (isTapRef.current = false)}
    >
      <div className="sv-steps" role="img" aria-label={t('surveys.player.step', { index: index + 1, count: visible.length })}>
        {visible.map((item, position) => (
          <i key={item.id} className={position <= index ? 'is-on' : undefined} />
        ))}
      </div>

      <fieldset className="sv-question" key={question.id} aria-describedby={isMissing ? 'sv-missing' : undefined}>
        <legend>
          <h2 ref={headingRef} tabIndex={-1}>
            {question.text}
          </h2>
        </legend>
        {question.type === 'choice' ? (
          <Choice question={question} answer={answer} onChange={change} />
        ) : question.type === 'rating' ? (
          <Rating question={question} answer={answer} onChange={(value) => change(value, true)} />
        ) : (
          <textarea
            className="sv-text"
            rows={4}
            maxLength={3000}
            value={answer ?? ''}
            aria-label={question.text}
            placeholder={t('surveys.player.textHint')}
            onChange={(event) => change(event.target.value)}
          />
        )}
      </fieldset>

      <div className="sv-player__foot">
        {isMissing || problem ? (
          <p className="sv-problem" id="sv-missing" role="alert">
            {isMissing ? t('surveys.player.required') : problem}
          </p>
        ) : null}
        {index ? (
          <button type="button" className="button button--outline" disabled={isSending} onClick={() => goTo(visible[index - 1].id)}>
            {t('surveys.player.back')}
          </button>
        ) : null}
        <button type="submit" className="button button--primary" disabled={isSending}>
          {isSending
            ? t('surveys.player.sending')
            : isLast
              ? (submitLabel ?? t('surveys.player.send'))
              : t(hasAnswer || question.required ? 'surveys.player.next' : 'surveys.player.skip')}
        </button>
      </div>
    </form>
  )
}

function Choice({ question, answer, onChange }) {
  const { t } = useI18n()
  const { multiple, options } = question
  const picked = answer?.picked ?? []
  // "Other" stays open while its text is still empty.
  const [isWriting, setIsWriting] = useState(Boolean(answer?.other))
  const type = multiple ? 'checkbox' : 'radio'

  function pick(id) {
    if (!multiple) {
      setIsWriting(false)
      onChange({ picked: [id], other: '' }, true)
      return
    }
    const next = picked.includes(id) ? picked.filter((item) => item !== id) : [...picked, id]
    onChange({ picked: next, other: answer?.other ?? '' })
  }

  function toggleOther() {
    const willWrite = multiple ? !isWriting : true
    setIsWriting(willWrite)
    onChange({ picked: multiple ? picked : [], other: '' })
  }

  return (
    <div className="sv-options">
      {multiple ? <p className="sv-hint">{t('surveys.player.many')}</p> : null}
      {options.map((option) => (
        <label key={option.id} className="sv-option">
          <input type={type} name={question.id} checked={picked.includes(option.id)} onChange={() => pick(option.id)} />
          <span>{option.text}</span>
        </label>
      ))}
      {question.other ? (
        <label className="sv-option">
          <input type={type} name={question.id} checked={isWriting} onChange={toggleOther} />
          <span>{t('surveys.player.other')}</span>
        </label>
      ) : null}
      {isWriting ? (
        <input
          className="sv-text"
          type="text"
          autoFocus
          maxLength={500}
          value={answer?.other ?? ''}
          aria-label={t('surveys.player.other')}
          placeholder={t('surveys.player.otherHint')}
          onChange={(event) => onChange({ picked: multiple ? picked : [], other: event.target.value })}
        />
      ) : null}
    </div>
  )
}

function Rating({ question, answer, onChange }) {
  return (
    <div className="sv-rating">
      <div className="sv-rating__row">
        {RATINGS.map((value) => (
          <label key={value}>
            <input type="radio" name={question.id} checked={answer === value} onChange={() => onChange(value)} />
            <span>{value}</span>
          </label>
        ))}
      </div>
      {question.low || question.high ? (
        <div className="sv-rating__ends">
          <span>{question.low}</span>
          <span>{question.high}</span>
        </div>
      ) : null}
    </div>
  )
}

export default SurveyPlayer
