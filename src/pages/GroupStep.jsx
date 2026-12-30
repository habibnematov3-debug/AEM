import { useEffect, useMemo, useState } from 'react'

import { requestTeacher } from '../api/aemApi'
import LanguageSelect from '../components/LanguageSelect'
import PageSEO from '../components/PageSEO'
import { useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { getErrorText } from '../utils/cabinet'
import { getGroups, getTeachers } from '../utils/timetable'
import '../styles/events-wall.css'
import '../styles/timetable.css'
import '../styles/group-step.css'

/**
 * Asks for the study group: once after signing up, and again from the profile.
 * A professor picks their own name instead and waits for an administrator.
 */
function GroupStep({ teacherName, onChangeLanguage, onTeacher, ...props }) {
  const { t } = useI18n()
  // Somebody who asked and closed the page without continuing sees the answer again.
  const [mode, setMode] = useState(teacherName && !props.onBack ? 'sent' : 'student')

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [mode])

  return (
    <div className="group-step">
      <PageSEO title={t('groupStep.title')} description={t('timetable.description')} path="/timetable" noindex />
      <header className="group-step__head">
        <img src="/logo.png" alt="AEM" width="44" height="44" />
        <LanguageSelect onChange={onChangeLanguage} />
      </header>

      {mode === 'sent' ? (
        <section className="group-step__sent">
          <h1>{t('groupStep.teacherSent')}</h1>
          <p>{t('groupStep.teacherSentHelp')}</p>
          <strong>{teacherName}</strong>
          <button type="button" className="button button--primary" onClick={() => (props.onBack ? props.onBack() : props.onSave(null))}>
            {t('groupStep.submit')}
          </button>
        </section>
      ) : (
        <>
          {teacherName ? null : (
            <div className="segmented group-step__who">
              {['student', 'teacher'].map((value) => (
                <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>
                  {t(value === 'student' ? 'groupStep.iStudy' : 'groupStep.iTeach')}
                </button>
              ))}
            </div>
          )}
          {mode === 'teacher' ? (
            <TeacherChoice
              onBack={props.onBack}
              onSent={(user) => {
                setMode('sent')
                onTeacher(user)
              }}
            />
          ) : (
            <GroupChoice {...props} />
          )}
        </>
      )}
    </div>
  )
}

function LoadState({ hasFailed, retry }) {
  const { t } = useI18n()
  if (!hasFailed) {
    return (
      <div className="tt-loading" role="status">
        <span className="sr-only">{t('common.loadingPage')}</span>
      </div>
    )
  }
  return (
    <div className="group-step__failed" role="alert">
      <p>{t('groupStep.failed')}</p>
      <button type="button" className="button button--outline button--small" onClick={retry}>
        {t('common.retry')}
      </button>
    </div>
  )
}

function TeacherChoice({ onSent, onBack }) {
  const { t } = useI18n()
  const { timetables, hasFailed, retry } = useTimetables()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState('')
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const names = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const all = timetables ? getTeachers(timetables) : []
    return all.filter((name) => words.every((word) => name.toLowerCase().includes(word)))
  }, [query, timetables])

  async function handleSubmit(event) {
    event.preventDefault()
    setIsBusy(true)
    setProblem('')
    try {
      onSent(await requestTeacher(picked))
    } catch (error) {
      setProblem(getErrorText(t, error))
      setIsBusy(false)
    }
  }

  return (
    <form className="group-step__form" onSubmit={handleSubmit}>
      <div className="group-step__intro">
        <h1>{t('groupStep.teacherTitle')}</h1>
        <p>{t('groupStep.teacherHelp')}</p>
      </div>
      {timetables ? (
        <>
          <div className="tt-finder__tools">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                if (names.length === 1) setPicked(names[0])
              }}
              placeholder={t('groupStep.teacherSearch')}
              aria-label={t('groupStep.teacherSearch')}
            />
          </div>
          <div className="tt-names tt-names--teacher">
            {names.length ? null : <p className="tt-quiet">{t('timetable.nothingFound')}</p>}
            <ul>
              {names.map((name) => (
                <li key={name}>
                  <button type="button" aria-pressed={name === picked} onClick={() => setPicked(name)}>
                    {name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <LoadState hasFailed={hasFailed} retry={retry} />
      )}
      <div className="group-step__bar">
        {problem ? (
          <p className="group-step__problem" role="alert">
            {problem}
          </p>
        ) : picked ? (
          <div className="group-step__chosen">
            <strong>{picked}</strong>
          </div>
        ) : null}
        <div className="group-step__actions">
          {onBack ? (
            <button type="button" className="button button--outline" onClick={onBack}>
              {t('timetable.back')}
            </button>
          ) : null}
          <button type="submit" className="button button--primary" disabled={!picked || isBusy}>
            {t('groupStep.teacherSubmit')}
          </button>
        </div>
      </div>
    </form>
  )
}

function GroupChoice({ group, onSave, onLater, onBack }) {
  const { t } = useI18n()
  const { timetables, hasFailed, retry } = useTimetables()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(group)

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
    <form className="group-step__form" onSubmit={handleSubmit}>
      <div className="group-step__intro">
        <h1>{t('groupStep.title')}</h1>
        <p>{t('groupStep.help')}</p>
      </div>

      {!timetables ? (
        <LoadState hasFailed={hasFailed} retry={retry} />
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
