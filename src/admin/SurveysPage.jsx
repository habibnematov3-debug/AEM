import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useIsPhone } from '../hooks/useIsPhone'
import { useI18n } from '../i18n/LanguageContext'
import SurveyDesk from '../surveys/SurveyDesk'
import { getGroups } from '../utils/timetable'
import { useAdmin } from './AdminContext'
import { PageHead, SlimButton } from './parts'
import { useStep } from './useStep'

/** Surveys of the university, and those curators and professors have sent. */
function SurveysPage() {
  const { t } = useI18n()
  const { timetables, say } = useAdmin()
  const isPhone = useIsPhone()
  const step = useStep()
  const [searchParams] = useSearchParams()
  const openId = searchParams.get('survey') ?? ''
  const audience = useMemo(() => getGroups(timetables ?? []).map(({ name }) => ({ name, part: '' })), [timetables])
  const open = (survey, { isStep = true } = {}) => (survey ? step.open({ survey }, { replace: !isStep }) : step.close({}))

  return (
    <>
      <PageHead title={t(isPhone && openId === 'new' ? 'surveys.staff.add' : 'surveys.title')} onBack={openId ? () => open('') : undefined}>
        {openId ? null : <SlimButton isPrimary icon="plus" label={t('surveys.staff.add')} onClick={() => open('new')} />}
      </PageHead>
      <SurveyDesk role="admin" audience={audience} openId={openId} onOpen={open} say={say} />
    </>
  )
}

export default SurveysPage
