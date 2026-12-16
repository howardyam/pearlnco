const VISITOR_STORAGE_KEY = 'sip-streak:visitor-id'
const MEMBER_HASH_STORAGE_KEY = 'sip-streak:member-key'
const POLL_PICK_STORAGE_KEY = 'sip-streak:poll-picks'

let memoryVisitorId: string | null = null

function generateRandomId(): string {
  if (typeof crypto !== 'undefined') {
    if (typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
    if (typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16)
      crypto.getRandomValues(bytes)
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    }
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

/** Returns a persistent >= 8-char visitorId stored in localStorage. */
export function getVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_STORAGE_KEY)
    if (existing && existing.length >= 8) {
      return existing
    }
    const fresh = generateRandomId()
    localStorage.setItem(VISITOR_STORAGE_KEY, fresh)
    return fresh
  } catch {
    if (!memoryVisitorId || memoryVisitorId.length < 8) {
      memoryVisitorId = generateRandomId()
    }
    return memoryVisitorId
  }
}

/** Extracts only utm_* query tags from the URL search string. */
export function getUtmParams(search = typeof window !== 'undefined' ? window.location.search : ''): Record<string, string> {
  const result: Record<string, string> = {}
  const params = new URLSearchParams(search)
  for (const [key, value] of params.entries()) {
    if (key.startsWith('utm_')) {
      result[key] = value
    }
  }
  return result
}

/** Returns today's YYYY-MM-DD key in Malaysia time (UTC+8). */
export function getMalaysiaDateKey(now = Date.now()): string {
  return new Date(now + 8 * 3600e3).toISOString().slice(0, 10)
}

function hashIdentity(value: string): string {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

/** Saves a non-PII hash of the signed-in email so local poll picks stay scoped per member across reloads. */
export function setActiveMemberKey(email: string): void {
  try {
    const normalized = email.trim().toLowerCase()
    if (!normalized) return
    localStorage.setItem(MEMBER_HASH_STORAGE_KEY, hashIdentity(normalized))
  } catch {
    // Best-effort only.
  }
}

export function getActiveMemberKey(): string {
  try {
    return localStorage.getItem(MEMBER_HASH_STORAGE_KEY) || 'member'
  } catch {
    return 'member'
  }
}

export function clearActiveMemberKey(): void {
  try {
    localStorage.removeItem(MEMBER_HASH_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

/** Remembers today's poll selection locally per member so the UI can highlight their pick after reload. */
export function saveLocalPollPick(taskId: string, optionId: string): void {
  try {
    const dateKey = getMalaysiaDateKey()
    const key = `${getActiveMemberKey()}:${dateKey}:${taskId}`
    const raw = localStorage.getItem(POLL_PICK_STORAGE_KEY)
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {}
    const next: Record<string, string> = {}
    for (const [k, v] of Object.entries(map)) {
      if (k.includes(`:${dateKey}:`)) next[k] = v
    }
    next[key] = optionId
    localStorage.setItem(POLL_PICK_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Best-effort local hint only.
  }
}

export function getLocalPollPick(taskId: string): string | null {
  try {
    const dateKey = getMalaysiaDateKey()
    const key = `${getActiveMemberKey()}:${dateKey}:${taskId}`
    const raw = localStorage.getItem(POLL_PICK_STORAGE_KEY)
    if (!raw) return null
    const map = JSON.parse(raw) as Record<string, string>
    return typeof map[key] === 'string' ? map[key] : null
  } catch {
    return null
  }
}
