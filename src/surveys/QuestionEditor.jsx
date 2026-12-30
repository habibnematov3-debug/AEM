import { useEffect, useId, useRef } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { KINDS, MAX_OPTIONS, changeKind, getKind, newOption } from '../utils/surveys'

const ICONS = {
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  duplicate: 'M9 9h11v11H9zM15 9V4H4v11h5',
  remove: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  close: 'M6 6l12 12M18 6L6 18',
}

function IconButton({ icon, label, ...props }) {
  return (
    <button type="button" className="sv-icon" aria-label={label} title={label} {...props}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
    </button>
  )
}

/** One question: a line while closed, all of its fields while open. */
function QuestionEditor({ question, index, count, earlier, isOpen, problem, onOpen, onChange, onMove, onDuplicate, onRemove }) {
  const { t } = useI18n()
  const id = useId()
  const textRef = useRef(null)
  const kind = getKind(question)

  // A question that has just been added or opened is on screen and ready for typing.
  useEffect(() => {
    if (!isOpen) return
    textRef.current.focus({ preventScroll: true })
    textRef.current.closest('li').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [isOpen])

  if (!isOpen) {
    return (
      <li className={problem ? 'sv-edit sv-edit--closed sv-edit--wrong' : 'sv-edit sv-edit--closed'} id={`sv-${question.id}`}>
        <button type="button" onClick={onOpen}>
          <span>{index + 1}</span>
          <strong>{question.text || t('surveys.editor.question')}</strong>
          <small>{t(`surveys.editor.kinds.${kind}`)}</small>
        </button>
      </li>
    )
  }

  const set = (values) => onChange({ ...question, ...values })
  const sources = earlier.filter((item) => item.type === 'choice' && item.options.some((option) => option.text.trim()))

  return (
    <li className={problem ? 'sv-edit sv-edit--wrong' : 'sv-edit'} id={`sv-${question.id}`}>
      <div className="sv-edit__top">
        <label className="sr-only" htmlFor={`${id}-text`}>
          {t('surveys.editor.question')}
        </label>
        <textarea
          id={`${id}-text`}
          ref={textRef}
          className="sv-edit__text"
          rows={question.text.length > 60 ? 2 : 1}
          maxLength={500}
          value={question.text}
          placeholder={t('surveys.editor.question')}
          onChange={(event) => set({ text: event.target.value })}
        />
        <select value={kind} aria-label={t('surveys.editor.kind')} onChange={(event) => onChange(changeKind(question, event.target.value, t))}>
          {KINDS.map((item) => (
            <option key={item} value={item}>
              {t(`surveys.editor.kinds.${item}`)}
            </option>
          ))}
        </select>
      </div>

      {question.type === 'choice' ? <Options question={question} onChange={set} /> : null}
      {question.type === 'rating' ? (
        <div className="sv-edit__ends">
          {['low', 'high'].map((end) => (
            <label key={end}>
              <span aria-hidden="true">{end === 'low' ? 1 : 5}</span>
              <input
                type="text"
                maxLength={60}
                value={question[end]}
                aria-label={t(`surveys.editor.${end}Label`)}
                onChange={(event) => set({ [end]: event.target.value })}
              />
            </label>
          ))}
        </div>
      ) : null}

      {problem ? (
        <p className="sv-problem" role="alert">
          {problem}
        </p>
      ) : null}

      <div className="sv-edit__foot">
        <label className="sv-check">
          <input type="checkbox" checked={question.required} onChange={(event) => set({ required: event.target.checked })} />
          {t('surveys.editor.required')}
        </label>
        {sources.length ? (
          <select
            className="sv-edit__condition"
            aria-label={t('surveys.editor.showTo')}
            title={t('surveys.editor.showTo')}
            value={question.showIf ? `${question.showIf.question}/${question.showIf.option}` : ''}
            onChange={(event) => {
              const [source, option] = event.target.value.split('/')
              set({ showIf: source ? { question: source, option } : undefined })
            }}
          >
            <option value="">{t('surveys.editor.showAll')}</option>
            {sources.map((source) => (
              <optgroup key={source.id} label={source.text}>
                {source.options
                  .filter((option) => option.text.trim())
                  .map((option) => (
                    <option key={option.id} value={`${source.id}/${option.id}`}>
                      {t('surveys.editor.showIf', { option: option.text })}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        ) : null}
        <span className="sv-edit__tools">
          <IconButton icon="up" label={t('surveys.editor.up')} disabled={index === 0} onClick={() => onMove(-1)} />
          <IconButton icon="down" label={t('surveys.editor.down')} disabled={index === count - 1} onClick={() => onMove(1)} />
          <IconButton icon="duplicate" label={t('surveys.editor.duplicate')} onClick={onDuplicate} />
          <IconButton icon="remove" label={t('surveys.editor.remove')} onClick={onRemove} />
        </span>
      </div>
    </li>
  )
}

function Options({ question, onChange }) {
  const { t } = useI18n()
  const listRef = useRef(null)
  const focusRef = useRef(-1)
  const { options, other, multiple } = question

  // After Enter or Backspace the cursor goes to the line that was added or is left.
  useEffect(() => {
    if (focusRef.current < 0) return
    listRef.current.querySelectorAll('input')[focusRef.current]?.focus()
    focusRef.current = -1
  }, [options])

  const change = (list) => onChange({ options: list })
  const edit = (index, text) => change(options.map((option, position) => (position === index ? { ...option, text } : option)))

  function add(index, texts = ['']) {
    const room = MAX_OPTIONS - options.length
    if (room < 1) return
    const added = texts.slice(0, room).map((text) => newOption(text.slice(0, 200)))
    focusRef.current = index + added.length - 1
    change([...options.slice(0, index), ...added, ...options.slice(index)])
  }

  function remove(index) {
    focusRef.current = Math.max(0, index - 1)
    change(options.filter((_, position) => position !== index))
  }

  function handleKeyDown(event, index) {
    if (event.key === 'Enter') {
      event.preventDefault()
      add(index + 1)
    } else if (event.key === 'Backspace' && !options[index].text && options.length > 1) {
      event.preventDefault()
      remove(index)
    }
  }

  // Several copied lines become several options.
  function handlePaste(event, index) {
    const lines = event.clipboardData.getData('text').split('\n').map((line) => line.trim()).filter(Boolean)
    if (lines.length < 2 || options[index].text) return
    event.preventDefault()
    const room = MAX_OPTIONS - options.length + 1
    const added = lines.slice(0, room).map((line) => newOption(line.slice(0, 200)))
    change([...options.slice(0, index), ...added, ...options.slice(index + 1)])
  }

  return (
    <div className={multiple ? 'sv-lines sv-lines--many' : 'sv-lines'}>
      <ul ref={listRef}>
        {options.map((option, index) => (
          <li key={option.id}>
            <i aria-hidden="true" />
            <input
              type="text"
              maxLength={200}
              value={option.text}
              placeholder={t('surveys.editor.option', { index: index + 1 })}
              aria-label={t('surveys.editor.option', { index: index + 1 })}
              onChange={(event) => edit(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              onPaste={(event) => handlePaste(event, index)}
            />
            <IconButton icon="close" label={t('surveys.editor.removeOption')} disabled={options.length < 2} onClick={() => remove(index)} />
          </li>
        ))}
        {other ? (
          <li>
            <i aria-hidden="true" />
            <span>{t('surveys.player.other')}</span>
            <IconButton icon="close" label={t('surveys.editor.removeOption')} onClick={() => onChange({ other: false })} />
          </li>
        ) : null}
      </ul>
      <div className="sv-lines__add">
        <button type="button" className="sv-link" disabled={options.length >= MAX_OPTIONS} onClick={() => add(options.length)}>
          {t('surveys.editor.addOption')}
        </button>
        {other ? null : (
          <button type="button" className="sv-link sv-link--quiet" onClick={() => onChange({ other: true })}>
            {t('surveys.editor.addOther')}
          </button>
        )}
      </div>
    </div>
  )
}

export default QuestionEditor
