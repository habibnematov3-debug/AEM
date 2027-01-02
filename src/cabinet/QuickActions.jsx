import { useI18n } from '../i18n/LanguageContext'

const ICONS = {
  task: 'M8 6h11M8 12h11M8 18h7M4 6h.01M4 12h.01M4 18h.01',
  file: 'M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14',
  survey: 'M5 20V11M12 20V4M19 20v-6',
  room: 'M6 20V4h12v16M3 20h18M14 12h.01',
  message: 'M4 5h16v11H9.5L5 19.5V16H4z',
}

/** What a professor or tutor does most often, one tap each. `actions`: { task: onClick, … } */
function QuickActions({ actions }) {
  const { t } = useI18n()
  return (
    <div className="quick" data-tour="quick">
      {Object.entries(actions).map(([key, onClick]) => (
        <button key={key} type="button" className={`quick__item quick__item--${key}`} data-tour={key} onClick={onClick}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICONS[key]} />
          </svg>
          <span>{t(`cabinet.quick.${key}`)}</span>
        </button>
      ))}
    </div>
  )
}

export default QuickActions
