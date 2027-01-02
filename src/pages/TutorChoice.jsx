import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { fetchTakenGroups, requestTutor } from '../api/aemApi'
import { useTimetables } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { getErrorText } from '../utils/cabinet'
import { getFacultyName, groupByFaculty } from '../utils/faculty'
import { getGroups } from '../utils/timetable'
import { getTutors } from '../utils/tutors'
import GroupStepLoad from './GroupStepLoad'

const CHECK = 'check'
const PICK = 'pick'

/**
 * A new tutor picks their name: the timetable knows their groups. Otherwise they
 * pick a faculty, then groups in it, and may go on to other faculties.
 * Wide screens show both lists side by side, phones one after the other, so the
 * open faculty is a step in the browser's history and Back returns to the list.
 */
function TutorChoice({ curatorGroups, tutorRequest, telegram: savedTelegram, onSent, onBack }) {
  const { t } = useI18n()
  const { timetables, hasFailed, retry } = useTimetables()
  const location = useLocation()
  const navigate = useNavigate()
  const [chosen, setChosen] = useState(tutorRequest.length ? tutorRequest : curatorGroups)
  const [taken, setTaken] = useState([])
  const [tutorName, setTutorName] = useState('')
  const [telegram, setTelegram] = useState(savedTelegram)
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  useEffect(() => {
    // Without the marks the choice still works: an administrator looks at it anyway.
    fetchTakenGroups()
      .then(setTaken)
      .catch(() => {})
  }, [])

  const names = useMemo(
    () => (timetables ? [...new Set([...getGroups(timetables).map((group) => group.name), ...curatorGroups])] : []),
    [curatorGroups, timetables],
  )
  const faculties = useMemo(() => groupByFaculty(names), [names])
  // A group asked for in an old semester may be gone.
  const picked = names.filter((name) => chosen.includes(name))
  const pickedFaculties = groupByFaculty(picked)
  const step = location.state?.tutorStep ?? ''
  const isChecking = step === CHECK && picked.length > 0
  const isNew = !curatorGroups.length && !tutorRequest.length
  const tutors = useMemo(() => (timetables && isNew ? getTutors(timetables) : []), [isNew, timetables])
  const isNaming = tutors.length > 0 && (!step || (step === CHECK && !isChecking))
  const open = faculties.find((faculty) => faculty.letter === step) ?? null

  function go(next) {
    const isStep = !step || step === PICK || next === CHECK
    navigate(location, { replace: !isStep, state: { ...location.state, tutorStep: next } })
    if (next === CHECK || window.matchMedia('(max-width: 700px)').matches) window.scrollTo(0, 0)
  }

  /** The page keeps its address, so the open faculty must not stay behind in it. */
  const forgetStep = () => navigate(location, { replace: true, state: { ...location.state, tutorStep: '' } })

  function pickName(tutor) {
    setTutorName(tutor.name)
    setChosen(tutor.groups)
    go(CHECK)
  }

  function pickByHand() {
    setTutorName('')
    go(PICK)
  }

  function handleLeave() {
    forgetStep()
    onBack()
  }

  // "All" leaves out groups that have a tutor, unless there are no others.
  function getAll(faculty) {
    const free = faculty.names.filter((name) => !taken.includes(name) || curatorGroups.includes(name))
    return free.length ? free : faculty.names
  }
  const hasAll = (faculty) => getAll(faculty).every((name) => picked.includes(name))
  const count = (faculty) => faculty.names.filter((name) => picked.includes(name)).length
  const countText = (faculty) =>
    count(faculty)
      ? t('groupStep.countOf', { count: count(faculty), total: faculty.names.length })
      : t('groupStep.groupCount', { count: faculty.names.length })

  function toggleAll(faculty) {
    const isOff = hasAll(faculty)
    setChosen((list) =>
      isOff ? list.filter((name) => !faculty.names.includes(name)) : [...new Set([...list, ...getAll(faculty)])],
    )
  }

  const toggle = (name) => setChosen((list) => (list.includes(name) ? list.filter((item) => item !== name) : [...list, name]))

  async function handleSubmit(event) {
    event.preventDefault()
    if (!isChecking) {
      if (picked.length) go(CHECK)
      return
    }
    setIsBusy(true)
    setProblem('')
    try {
      const user = await requestTutor({ groups: picked, telegram })
      forgetStep()
      onSent(user)
    } catch (error) {
      setProblem(getErrorText(t, error))
      setIsBusy(false)
    }
  }

  if (!timetables) {
    return (
      <div className="group-step__form">
        <Intro title={t('groupStep.tutorTitle')} help={t('groupStep.tutorHelp')} />
        <GroupStepLoad hasFailed={hasFailed} retry={retry} />
        {onBack ? (
          <button type="button" className="button button--outline group-step__leave" onClick={handleLeave}>
            {t('timetable.back')}
          </button>
        ) : null}
      </div>
    )
  }

  if (isNaming) {
    return (
      <div className="group-step__form">
        <Intro title={t('groupStep.teacherTitle')} help={t('groupStep.tutorNameHelp')} />
        <ul className="tutor-faculties tutor-names">
          {tutors.map((tutor) => (
            <li key={tutor.name}>
              <button type="button" className="tutor-faculty" onClick={() => pickName(tutor)}>
                <strong>{tutor.name}</strong>
                <span>{t('groupStep.groupCount', { count: tutor.groups.length })}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="group-step__actions tutor-names__other">
          {onBack ? (
            <button type="button" className="button button--outline" onClick={handleLeave}>
              {t('timetable.back')}
            </button>
          ) : null}
          <button type="button" className="button button--outline" onClick={pickByHand}>
            {t('groupStep.tutorNoName')}
          </button>
        </div>
      </div>
    )
  }

  if (isChecking) {
    const takenPicked = picked.filter((name) => taken.includes(name))
    const dropped = curatorGroups.filter((name) => !picked.includes(name))
    return (
      <form className="group-step__form" onSubmit={handleSubmit}>
        <Intro title={t('groupStep.checkTitle')} help={tutorName} />
        <ul className="tutor-check">
          {pickedFaculties.map((faculty) => (
            <li key={faculty.letter}>
              <strong>{getFacultyName(t, faculty.letter)}</strong>
              <span>{faculty.names.join(', ')}</span>
            </li>
          ))}
        </ul>
        {tutorName ? (
          <button type="button" className="button button--outline button--small group-step__leave" onClick={pickByHand}>
            {t('groupStep.tutorChange')}
          </button>
        ) : null}
        {takenPicked.length ? <p className="tt-notice">{t('groupStep.takenPicked', { groups: takenPicked.join(', ') })}</p> : null}
        {dropped.length ? <p className="tt-notice">{t('groupStep.dropped', { groups: dropped.join(', ') })}</p> : null}
        <label className="tutor-telegram">
          {t('groupStep.telegram')}
          <input
            type="text"
            value={telegram}
            onChange={(event) => {
              setTelegram(event.target.value)
              setProblem('')
            }}
            placeholder="@username"
            maxLength={60}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
          />
          <span>{t('groupStep.telegramHelp')}</span>
        </label>
        <div className="group-step__bar">
          {problem ? (
            <p className="group-step__problem" role="alert">
              {problem}
            </p>
          ) : null}
          <div className="group-step__actions">
            <button type="button" className="button button--outline" onClick={() => navigate(-1)}>
              {t('timetable.back')}
            </button>
            <button type="submit" className="button button--primary" disabled={isBusy}>
              {t('groupStep.teacherSubmit')}
            </button>
          </div>
        </div>
      </form>
    )
  }

  const shown = open ?? faculties[0]
  return (
    <form className={open ? 'group-step__form tutor-form tutor-form--open' : 'group-step__form tutor-form'} onSubmit={handleSubmit}>
      <Intro title={t('groupStep.tutorTitle')} help={t('groupStep.tutorHelp')} />
      <div className="tutor-pick">
        <ul className="tutor-faculties">
          {faculties.map((faculty) => {
            const name = getFacultyName(t, faculty.letter)
            return (
              <li key={faculty.letter} className={faculty === shown ? 'is-open' : undefined}>
                <button type="button" className="tutor-faculty" onClick={() => go(faculty.letter)}>
                  <strong>{name}</strong>
                  <span className={count(faculty) ? 'is-picked' : undefined}>{countText(faculty)}</span>
                </button>
                <label className="tutor-all" title={t('groupStep.pickAll')}>
                  <input type="checkbox" checked={hasAll(faculty)} onChange={() => toggleAll(faculty)} />
                  <span className="sr-only">
                    {name}: {t('groupStep.pickAll')}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
        <section className="tutor-groups" aria-labelledby="tutor-faculty-name">
          <button type="button" className="tutor-groups__back" onClick={() => navigate(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
            {t('groupStep.faculties')}
          </button>
          <header>
            <div>
              <h2 id="tutor-faculty-name">{getFacultyName(t, shown.letter)}</h2>
              <span className="tt-quiet">{countText(shown)}</span>
            </div>
            <button type="button" className="button button--outline button--small" onClick={() => toggleAll(shown)}>
              {t(hasAll(shown) ? 'groupStep.dropAll' : 'groupStep.pickAll')}
            </button>
          </header>
          <div className="tt-names">
            <ul>
              {shown.names.map((name) => (
                <li key={name}>
                  <button type="button" aria-pressed={picked.includes(name)} onClick={() => toggle(name)}>
                    {name}
                    {taken.includes(name) ? <small>{t('groupStep.taken')}</small> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {shown.names.some((name) => taken.includes(name)) ? <p className="tt-quiet">{t('groupStep.takenHelp')}</p> : null}
        </section>
      </div>
      <div className="group-step__bar">
        <div className="tutor-picked" aria-live="polite">
          <strong>{picked.length ? t('groupStep.pickedCount', { count: picked.length }) : t('groupStep.pickedNone')}</strong>
          {picked.length ? <span>{pickedFaculties.flatMap((faculty) => faculty.names).join(', ')}</span> : null}
        </div>
        <div className="group-step__actions">
          {onBack || tutors.length ? (
            <button type="button" className="button button--outline tutor-leave" onClick={tutors.length ? () => navigate(-1) : handleLeave}>
              {t('timetable.back')}
            </button>
          ) : null}
          <button type="submit" className="button button--primary" disabled={!picked.length}>
            {t('groupStep.submit')}
          </button>
        </div>
      </div>
    </form>
  )
}

function Intro({ title, help }) {
  return (
    <div className="group-step__intro">
      <h1>{title}</h1>
      {help ? <p>{help}</p> : null}
    </div>
  )
}

export default TutorChoice
