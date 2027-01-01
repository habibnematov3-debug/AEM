import { useState } from 'react'

import { useI18n } from '../i18n/LanguageContext'
import { formatDisplayDate } from '../i18n/formatDate'
import { countStudents, getAudienceName, getNextLessonDate, refuse } from '../utils/cabinet'
import { toDateKey } from '../utils/eventTime'
import { parseDateKey } from '../utils/timetable'
import FileField from './FileField'
import FormWindow from './FormWindow'
import { useFiles } from './useFiles'

const SECTION = { task: 'tasks', material: 'files', message: 'messages' }
const TITLE_HINT = { task: 'cabinet.form.taskTitle', material: 'cabinet.form.fileTitle', message: 'cabinet.form.messageTitle' }

/** "lecture_3.pptx" is a good enough title until the professor writes a better one. */
const titleFromFile = (name = '') => name.replace(/\.[^.]+$/, '').replaceAll('_', ' ').trim()

/** Groups that have the subject with this professor; their other groups are one click away. */
function GroupField({ groups, otherGroups, chosen, onChange }) {
  const { t } = useI18n()
  const names = groups.map(getAudienceName)
  const otherNames = otherGroups.map(getAudienceName)
  const [showsOthers, setShowsOthers] = useState(false)
  const hasOther = otherNames.some((name) => chosen.includes(name))
  const isAll = chosen.length === names.length && !hasOther
  const canShowOthers = otherNames.length > 0 && !showsOthers && !hasOther
  return (
    <div className="cab-field">
      <span className="cab-field__label">{t('cabinet.form.groups')}</span>
      {canShowOthers ? <small className="cab-field__help">{t('cabinet.form.groupsHelp')}</small> : null}
      <div className="cab-chips" role="group" aria-label={t('cabinet.form.groups')}>
        {names.length > 1 ? (
          <button type="button" aria-pressed={isAll} onClick={() => onChange(isAll ? [] : names)}>
            {t('cabinet.form.allGroups')}
          </button>
        ) : null}
        {[...names, ...(showsOthers || hasOther ? otherNames : [])].map((name) => {
          const isOn = chosen.includes(name)
          return (
            <button
              key={name}
              type="button"
              aria-pressed={isOn && !(isAll && names.length > 1)}
              // From "all", a click on one group means only that group.
              onClick={() => onChange(isAll && names.length > 1 ? [name] : isOn ? chosen.filter((item) => item !== name) : [...chosen, name])}
            >
              {name}
            </button>
          )
        })}
        {canShowOthers ? (
          <button type="button" className="cab-chips__more" onClick={() => setShowsOthers(true)}>
            {t('cabinet.form.otherGroups')}
          </button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Homework, lesson files or a curator's message. `teaching` is
 * [{ subject, groups }]; a curator has one entry without a subject. The form may
 * start with a subject and groups already chosen.
 */
function PostForm({ kind, post, teaching, startSubject, startGroups, timetables, teacherName, memberCounts, onSave, onClose }) {
  const { languageCode, t } = useI18n()
  const section = SECTION[kind]
  const [subject, setSubject] = useState(post?.subject ?? startSubject ?? teaching[0]?.subject ?? '')
  const groups = teaching.find((item) => item.subject === subject)?.groups ?? []
  const ownNames = groups.map(getAudienceName)
  const otherGroups = [...new Map(teaching.flatMap((item) => item.groups).map((group) => [getAudienceName(group), group])).values()]
    .filter((group) => !ownNames.includes(getAudienceName(group)))
    .sort((a, b) => getAudienceName(a).localeCompare(getAudienceName(b)))
  const getStartGroups = (list) => (list.length === 1 ? list.map(getAudienceName) : [])
  const [chosen, setChosen] = useState(() => (post?.audience ?? startGroups)?.map(getAudienceName) ?? getStartGroups(groups))
  const [title, setTitle] = useState(post?.title ?? '')
  const [body, setBody] = useState(post?.body ?? '')
  const [dueOn, setDueOn] = useState(post?.dueOn ?? '')
  const [takesAnswers, setTakesAnswers] = useState(post?.takesAnswers ?? true)
  const [isDirty, setIsDirty] = useState(false)
  const upload = useFiles(post?.files ?? [])

  const audience = [...groups, ...otherGroups].filter((group) => chosen.includes(getAudienceName(group)))
  const nextLesson = kind === 'task' ? getNextLessonDate(timetables, teacherName, subject, audience) : ''
  const suggestedTitle = kind === 'material' ? titleFromFile(upload.files[0]?.name) : ''

  const edit = (setter) => (value) => {
    setIsDirty(true)
    setter(value)
  }

  function changeSubject(value) {
    setIsDirty(true)
    setSubject(value)
    setChosen(getStartGroups(teaching.find((item) => item.subject === value).groups))
  }

  async function handleSubmit() {
    if (upload.isUploading) refuse('files_uploading')
    if (upload.hasFailed) refuse('files_failed')
    if (!audience.length) refuse('groups_required')
    const finalTitle = title.trim() || suggestedTitle
    if (!finalTitle) refuse('title_required')
    if (kind === 'task' && !dueOn) refuse('due_required')
    await onSave({ kind, subject, title: finalTitle, body, dueOn, takesAnswers, audience, files: upload.toSend() }, post?.id)
  }

  return (
    <FormWindow
      title={t(post ? `cabinet.${section}.editTitle` : `cabinet.${section}.add`)}
      submitLabel={t(post ? 'cabinet.save' : `cabinet.${section}.submit`)}
      note={audience.length ? t('cabinet.willGet', { count: countStudents(audience, memberCounts) }) : ''}
      isDirty={isDirty || upload.files.length !== (post?.files.length ?? 0)}
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      {kind === 'message' ? null : teaching.length > 1 ? (
        <label className="cab-field">
          <span className="cab-field__label">{t('cabinet.form.subject')}</span>
          <select value={subject} onChange={(event) => changeSubject(event.target.value)}>
            {teaching.map((item) => (
              <option key={item.subject}>{item.subject}</option>
            ))}
          </select>
        </label>
      ) : null}
      {/* A curator with one group has nothing to choose. */}
      {kind === 'message' && groups.length < 2 ? null : <GroupField key={subject} groups={groups} otherGroups={otherGroups} chosen={chosen} onChange={edit(setChosen)} />}
      <label className="cab-field">
        <span className="cab-field__label">{t('cabinet.form.title')}</span>
        <input
          type="text"
          value={title}
          maxLength={200}
          autoFocus
          placeholder={suggestedTitle || t(TITLE_HINT[kind])}
          onChange={(event) => edit(setTitle)(event.target.value)}
        />
      </label>
      {kind === 'task' ? (
        <div className="cab-field">
          <label className="cab-field__label" htmlFor="cab-due">
            {t('cabinet.form.due')}
          </label>
          <div className="cab-field__row">
            <input id="cab-due" type="date" value={dueOn} min={post ? undefined : toDateKey(new Date())} onChange={(event) => edit(setDueOn)(event.target.value)} />
            {nextLesson ? (
              <div className="cab-chips">
                <button type="button" aria-pressed={dueOn === nextLesson} onClick={() => edit(setDueOn)(nextLesson)}>
                  {t('cabinet.form.nextLesson', {
                    date: formatDisplayDate(parseDateKey(nextLesson), languageCode, { day: 'numeric', month: 'long' }),
                  })}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <label className="cab-field">
        <span className="cab-field__label">{t(kind === 'task' ? 'cabinet.form.taskBody' : 'cabinet.form.body')}</span>
        <textarea value={body} maxLength={5000} rows={kind === 'material' ? 2 : 3} placeholder={t('cabinet.form.bodyHelp')} onChange={(event) => edit(setBody)(event.target.value)} />
      </label>
      <FileField upload={upload} />
      {/* Once somebody has handed it in, there is nothing to choose. */}
      {kind === 'task' && !post?.counts?.handedIn ? (
        <label className="cab-check">
          <input type="checkbox" checked={takesAnswers} onChange={(event) => edit(setTakesAnswers)(event.target.checked)} />
          <span>
            <strong>{t('cabinet.answer.takes')}</strong>
            <small>{t('cabinet.answer.takesHelp')}</small>
          </span>
        </label>
      ) : null}
    </FormWindow>
  )
}

export default PostForm
