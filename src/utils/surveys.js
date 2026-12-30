// What a survey is made of, and how it is answered, read and checked in the browser.
import { formatDisplayDate } from '../i18n/formatDate'
import { toDateKey } from './eventTime'
import { publicSiteUrl } from './site'
import { addDays, parseDateKey } from './timetable'

export const MAX_QUESTIONS = 40
export const MAX_OPTIONS = 25
export const RATINGS = [1, 2, 3, 4, 5]
export const KINDS = ['one', 'many', 'rating', 'text']

const newId = () => Math.random().toString(36).slice(2, 10)

export const newOption = (text = '') => ({ id: newId(), text })

// --- Making questions --------------------------------------------------------

/** The kinds the author picks from: one, many, rating, text. */
export function getKind(question) {
  if (question.type !== 'choice') return question.type
  return question.multiple ? 'many' : 'one'
}

export function newQuestion(kind, t, text = '', options = ['', '']) {
  const question = { id: newId(), text, required: kind !== 'text' }
  if (kind === 'text') return { ...question, type: 'text' }
  if (kind === 'rating') return { ...question, type: 'rating', low: t('surveys.editor.low'), high: t('surveys.editor.high') }
  return { ...question, type: 'choice', multiple: kind === 'many', other: false, options: options.map(newOption) }
}

/** The same question as another kind. Options survive a visit to "rating" and back. */
export function changeKind(question, kind, t) {
  const { id, text, required, showIf, options, other } = question
  const next = newQuestion(kind, t, text)
  return { ...next, id, required, showIf, ...(next.type === 'choice' && options?.length ? { options, other: Boolean(other) } : { options }) }
}

export function copyQuestion(question) {
  // Options keep their ids: they only have to differ within one question.
  return { ...question, id: newId() }
}

/** Conditions must point back to an earlier question; the rest are dropped. */
export function dropBrokenConditions(questions) {
  return questions.map((question, index) => {
    const source = questions.slice(0, index).find((item) => item.id === question.showIf?.question)
    const isFine = source?.type === 'choice' && source.options.some((option) => option.id === question.showIf.option)
    return question.showIf && !isFine ? { ...question, showIf: undefined } : question
  })
}

/** Only what belongs to the kind of each question, ready to be sent. */
export function tidyQuestions(questions) {
  return dropBrokenConditions(questions).map((question) => {
    const { id, type, text, required, showIf } = question
    const base = { id, type, text, required, showIf }
    if (type === 'rating') return { ...base, low: question.low, high: question.high }
    if (type === 'text') return base
    const options = question.options.filter((option) => option.text.trim())
    return { ...base, multiple: question.multiple, other: question.other, options }
  })
}

const NUMBER = /^\s*\d{1,3}\s*[.)]\s*/
const BULLET = /^\s*(?:[-–—•●*○◯□☐▢]|[A-Za-zА-Яа-я]\s*[.)])\s*/
const REQUIRED_MARK = /\s*\*\s*$/
const OTHER = /^(other|другое|boshqa|boshqasi)\s*[:.…_]*$/i

const startsQuestion = (line) => NUMBER.test(line) || REQUIRED_MARK.test(line) || line.endsWith('?')

function splitIntoBlocks(text) {
  const lines = text.replaceAll('\r', '').split('\n').map((line) => line.trim())
  const byGaps = lines.join('\n').split(/\n{2,}/).map((block) => block.split('\n').filter(Boolean)).filter((block) => block.length)
  // One block, or every line on its own: the empty lines do not say where questions start.
  if (byGaps.length > 1 && byGaps.some((block) => block.length > 1)) return byGaps
  const blocks = []
  for (const line of lines.filter(Boolean)) {
    if (!blocks.length || startsQuestion(line)) blocks.push([])
    blocks.at(-1).push(line)
  }
  return blocks
}

/**
 * Questions from text copied out of a document or a form: a question on one
 * line, its options on the lines below. Empty lines between questions are
 * enough; without them a question starts with a number or ends with "?" or "*".
 */
