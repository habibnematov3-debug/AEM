import { useEffect, useState } from 'react'

import QRCode from 'qrcode'

import {
  buildAbsoluteCheckInResultUrl,
  fetchMyCheckInPass,
} from '../api/aemApi'
import { useI18n } from '../i18n/LanguageContext'
import { getEventStart } from '../utils/eventTime'
import Stamp from './Stamp'
import TicketShape from './TicketShape'

// Around the event the ticket looks for the check-in, to tear at the door.
const CHECK_EVERY = 10_000
const DOORS_OPEN_BEFORE = 2 * 60 * 60 * 1000

/** "09:05"; the stamp above already has the date. */
function getClock(value) {
  const date = new Date(value)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function EventCheckInPass({ event, holder, printing = false }) {
  const eventId = event.id
  const { t } = useI18n()
  const [passStatus, setPassStatus] = useState('loading')
  const [passError, setPassError] = useState('')
  const [passData, setPassData] = useState(null)
  const [qrMarkup, setQrMarkup] = useState('')
  const [qrStatus, setQrStatus] = useState('idle')
  const [copyState, setCopyState] = useState('idle')

  useEffect(() => {
    let isMounted = true

    async function loadPass() {
      setPassStatus('loading')
      setPassError('')
      setPassData(null)

      try {
        const payload = await fetchMyCheckInPass(eventId)
        if (!isMounted) {
          return
        }

        setPassData(payload)
        setPassStatus('ready')
      } catch (error) {
        if (!isMounted) {
          return
        }

        setPassError(error.message || t('eventDetails.checkInPassError'))
        setPassStatus('error')
      }
    }

    loadPass()

    return () => {
      isMounted = false
    }
  }, [eventId, t])

  const isWaiting = passStatus === 'ready' && !passData?.participation?.checkedInAt
  const opensAt = (getEventStart(event) ?? Infinity) - DOORS_OPEN_BEFORE

  useEffect(() => {
    if (!isWaiting) return undefined
    let isCurrent = true
    const id = window.setInterval(() => {
      if (document.hidden || Date.now() < opensAt) return
      fetchMyCheckInPass(eventId)
        .then((payload) => isCurrent && payload.participation?.checkedInAt && setPassData(payload))
        .catch(() => {})
    }, CHECK_EVERY)
    return () => {
      isCurrent = false
      window.clearInterval(id)
    }
  }, [eventId, isWaiting, opensAt])

  useEffect(() => {
    let isMounted = true

    async function generateQrMarkup() {
      if (!passData?.token || passData.participation?.checkedInAt) {
        setQrMarkup('')
        setQrStatus('idle')
        return
      }

      setQrStatus('loading')

      try {
        const checkInUrl = buildAbsoluteCheckInResultUrl(eventId, passData.token)
        const nextMarkup = await QRCode.toString(checkInUrl, {
          type: 'svg',
          errorCorrectionLevel: 'M',
          margin: 1,
          color: {
            dark: '#0a1f3d',
            light: '#ffffff',
          },
        })

        if (!isMounted) {
          return
        }

        setQrMarkup(nextMarkup)
        setQrStatus('ready')
      } catch {
        if (!isMounted) {
          return
        }

        setQrMarkup('')
        setQrStatus('error')
      }
    }

    generateQrMarkup()

    return () => {
      isMounted = false
    }
  }, [eventId, passData])

  async function handleCopyLink() {
    const token = passData?.token ?? ''
    if (!token || !navigator?.clipboard?.writeText) {
      return
    }

    try {
      await navigator.clipboard.writeText(buildAbsoluteCheckInResultUrl(eventId, token))
      setCopyState('copied')
      window.setTimeout(() => setCopyState('idle'), 1600)
    } catch {
      setCopyState('error')
      window.setTimeout(() => setCopyState('idle'), 1600)
    }
  }

  const checkedInAt = passData?.participation?.checkedInAt ?? ''

  return (
    <section className="event-pass" aria-live="polite">
      {passStatus === 'loading' || qrStatus === 'loading' ? (
        <p>{t('eventDetails.checkInPassLoading')}</p>
      ) : passStatus === 'error' ? (
        <p className="event-feedback event-feedback--error">{passError}</p>
      ) : (
        <>
          <TicketShape
            event={event}
            holder={holder}
            printing={printing && !checkedInAt}
            torn={Boolean(checkedInAt)}
            code={
              checkedInAt ? (
                <p className="event-pass__checked">
                  <Stamp event={event} isNew isPlain />
                  <span className="sr-only">{t('eventDetails.checkedIn')}</span>
                  {getClock(checkedInAt)}
                </p>
              ) : (
                <div
                  className="event-pass__qr"
                  role="img"
                  aria-label={t('eventDetails.checkInPassQrLabel')}
                  dangerouslySetInnerHTML={{ __html: qrMarkup }}
                />
              )
            }
          />
          {passData?.token && !checkedInAt ? (
            <p>
              {qrStatus === 'error' ? `${t('eventDetails.checkInPassQrError')} ` : ''}
              <button type="button" className="event-pass__copy" onClick={handleCopyLink}>
                {copyState === 'copied'
                  ? t('eventDetails.checkInPassCopied')
                  : copyState === 'error'
                    ? t('eventDetails.checkInPassCopyError')
                    : t('eventDetails.checkInPassCopy')}
              </button>
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}

export default EventCheckInPass
