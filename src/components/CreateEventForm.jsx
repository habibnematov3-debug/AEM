import { useEffect, useId, useRef, useState } from 'react'

import { isSupabaseUploadConfigured, uploadEventImageToSupabase } from '../api/aemApi'
import { EVENT_CATEGORIES, getCategoryKey, getCategoryName } from '../constants/eventCategories'
import { useI18n } from '../i18n/LanguageContext'
import { isAdminSite } from '../utils/site'
import { getPlaceNames } from '../utils/venue'
import EventPoster from './EventPoster'

const SERVER_FIELD_NAME_MAP = {
  title: 'title',
  description: 'description',
  event_date: 'date',
  start_time: 'startTime',
  end_time: 'endTime',
  location: 'location',
  image_url: 'imageUrl',
  category: 'category',
  capacity: 'capacity',
}

const initialFormState = {
  title: '',
  description: '',
  date: '',
  startTime: '',
  endTime: '',
  location: '',
  imageUrl: '',
  category: '',
  capacity: '',
}

function isDataImageUrl(value) {
  return typeof value === 'string' && value.trim().toLowerCase().startsWith('data:image/')
}

const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/
const TITLE_MAX_LENGTH = 200
const LOCATION_MAX_LENGTH = 200

function todayInputValue() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

// Returns translation keys (not text) so messages follow the site language.
function validateEventForm(formData, { originalDate = '' } = {}) {
  const nextErrors = {}

  if (!formData.title.trim()) {
    nextErrors.title = 'eventForm.errors.titleRequired'
  } else if (formData.title.trim().length > TITLE_MAX_LENGTH) {
    nextErrors.title = 'eventForm.errors.titleTooLong'
  }
  if (!formData.date) {
    nextErrors.date = 'eventForm.errors.dateRequired'
  } else if (formData.date !== originalDate && formData.date < todayInputValue()) {
    nextErrors.date = 'eventForm.errors.datePast'
  }
  if (!formData.startTime || formData.startTime.trim() === '') {
    nextErrors.startTime = 'eventForm.errors.startRequired'
  } else if (!TIME_PATTERN.test(formData.startTime)) {
    nextErrors.startTime = 'eventForm.errors.timeInvalid'
  }
  if (formData.endTime && formData.endTime.trim() !== '' && !TIME_PATTERN.test(formData.endTime)) {
    nextErrors.endTime = 'eventForm.errors.timeInvalid'
  } else if (formData.date && formData.startTime && formData.endTime) {
    const start = new Date(`${formData.date}T${formData.startTime}`)
    const end = new Date(`${formData.date}T${formData.endTime}`)
    if (end <= start) {
      nextErrors.endTime = 'eventForm.errors.endBeforeStart'
    }
  }
  if (!formData.location.trim()) {
    nextErrors.location = 'eventForm.errors.locationRequired'
  }
  if (!formData.category || formData.category.trim() === '') {
    nextErrors.category = 'eventForm.errors.categoryRequired'
  }
  if (!formData.description.trim()) {
    nextErrors.description = 'eventForm.errors.descriptionRequired'
  }
  if (formData.capacity) {
    const value = Number(formData.capacity)
    if (!Number.isInteger(value) || value < 1) {
      nextErrors.capacity = 'eventForm.errors.capacityInvalid'
    }
  }

  return nextErrors
}

const FIELD_ORDER = ['title', 'date', 'startTime', 'endTime', 'location', 'category', 'description', 'capacity', 'imageUrl']

