import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { isSupabaseUploadConfigured, uploadProfileImageToSupabase } from '../api/aemApi'
import Notice from '../cabinet/Notice'
import { TelegramLink } from '../components/MyTutor'
import SeasonFall from '../components/SeasonFall'
import StampBook from '../components/StampBook'
import { useIsPhone } from '../hooks/useIsPhone'
import { useNotice } from '../hooks/useNotice'
import { useGroupTutor } from '../hooks/useTimetable'
import { useI18n } from '../i18n/LanguageContext'
import { hasCabinet } from '../utils/cabinet'
import { getSeason } from '../utils/season'
import '../styles/events-wall.css'
import '../styles/profile.css'

const LANGUAGES = [
  { code: 'uz', label: 'profile.uzbek' },
  { code: 'ru', label: 'profile.russian' },
  { code: 'en', label: 'profile.english' },
]

const MAX_PHOTO_BYTES = 5 * 1024 * 1024

function getSaved(user) {
  return {
    fullName: user.name ?? '',
    theme: user.settings?.theme ?? 'light',
    languageCode: user.settings?.languageCode ?? 'en',
    notificationsEnabled: user.settings?.notificationsEnabled ?? true,
    profileImageUrl: user.profileImageUrl ?? user.settings?.profileImageUrl ?? '',
  }
}

const getInitials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || '?'

/** One fact about the person, with what can be done about it on the right. */
function Row({ label, note, children, value }) {
  return (
    <li>
      <span>
        {label}
        {value ? <strong>{value}</strong> : null}
        {note ? <em>{note}</em> : null}
      </span>
      {children}
    </li>
  )
}

