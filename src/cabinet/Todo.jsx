import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'

/** What waits for a professor or tutor: one line each. `count` stands for work that cannot wait. */
function Todo({ items }) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  return (
    <section className="cab-panel home__todo" data-tour="todo">
      <h2>{t('cabinet.home.todo')}</h2>
      {!items.length ? (
        <p className="home-calm">{t('cabinet.home.calm')}</p>
      ) : isPhone ? (
        <ul className="home-rows">
          {items.map((item) => (
            <li key={item.key}>
              <button type="button" onClick={item.onClick}>
                <span>
                  <strong>{item.title}</strong>
                  {item.text}
                </span>
                {item.count ? <b aria-label={item.action}>{item.count}</b> : null}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="home-list">
          {items.map((item) => (
            <li key={item.key}>
              <div>
                <strong>{item.title}</strong>
                <span>{item.text}</span>
              </div>
              <button type="button" className={`button button--small ${item.count ? 'button--primary' : 'button--outline'}`} onClick={item.onClick}>
                {item.action}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default Todo