export function parseQuestions(text, t) {
  return splitIntoBlocks(text).slice(0, MAX_QUESTIONS).map(([first, ...rest]) => {
    const title = first.replace(NUMBER, '').replace(REQUIRED_MARK, '').slice(0, 500)
    const options = rest.map((line) => line.replace(rest.every((item) => NUMBER.test(item)) ? NUMBER : BULLET, '').trim()).filter(Boolean)
    if (!options.length) return newQuestion('text', t, title)
    if (options.length === 5 && options.every((option, index) => option === String(index + 1))) return newQuestion('rating', t, title)
    const named = options.filter((option) => !OTHER.test(option))
    return {
      ...newQuestion('one', t, title, named.slice(0, MAX_OPTIONS).map((option) => option.slice(0, 200))),
      other: named.length < options.length,
    }
  })
}

/** The first thing that stops a survey from being sent: { code, questionId }. */
export function findProblem(draft) {
  if (!draft.title.trim()) return { code: 'title_required' }
  if (!draft.questions.length) return { code: 'questions_required' }
  for (const question of draft.questions) {
    if (!question.text.trim()) return { code: 'question_text_required', questionId: question.id }
    if (question.type === 'choice') {
      const count = question.options.filter((option) => option.text.trim()).length + Number(question.other)
      if (count < 2) return { code: 'options_required', questionId: question.id }
    }
  }
  if (!draft.isForAll && !draft.audience.length) return { code: 'groups_required' }
  if (!draft.closesOn) return { code: 'closing_required' }
  return null
}

// --- Answering ---------------------------------------------------------------

/** The questions this person is shown, given what they have answered so far. */
export function getVisibleQuestions(questions, answers) {
  const visible = []
  for (const question of questions) {
    const { showIf } = question
    const isShown = !showIf || (visible.some((item) => item.id === showIf.question) && answers[showIf.question]?.picked?.includes(showIf.option))
    if (isShown) visible.push(question)
  }
  return visible
}

export function isAnswered(question, answer) {
  if (question.type === 'choice') return Boolean(answer?.picked?.length || answer?.other?.trim())
  return question.type === 'text' ? Boolean(answer?.trim()) : Boolean(answer)
}

/** Answers to the questions on screen; the server refuses any others. */
export function getFinalAnswers(questions, answers) {
  const given = getVisibleQuestions(questions, answers).filter((question) => isAnswered(question, answers[question.id]))
  return Object.fromEntries(given.map((question) => [question.id, answers[question.id]]))
}

// --- Reading -----------------------------------------------------------------

export const getPercent = (count, all) => (all ? Math.round((count / all) * 100) : 0)

export function getAverage(ratings) {
  const count = ratings.reduce((sum, item) => sum + item, 0)
  return count ? ratings.reduce((sum, item, index) => sum + item * (index + 1), 0) / count : 0
}

/** An answer as one line of text, for the downloaded table. */
export function describeAnswer(question, answer) {
  if (answer === undefined) return ''
  if (question.type !== 'choice') return answer
  const picked = question.options.filter((option) => answer.picked.includes(option.id)).map((option) => option.text)
  return [...picked, answer.other].filter(Boolean).join(', ')
}

/** "Closes today", "Closes tomorrow", "Until 5 January". */
export function getClosingText(survey, t, languageCode, now = new Date()) {
  const days = Math.round((parseDateKey(survey.closesOn) - parseDateKey(toDateKey(now))) / 86_400_000)
  if (survey.state === 'open' && days === 0) return t('surveys.closes.today')
  if (survey.state === 'open' && days === 1) return t('surveys.closes.tomorrow')
  const date = formatDisplayDate(parseDateKey(survey.closesOn), languageCode, { day: 'numeric', month: 'long' })
  return t(survey.state === 'open' ? 'surveys.closes.by' : 'surveys.closes.ended', { date })
}

export const getSizeText = (survey, t) => t('surveys.size', { count: survey.questionCount, minutes: survey.minutes })

export const getDayAfter = (days) => toDateKey(addDays(new Date(), days))

export const getSurveyUrl = (survey) => `${publicSiteUrl}/surveys/${survey.id}`

/** Opens Telegram with the link and a short text; the person picks the chat. */
export function getTelegramUrl(survey, t, languageCode) {
  const text = [survey.title, `${getSizeText(survey, t)}. ${getClosingText(survey, t, languageCode)}.`].join('\n')
  // Telegram shows a "+" where URLSearchParams would put one for a space.
  return `https://t.me/share/url?url=${encodeURIComponent(getSurveyUrl(survey))}&text=${encodeURIComponent(text)}`
}
