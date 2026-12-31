import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

import FormWindow from '../cabinet/FormWindow'
import { useI18n } from '../i18n/LanguageContext'
import { getSizeText, getSurveyUrl } from '../utils/surveys'
import GroupProgress from './GroupProgress'

const REFRESH_MS = 5000

/** For the big screen in class: students scan the code and everybody sees how many have answered. */
function SurveyScreen({ survey, reload, onClose }) {
  const { t } = useI18n()
  const [code, setCode] = useState('')
  const url = getSurveyUrl(survey)

  useEffect(() => {
    let isCurrent = true
    QRCode.toString(url, { type: 'svg', margin: 0, color: { dark: '#0f2444' } }).then((svg) => {
      if (isCurrent) setCode(`data:image/svg+xml,${encodeURIComponent(svg)}`)
    })
    return () => {
      isCurrent = false
    }
  }, [url])

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) reload()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [reload])

  return (
    <FormWindow title={survey.title} subtitle={getSizeText(survey, t)} submitLabel="" onSubmit={() => {}} onClose={onClose}>
      <div className="sv-screen">
        {code ? <img src={code} alt={t('surveys.staff.screenCode')} /> : null}
        <p>{t('surveys.staff.screenHelp')}</p>
        <strong>{url.replace(/^https?:\/\/(www\.)?/, '')}</strong>
        <GroupProgress answered={survey.answered} asked={survey.asked} />
      </div>
    </FormWindow>
  )
}

export default SurveyScreen
