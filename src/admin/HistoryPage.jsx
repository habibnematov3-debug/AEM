import { useCallback, useEffect, useState } from 'react'

import { fetchAdminHistory } from '../api/aemApi'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { toDateKey } from '../utils/eventTime'
import { useAdmin } from './AdminContext'
import { PageHead } from './parts'

const KNOWN = [
  'event_approved',
  'event_rejected',
  'event_deleted',
  'event_edited',
  'participant_removed',
  'broadcast_sent',
  'broadcast_scheduled',
  'broadcast_cancelled',
  'teacher_confirmed',
  'teacher_rejected',
  'teacher_removed',
  'curator_assigned',
  'curator_removed',
  'curator_rejected',
  'survey_sent',
  'survey_deleted',
]

function describe(row, t) {
  const { details } = row
  const values = {
    admin: row.adminName,
    title: details.title ?? details.event_title ?? '',
    user: details.name ?? details.user_name ?? '',
    teacher: details.teacher ?? '',
    groups: details.groups ?? '',
    action: row.action,
  }
  let key = KNOWN.includes(row.action) ? row.action : 'other'
  if (row.action === 'user_role_changed') {
    if (details.role === 'super_admin') key = 'made_super_admin'
    else if (details.previous_role === 'super_admin') key = 'removed_super_admin'
    else key = details.role === 'admin' ? 'made_admin' : 'removed_admin'
  }
  if (row.action === 'user_status_changed') key = details.is_active ? 'unblocked' : 'blocked'
  return t(`admin.history.${key}`, values)
}

function groupByDay(rows) {
  const days = new Map()
  for (const row of rows) {
    const day = toDateKey(new Date(row.createdAt))
    days.set(day, [...(days.get(day) ?? []), row])
  }
  return [...days]
}

function HistoryPage() {
  const { languageCode, t } = useI18n()
  const { events, openEvent } = useAdmin()
  const [rows, setRows] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)

  const load = useCallback(() => {
    fetchAdminHistory()
      .then((list) => {
        setRows(list)
        setHasFailed(false)
      })
      .catch(() => setHasFailed(true))
  }, [])
  useEffect(load, [load])

  const days = groupByDay(rows ?? [])

  return (
    <>
      <PageHead title={t('admin.history.title')} />
      {hasFailed ? (
        <div className="adm-failed" role="alert">
          <span>{t('admin.loadError')}</span>
          <button type="button" className="adm-button" onClick={load}>
            {t('admin.retry')}
          </button>
        </div>
      ) : !rows ? (
        <div className="adm-skeleton" aria-label={t('common.loadingPage')} />
      ) : days.length ? (
        days.map(([day, dayRows]) => (
          <section key={day} className="adm-section">
            <h2>{formatDisplayDate(`${day}T00:00:00`, languageCode, { day: 'numeric', month: 'long' })}</h2>
            <ul className="adm-log">
              {dayRows.map((row) => {
                const event = row.targetType === 'event' ? events?.find((item) => item.id === row.targetId) : null
                return (
                  <li key={row.id}>
                    <time dateTime={row.createdAt}>
                      {new Date(row.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
                    </time>
                    <span>
                      {event ? (
                        <button type="button" className="adm-link" onClick={() => openEvent(event.id)}>
                          {describe(row, t)}
                        </button>
                      ) : (
                        describe(row, t)
                      )}
                      {row.reason ? <span className="adm-quiet">{row.reason}</span> : null}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      ) : (
        <p className="adm-empty">{t('admin.history.empty')}</p>
      )}
    </>
  )
}

export default HistoryPage
