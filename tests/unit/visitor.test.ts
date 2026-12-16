import { describe, expect, it, vi } from 'vitest'
import {
  clearActiveMemberKey,
  getLocalPollPick,
  getMalaysiaDateKey,
  getUtmParams,
  getVisitorId,
  saveLocalPollPick,
  setActiveMemberKey,
} from '../../src/lib/visitor'

describe('visitor helpers', () => {
  it('persists a >= 8 char visitorId and falls back safely when randomUUID is missing', () => {
    const originalCrypto = globalThis.crypto
    vi.stubGlobal('crypto', {
      getRandomValues: (arr: Uint8Array) => {
        for (let i = 0; i < arr.length; i++) arr[i] = i + 1
        return arr
      },
    })

    const id1 = getVisitorId()
    const id2 = getVisitorId()
    expect(id1.length).toBeGreaterThanOrEqual(8)
    expect(id2).toBe(id1)

    vi.stubGlobal('crypto', originalCrypto)
  })

  it('extracts only utm_* query params', () => {
    expect(getUtmParams('')).toEqual({})
    expect(getUtmParams('?utm_source=instagram&utm_campaign=sip&fbclid=xyz')).toEqual({
      utm_source: 'instagram',
      utm_campaign: 'sip',
    })
  })

  it('computes Malaysia date (UTC+8) across midnight', () => {
    const beforeMidnightMy = Date.UTC(2026, 11, 15, 15, 59, 59) // 23:59:59 UTC+8
    const afterMidnightMy = Date.UTC(2026, 11, 15, 16, 0, 0) // 00:00:00 UTC+8 next day
    expect(getMalaysiaDateKey(beforeMidnightMy)).toBe('2026-12-15')
    expect(getMalaysiaDateKey(afterMidnightMy)).toBe('2026-12-16')
  })

  it('isolates local poll picks per email hash without storing raw email', () => {
    setActiveMemberKey('Alice@example.com')
    saveLocalPollPick('poll', 'taro')
    expect(getLocalPollPick('poll')).toBe('taro')
    expect(localStorage.getItem('sip-streak:member-key')).not.toContain('alice')

    setActiveMemberKey('bob@example.com')
    expect(getLocalPollPick('poll')).toBeNull()

    clearActiveMemberKey()
    setActiveMemberKey('alice@example.com')
    expect(getLocalPollPick('poll')).toBe('taro')
  })
})
