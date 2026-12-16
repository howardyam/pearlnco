export const GENERIC_ERROR_MESSAGE = 'Something went wrong. Please try again.'

/** Progressive cooldown (seconds) for repeated consecutive failures on the same action. */
export function getRetryCooldownSeconds(failureCount: number): number {
  if (failureCount <= 1) return 0
  if (failureCount === 2) return 3
  if (failureCount === 3) return 6
  return 10
}

/** Exact Firebase function error codes whose message may be shown to the member. */
export const USER_FACING_CODES = new Set<string>([
  'invalid-argument',
  'permission-denied',
  'not-found',
  'resource-exhausted',
  'unauthenticated',
  'unavailable',
  'failed-precondition',
  'already-exists',
  'out-of-range',
])

export interface ParsedError {
  code: string
  status: number
  rawMessage: string
  userMessage: string
}

const TRAILING_STATUS_RE = /\s*\[(\d+)\]\s*$/
const EMAIL_RE = /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/g
const FULL_URL_RE = /https?:\/\/[^\s"'<>]+/gi
const QUERY_OR_HASH_PATH_RE = /(\/[^\s?#"'<>]*)[?#][^\s"'<>]*/g

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Parses Firebase FunctionsError-like objects and generic JS Errors per CONTRACT.md. */
export function parseBackendError(err: unknown): ParsedError {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '')
  const rawCode = typeof (err as { code?: unknown } | null)?.code === 'string'
    ? (err as { code: string }).code
    : ''

  let code = 'unknown'
  if (rawCode.startsWith('functions/')) {
    code = rawCode.slice('functions/'.length) || 'unknown'
  } else if (rawCode) {
    code = rawCode
  } else if (rawMessage.startsWith('auth/')) {
    code = rawMessage.split(/\s+/)[0]
  }

  const statusMatch = TRAILING_STATUS_RE.exec(rawMessage)
  const status = statusMatch ? Number(statusMatch[1]) : 0
  const cleanMessage = rawMessage.replace(TRAILING_STATUS_RE, '').trim()

  const userMessage = USER_FACING_CODES.has(code) && cleanMessage
    ? cleanMessage
    : GENERIC_ERROR_MESSAGE

  return { code, status, rawMessage, userMessage }
}

/** Strips emails, known member names, and any URL query/hash strings before logging siteError. */
export function sanitizeErrorMessage(text: string, knownName?: string | null): string {
  let out = text.replace(EMAIL_RE, '[redacted]')

  out = out.replace(FULL_URL_RE, (match) => {
    try {
      return new URL(match).pathname || '/'
    } catch {
      return '[url]'
    }
  })

  out = out.replace(QUERY_OR_HASH_PATH_RE, '$1')

  const trimmedName = typeof knownName === 'string' ? knownName.trim() : ''
  if (trimmedName.length >= 2) {
    const nameRe = new RegExp(`\\b${escapeRegExp(trimmedName)}\\b`, 'gi')
    out = out.replace(nameRe, '[redacted]')
  }

  return out
}

export class AppError extends Error {
  readonly code: string
  readonly status: number
  readonly rawMessage: string
  readonly userMessage: string

  constructor(parsed: ParsedError) {
    super(parsed.userMessage)
    this.name = 'AppError'
    this.code = parsed.code
    this.status = parsed.status
    this.rawMessage = parsed.rawMessage
    this.userMessage = parsed.userMessage
  }
}
