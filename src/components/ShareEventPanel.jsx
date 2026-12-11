import { useState } from 'react'
import QRCode from 'qrcode'

const SITE_URL = 'https://www.eventajou.uz'
const TIME_ZONE = 'Asia/Tashkent'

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

function ShareEventPanel({ event }) {
  const [copied, setCopied] = useState(false)
  const [qrDataUrl, setQrDataUrl] = useState('')

  const eventUrl = `${SITE_URL}/events/${event.id}`
  const shareText = `${event.title} · ${event.date || event.eventDate}${event.location ? ` · ${event.location}` : ''}`
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(eventUrl)}&text=${encodeURIComponent(shareText)}`
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(eventUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', eventUrl)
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
    <section className="share-panel" aria-label="Share this event">
      <h2 className="share-panel__title">Share this event</h2>
      <div className="share-panel__buttons">
        {canNativeShare ? (
          <button type="button" className="share-panel__button share-panel__button--primary" onClick={handleNativeShare}>
            Share…
          </button>
        ) : null}
        <a className="share-panel__button share-panel__button--telegram" href={telegramUrl} target="_blank" rel="noopener noreferrer">
          Telegram
        </a>
        <button type="button" className="share-panel__button" onClick={handleCopy}>
          {copied ? 'Link copied' : 'Copy link'}
        </button>
        <a className="share-panel__button" href={googleCalendarUrl(event, eventUrl)} target="_blank" rel="noopener noreferrer">
          Google Calendar
        </a>
        <button type="button" className="share-panel__button" onClick={() => downloadIcs(event, eventUrl)}>
          Add to calendar (.ics)
        </button>
        <button type="button" className="share-panel__button" onClick={handleToggleQr} aria-expanded={Boolean(qrDataUrl)}>
          {qrDataUrl ? 'Hide QR code' : 'QR code for posters'}
        </button>
      </div>

      {qrDataUrl ? (
        <div className="share-panel__qr">
          <img src={qrDataUrl} alt={`QR code linking to ${event.title}`} width="200" height="200" />
          <a className="share-panel__button" href={qrDataUrl} download={`aem-event-${event.id}-qr.png`}>
            Download QR (PNG)
          </a>
        </div>
      ) : null}
    </section>
  )
}

export default ShareEventPanel
