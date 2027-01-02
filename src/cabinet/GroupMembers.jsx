import { useNavigate } from 'react-router-dom'

import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import { downloadCsv } from '../utils/csv'
import { toDateKey } from '../utils/eventTime'
import CardMenu from './CardMenu'

/** The people who chose the group, those to be confirmed first, and how active they are. */
function GroupMembers({ groupName, members, onConfirm, onRemove }) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const waiting = members.filter((member) => !member.isConfirmed)
  const sorted = [...waiting, ...members.filter((member) => member.isConfirmed)]
  if (!members.length) return <p className="tt-empty">{t('cabinet.group.empty')}</p>

  function handleReport() {
    const columns = ['name', 'email', 'status', 'joined', 'came', 'events']
    downloadCsv(`${groupName}-${toDateKey(new Date())}.csv`, [
      columns.map((column) => t(`cabinet.group.columns.${column}`)),
      ...members.map((member) => [
        member.name,
        member.email,
        member.isConfirmed ? t('cabinet.group.confirmed') : '',
        member.events.length,
        member.events.filter((event) => event.came).length,
        member.events.map((event) => event.title).join(', '),
      ]),
    ])
  }

  return (
    <section className="cab-panel">
      <div className="cab-panel__head">
        <h2>{t('cabinet.students', { count: members.length })}</h2>
        {isPhone ? (
          <CardMenu
            title={groupName}
            items={[
              { label: t('cabinet.group.timetable'), onClick: () => navigate(`/timetable?${new URLSearchParams({ group: groupName })}`) },
              { label: t('cabinet.group.report'), onClick: handleReport },
            ]}
          />
        ) : (
          <button type="button" className="cab-link" onClick={handleReport}>
            {t('cabinet.group.report')}
          </button>
        )}
      </div>
      {waiting.length ? (
        <div className="cab-notify">
          <span>{t('cabinet.group.unconfirmed', { count: waiting.length })}</span>
          <button type="button" className="button button--primary button--small" onClick={() => onConfirm(waiting.map((member) => member.id))}>
            {t('cabinet.group.confirmAll')}
          </button>
        </div>
      ) : null}
      <ul className="cab-members">
        {sorted.map((member) => (
          <li key={member.id}>
            <div className="cab-members__who">
              <strong>
                {member.name}
                {member.parts.length ? <em>{member.parts.join(', ')}</em> : null}
              </strong>
              <span>{member.email}</span>
            </div>
            <span className={member.events.length ? 'cab-members__events' : 'cab-members__events cab-members__events--none'}>
              {member.events.length
                ? t('cabinet.group.attendance', { joined: member.events.length, came: member.events.filter((event) => event.came).length })
                : t('cabinet.group.noEvents')}
            </span>
            <div className="cab-members__actions">
              {member.isConfirmed ? (
                <span className="cab-ok">{t('cabinet.group.confirmed')}</span>
              ) : (
                <button type="button" className="cab-link" onClick={() => onConfirm([member.id])}>
                  {t('cabinet.group.confirm')}
                </button>
              )}
              {isPhone ? (
                <CardMenu title={member.name} items={[{ label: t('cabinet.group.remove'), onClick: () => onRemove(member), isDanger: true }]} />
              ) : (
                <button type="button" className="cab-link cab-link--quiet" onClick={() => onRemove(member)} aria-label={`${t('cabinet.group.remove')}: ${member.name}`}>
                  {t('cabinet.group.remove')}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default GroupMembers
