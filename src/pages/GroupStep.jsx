import { useEffect, useMemo, useState } from 'react'

import LanguageSelect from '../components/LanguageSelect'
import PageSEO from '../components/PageSEO'
import { useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { getGroups } from '../utils/timetable'
import '../styles/events-wall.css'
import '../styles/timetable.css'
import '../styles/group-step.css'

/** Asks for the study group: once after signing up, and again from the profile. */
function GroupStep({ group, onSave, onLater, onBack, onChangeLanguage }) {
  const { t } = useI18n()
  const { timetables, hasFailed, retry } = useTimetables()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(group)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const groups = useMemo(() => (timetables ? getGroups(timetables) : []), [timetables])
  const rows = useMemo(() => {
    const text = query.toLowerCase().replace(/[\s-]/g, '')
    const byLetter = new Map()
    for (const item of groups) {
      if (!item.name.toLowerCase().replaceAll('-', '').includes(text)) continue
      byLetter.set(item.name[0], [...(byLetter.get(item.name[0]) ?? []), item])
    }
    return [...byLetter]
  }, [groups, query])
  // A group from an old semester may no longer be in the list.
  const chosen = groups.find((item) => item.name === picked?.name)

  function pick(item) {
    setPicked((current) => (current?.name === item.name ? current : { name: item.name, parts: [] }))
  }

  function pickPart(choice, part) {
    setPicked((current) => ({ ...current, parts: [...current.parts.filter((other) => !choice.includes(other)), part] }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (chosen) onSave(picked)
  }

  return (
    <form className="group-step" onSubmit={handleSubmit}>
      <PageSEO title={t('groupStep.title')} description={t('timetable.description')} path="/timetable" noindex />
      <header className="group-step__head">
        <img src="/logo.png" alt="AEM" width="44" height="44" />
        <LanguageSelect onChange={onChangeLanguage} />
      </header>

      <div className="group-step__intro">
        <h1>{t('groupStep.title')}</h1>
        <p>{t('groupStep.help')}</p>
      </div>

      {hasFailed ? (
        <div className="group-step__failed" role="alert">
          <p>{t('groupStep.failed')}</p>
          <button type="button" className="button button--outline button--small" onClick={retry}>
            {t('common.retry')}
          </button>
        </div>
      ) : !timetables ? (
        <div className="tt-loading" role="status">
          <span className="sr-only">{t('common.loadingPage')}</span>
        </div>
      ) : (
        <>
          <div className="tt-finder__tools">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              // Enter picks the only group left.
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                if (rows.length === 1 && rows[0][1].length === 1) pick(rows[0][1][0])
              }}
              placeholder={t('groupStep.search')}
              aria-label={t('groupStep.search')}
            />
          </div>
          <div className="tt-names">
            {rows.length ? null : <p className="tt-quiet">{t('timetable.nothingFound')}</p>}
            {rows.map(([letter, items]) => (
              <ul key={letter}>
                {items.map((item) => (
                  <li key={item.name}>
                    <button type="button" aria-pressed={item.name === picked?.name} onClick={() => pick(item)}>
                      {item.name}
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </>
      )}

      <div className="group-step__bar">
        {chosen ? (
          <div className="group-step__chosen">
            <strong>{chosen.name}</strong>
            {chosen.parts.map((choice) => (
              <div key={choice.join()} className="segmented" role="group" aria-label={t('timetable.myPart')}>
                {choice.map((part) => (
                  <button key={part} type="button" aria-pressed={picked.parts.includes(part)} onClick={() => pickPart(choice, part)}>
                    {part}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : null}
        <div className="group-step__actions">
          {onBack ? (
            <button type="button" className="button button--outline" onClick={onBack}>
              {t('timetable.back')}
            </button>
          ) : null}
          {hasFailed && onLater ? (
            <button type="button" className="button button--outline" onClick={onLater}>
              {t('groupStep.later')}
            </button>
          ) : (
            <button type="button" className="button button--outline" onClick={() => onSave(null)}>
              {t('groupStep.none')}
            </button>
          )}
          {hasFailed ? null : (
            <button type="submit" className="button button--primary" disabled={!chosen}>
              {t('groupStep.submit')}
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

export default GroupStep