function normalizeDateForInput(dateValue) {
  if (!dateValue) {
    return ''
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    return dateValue
  }

  const parsedDate = new Date(dateValue)
  if (Number.isNaN(parsedDate.getTime())) {
    return ''
  }

  const year = parsedDate.getFullYear()
  const month = String(parsedDate.getMonth() + 1).padStart(2, '0')
  const day = String(parsedDate.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatTimeForBackend(timeValue) {
  // Return null for empty/undefined values (for optional fields)
  if (!timeValue || timeValue.trim() === '') {
    return null
  }
  
  // Handle various time formats and convert to HH:mm:ss format
  const timeRegex = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/
  const match = timeValue.match(timeRegex)
  
  if (!match) {
    return null
  }
  
  const hours = match[1].padStart(2, '0')
  const minutes = match[2].padStart(2, '0')
  const seconds = match[3] || '00'
  
  return `${hours}:${minutes}:${seconds}`
}

function getErrorMessage(value) {
  if (Array.isArray(value)) {
    return value.map(getErrorMessage).filter(Boolean).join(' ')
  }

  if (value && typeof value === 'object') {
    return Object.values(value).map(getErrorMessage).filter(Boolean).join(' ')
  }

  return typeof value === 'string' ? value.trim() : ''
}

function getFallbackSubmitError(error, t) {
  if (error?.status === 401) {
    return t('eventForm.errors.signedOut')
  }
  if (error?.status === 408) {
    return t('eventForm.errors.slow')
  }
  if (error?.code === 'NETWORK_UNREACHABLE' || error?.status === 503) {
    return t('eventForm.errors.offline')
  }
  if (typeof error?.message === 'string' && error.message.trim()) {
    return error.message.trim()
  }
  return t('eventForm.errors.saveFailed')
}

function mapSubmitErrors(error, t) {
  const fieldErrors = {}
  let formError = ''
  const payload = error?.payload

  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    Object.entries(payload).forEach(([key, value]) => {
      const message = getErrorMessage(value)
      if (!message) {
        return
      }

      const fieldName = SERVER_FIELD_NAME_MAP[key]
      if (fieldName) {
        fieldErrors[fieldName] = message
        return
      }

      if (key === 'detail' || key === 'message' || key === 'non_field_errors') {
        formError = formError || message
      }
    })
  }

  if (!formError && Object.keys(fieldErrors).length === 0) {
    formError = getFallbackSubmitError(error, t)
  }

  return { fieldErrors, formError }
}

function buildFormState(initialValues) {
  if (!initialValues) {
    return initialFormState
  }

  return {
    title: initialValues.title ?? '',
    description: initialValues.description ?? '',
    date: normalizeDateForInput(initialValues.date),
    startTime: initialValues.startTime ?? initialValues.time ?? '',
    endTime: initialValues.endTime ?? '',
    location: initialValues.location ?? initialValues.venue ?? '',
    imageUrl: isDataImageUrl(initialValues.customImageUrl) ? '' : initialValues.customImageUrl ?? '',
    category: initialValues.category ?? '',
    capacity: initialValues.capacity != null ? String(initialValues.capacity) : '',
  }
}

function isFormDirty(formData, initialState) {
  return JSON.stringify(formData) !== JSON.stringify(initialState)
}

function CreateEventForm({
  mode = 'create',
  initialValues = null,
  onCancel,
  onSubmit,
  onDirtyChange = () => {},
  renderPlaceHelp = null,
  titleId,
  currentUserId,
}) {
  const { languageCode, t } = useI18n()
  const baseId = useId()
  const [formData, setFormData] = useState(() => buildFormState(initialValues))
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const fileInputRef = useRef(null)

  const isEditMode = mode === 'edit'
  const initialState = buildFormState(initialValues)
  const originalDate = isEditMode ? initialState.date : ''
  const moderationStatus = initialValues?.moderationStatus
  const existingImage = initialValues?.image ?? ''
  const customImage = formData.imageUrl.trim()
  const posterDraft = {
    title: formData.title.trim() || t('landing.sampleTitle'),
    category: formData.category,
    eventDate: formData.date,
    startTime: formData.startTime,
    endTime: formData.endTime,
    location: formData.location.trim(),
    customImageUrl: customImage,
  }
  const fieldId = (name) => `${baseId}-${name}`
  const busy = isSubmitting || isUploadingImage
  // An older event may have a category of its own that is no longer in the list.
  const categoryKeys = [
    ...new Set([...EVENT_CATEGORIES.map((item) => item.value), ...(formData.category ? [getCategoryKey(formData.category)] : [])]),
  ]

  useEffect(() => {
    setFormData(buildFormState(initialValues))
    setErrors({})
    setSubmitError('')
    setIsSubmitting(false)
    setIsUploadingImage(false)
  }, [initialValues, mode])

  const dirty = isFormDirty(formData, initialState)
  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  function updateField(field, value) {
    setFormData((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
    setSubmitError('')
  }

  function errorText(field) {
    const value = errors[field]
    if (!value) return ''
    return value.startsWith('eventForm.') ? t(value, { max: TITLE_MAX_LENGTH }) : value
  }

  function renderError(field) {
    const text = errorText(field)
    return text ? (
      <span className="create-event-form__error" id={fieldId(`${field}-error`)}>
        {text}
      </span>
    ) : null
  }

  function focusFirstError(nextErrors) {
    const first = FIELD_ORDER.find((field) => nextErrors[field])
    if (!first) return
    window.requestAnimationFrame(() => {
      const target = document.getElementById(fieldId(first))
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        target.focus?.({ preventScroll: true })
      }
    })
  }

  async function handleImageUpload(event) {
    const selectedFile = event.target.files?.[0]
    if (!selectedFile) {
      return
    }

    setIsUploadingImage(true)

    try {
      const uploadedImageUrl = await uploadEventImageToSupabase(
        selectedFile,
        currentUserId ?? initialValues?.creatorId,
      )
      updateField('imageUrl', uploadedImageUrl)
    } catch (error) {
      setErrors((current) => ({
        ...current,
        imageUrl: error.message || t('eventForm.errors.uploadFailed'),
      }))
    } finally {
      setIsUploadingImage(false)
      event.target.value = ''
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isUploadingImage) {
      return
    }

    const nextErrors = validateEventForm(formData, { originalDate })
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setSubmitError(t('eventForm.errors.fixFields', { count: Object.keys(nextErrors).length }))
      focusFirstError(nextErrors)
      return
    }

    setSubmitError('')
    setIsSubmitting(true)

    try {
      const payload = {
        ...formData,
        title: formData.title.trim(),
        location: formData.location.trim(),
        startTime: formatTimeForBackend(formData.startTime),
        endTime: formatTimeForBackend(formData.endTime),
        existingImage,
        capacity: formData.capacity === '' || formData.capacity == null ? null : Number(formData.capacity),
      }

      await onSubmit(payload)
      setFormData(initialFormState)
      setErrors({})
      setSubmitError('')
    } catch (error) {
      const { fieldErrors, formError } = mapSubmitErrors(error, t)
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors)
        focusFirstError(fieldErrors)
      }
      setSubmitError(formError || t('eventForm.errors.serverFields'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const required = <span className="create-event-form__required" aria-hidden="true"> *</span>
  const optional = <span className="create-event-form__optional"> ({t('eventForm.optional')})</span>
  const describedBy = (field) => (errors[field] ? fieldId(`${field}-error`) : undefined)

  return (
    <section className="create-event-panel">
      <form className="create-event-form" onSubmit={handleSubmit} noValidate>
        <header className="create-event-panel__header create-event-panel__header--sticky">
          <div>
            <h2 id={titleId}>{isEditMode ? t('eventForm.editTitle') : t('eventForm.createTitle')}</h2>
            <p className="create-event-panel__subtitle">
              {isEditMode ? t('eventForm.editSubtitle') : t('eventForm.createSubtitle')}
            </p>
          </div>
          <button type="button" className="create-event-panel__cancel" onClick={onCancel} aria-label={t('eventForm.close')}>
            {t('eventForm.close')}
          </button>
        </header>

        <div className="create-event-panel__body">
          {/* An admin's changes are not reviewed, so these notes are for organizers. */}
          {!isAdminSite && isEditMode && moderationStatus === 'rejected' ? (
            <div className="create-event-form__notice create-event-form__notice--rejected create-event-form__full">
              <strong>{t('eventForm.rejectedTitle')}</strong>
              <span>{initialValues?.rejectionReason || t('organizerPage.row.noReason')}</span>
              <span>{t('eventForm.rejectedHelp')}</span>
            </div>
          ) : null}
          {!isAdminSite && isEditMode && moderationStatus === 'approved' ? (
            <div className="create-event-form__notice create-event-form__full">{t('eventForm.editApprovedNote')}</div>
          ) : null}

          <label className="create-event-form__full" htmlFor={fieldId('title')}>
            <span className="create-event-form__label-text">
              {t('eventForm.titleLabel')}
              {required}
              <span className="create-event-form__counter" aria-hidden="true">
                {formData.title.length}/{TITLE_MAX_LENGTH}
              </span>
            </span>
            <input
              id={fieldId('title')}
              type="text"
              value={formData.title}
              maxLength={TITLE_MAX_LENGTH}
              onChange={(event) => updateField('title', event.target.value)}
              placeholder={t('eventForm.titlePlaceholder')}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={describedBy('title')}
              disabled={busy}
            />
            {renderError('title')}
          </label>

          <div className="create-event-form__full create-event-form__row create-event-form__row--three">
            <label htmlFor={fieldId('date')}>
              <span className="create-event-form__label-text">{t('eventForm.dateLabel')}{required}</span>
              <input
                id={fieldId('date')}
                type="date"
                value={formData.date}
                min={isEditMode && originalDate && originalDate < todayInputValue() ? undefined : todayInputValue()}
                onChange={(event) => updateField('date', event.target.value)}
                aria-invalid={Boolean(errors.date)}
                aria-describedby={describedBy('date')}
                disabled={busy}
              />
              {renderError('date')}
            </label>
            <label htmlFor={fieldId('startTime')}>
              <span className="create-event-form__label-text">{t('eventForm.startLabel')}{required}</span>
              <input
                id={fieldId('startTime')}
                type="time"
                value={formData.startTime}
                onChange={(event) => updateField('startTime', event.target.value)}
                aria-invalid={Boolean(errors.startTime)}
                aria-describedby={describedBy('startTime')}
                disabled={busy}
              />
              {renderError('startTime')}
            </label>
            <label htmlFor={fieldId('endTime')}>
              <span className="create-event-form__label-text">{t('eventForm.endLabel')}{optional}</span>
              <input
                id={fieldId('endTime')}
                type="time"
                value={formData.endTime}
                onChange={(event) => updateField('endTime', event.target.value)}
                aria-invalid={Boolean(errors.endTime)}
                aria-describedby={describedBy('endTime')}
                disabled={busy}
              />
              {renderError('endTime')}
            </label>
          </div>

          <label className="create-event-form__full" htmlFor={fieldId('location')}>
            <span className="create-event-form__label-text">{t('eventForm.locationLabel')}{required}</span>
            <input
              id={fieldId('location')}
              type="text"
              value={formData.location}
              maxLength={LOCATION_MAX_LENGTH}
              onChange={(event) => updateField('location', event.target.value)}
              placeholder={t('eventForm.locationPlaceholder')}
              aria-invalid={Boolean(errors.location)}
              aria-describedby={describedBy('location')}
              disabled={busy}
              list={fieldId('places')}
            />
            <datalist id={fieldId('places')}>
              {getPlaceNames(languageCode).map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            {renderError('location')}
          </label>
          {renderPlaceHelp ? (
            <div className="create-event-form__full create-event-form__place-help">
              {renderPlaceHelp(formData, (place) => updateField('location', place))}
            </div>
          ) : null}

          <div className="create-event-form__full create-event-form__row">
            <label htmlFor={fieldId('category')}>
              <span className="create-event-form__label-text">{t('eventForm.categoryLabel')}{required}</span>
              <select
                id={fieldId('category')}
                value={formData.category && getCategoryKey(formData.category)}
                onChange={(event) => updateField('category', event.target.value)}
                aria-invalid={Boolean(errors.category)}
                aria-describedby={describedBy('category')}
                disabled={busy}
              >
                <option value="" disabled>
                  {t('eventForm.selectCategory')}
                </option>
                {categoryKeys.map((value) => (
                  <option key={value} value={value}>
                    {getCategoryName(value, t)}
                  </option>
                ))}
              </select>
              {renderError('category')}
            </label>
            <label htmlFor={fieldId('capacity')}>
              <span className="create-event-form__label-text">{t('eventForm.capacityLabel')}{optional}</span>
              <input
                id={fieldId('capacity')}
                type="number"
                min="1"
                inputMode="numeric"
                value={formData.capacity}
                onChange={(event) => updateField('capacity', event.target.value)}
                placeholder={t('eventForm.capacityPlaceholder')}
                aria-invalid={Boolean(errors.capacity)}
                aria-describedby={describedBy('capacity')}
                disabled={busy}
              />
              {renderError('capacity')}
            </label>
          </div>

          <label className="create-event-form__full" htmlFor={fieldId('description')}>
            <span className="create-event-form__label-text">{t('eventForm.descriptionLabel')}{required}</span>
            <textarea
              id={fieldId('description')}
              value={formData.description}
              onChange={(event) => updateField('description', event.target.value)}
              placeholder={t('eventForm.descriptionPlaceholder')}
              rows="5"
              aria-invalid={Boolean(errors.description)}
              aria-describedby={describedBy('description')}
              disabled={busy}
            />
            {renderError('description')}
          </label>

          <div className="create-event-form__full create-event-form__cover" id={fieldId('imageUrl')} tabIndex={-1}>
            <div className="create-event-form__poster" aria-hidden="true">
              <EventPoster event={posterDraft} as="div" />
            </div>
            <div className="create-event-form__cover-copy">
              <strong>{t('eventForm.posterPreview')}</strong>
              <span className="create-event-form__label-text">{t('eventForm.coverLabel')}{optional}</span>
              <p className="create-event-form__helper">
                {isSupabaseUploadConfigured() ? t('eventForm.coverHint') : t('eventForm.coverUnavailable')}
              </p>
              <div className="create-event-form__image-buttons">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="create-event-form__file-input"
                  onChange={handleImageUpload}
                  disabled={busy || !isSupabaseUploadConfigured()}
                />
                <button
                  type="button"
                  className="create-event-form__upload-button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy || !isSupabaseUploadConfigured()}
                >
                  {isUploadingImage
                    ? t('eventForm.uploading')
                    : customImage
                      ? t('eventForm.replaceImage')
                      : t('eventForm.uploadImage')}
                </button>
                {formData.imageUrl ? (
                  <button
                    type="button"
                    className="create-event-form__upload-button create-event-form__upload-button--ghost"
                    onClick={() => updateField('imageUrl', '')}
                    disabled={busy}
                  >
                    {t('eventForm.removeImage')}
                  </button>
                ) : null}
              </div>
              {renderError('imageUrl')}
            </div>
          </div>
        </div>

        {submitError ? (
          <div className="create-event-form__submit-feedback" role="alert" aria-live="assertive">
            {submitError}
          </div>
        ) : null}

        <footer className="create-event-form__actions create-event-form__actions--sticky">
          <p className="create-event-form__next-step">
            {isEditMode ? t('eventForm.editNextStep') : isAdminSite ? '' : t('eventForm.createNextStep')}
          </p>
          <div className="create-event-form__action-buttons">
            <button type="button" className="create-event-form__secondary" onClick={onCancel} disabled={busy}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="create-event-form__primary" disabled={busy}>
              {isSubmitting
                ? t('eventForm.saving')
                : isEditMode
                  ? t('eventForm.saveChanges')
                  : t(isAdminSite ? 'admin.event.publish' : 'eventForm.submitCreate')}
            </button>
          </div>
        </footer>
      </form>
    </section>
  )
}

export default CreateEventForm
