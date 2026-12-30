// Requests of surveys: answering them, and making and following them.
import { apiRequest } from './aemApi'

const normalizeQuestions = (questions) => questions.map(({ show_if: showIf, ...question }) => ({ ...question, showIf }))

const normalizeGroup = (raw) => ({ group: raw.group, answered: raw.answered, asked: raw.asked, isReminded: Boolean(raw.is_reminded) })

function normalizeSurvey(raw) {
  return {
    id: raw.id,
    role: raw.role,
    author: raw.author,
    title: raw.title,
    description: raw.description,
    isAnonymous: raw.is_anonymous,
    closesOn: raw.closes_on ?? '',
    state: raw.state,
    questionCount: raw.question_count,
    minutes: raw.minutes,
    conclusion: raw.conclusion,
    // For students.
    isAnswered: raw.is_answered,
    hasResults: raw.has_results,
    results: raw.results,
    groupProgress: raw.group_progress && normalizeGroup(raw.group_progress),
    // For the people who send surveys.
    isForAll: raw.is_for_all,
    showResults: raw.show_results,
    audience: raw.audience,
    updatedAt: raw.updated_at,
    answerCount: raw.answer_count,
    answered: raw.answered,
    asked: raw.asked,
    isOwn: raw.is_own,
    canReopen: raw.can_reopen,
    groups: raw.groups?.map(normalizeGroup),
    questions: raw.questions && normalizeQuestions(raw.questions),
  }
}

const normalizePayload = async (request) => normalizeSurvey((await request).survey)

const send = (path, method, data) => apiRequest(path, { method, body: data === undefined ? undefined : JSON.stringify(data) })

// --- Students ---

export async function fetchMySurveys() {
  const payload = await apiRequest('/api/surveys/')
  return payload.surveys.map(normalizeSurvey)
}

export function fetchSurvey(id) {
  return normalizePayload(apiRequest(`/api/surveys/${id}/`))
}

export function submitSurvey(id, answers) {
  return normalizePayload(send(`/api/surveys/${id}/`, 'POST', { answers }))
}

// --- Curators, professors and super admins ---

/** `own` is what the person looks after; `other` depends on `role` (see surveys.py). */
export async function fetchStaffSurveys(role) {
  const payload = await apiRequest(`/api/surveys/staff/?role=${role}`)
  return { own: payload.own.map(normalizeSurvey), other: payload.other.map(normalizeSurvey), memberCounts: payload.member_counts }
}

export function fetchStaffSurvey(id) {
  return normalizePayload(apiRequest(`/api/surveys/staff/${id}/`))
}

/** Creates a survey, or changes the one with this id. `isSent` false keeps it a draft. */
export function saveSurvey(role, draft, { id, isSent }) {
  const data = {
    role,
    title: draft.title,
    description: draft.description,
    questions: draft.questions?.map(({ showIf, ...question }) => ({ ...question, show_if: showIf })),
    is_anonymous: draft.isAnonymous,
    is_for_all: draft.isForAll,
    audience: draft.audience,
    show_results: draft.showResults,
    closes_on: draft.closesOn,
    publish: isSent,
  }
  return normalizePayload(send(id ? `/api/surveys/staff/${id}/` : '/api/surveys/staff/', id ? 'PUT' : 'POST', data))
}

export function reopenSurvey(id, closesOn) {
  return normalizePayload(send(`/api/surveys/staff/${id}/`, 'PUT', { closes_on: closesOn }))
}

export function saveConclusion(id, conclusion, showResults) {
  return normalizePayload(send(`/api/surveys/staff/${id}/`, 'PUT', { conclusion, show_results: showResults }))
}

export function closeSurvey(id) {
  return normalizePayload(send(`/api/surveys/staff/${id}/close/`, 'POST'))
}

export function deleteSurvey(id) {
  return send(`/api/surveys/staff/${id}/`, 'DELETE')
}

/** Reminds one group, or everybody when there is no `group`. Resolves with the number of people. */
export async function remindSurvey(id, group) {
  return (await send(`/api/surveys/staff/${id}/remind/`, 'POST', { group })).count
}

export async function fetchSurveyPeople(id, group) {
  const { people } = await apiRequest(`/api/surveys/staff/${id}/people/?${new URLSearchParams({ group })}`)
  return people.map((person) => ({ id: person.id, name: person.name, hasAnswered: person.has_answered }))
}

export function fetchSurveyResults(id, group = '') {
  return apiRequest(`/api/surveys/staff/${id}/results/?${new URLSearchParams({ group })}`)
}
