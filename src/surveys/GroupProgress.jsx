import { useI18n } from '../i18n/LanguageContext'
import './surveys.css'

const MAX_DOTS = 40

/**
 * How many of the people have answered. A group is shown as its people, one dot
 * each; more people than fit in two rows are shown as a bar. `text` replaces the
 * words about answers.
 */
function GroupProgress({ answered, asked, label, text }) {
  const { t } = useI18n()
  if (!asked) return null
  return (
    <div className="sv-progress">
      {asked <= MAX_DOTS ? (
        <span className="sv-dots" aria-hidden="true">
          {Array.from({ length: asked }, (_, index) => (
            <i key={index} className={index < answered ? 'is-on' : undefined} />
          ))}
        </span>
      ) : (
        <span className="sv-bar" aria-hidden="true">
          <i style={{ width: `${(answered / asked) * 100}%` }} />
        </span>
      )}
      <span className="sv-progress__text">
        {label ? <strong>{label}</strong> : null}
        {text ?? t('surveys.progress', { answered, asked })}
      </span>
    </div>
  )
}

export default GroupProgress
