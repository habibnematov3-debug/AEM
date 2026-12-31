// Requests of the professor's and curator's cabinets and of the students' group feed.
import { apiRequest } from './aemApi'

const MAX_FILE_BYTES = 25 * 1024 * 1024
// Phones sometimes hand over a file whose name has no extension.
const EXTENSIONS = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'text/csv': 'csv',
  'text/comma-separated-values': 'csv',
  'text/plain': 'txt',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/zip': 'zip',
}

function getFileName(file) {
  const extension = EXTENSIONS[file.type]
  return (/\.[a-z0-9]{1,8}$/i.test(file.name) || !extension ? file.name : `${file.name}.${extension}`).slice(-200)
}

function normalizePost(raw) {
  return {
    id: raw.id,
    kind: raw.kind,
    subject: raw.subject,
    title: raw.title,
    body: raw.body,
    dueOn: raw.due_on,
    lessonDate: raw.lesson_date,
    change: raw.change,
    event: raw.event && {
      id: String(raw.event.id),
      title: raw.event.title,
      eventDate: raw.event.event_date,
      startTime: raw.event.start_time,
      location: raw.event.location,
    },
    author: raw.author,
    audience: raw.audience,
    files: raw.files,
    createdAt: raw.created_at,
  }
}

const normalizePosts = (payload) => payload.posts.map(normalizePost)

export async function fetchCabinet() {
  const payload = await apiRequest('/api/cabinet/')
  return { posts: normalizePosts(payload), memberCounts: payload.member_counts, roomChanges: payload.room_changes }
}

/** `group` is the one the account had when the server answered. */
export async function fetchGroupFeed() {
  const payload = await apiRequest('/api/cabinet/feed/')
  return { group: payload.group, posts: normalizePosts(payload) }
}

/** Creates a post, or changes the one with this id. */
export async function savePost(post, id) {
  const payload = await apiRequest(id ? `/api/cabinet/posts/${id}/` : '/api/cabinet/posts/', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify({
      kind: post.kind,
      subject: post.subject,
      title: post.title,
      body: post.body,
      due_on: post.dueOn,
      lesson_date: post.lessonDate,
      change: post.change,
      event_id: post.eventId,
      audience: post.audience,
      files: post.files,
    }),
  })
  return normalizePost(payload.post)
}

export function deletePost(id) {
  return apiRequest(`/api/cabinet/posts/${id}/`, { method: 'DELETE' })
}

function refusal(code) {
  return Object.assign(new Error(code), { payload: { code } })
}

/** Sends one file to storage. Resolves with what `savePost` needs to attach it. */
export async function uploadFile(file, onProgress) {
  if (file.size > MAX_FILE_BYTES) throw refusal('file_size')
  if (!file.size) throw refusal('file_empty')
  // The server knows which types are allowed.
  const name = getFileName(file)
  const signed = await apiRequest('/api/cabinet/files/', { method: 'POST', body: JSON.stringify({ name, size: file.size }) })
  // fetch() cannot report progress, and a presentation takes a while on a phone.
  await new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', signed.upload_url)
    request.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
    request.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total)
    request.onload = () => (request.status < 300 ? resolve() : reject(refusal('files_unavailable')))
    request.onerror = () => reject(refusal('files_unavailable'))
    request.send(file)
  })
  return { name, size: file.size, path: signed.path }
}

/** Storage links live for a few minutes, so each download asks for a new one. */
export async function downloadFile(id) {
  const { url } = await apiRequest(`/api/cabinet/files/${id}/`)
  window.location.assign(url)
}

const groupPath = (name) => `/api/cabinet/groups/${encodeURIComponent(name)}/`

function normalizeMembers(payload) {
  return payload.members.map((raw) => ({
    id: raw.id,
    name: raw.full_name,
    email: raw.email,
    parts: raw.parts,
    isConfirmed: raw.is_confirmed,
    events: raw.events.map((event) => ({ ...event, id: String(event.id), eventDate: event.event_date })),
  }))
}

export async function fetchGroupMembers(name) {
  return normalizeMembers(await apiRequest(groupPath(name)))
}

export async function confirmGroupMembers(name, ids) {
  return normalizeMembers(await apiRequest(groupPath(name), { method: 'PATCH', body: JSON.stringify({ confirm: ids }) }))
}

export function removeGroupMember(name, id) {
  return apiRequest(`${groupPath(name)}members/${id}/`, { method: 'DELETE' })
}

/** Super admins: any of `teacherName`, `curatorGroups` and `tutorGroups`, the answer to a tutor's request. */
export function saveUserCabinet(userId, { teacherName, curatorGroups, tutorGroups }) {
  return apiRequest(`/api/admin/users/${userId}/cabinet/`, {
    method: 'PUT',
    body: JSON.stringify({ teacher_name: teacherName, curator_groups: curatorGroups, tutor_groups: tutorGroups }),
  })
}
