import { describe, expect, it } from 'vitest'
import {
  GENERIC_ERROR_MESSAGE,
  USER_FACING_CODES,
  getRetryCooldownSeconds,
  parseBackendError,
  sanitizeErrorMessage,
} from '../../src/lib/errors'

function makeFunctionsError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string }
  err.code = `functions/${code}`
  return err
}

describe('parseBackendError', () => {
  it('shows the backend message without [status] for all 9 contract user-facing codes', () => {
    const cases: Array<[string, number, string]> = [
      ['invalid-argument', 400, 'Enter a valid email address.'],
      ['permission-denied', 403, "That code isn't right. 1 try left."],
      ['not-found', 404, 'No such task.'],
      ['resource-exhausted', 429, 'Too many tries. Ask for a new code.'],
      ['unauthenticated', 401, 'Log in first.'],
      ['unavailable', 503, 'Maintenance in progress.'],
      ['failed-precondition', 400, 'Please agree to the privacy notice to join.'],
      ['already-exists', 409, "You've already joined."],
      ['out-of-range', 400, 'Day index out of bounds.'],
    ]

    expect(USER_FACING_CODES.size).toBe(cases.length)

    for (const [code, status, expectedText] of cases) {
      const parsed = parseBackendError(makeFunctionsError(code, `${expectedText} [${status}]`))
      expect(parsed.code).toBe(code)
      expect(parsed.status).toBe(status)
      expect(parsed.userMessage).toBe(expectedText)
    }
  })

  it('shows generic message for internal [0], internal [500], unknown codes, and signIn plain errors', () => {
    const cut = parseBackendError(makeFunctionsError('internal', 'internal [0]'))
    expect(cut.code).toBe('internal')
    expect(cut.status).toBe(0)
    expect(cut.userMessage).toBe(GENERIC_ERROR_MESSAGE)

    const serverCrash = parseBackendError(makeFunctionsError('internal', 'DB exploded [500]'))
    expect(serverCrash.status).toBe(500)
    expect(serverCrash.userMessage).toBe(GENERIC_ERROR_MESSAGE)

    const unknownFn = parseBackendError(makeFunctionsError('deadline-exceeded', 'Timed out [504]'))
    expect(unknownFn.code).toBe('deadline-exceeded')
    expect(unknownFn.status).toBe(504)
    expect(unknownFn.userMessage).toBe(GENERIC_ERROR_MESSAGE)

    const signInErr = parseBackendError(new Error('auth/invalid-custom-token'))
    expect(signInErr.code).toBe('auth/invalid-custom-token')
    expect(signInErr.status).toBe(0)
    expect(signInErr.userMessage).toBe(GENERIC_ERROR_MESSAGE)
  })
})

describe('getRetryCooldownSeconds', () => {
  it('returns 0s on 1st failure, then 3s, 6s, and caps at 10s', () => {
    expect(getRetryCooldownSeconds(1)).toBe(0)
    expect(getRetryCooldownSeconds(2)).toBe(3)
    expect(getRetryCooldownSeconds(3)).toBe(6)
    expect(getRetryCooldownSeconds(4)).toBe(10)
    expect(getRetryCooldownSeconds(5)).toBe(10)
  })
})

describe('sanitizeErrorMessage', () => {
  it('strips emails, known member names, and URL query/hash fragments', () => {
    const raw =
      'Error for Aisyah (aisyah.tan@example.com) at https://pearlco.app/tasks?utm_source=ig#top or /join?step=2'
    const cleaned = sanitizeErrorMessage(raw, 'Aisyah')

    expect(cleaned).not.toContain('aisyah.tan@example.com')
    expect(cleaned).not.toMatch(/\bAisyah\b/i)
    expect(cleaned).not.toContain('utm_source')
    expect(cleaned).not.toContain('#top')
    expect(cleaned).not.toContain('step=2')
    expect(cleaned).toContain('/tasks')
    expect(cleaned).toContain('/join')
  })
})
