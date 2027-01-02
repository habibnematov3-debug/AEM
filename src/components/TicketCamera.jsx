import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'

const LOOK_EVERY_MS = 300
// A guest keeps the ticket in front of the camera for a moment after it was read.
const SAME_TICKET_MS = 3000
const NO_READER = 'checkInScan.noReader'

const canRead = () => 'BarcodeDetector' in window && Boolean(navigator.mediaDevices?.getUserMedia)

/** The camera at the door. `onTicket` gets the text of each QR code once; `children` lie over the picture. */
function TicketCamera({ onTicket, children }) {
  const { t } = useI18n()
  const video = useRef(null)
  const [isOn, setIsOn] = useState(false)
  const [problem, setProblem] = useState(() => (canRead() ? '' : NO_READER))
  const handleTicket = useEffectEvent((text) => onTicket(text))

  // Somebody who has already allowed the camera need not press a button.
  useEffect(() => {
    if (!canRead()) return
    navigator.permissions
      ?.query({ name: 'camera' })
      .then((permission) => permission.state === 'granted' && setIsOn(true))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!isOn) return undefined
    let isCurrent = true
    let isLooking = false
    let stream = null
    let timer = 0
    let last = { text: '', at: 0 }

    const stop = () => stream?.getTracks().forEach((track) => track.stop())

    async function look(detector) {
      if (isLooking || video.current.readyState < 2) return
      isLooking = true
      try {
        const [code] = await detector.detect(video.current)
        if (!code || !isCurrent) return
        const isSame = code.rawValue === last.text && Date.now() - last.at < SAME_TICKET_MS
        last = { text: code.rawValue, at: Date.now() }
        if (!isSame) handleTicket(code.rawValue)
      } catch {
        // A frame that could not be read is followed by the next one.
      } finally {
        isLooking = false
      }
    }

    async function start() {
      const formats = await window.BarcodeDetector.getSupportedFormats()
      if (!formats.includes('qr_code')) throw new Error(NO_READER)
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      if (!isCurrent) {
        stop()
        return
      }
      video.current.srcObject = stream
      await video.current.play()
      timer = window.setInterval(() => look(detector), LOOK_EVERY_MS)
    }

    start().catch((error) => {
      if (!isCurrent) return
      setProblem(error.message === NO_READER ? NO_READER : 'checkInScan.cameraError')
      setIsOn(false)
    })

    return () => {
      isCurrent = false
      window.clearInterval(timer)
      stop()
    }
  }, [isOn])

  return (
    <div className={`door-camera${isOn ? ' door-camera--on' : ''}${problem === NO_READER ? ' door-camera--none' : ''}`}>
      {isOn ? (
        <video ref={video} muted playsInline />
      ) : (
        <div className="door-camera__off">
          {problem ? <p>{t(problem)}</p> : null}
          {problem === NO_READER ? null : (
            <button
              type="button"
              className="button button--white"
              onClick={() => {
                setProblem('')
                setIsOn(true)
              }}
            >
              {t('checkInScan.start')}
            </button>
          )}
        </div>
      )}
      {children}
    </div>
  )
}

export default TicketCamera
