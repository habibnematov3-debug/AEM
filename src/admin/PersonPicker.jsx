import { useId, useState } from 'react'

import Modal from '../components/Modal'
import { useI18n } from '../i18n/LanguageContext'
import { getErrorText } from '../utils/cabinet'
import { matchesText } from './adminEvents'
import { SearchField } from './parts'

const SHOWN = 20

/** Chooses one account of the site. `onPick(user)` saves; an extra button may save "nobody". */
function PersonPicker({ title, users, onPick, nobodyText, onClose }) {
  const { t } = useI18n()
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [problem, setProblem] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const found = users.filter((user) => user.isActive && matchesText([user.name, user.email, user.teacherName], query))

  async function pick(user) {
    setIsBusy(true)
    setProblem('')
    try {
      await onPick(user)
      onClose()
    } catch (error) {
      setProblem(getErrorText(t, error))
      setIsBusy(false)
    }
  }

  return (
    <Modal size="md" onClose={isBusy ? () => {} : onClose} labelledBy={titleId}>
      <div className="adm-confirm">
        <h2 id={titleId}>{title}</h2>
        <p className="adm-quiet">{t('study.pickHelp')}</p>
        <SearchField value={query} onChange={setQuery} placeholder={t('study.pickSearch')} />
        {found.length ? (
          <ul className="adm-pick">
            {found.slice(0, SHOWN).map((user) => (
              <li key={user.id}>
                <button type="button" disabled={isBusy} onClick={() => pick(user)}>
                  <strong>{user.name}</strong>
                  <span className="adm-quiet">{[user.email, user.isTeacher && user.teacherName].filter(Boolean).join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="adm-quiet">{t('admin.nothingFound')}</p>
        )}
        {found.length > SHOWN ? <p className="adm-quiet">{t('study.pickMore')}</p> : null}
        {problem ? (
          <p className="adm-warning" role="alert">
            {problem}
          </p>
        ) : null}
        <div className="adm-confirm__actions">
          {nobodyText ? (
            <button type="button" className="adm-button adm-button--danger-quiet" disabled={isBusy} onClick={() => pick(null)}>
              {nobodyText}
            </button>
          ) : null}
          <button type="button" className="adm-button" disabled={isBusy} onClick={onClose}>
            {t('admin.cancel')}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default PersonPicker
