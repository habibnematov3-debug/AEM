import { useEffect, useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Time left until `target` (ms). Shows seconds only in the last hour. */
function Countdown({ target, className = '' }) {
  const { t } = useI18n()
  const [now, setNow] = useState(() => Date.now())
  const left = Math.max(0, target - now)
  const inLastHour = left < HOUR

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), inLastHour ? 1000 : 15_000)
    return () => window.clearInterval(id)
  }, [inLastHour])

  const parts = inLastHour
    ? [
        ['minutes', Math.floor(left / MINUTE)],
        ['seconds', Math.floor((left % MINUTE) / 1000)],
      ]
    : [
        ...(left >= DAY ? [['days', Math.floor(left / DAY)]] : []),
        ['hours', Math.floor((left % DAY) / HOUR)],
        ['minutes', Math.floor((left % HOUR) / MINUTE)],
      ]

  return (
    <span className={`countdown ${className}`} role="timer" aria-live="off">
      {parts.map(([unit, value]) => (
        <span key={unit} className="countdown__part">
          {/* The key restarts the roll-in when the number changes. */}
          <b key={value}>{value}</b>
          <span>{t(`countdown.${unit}`)}</span>
        </span>
      ))}
    </span>
  )
}

export default Countdown
