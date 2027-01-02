import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import GroupNames from '../components/GroupNames'
import { MaterialList, MessageList } from '../components/GroupPosts'
import MyTasks from '../components/MyTasks'
import MyTutor from '../components/MyTutor'
import PageSEO from '../components/PageSEO'
import SectionTabs from '../components/SectionTabs'
import WeekView from '../components/WeekView'
import { useGroupFeed } from '../hooks/useGroupFeed'
import { useOwnChanges } from '../hooks/useOwnChanges'
import { useGroupTutor, useMyGroup, useTimetables } from '../hooks/useTimetable'
import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import { sortMyTasks } from '../utils/cabinet'
import { toDateKey } from '../utils/eventTime'
import { areExamsNear, getTimetableOn, setMyGroup, splitExams } from '../utils/timetable'
import { getMapPath, getRoomBlock } from '../utils/venue'
import '../styles/events-wall.css'
import '../styles/timetable.css'

const KINDS = ['group', 'teacher', 'room']
const GROUP_TABS = ['tasks', 'files', 'messages']
const LIST_TITLES = { group: 'timetable.groups', teacher: 'timetable.teachers', room: 'timetable.rooms' }

/** Every group, teacher and room, narrowed down by typing. */
function Finder({ timetable, title, onPick, onBack }) {
  const { t } = useI18n()
  const [kind, setKind] = useState('group')
  const [query, setQuery] = useState('')
  const text = query.trim().toLowerCase().replace(/\s+/g, ' ')

  const lists = useMemo(() => {
    const rows = (names, getKey) => [...new Set(names.map(getKey))].map((key) => names.filter((name) => getKey(name) === key))
    const matching = (names) => names.filter((name) => name.toLowerCase().includes(text) || name.toLowerCase().replaceAll('-', '').includes(text))
    return {
      group: matching(timetable.groups.map((group) => group.name)),
      teacher: [matching(timetable.teachers)].filter((row) => row.length),
      room: rows(matching(timetable.rooms.map((room) => room.name)), (name) => getRoomBlock(name)),
    }
  }, [text, timetable])
  const shownKinds = text ? KINDS.filter((item) => lists[item].length) : [kind]

  return (
    <section className="tt-finder">
      <div className="tt-finder__head">
        <h1>{title}</h1>
        {onBack ? (
          <button type="button" className="button button--outline button--small" onClick={onBack}>
            {t('timetable.back')}
          </button>
        ) : null}
      </div>
      <div className="tt-finder__tools">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('timetable.search')}
          aria-label={t('timetable.search')}
        />
        {text ? null : (
          <div className="segmented">
            {KINDS.map((item) => (
              <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>
                {t(LIST_TITLES[item])}
              </button>
            ))}
          </div>
        )}
      </div>
      {shownKinds.length ? null : <p className="tt-quiet">{t('timetable.nothingFound')}</p>}
      {shownKinds.map((item) => (
        <div key={item} className={`tt-names tt-names--${item}`}>
          {text ? <h2>{t(LIST_TITLES[item])}</h2> : null}
          {item === 'group' ? (
            <GroupNames names={lists.group} onPick={(name) => onPick(item, name)} />
          ) : (
            lists[item].map((row) => (
              <ul key={row[0]}>
                {row.map((name) => (
                  <li key={name}>
                    <button type="button" onClick={() => onPick(item, name)}>
                      {name}
                    </button>
                  </li>
                ))}
              </ul>
            ))
          )}
        </div>
      ))}
    </section>
  )
}

/** What was sent to the student's own group, one section at a time. */
function GroupSection({ tab, feed }) {
  const { t } = useI18n()
  const { posts } = feed
  if (feed.hasFailed) {
    return (
      <div className="tt-empty" role="alert">
        <p>{t('cabinet.errors.failed')}</p>
        <button type="button" className="button button--outline button--small" onClick={feed.retry}>
          {t('common.retry')}
        </button>
      </div>
    )
  }
  if (!feed.isLoaded) return <div className="tt-loading" role="status" aria-label={t('common.loadingPage')} />
  if (tab === 'tasks') return <MyTasks tasks={posts.filter((post) => post.kind === 'task')} onAnswer={feed.setAnswer} />
  if (tab === 'files') return <MaterialList materials={posts.filter((post) => post.kind === 'material')} />
  return <MessageList messages={posts.filter((post) => post.kind === 'message' || post.kind === 'change')} getOnSeen={feed.getOnSeen} />
}

