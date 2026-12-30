import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useI18n } from '../i18n/LanguageContext'
import SurveyDesk from '../surveys/SurveyDesk'
import { getGroups } from '../utils/timetable'
import { useAdmin } from './AdminContext'
import { PageHead } from './parts'

/** Surveys of the university, and those curators and professors have sent. */
function SurveysPage() {
  const { t } = useI18n()
  const { timetables, say } = useAdmin()
  const [searchParams, setSearchParams] = useSearchParams()
  const openId = searchParams.get('survey') ?? ''
  const audience = useMemo(() => getGroups(timetables ?? []).map(({ name }) => ({ name, part: '' })), [timetables])
  const open = (survey) => setSearchParams(survey ? { survey } : {})

  return (
    <>
      <PageHead title={t('surveys.title')}>
        {openId ? null : (
          <button type="button" className="adm-button adm-button--primary" onClick={() => open('new')}>
            {t('surveys.staff.add')}
          </button>
        )}
      </PageHead>
      <SurveyDesk role="admin" audience={audience} openId={openId} onOpen={open} say={say} />
    </>
  )
}

export default SurveysPage
