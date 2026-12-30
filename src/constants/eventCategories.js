// `tone` is the poster colour family; see src/styles/tiles.css.
export const EVENT_CATEGORIES = [
  { value: 'general', label: 'General', color: 'blue', tone: 'night' },
  { value: 'academic', label: 'Academic', color: 'indigo', tone: 'ajou' },
  { value: 'culture', label: 'Culture', color: 'teal', tone: 'pomegranate' },
  { value: 'music', label: 'Music', color: 'pink', tone: 'violet' },
  { value: 'sports', label: 'Sports', color: 'orange', tone: 'green' },
  { value: 'opening', label: 'Opening', color: 'green', tone: 'gold' },
  { value: 'workshop', label: 'Workshop', color: 'purple', tone: 'brick' },
  { value: 'networking', label: 'Networking', color: 'amber', tone: 'teal' },
]

// Older events may still carry these names.
const CATEGORY_ALIASES = {
  sport: 'sports',
  education: 'academic',
  tech: 'academic',
  hackathon: 'academic',
}

export function getCategoryKey(value) {
  const key = String(value ?? '').trim().toLowerCase()
  return CATEGORY_ALIASES[key] ?? (key || 'general')
}

function findCategory(value) {
  const key = getCategoryKey(value)
  return EVENT_CATEGORIES.find((category) => category.value === key)
}

export function getCategoryTone(value) {
  return findCategory(value)?.tone ?? 'night'
}

/** Category name in the reader's language; unknown categories keep their own name. */
export function getCategoryName(value, t) {
  const category = findCategory(value)
  return category ? t(`categories.${category.value}`) : value
}

export function getCategoryLabel(value) {
  const category = EVENT_CATEGORIES.find(cat => cat.value === value)
  return category ? category.label : value
}

export function getCategoryColor(value) {
  const category = EVENT_CATEGORIES.find(cat => cat.value === value)
  return category ? category.color : 'blue'
}

export function normalizeCategory(input) {
  if (!input || typeof input !== 'string') return 'general'
  
  const normalized = input.trim().toLowerCase()
  
  // Try exact match first
  const exactMatch = EVENT_CATEGORIES.find(cat => cat.value === normalized)
  if (exactMatch) return exactMatch.value
  
  // Try label match
  const labelMatch = EVENT_CATEGORIES.find(cat => 
    cat.label.toLowerCase() === normalized
  )
  if (labelMatch) return labelMatch.value
  
  // Try partial match
  const partialMatch = EVENT_CATEGORIES.find(cat => 
    cat.label.toLowerCase().includes(normalized) || 
    normalized.includes(cat.label.toLowerCase())
  )
  if (partialMatch) return partialMatch.value
  
  // Return default if no match
  return 'general'
}
