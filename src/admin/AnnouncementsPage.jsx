import { useCallback, useEffect, useState } from 'react'

import {
  cancelAdminBroadcast,
  createAdminBroadcast,
  fetchAdminBroadcastDetail,
  fetchAdminBroadcasts,
  sendAdminReminderBatch,
} from '../api/aemApi'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'
import { useAdmin } from './AdminContext'
import { PageHead } from './parts'

const AUDIENCES = ['all', 'students', 'organizers', 'admins']
const GMAIL_WARNING_FROM = 400
const EMPTY = { subject: '', body: '', audience: 'all', isImportant: false, when: 'now', time: '' }

function useDateTime() {
  const { languageCode } = useI18n()
  return (value) => {
    const time = new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
    return `${formatDisplayDate(value, languageCode, { day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`
  }
}

function HistoryItem({ item, onCancel }) {
  const { t } = useI18n()
  const dateTime = useDateTime()
  const [readPercent, setReadPercent] = useState(null)

  useEffect(() => {
    if (item.status !== 'sent') return undefined
    let isCurrent = true
    fetchAdminBroadcastDetail(item.id)
      .then(({ analytics }) => {
        if (isCurrent && analytics.deliveries) {
          setReadPercent(Math.round((analytics.readReceipts / analytics.deliveries) * 100))
        }
      })
      .catch(() => {})
    return () => {
      isCurrent = false
    }
  }, [item.id, item.status])

  const facts = [
    t(`admin.ann.${item.recipientFilter}`),
    dateTime(item.sentAt || item.scheduledAt || item.createdAt),
    ...(item.status === 'sent'
      ? [t('admin.ann.reached', { count: item.recipientCount }), t('admin.ann.emails', { count: item.emailDeliveredCount })]
      : []),
    ...(readPercent === null ? [] : [t('admin.ann.read', { percent: readPercent })]),
  ]

  return (
    <li>
      <details>
        <summary>
          <strong>{item.subject}</strong>
          <span className={`adm-tag adm-tag--ann-${item.status}`}>{t(`admin.ann.status.${item.status}`)}</span>
          <span className="adm-quiet">{facts.join(', ')}</span>
        </summary>
        <p className="adm-pre">{item.body}</p>
      </details>
      {item.status === 'scheduled' ? (
        <button type="button" className="adm-button adm-button--danger-quiet" onClick={() => onCancel(item)}>
          {t('admin.ann.cancelSend')}
        </button>
      ) : null}
    </li>
  )
}