function Schedule({ timetables, selection, teacherName, myGroup, isSignedIn, groupVersion, tutor, events, onFind }) {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const [visitorParts, setVisitorParts] = useState([])
  const { lessons, exams } = useMemo(() => splitExams(timetables), [timetables])
  const [showsExams, setShowsExams] = useState(() => areExamsNear(exams, new Date()))

  const isMine = selection.kind === 'group' && selection.name === myGroup?.name
  const myTutor = useGroupTutor(tutor, myGroup?.name)
  const parts = isMine ? myGroup.parts : visitorParts
  const seats = selection.kind === 'room' ? timetables.at(-1).rooms.find((room) => room.name === selection.name)?.seats : null

  const feed = useGroupFeed(isMine && isSignedIn ? selection.name : '', groupVersion)
  const isOwnLessons = selection.kind === 'teacher' && selection.name === teacherName
  const ownChanges = useOwnChanges(isOwnLessons)
  const changes = ownChanges ?? feed.posts.filter((post) => post.kind === 'change')
  const homeName = teacherName || myGroup?.name
  const linkedTab = isMine && isSignedIn && GROUP_TABS.includes(searchParams.get('tab')) ? searchParams.get('tab') : 'timetable'
  // On a phone the tabs come first, and the other sections start right under them.
  const isPhone = useIsPhone()
  const openTasks = sortMyTasks(feed.posts.filter((post) => post.kind === 'task')).todo.length

  function pickPart(choice, part) {
    const others = parts.filter((item) => !choice.includes(item))
    const next = parts.includes(part) ? others : [...others, part]
    if (isMine) setMyGroup({ ...myGroup, parts: next })
    else setVisitorParts(next)
  }

  function makeMine() {
    setMyGroup({ name: selection.name, parts: visitorParts })
    setSearchParams({}, { replace: true })
  }

  return (
    <>
      {isPhone && linkedTab !== 'timetable' ? (
        <h1 className="sr-only">{selection.name}</h1>
      ) : (
        <>
          <header className="tt-head">
            <h1>{selection.name}</h1>
            {seats ? <span className="tt-quiet">{t('timetable.seats', { count: seats })}</span> : null}
            <div className="tt-head__actions">
              {selection.kind === 'room' && getRoomBlock(selection.name) ? (
                <Link to={getMapPath(selection.name)} className="button button--outline button--small">
                  {t('timetable.showIn3d')}
                </Link>
              ) : null}
              {selection.kind === 'group' && !isMine && !teacherName ? (
                <button type="button" className="button button--primary button--small" onClick={makeMine}>
                  {t('timetable.makeMine')}
                </button>
              ) : null}
              {homeName && !isMine && !isOwnLessons ? (
                <Link to="/timetable" className="button button--outline button--small">
                  {teacherName ? t('timetable.toMyLessons') : t('timetable.toMine', { name: homeName })}
                </Link>
              ) : null}
              <button type="button" className="button button--outline button--small" onClick={onFind}>
                {t('timetable.change')}
              </button>
            </div>
          </header>
          {isMine && myTutor ? <MyTutor tutor={myTutor} /> : null}
        </>
      )}

      {/* The other sections appear once somebody has sent something to the group. */}
      {feed.posts.length || linkedTab !== 'timetable' ? (
        <SectionTabs
          label={t('cabinet.sections')}
          value={linkedTab}
          onChange={(tab) => setSearchParams(tab === 'timetable' ? {} : { tab }, { replace: true })}
          tabs={[
            { value: 'timetable', label: t('cabinet.tabs.timetable') },
            { value: 'tasks', label: t('cabinet.tabs.tasks'), count: openTasks },
            { value: 'files', label: t('cabinet.tabs.files') },
            { value: 'messages', label: t('cabinet.tabs.messages'), count: feed.newCount },
          ]}
        />
      ) : null}

      {linkedTab === 'timetable' ? (
        <>
          {exams.length ? (
            <div className="segmented tt-kinds" role="group" aria-label={t('timetable.title')}>
              <button type="button" aria-pressed={!showsExams} onClick={() => setShowsExams(false)}>
                {t('timetable.lessons')}
              </button>
              <button type="button" aria-pressed={showsExams} onClick={() => setShowsExams(true)}>
                {t('timetable.exams')}
              </button>
            </div>
          ) : null}
          <WeekView
            key={showsExams ? 'exams' : 'lessons'}
            timetables={showsExams ? exams : lessons}
            overText={showsExams ? t('timetable.examsOver') : undefined}
            selection={{ ...selection, parts }}
            events={isMine ? events.filter((event) => event.isJoined) : undefined}
            changes={changes}
            onPickPart={selection.kind === 'group' ? pickPart : undefined}
          />
        </>
      ) : (
        <GroupSection tab={linkedTab} feed={feed} />
      )}
    </>
  )
}

