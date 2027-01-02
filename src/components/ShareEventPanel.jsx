import { useState } from 'react'
import QRCode from 'qrcode'

import { useIsPhone } from '../hooks/useIsPhone'
import { formatDisplayDate } from '../i18n/formatDate'
import { useI18n } from '../i18n/LanguageContext'

const SITE_URL = 'https://www.eventajou.uz'
const TIME_ZONE = 'Asia/Tashkent'
const BUTTON = 'button button--outline button--small'

function compactDate(isoDate) {
  return (isoDate || '').replaceAll('-', '')
}

function compactTime(time) {
  const [h = '00', m = '00', s = '00'] = (time || '').split(':')
  return `${h.padStart(2, '0')}${m.padStart(2, '0')}${s.padStart(2, '0')}`
}

function calendarStamp(event, which) {
  const time = which === 'end' ? event.endTime || event.startTime : event.startTime
  return `${compactDate(event.eventDate)}T${compactTime(time)}`
}

function googleCalendarUrl(event, eventUrl) {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${calendarStamp(event, 'start')}/${calendarStamp(event, 'end')}`,
    ctz: TIME_ZONE,
    location: event.location || '',
    details: `${event.description || ''}\n\n${eventUrl}`.trim(),
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

function escapeIcs(text) {
  return (text || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`)
}

function downloadIcs(event, eventUrl) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AEM//Ajou Event Manager//EN',
    'BEGIN:VEVENT',
    `UID:aem-event-${event.id}@eventajou.uz`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART;TZID=${TIME_ZONE}:${calendarStamp(event, 'start')}`,
    `DTEND;TZID=${TIME_ZONE}:${calendarStamp(event, 'end')}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `LOCATION:${escapeIcs(event.location)}`,
    `DESCRIPTION:${escapeIcs(`${event.description || ''}\n\n${eventUrl}`)}`,
    `URL:${eventUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${(event.title || 'event').replace(/[^\w-]+/g, '-').toLowerCase()}.ics`
  link.click()
  URL.revokeObjectURL(link.href)
}

function ShareEventPanel({ event, withQr = false }) {
  const { languageCode, t } = useI18n()
  const isPhone = useIsPhone()
  const [copied, setCopied] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')

  const eventUrl = `${SITE_URL}/events/${event.id}`
  const dateText = formatDisplayDate(`${event.eventDate}T00:00:00`, languageCode, { day: 'numeric', month: 'long' })
  const shareText = [event.title, dateText, event.location].filter(Boolean).join(', ')
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(eventUrl)}&text=${encodeURIComponent(shareText)}`
  const canNativeShare = typeof navigator.share === 'function'
  // A phone has its own list of apps to share with and one calendar.
  const isShort = isPhone && canNativeShare
  const isApple = /iPhone|iPad|Macintosh/.test(navigator.userAgent)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(eventUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt(t('share.copyPrompt'), eventUrl)
    }
  }

  async function handleNativeShare() {
    try {
      await navigator.share({ title: event.title, text: shareText, url: eventUrl })
    } catch {
      // The user closed the share sheet; nothing to do.
    }
  }

  async function handleToggleQr() {
    if (qrDataUrl) {
      setQrDataUrl('')
      return
    }
    const dataUrl = await QRCode.toDataURL(eventUrl, { width: 512, margin: 2 })
    setQrDataUrl(dataUrl)
  }

  return (
    <section className="share-panel" aria-label={t('share.title')}>
      <div className="share-panel__buttons">
        {canNativeShare ? (
          <button type="button" className={BUTTON} onClick={handleNativeShare}>
            {t('share.native')}
          </button>
        ) : null}
        {isShort ? null : (
          <>
            <a className={BUTTON} href={telegramUrl} target="_blank" rel="noopener noreferrer">
              {t('share.telegram')}
            </a>
            <button type="button" className={BUTTON} onClick={handleCopy}>
              {copied ? t('share.copied') : t('share.copy')}
            </button>
          </>
        )}
        {isPhone && isApple ? null : (
          <a className={BUTTON} href={googleCalendarUrl(event, eventUrl)} target="_blank" rel="noopener noreferrer">
            {t(isPhone ? 'share.calendar' : 'share.google')}
          </a>
        )}
        {isPhone && !isApple ? null : (
          <button type="button" className={BUTTON} onClick={() => downloadIcs(event, eventUrl)}>
            {t(isPhone ? 'share.calendar' : 'share.ics')}
          </button>
        )}
        {withQr ? (
          <button
            type="button"
            className={BUTTON}
            onClick={handleToggleQr}
            aria-expanded={Boolean(qrDataUrl)}
          >
            {qrDataUrl ? t('share.hideQr') : t('share.showQr')}
          </button>
        ) : null}
      </div>

      {qrDataUrl ? (
        <div className="share-panel__qr">
          <img src={qrDataUrl} alt={t('share.qrAlt', { title: event.title })} width="200" height="200" />
          <a className={BUTTON} href={qrDataUrl} download={`aem-event-${event.id}-qr.png`}>
            {t('share.downloadQr')}
          </a>
        </div>
      ) : null}
    </section>
  )
}

export default ShareEventPanel