function AnnouncementsPage() {
  const { t } = useI18n()
  const { ask, attempt, say } = useAdmin()
  const [data, setData] = useState(null)
  const [hasFailed, setHasFailed] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [isBusy, setIsBusy] = useState(false)

  const load = useCallback(
    () =>
      fetchAdminBroadcasts()
        .then((result) => {
          setData(result)
          setHasFailed(false)
        })
        .catch(() => setHasFailed(true)),
    [],
  )
  useEffect(() => {
    load()
  }, [load])

  const audience = data?.audience ?? {}
  const count = audience[form.audience] ?? 0
  const isLater = form.when === 'later'
  const set = (field) => (event) => {
    const { type, checked, value } = event.target
    setError('')
    setForm((current) => ({ ...current, [field]: type === 'checkbox' ? checked : value }))
  }

  async function send() {
    setIsBusy(true)
    try {
      const result = await createAdminBroadcast({
        subject: form.subject.trim(),
        body: form.body.trim(),
        recipientFilter: form.audience,
        priority: form.isImportant ? 'high' : 'normal',
        scheduledAt: isLater ? new Date(form.time).toISOString() : null,
      })
      if (result.status === 'failed') {
        say(t('admin.ann.notDelivered'), true)
      } else {
        setForm(EMPTY)
        say(t(isLater ? 'admin.ann.scheduled' : 'admin.ann.sent'))
      }
      await load()
    } catch (sendError) {
      setError(sendError.status === 429 ? t('admin.ann.wait') : sendError.message || t('admin.failed'))
    } finally {
      setIsBusy(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!form.subject.trim() || !form.body.trim()) {
      setError(t('admin.ann.fill'))
      return
    }
    if (isLater) {
      if (!(new Date(form.time).getTime() > Date.now())) setError(t('admin.ann.pickTime'))
      else send()
      return
    }
    ask({
      title: t('admin.ann.confirmTitle', { count }),
      text: <p>{t('admin.ann.confirmText')}</p>,
      action: t('admin.ann.send', { count }),
      onConfirm: send,
    })
  }

  function handleCancel(item) {
    ask({
      title: t('admin.ann.cancelTitle', { title: item.subject }),
      text: <p>{t('admin.ann.cancelText')}</p>,
      action: t('admin.ann.cancelSend'),
      danger: true,
      onConfirm: () =>
        attempt(async () => {
          await cancelAdminBroadcast(item.id)
          say(t('admin.ann.cancelled'))
          await load()
        }),
    })
  }

  async function handleRemind() {
    setIsBusy(true)
    await attempt(async () => {
      const result = await sendAdminReminderBatch({ hoursAhead: 24 })
      say(t('admin.ann.reminded', { count: result.sentCount }))
    })
    setIsBusy(false)
  }

  return (
    <>
      <PageHead title={t('admin.ann.title')} />

      {hasFailed ? (
        <div className="adm-failed" role="alert">
          <span>{t('admin.loadError')}</span>
          <button type="button" className="adm-button" onClick={load}>
            {t('admin.retry')}
          </button>
        </div>
      ) : null}

      <div className="adm-compose">
        <form className="adm-form" onSubmit={handleSubmit} noValidate>
          <fieldset>
            <legend>{t('admin.ann.to')}</legend>
            <div className="adm-choices">
              {AUDIENCES.filter((key) => key === 'all' || audience[key]).map((key) => (
                <label key={key}>
                  <input type="radio" name="audience" value={key} checked={form.audience === key} onChange={set('audience')} />
                  {t(`admin.ann.${key}`)} <span>{audience[key] ?? ''}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            {t('admin.ann.subject')}
            <input type="text" maxLength={200} value={form.subject} onChange={set('subject')} />
          </label>
          <label>
            {t('admin.ann.body')}
            <textarea rows={6} maxLength={20000} value={form.body} onChange={set('body')} />
          </label>
          <label className="adm-form__check">
            <input type="checkbox" checked={form.isImportant} onChange={set('isImportant')} />
            {t('admin.ann.important')}
          </label>
          <fieldset>
            <legend>{t('admin.ann.when')}</legend>
            <div className="adm-choices">
              {['now', 'later'].map((key) => (
                <label key={key}>
                  <input type="radio" name="when" value={key} checked={form.when === key} onChange={set('when')} />
                  {t(`admin.ann.${key}`)}
                </label>
              ))}
            </div>
          </fieldset>
          {isLater ? (
            <label>
              {t('admin.ann.time')}
              <input type="datetime-local" value={form.time} onChange={set('time')} />
              <span className="adm-quiet">{t('admin.ann.timeNote')}</span>
            </label>
          ) : null}
          {count > GMAIL_WARNING_FROM ? <p className="adm-warning">{t('admin.ann.gmailLimit')}</p> : null}
          {error ? (
            <p className="adm-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="adm-button adm-button--primary" disabled={isBusy || !count}>
            {isBusy ? t('admin.ann.sending') : t(isLater ? 'admin.ann.schedule' : 'admin.ann.send', { count })}
          </button>
        </form>

        <aside className={form.subject.trim() || form.body.trim() ? 'adm-preview' : 'adm-preview adm-preview--empty'} aria-label={t('admin.ann.preview')}>
          <h2>{t('admin.ann.preview')}</h2>
          <div className="adm-preview__card">
            <strong>
              {form.isImportant ? `${t('admin.ann.importantPrefix')} ` : ''}
              {form.subject.trim() || t('admin.ann.previewSubject')}
            </strong>
            <p className="adm-pre">{form.body.trim() || t('admin.ann.previewBody')}</p>
          </div>
        </aside>
      </div>

      <section className="adm-section">
        <h2>{t('admin.ann.history')}</h2>
        {!data ? (
          <p className="adm-quiet">{hasFailed ? '' : t('common.loadingPage')}</p>
        ) : data.broadcasts.length ? (
          <ul className="adm-sent">
            {data.broadcasts.map((item) => (
              <HistoryItem key={item.id} item={item} onCancel={handleCancel} />
            ))}
          </ul>
        ) : (
          <p className="adm-quiet">{t('admin.ann.historyEmpty')}</p>
        )}
      </section>

      <section className="adm-section">
        <h2>{t('admin.ann.remindTitle')}</h2>
        <button type="button" className="adm-button" disabled={isBusy} onClick={handleRemind}>
          {t('admin.ann.remind')}
        </button>
      </section>
    </>
  )
}

export default AnnouncementsPage
