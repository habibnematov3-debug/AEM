import { Link } from 'react-router-dom'

import PageSEO from '../components/PageSEO'
import { useI18n } from '../i18n/LanguageContext'
import '../styles/event-details.css'

function NotFoundPage() {
  const { t } = useI18n()

  return (
    <section className="event-page event-page--message">
      <PageSEO title={t('notFound.title')} description={t('notFound.text')} path="/404" noindex />
      <h1>{t('notFound.title')}</h1>
      <p>{t('notFound.text')}</p>
      <Link to="/students" className="button button--primary">
        {t('notFound.browse')}
      </Link>
    </section>
  )
}

export default NotFoundPage
