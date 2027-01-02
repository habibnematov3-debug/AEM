import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { confirmGroupMembers, fetchGroupMembers, removeGroupMember } from '../api/cabinetApi'
import { MessageList } from '../components/GroupPosts'
import SectionTabs from '../components/SectionTabs'
import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import SurveyDesk from '../surveys/SurveyDesk'
import { getErrorText } from '../utils/cabinet'
import FormWindow from './FormWindow'
import GroupEvents from './GroupEvents'
import GroupMembers from './GroupMembers'
import MessageReaders from './MessageReaders'
import PostForm from './PostForm'
import QuickActions from './QuickActions'
import TutorHome from './TutorHome'

const TABS = ['home', 'group', 'messages', 'surveys', 'events']
// Five names do not fit a phone: there surveys are a page opened from the first one.
const PHONE_TABS = TABS.filter((name) => name !== 'surveys')

/** The first page for all groups of a tutor; the people, messages and events of one. */
function CuratorCabinet({ user, isBoth, groups, groupName, onChangeGroup, onOpenGroup, tab: linkedTab, onChangeTab, onOpenSection, postId, onOpenMessage, surveyId, onOpenSurvey, timetables, events, cabinet, renderOwnActions, say }) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  const { posts, memberCounts } = cabinet.data
  const [loaded, setLoaded] = useState({ groupName: '', members: null })
  const [hasFailed, setHasFailed] = useState(false)
  const [form, setForm] = useState(null)
  const [invited, setInvited] = useState(null)
  const [leaving, setLeaving] = useState(null)
  const tab = TABS.includes(linkedTab) ? linkedTab : 'home'
  const isAboutAll = tab === 'home' || tab === 'surveys'
  const members = loaded.groupName === groupName ? loaded.members : null

  const load = useCallback(() => {
    fetchGroupMembers(groupName)
      .then((list) => {
        setLoaded({ groupName, members: list })
        setHasFailed(false)
      })
      .catch(() => setHasFailed(true))
  }, [groupName])
  useEffect(load, [load])

  const messages = posts.filter((post) => post.kind === 'message' && post.audience.some((item) => item.name === groupName))
  const audience = useMemo(() => groups.map((name) => ({ name, part: '' })), [groups])

  async function save(post, id) {
    await cabinet.save(post, id)
    say(t(id ? 'cabinet.saved' : 'cabinet.sent'))
  }

  async function confirm(ids) {
    try {
      setLoaded({ groupName, members: await confirmGroupMembers(groupName, ids) })
    } catch (error) {
      say(getErrorText(t, error), true)
    }
  }

  return (
    <>
      <div className="cab-bar">
        {isPhone && tab === 'surveys' ? null : (
          <SectionTabs
            label={t('cabinet.sections')}
            value={tab}
            onChange={onChangeTab}
            tabs={(isPhone ? PHONE_TABS : TABS).map((value) => ({ value, label: t(`cabinet.tabs.${value}`) }))}
          />
        )}
        {tab === 'surveys' ? (
          surveyId ? null : (
            <button type="button" className="button button--primary" onClick={() => onOpenSurvey('new')}>
              {t('surveys.staff.add')}
            </button>
          )
        ) : tab === 'messages' || (tab === 'home' && !isPhone) ? (
          <button type="button" className="button button--primary" data-tour="write" onClick={() => setForm({})}>
            {t('cabinet.messages.add')}
          </button>
        ) : isPhone ? null : (
          <Link to={`/timetable?${new URLSearchParams({ group: groupName })}`} className="button button--outline">
            {t('cabinet.group.timetable')}
          </Link>
        )}
      </div>

      {groups.length > 1 && !isAboutAll ? (
        <div className="cab-chips" role="group" aria-label={t('cabinet.group.pick')}>
          {groups.map((name) => (
            <button key={name} type="button" aria-pressed={name === groupName} onClick={() => onChangeGroup(name)}>
              {name}
            </button>
          ))}
        </div>
      ) : null}

      {isPhone && tab === 'home' ? <QuickActions actions={{ message: () => setForm({}), survey: () => onOpenSection('surveys') }} /> : null}
      {tab === 'home' ? (
        <TutorHome user={user} isBoth={isBoth} groups={groups} posts={posts} timetables={timetables} onOpenGroup={onOpenGroup} onOpenMessage={onOpenMessage} onOpenSurvey={onOpenSurvey} />
      ) : tab === 'surveys' ? (
        <SurveyDesk role="curator" audience={audience} memberCounts={memberCounts} openId={surveyId} onOpen={onOpenSurvey} say={say} />
      ) : tab === 'messages' ? (
        <MessageList
          messages={messages}
          isOwn
          renderActions={(post) => renderOwnActions(post, post.event ? null : () => setForm({ post }))}
          renderReaders={(post) =>
            post.reads?.total ? <MessageReaders post={post} isLinked={String(post.id) === postId} onReads={cabinet.setReads} say={say} /> : null
          }
        />
      ) : hasFailed ? (
        <div className="tt-empty" role="alert">
          <p>{t('cabinet.errors.failed')}</p>
          <button type="button" className="button button--outline button--small" onClick={load}>
            {t('common.retry')}
          </button>
        </div>
      ) : !members ? (
        <div className="tt-loading" role="status">
          {t('common.loadingPage')}
        </div>
      ) : tab === 'group' ? (
        <GroupMembers groupName={groupName} members={members} onConfirm={confirm} onRemove={setLeaving} />
      ) : (
        <GroupEvents members={members} events={events} messages={messages} onInvite={setInvited} />
      )}

      {form ? (
        <PostForm
          kind="message"
          post={form.post}
          teaching={[{ subject: '', groups: audience }]}
          startGroups={tab === 'home' ? audience : audience.filter((group) => group.name === groupName)}
          timetables={timetables}
          memberCounts={memberCounts}
          onSave={save}
          onClose={() => setForm(null)}
        />
      ) : null}
      {invited ? (
        <InvitationForm
          event={invited}
          groupName={groupName}
          count={memberCounts[groupName] ?? 0}
          onSend={(body) => save({ kind: 'message', eventId: Number(invited.id), body, audience: [{ name: groupName, part: '' }], files: [] })}
          onClose={() => setInvited(null)}
        />
      ) : null}
      {leaving ? (
        <FormWindow
          size="md"
          isDanger
          title={t('cabinet.group.removeTitle', { name: leaving.name, group: groupName })}
          subtitle={t('cabinet.group.removeHelp')}
          submitLabel={t('cabinet.group.remove')}
          onSubmit={async () => {
            await removeGroupMember(groupName, leaving.id)
            setLoaded({ groupName, members: members.filter((member) => member.id !== leaving.id) })
            // The number of people a message goes to has changed too.
            cabinet.reload()
            say(t('cabinet.group.removed', { name: leaving.name }))
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
    </>
  )
}

function InvitationForm({ event, groupName, count, onSend, onClose }) {
  const { t } = useI18n()
  const [body, setBody] = useState('')
  return (
    <FormWindow
      size="md"
      title={t('cabinet.events.inviteTitle', { group: groupName })}
      subtitle={event.title}
      submitLabel={t('cabinet.events.submit')}
      note={t('cabinet.willGet', { count })}
      isDirty={Boolean(body)}
      onSubmit={() => onSend(body)}
      onClose={onClose}
    >
      <label className="cab-field">
        <span className="cab-field__label">{t('cabinet.change.note')}</span>
        <textarea value={body} rows={3} maxLength={1000} placeholder={t('cabinet.change.noteHelp')} onChange={(change) => setBody(change.target.value)} />
      </label>
    </FormWindow>
  )
}

export default CuratorCabinet