/** The timetable of any group, professor or room; it opens with the person's own. */
function TimetablePage({ events, isSignedIn, groupVersion, tutor, teacherName }) {
  const { t } = useI18n()
  const [searchParams, setSearchParams] = useSearchParams()
  const { timetables, hasFailed, retry } = useTimetables()
  const myGroup = useMyGroup()
  const [isFinding, setIsFinding] = useState(false)

  const linkedKind = KINDS.find((kind) => searchParams.get(kind))
  const linkedName = linkedKind ? searchParams.get(linkedKind) : ''
  const kind = linkedKind ?? (teacherName ? 'teacher' : 'group')
  const name = linkedName || teacherName || myGroup?.name || ''
  const selection = useMemo(() => (name ? { kind, name } : null), [kind, name])

  function handlePick(pickedKind, pickedName) {
    setIsFinding(false)
    window.scrollTo(0, 0)
    // The first group a visitor opens is their own. People who are signed in have
    // already told us theirs, or that they have none.
    const isFirst = pickedKind === 'group' && !myGroup && !isSignedIn
    if (isFirst) setMyGroup({ name: pickedName, parts: [] })
    const isOwn = isFirst || (!teacherName && pickedKind === 'group' && myGroup?.name === pickedName)
    setSearchParams(isOwn ? {} : { [pickedKind]: pickedName })
  }

  return (
    <div className="tt-page">
      <PageSEO title={t('timetable.title')} description={t('timetable.description')} path="/timetable" />
      {hasFailed ? (
        <section className="wall-message">
          <h1>{t('timetable.loadFailed')}</h1>
          <button type="button" className="button button--primary" onClick={retry}>
            {t('common.retry')}
          </button>
        </section>
      ) : !timetables ? (
        <div className="tt-loading" role="status">
          {t('common.loadingPage')}
        </div>
      ) : !timetables.length ? (
        <section className="wall-message">
          <h1>{t('timetable.title')}</h1>
          <p>{t('timetable.noTimetable')}</p>
        </section>
      ) : isFinding || !selection ? (
        <Finder
          timetable={getTimetableOn(timetables, toDateKey(new Date())) ?? timetables.at(-1)}
          title={t(selection || isSignedIn ? 'timetable.findTitle' : 'timetable.pickTitle')}
          onPick={handlePick}
          onBack={selection ? () => setIsFinding(false) : null}
        />
      ) : (
        <Schedule
          key={`${kind}-${name}`}
          timetables={timetables}
          selection={selection}
          teacherName={teacherName}
          myGroup={myGroup}
          isSignedIn={isSignedIn}
          groupVersion={groupVersion}
          tutor={tutor}
          events={events}
          onFind={() => {
            window.scrollTo(0, 0)
            setIsFinding(true)
          }}
        />
      )}
    </div>
  )
}

export default TimetablePage