function ProfilePage({ currentUser, waitingSurveysCount, onUpdateProfile, onChangeGroup, onChangeTutorGroups, onWithdrawTeacher, onWithdrawTutor, onLogout }) {
  const { t } = useI18n()
  const isPhone = useIsPhone()
  const { notice, say } = useNotice()
  const season = getSeason()
  const saved = getSaved(currentUser)
  // Until it is saved, a new name stays here.
  const [name, setName] = useState(null)
  const [busy, setBusy] = useState('')
  const fileInput = useRef(null)
  const { curatorGroups, tutorRequest } = currentUser
  const tutor = useGroupTutor(currentUser.tutor, currentUser.studyGroup)
  const canUpload = isSupabaseUploadConfigured()
  const hasNewName = name !== null && name.trim() !== '' && name.trim() !== saved.fullName

  useEffect(() => {
    document.title = `${t('header.profile')} | AEM - Ajou Event Manager`
  }, [t])

  async function save(what, values) {
    setBusy(what)
    try {
      await onUpdateProfile({ ...saved, ...values })
      // A new language shows by itself, and this text would still be in the old one.
      if (what !== 'language') say(t('profile.profileUpdated'))
      return true
    } catch (error) {
      say(error.message || t('profile.updateProfileError'), true)
      return false
    } finally {
      setBusy('')
    }
  }

  async function handlePhoto(event) {
    const [file] = event.target.files
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > MAX_PHOTO_BYTES) {
      say(t('profile.photoLimit'), true)
      return
    }
    setBusy('photo')
    try {
      const profileImageUrl = await uploadProfileImageToSupabase(file, currentUser.id)
      await save('photo', { profileImageUrl })
    } catch (error) {
      setBusy('')
      say(error.message || t('profile.uploadPhotoError'), true)
    }
  }

  async function handleLogout() {
    setBusy('logout')
    try {
      await onLogout()
    } catch (error) {
      setBusy('')
      say(error.message, true)
    }
  }

  const links = (
    <nav className="profile-links" aria-label={t('profile.shortcutsTitle')}>
      {/* On phones the menu at the bottom has it. */}
      {hasCabinet(currentUser) && !isPhone ? <Link to="/cabinet">{t('header.cabinet')}</Link> : null}
      <Link to="/joined-events">
        {t('joinedEventsPage.title')}
        <strong>{currentUser.joinedEventsCount ?? 0}</strong>
      </Link>
      <Link to="/surveys">
        {t('surveys.title')}
        <strong>{waitingSurveysCount}</strong>
      </Link>
      <Link to="/organizer">
        {t('profile.shortcutMine')}
        <strong>{currentUser.createdEventsCount ?? 0}</strong>
      </Link>
    </nav>
  )
  const logout = (
    <button type="button" className="profile-logout" onClick={handleLogout} disabled={Boolean(busy)}>
      {busy === 'logout' ? t('common.signingOut') : t('common.signOut')}
    </button>
  )

  return (
    <section className="profile">
      <header className={season === 'winter' ? 'profile-head profile-head--winter' : 'profile-head'}>
        <SeasonFall season={season} />
        <div className="profile-photo">
          {saved.profileImageUrl ? <img src={saved.profileImageUrl} alt="" /> : <span aria-hidden="true">{getInitials(saved.fullName)}</span>}
          {canUpload ? (
            <button type="button" aria-label={t('profile.changePhoto')} title={t('profile.changePhoto')} disabled={Boolean(busy)} onClick={() => fileInput.current.click()}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 8.5h3.2l1.5-2.4h6.6l1.5 2.4H20v10H4zM12 16.4a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2z" />
              </svg>
            </button>
          ) : null}
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={handlePhoto} />
        </div>
        <div className="profile-head__who">
          <h1>{saved.fullName || t('header.profile')}</h1>
          <p>{currentUser.email ?? t('common.noEmail')}</p>
          {busy === 'photo' ? (
            <p role="status">{t('profile.uploading')}</p>
          ) : saved.profileImageUrl ? (
            <button type="button" disabled={Boolean(busy)} onClick={() => save('photo', { profileImageUrl: '' })}>
              {t('common.removePhoto')}
            </button>
          ) : null}
        </div>
      </header>

      {isPhone ? links : null}

      <StampBook showsEmpty={!currentUser.isTeacher} />

      <div className="profile-columns">
        <div className="profile-card">
          <h2>{t('profile.profileSettings')}</h2>

          <form
            className="profile-name"
            onSubmit={async (event) => {
              event.preventDefault()
              if (hasNewName && (await save('name', { fullName: name.trim() }))) setName(null)
            }}
          >
            <label htmlFor="profile-name">{t('common.fullName')}</label>
            <input id="profile-name" type="text" autoComplete="name" value={name ?? saved.fullName} onChange={(event) => setName(event.target.value)} />
            {hasNewName ? (
              <button type="submit" className="button button--primary" disabled={Boolean(busy)}>
                {busy === 'name' ? t('common.saving') : t('cabinet.save')}
              </button>
            ) : null}
          </form>

          <ul className="profile-rows">
            <Row label={t('groupStep.label')} value={currentUser.studyGroup ? [currentUser.studyGroup, ...currentUser.studyParts].join(', ') : t('groupStep.notChosen')}>
              <button type="button" className="button button--outline button--small" onClick={onChangeGroup}>
                {t(currentUser.studyGroup ? 'groupStep.change' : 'groupStep.choose')}
              </button>
            </Row>

            {tutor ? (
              <Row label={t('tutor.yours')} value={tutor.name}>
                {tutor.telegram ? <TelegramLink name={tutor.telegram} className="button button--outline button--small" /> : null}
              </Row>
            ) : null}

            {curatorGroups?.length || tutorRequest?.length ? (
              <Row
                label={t('tutor.groups')}
                value={curatorGroups.join(', ')}
                note={tutorRequest.length ? t('tutor.waiting', { groups: tutorRequest.join(', ') }) : ''}
              >
                <div className="profile-rows__actions">
                  {tutorRequest.length ? (
                    <button type="button" className="profile-quiet" onClick={() => onWithdrawTutor().catch(() => {})}>
                      {t('profile.teacherWithdraw')}
                    </button>
                  ) : null}
                  <button type="button" className="button button--outline button--small" onClick={onChangeTutorGroups}>
                    {t('groupStep.change')}
                  </button>
                </div>
              </Row>
            ) : null}

            {currentUser.teacherName ? (
              <Row
                label={t('profile.teacher')}
                value={currentUser.isTeacher ? currentUser.teacherName : t('profile.teacherWaiting', { name: currentUser.teacherName })}
              >
                {currentUser.isTeacher ? null : (
                  <button type="button" className="profile-quiet" onClick={() => onWithdrawTeacher().catch(() => {})}>
                    {t('profile.teacherWithdraw')}
                  </button>
                )}
              </Row>
            ) : null}

            <Row label={t('common.language')}>
              <div className="segmented profile-language" role="group" aria-label={t('common.language')}>
                {LANGUAGES.map(({ code, label }) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={saved.languageCode === code}
                    disabled={Boolean(busy)}
                    onClick={() => saved.languageCode !== code && save('language', { languageCode: code })}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
            </Row>

            <li>
              <label className="profile-switch">
                {t('profile.notificationsLabel')}
                <input
                  type="checkbox"
                  role="switch"
                  checked={saved.notificationsEnabled}
                  disabled={Boolean(busy)}
                  onChange={(event) => save('notifications', { notificationsEnabled: event.target.checked })}
                />
              </label>
            </li>
          </ul>
        </div>

        {isPhone ? null : (
          <div className="profile-side">
            {links}
            {logout}
          </div>
        )}
      </div>

      {isPhone ? logout : null}

      <Notice notice={notice} />
    </section>
  )
}

export default ProfilePage
