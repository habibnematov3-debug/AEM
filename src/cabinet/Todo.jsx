import { useI18n } from '../i18n/LanguageContext'

/** What waits for a professor or tutor: one line and one button each. */
function Todo({ items }) {
  const { t } = useI18n()
  return (
    <section className="cab-panel home__todo" data-tour="todo">
      <h2>{t('cabinet.home.todo')}</h2>
      {items.length ? (
        <ul className="home-list">
          {items.map((item) => (
            <li key={item.key}>
              <div>
                <strong>{item.title}</strong>
                <span>{item.text}</span>
              </div>
              <button type="button" className={`button button--small ${item.isMain ? 'button--primary' : 'button--outline'}`} onClick={item.onClick}>
                {item.action}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-calm">{t('cabinet.home.calm')}</p>
      )}
    </section>
  )
}

export default Todo
