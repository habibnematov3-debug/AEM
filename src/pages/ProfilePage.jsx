import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import {
  isSupabaseUploadConfigured,
  uploadProfileImageToSupabase,
} from '../api/aemApi'
import { TelegramLink } from '../components/MyTutor'
import { useI18n } from '../i18n/LanguageContext'
import { hasCabinet } from '../utils/cabinet'
import '../styles/profile.css'

function buildFormData(currentUser) {
  return {
    fullName: currentUser?.name ?? '',
    theme: currentUser?.settings?.theme ?? 'light',
    languageCode: currentUser?.settings?.languageCode ?? 'en',
    notificationsEnabled: currentUser?.settings?.notificationsEnabled ?? true,
    profileImageUrl: currentUser?.profileImageUrl ?? currentUser?.settings?.profileImageUrl ?? '',
  }
}

function ProfilePage({ currentUser, waitingSurveysCount, onUpdateProfile, onChangeGroup, onChangeTutorGroups, onWithdrawTeacher, onWithdrawTutor, onLogout }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const isTutor = Boolean(currentUser?.curatorGroups?.length || currentUser?.tutorRequest?.length)
  const [formData, setFormData] = useState(() => buildFormData(currentUser))
  const [originalFormData, setOriginalFormData] = useState(() => buildFormData(currentUser))
  const [isSaving, setIsSaving] = useState(false)
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [feedback, setFeedback] = useState({ type: '', message: '' })
  const [feedbackVisible, setFeedbackVisible] = useState(false)
  const fileInputRef = useRef(null)

  useEffect(() => {
    const newFormData = buildFormData(currentUser)
    setFormData(newFormData)
    setOriginalFormData(newFormData)
  }, [currentUser])

  useEffect(() => {
    if (feedback.message && feedbackVisible) {
      const timer = setTimeout(() => setFeedbackVisible(false), 4000)
      return () => clearTimeout(timer)
    }
  }, [feedback, feedbackVisible])

  const hasChanges = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(originalFormData),
    [formData, originalFormData],
  )

  const profileInitials = useMemo(() => {
    const source = currentUser?.name?.trim() ?? ''
    if (!source) {
      return '?'
    }

    return source
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('')
  }, [currentUser])

  const previewImageUrl = formData.profileImageUrl?.trim() || ''

  function updateField(field, value) {
    setFormData((current) => ({ ...current, [field]: value }))
  }

  function openFilePicker() {
    fileInputRef.current?.click()
  }

  async function handlePhotoUpload(event) {
    const selectedFile = event.target.files?.[0]
    if (!selectedFile) {
      return
    }

    setIsUploadingPhoto(true)
    setFeedback({ type: '', message: '' })

    try {
      const uploadedImageUrl = await uploadProfileImageToSupabase(selectedFile, currentUser?.id)
      updateField('profileImageUrl', uploadedImageUrl)
      setFeedback({
        type: 'success',
        message: t('profile.photoUploaded'),
      })
      setFeedbackVisible(true)
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || t('profile.uploadPhotoError'),
      })
      setFeedbackVisible(true)
    } finally {
      setIsUploadingPhoto(false)
      event.target.value = ''
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isUploadingPhoto || !hasChanges) {
      return
    }

    setIsSaving(true)
    setFeedback({ type: '', message: '' })
    setFeedbackVisible(false)

    try {
      const result = await onUpdateProfile(formData)
      const newFormData = buildFormData(result.user)
      setFormData(newFormData)
      setOriginalFormData(newFormData)
      setFeedback({ type: 'success', message: t('profile.profileUpdated') })
      setFeedbackVisible(true)
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || t('profile.updateProfileError'),
      })
      setFeedbackVisible(true)
    } finally {
      setIsSaving(false)
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true)

    try {
      await onLogout()
      navigate('/')
    } finally {
      setIsLoggingOut(false)
    }
  }

  return (
    <section className="profile-page">
      <div className="profile-page__hero">
        <div className="profile-page__identity">
          <div className="profile-page__avatar">
            {previewImageUrl ? (
              <img
                src={previewImageUrl}
                alt={`${currentUser?.name ?? 'User'} ${t('header.profile')}`}
                loading="lazy"
              />
            ) : (
              profileInitials
            )}
          </div>
          <div className="profile-page__copy">
            <h1>{currentUser?.name ?? t('header.profile')}</h1>
            <p>{currentUser?.email ?? t('common.noEmail')}</p>
          </div>
        </div>
        {/* The header menu has this link too, but phones do not show it. */}
        <Link to="/organizer" className="button button--white profile-page__events">
          {t('common.myEvents')}
        </Link>
      </div>

      <div className="profile-page__grid">
        <article className="profile-card">
          <div className="profile-card__header">
            <div>
              <h2>{t('profile.profileSettings')}</h2>
            </div>
            <button
              type="button"
              className="profile-card__logout"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              {isLoggingOut ? t('common.signingOut') : t('common.signOut')}
            </button>
          </div>

          {feedbackVisible && feedback.message ? (
            <div
              className={
                feedback.type === 'error'
                  ? 'profile-card__feedback profile-card__feedback--error'
                  : 'profile-card__feedback profile-card__feedback--success'
              }
            >
              {feedback.message}
            </div>
          ) : null}

          <form className="profile-form" onSubmit={handleSubmit}>
            <label>
              {t('common.fullName')}
              <input
                type="text"
                value={formData.fullName}
                onChange={(event) => updateField('fullName', event.target.value)}
                disabled={isSaving || isUploadingPhoto}
              />
            </label>

            <label>
              {t('common.email')}
              <input type="email" value={currentUser?.email ?? ''} disabled />
            </label>

            <div className="profile-form__group">
              <span>
                {t('groupStep.label')}
                <strong>
                  {currentUser?.studyGroup ? [currentUser.studyGroup, ...currentUser.studyParts].join(', ') : t('groupStep.notChosen')}
                </strong>
              </span>
              <button type="button" className="profile-form__secondary" onClick={onChangeGroup}>
                {t(currentUser?.studyGroup ? 'groupStep.change' : 'groupStep.choose')}
              </button>
            </div>

            {currentUser?.tutor ? (
              <div className="profile-form__group">
                <span>
                  {t('tutor.yours')}
                  <strong>{currentUser.tutor.name}</strong>
                </span>
                {currentUser.tutor.telegram ? <TelegramLink name={currentUser.tutor.telegram} className="profile-form__secondary" /> : null}
              </div>
            ) : null}

            {isTutor ? (
              <div className="profile-form__group">
                <span>
                  {t('tutor.groups')}
                  {currentUser.curatorGroups.length ? <strong>{currentUser.curatorGroups.join(', ')}</strong> : null}
                  {currentUser.tutorRequest.length ? (
                    <em>{t('tutor.waiting', { groups: currentUser.tutorRequest.join(', ') })}</em>
                  ) : null}
                </span>
                <div className="profile-form__group-actions">
                  {currentUser.tutorRequest.length ? (
                    <button type="button" className="profile-form__ghost" onClick={() => onWithdrawTutor().catch(() => {})}>
                      {t('profile.teacherWithdraw')}
                    </button>
                  ) : null}
                  <button type="button" className="profile-form__secondary" onClick={onChangeTutorGroups}>
                    {t('groupStep.change')}
                  </button>
                </div>
              </div>
            ) : null}

            {currentUser?.teacherName ? (
              <div className="profile-form__group">
                <span>
                  {t('profile.teacher')}
                  <strong>
                    {currentUser.isTeacher ? currentUser.teacherName : t('profile.teacherWaiting', { name: currentUser.teacherName })}
                  </strong>
                </span>
                {currentUser.isTeacher ? null : (
                  <button type="button" className="profile-form__ghost" onClick={() => onWithdrawTeacher().catch(() => {})}>
                    {t('profile.teacherWithdraw')}
                  </button>
                )}
              </div>
            ) : null}

            <div className="profile-form__photo-tools">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="profile-form__file-input"
                onChange={handlePhotoUpload}
                disabled={isSaving || isUploadingPhoto || !isSupabaseUploadConfigured()}
              />
              <button
                type="button"
                className="profile-form__secondary"
                onClick={openFilePicker}
                disabled={isSaving || isUploadingPhoto || !isSupabaseUploadConfigured()}
              >
                {isUploadingPhoto ? t('profile.uploading') : t('profile.uploadFromDevice')}
              </button>
              <button
                type="button"
                className="profile-form__ghost"
                onClick={() => updateField('profileImageUrl', '')}
                disabled={isSaving || isUploadingPhoto || !formData.profileImageUrl}
              >
                {t('common.removePhoto')}
              </button>
            </div>

            <label>
              {t('common.language')}
              <select
                value={formData.languageCode}
                onChange={(event) => updateField('languageCode', event.target.value)}
                disabled={isSaving || isUploadingPhoto}
              >
                <option value="en">{t('profile.english')}</option>
                <option value="ru">{t('profile.russian')}</option>
                <option value="uz">{t('profile.uzbek')}</option>
              </select>
            </label>

            <label className="profile-form__toggle">
              <input
                type="checkbox"
                checked={formData.notificationsEnabled}
                onChange={(event) => updateField('notificationsEnabled', event.target.checked)}
                disabled={isSaving || isUploadingPhoto}
              />
              <span>
                {t('profile.notificationsLabel')}
              </span>
            </label>

            <div className="profile-form__actions">
              <button
                type="submit"
                className="profile-form__primary"
                disabled={isSaving || isUploadingPhoto || !hasChanges}
                title={!hasChanges ? t('profile.noChanges') : ''}
              >
                {isSaving ? t('common.saving') : t('common.saveChanges')}
              </button>
            </div>
          </form>
        </article>

        <aside className="profile-card profile-card--info">
          <h2>{t('profile.shortcutsTitle')}</h2>
          <nav className="profile-shortcuts" aria-label={t('profile.shortcutsTitle')}>
            {hasCabinet(currentUser) ? (
              <Link to="/cabinet">
                <span>{t('header.cabinet')}</span>
              </Link>
            ) : null}
            <Link to="/surveys">
              <span>{t('surveys.title')}</span>
              <strong>{waitingSurveysCount}</strong>
            </Link>
            <Link to="/joined-events">
              <span>{t('profile.shortcutJoined')}</span>
              <strong>{currentUser?.joinedEventsCount ?? 0}</strong>
            </Link>
            <Link to="/organizer">
              <span>{t('profile.shortcutMine')}</span>
              <strong>{currentUser?.createdEventsCount ?? 0}</strong>
            </Link>
          </nav>
        </aside>
      </div>
    </section>
  )
}

export default ProfilePage
