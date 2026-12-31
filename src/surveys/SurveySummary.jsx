import { useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { RATINGS, getAverage, getPercent } from '../utils/surveys'
import './surveys.css'

const FIRST_TEXTS = 6

/**
 * The results, question by question. `rows` are the single answers and come only
 * to the author; in a named survey each has the person's name.
 */
function SurveySummary({ questions, summary, rows = [], averages = {} }) {
  return (
    <ol className="sv-summary">
      {questions.map((question) => (
        <li key={question.id} className="sv-result">
          <h3>{question.text}</h3>
          <Result question={question} result={summary[question.id]} rows={rows.filter((row) => question.id in row.answers)} averages={averages[question.id]} />
        </li>
      ))}
    </ol>
  )
}

function Result({ question, result, rows, averages }) {
  const { languageCode, t } = useI18n()
  const { answered } = result
  if (!answered) return <p className="sv-quiet">{t('surveys.results.nobody')}</p>

  if (question.type === 'choice') {
    const wroteOwn = rows.filter((row) => row.answers[question.id].other)
    return (
      <>
        <ul className="sv-bars">
          {question.options.map((option) => (
            <Bar
              key={option.id}
              label={option.text}
              count={result.options[option.id]}
              all={answered}
              people={rows.filter((row) => row.name && row.answers[question.id].picked.includes(option.id))}
            />
          ))}
          {question.other ? <Bar label={t('surveys.player.other')} count={result.other} all={answered} /> : null}
        </ul>
        {wroteOwn.length ? <Texts title={t('surveys.results.own', { count: wroteOwn.length })} rows={wroteOwn} getText={(row) => row.answers[question.id].other} /> : null}
      </>
    )
  }

  if (question.type === 'rating') {
    const average = formatAverage(getAverage(result.ratings), languageCode)
    return (
      <>
        <p className="sv-average">{t('surveys.results.average', { value: average })}</p>
        <ul className="sv-bars">
          {[...RATINGS].reverse().map((value) => (
            <Bar
              key={value}
              label={getRatingLabel(question, value)}
              count={result.ratings[value - 1]}
              all={answered}
              people={rows.filter((row) => row.name && row.answers[question.id] === value)}
            />
          ))}
        </ul>
        {averages?.length > 1 ? (
          <div className="sv-compare">
            <h4>{t('surveys.results.byGroup')}</h4>
            <ul className="sv-bars">
              {averages.map(({ group, average: value, count }) => (
                <li key={group} className="sv-bars__line">
                  <span className="sv-bars__label">{group}</span>
                  <span className="sv-bars__value">
                    <b>{formatAverage(value, languageCode)}</b> {t('surveys.results.count', { count })}
                  </span>
                  <span className="sv-bar" aria-hidden="true">
                    <i style={{ width: `${(value / 5) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </>
    )
  }

  // Students get the number only: somebody's own words are for the author.
  if (!rows.length) return <p className="sv-quiet">{t('surveys.results.count', { count: answered })}</p>
  return <Texts rows={rows} getText={(row) => row.answers[question.id]} />
}

/** Browsers do not know how Uzbek writes decimals, so the comma is set here. */
function formatAverage(value, languageCode) {
  return String(Math.round(value * 10) / 10).replace('.', languageCode === 'en' ? '.' : ',')
}

function getRatingLabel(question, value) {
  const words = value === 1 ? question.low : value === 5 ? question.high : ''
  return words ? `${value}, ${words}` : String(value)
}

function Bar({ label, count, all, people = [] }) {
  const percent = getPercent(count, all)
  const line = (
    <>
      <span className="sv-bars__label">{label}</span>
      <span className="sv-bars__value">
        <b>{count}</b> {percent}%
      </span>
      <span className="sv-bar" aria-hidden="true">
        <i style={{ width: `${percent}%` }} />
      </span>
    </>
  )
  return (
    <li>
      {people.length ? (
        <details>
          <summary className="sv-bars__line">{line}</summary>
          <p className="sv-bars__people">{people.map((row) => row.name).join(', ')}</p>
        </details>
      ) : (
        <div className="sv-bars__line">{line}</div>
      )}
    </li>
  )
}

function Texts({ title, rows, getText }) {
  const { t } = useI18n()
  const [isOpen, setIsOpen] = useState(false)
  const shown = isOpen ? rows : rows.slice(0, FIRST_TEXTS)
  return (
    <div className="sv-texts">
      {title ? <p className="sv-quiet">{title}</p> : null}
      <ul>
        {shown.map((row, index) => (
          <li key={index}>
            <p>{getText(row)}</p>
            {row.name ? (
              <span>
                {row.name}, {row.group}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {shown.length < rows.length ? (
        <button type="button" className="sv-link" onClick={() => setIsOpen(true)}>
          {t('surveys.results.showAll', { count: rows.length })}
        </button>
      ) : null}
    </div>
  )
}

export default SurveySummary
