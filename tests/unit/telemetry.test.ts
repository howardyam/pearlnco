import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reportSiteError, sendPageEvent, trackPageShown } from '../../src/lib/telemetry'

function mockFetchOk() {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('{"result":null}', { status: 200 }))
}

describe('pageEvent telemetry', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sends pageEvent to configured env path with keepalive and swallows rejected fetch', async () => {
    const spy = mockFetchOk()

    sendPageEvent('sign_up', 'login_chosen', { login: 'email' })
    expect(spy).toHaveBeenCalledTimes(1)

    const [url, init] = spy.mock.calls[0]
    expect(url).toBe(import.meta.env.PAGE_EVENT_PATH)
    expect(init?.method).toBe('POST')
    expect(init?.keepalive).toBe(true)

    const payload = JSON.parse(String(init?.body))
    expect(payload.data).toMatchObject({
      campaignId: import.meta.env.CAMPAIGN_ID,
      page: 'sign_up',
      name: 'login_chosen',
      login: 'email',
    })
    expect(payload.data.visitorId.length).toBeGreaterThanOrEqual(8)

    spy.mockRejectedValueOnce(new Error('network down'))
    expect(() => sendPageEvent('home', 'tapped', { button: 'start' })).not.toThrow()
  })

  it('fires page_shown only when the active page kind changes', () => {
    const spy = mockFetchOk()

    trackPageShown('home')
    trackPageShown('home')
    trackPageShown('sign_up')
    trackPageShown('sign_up')
    trackPageShown('tasks')

    expect(spy).toHaveBeenCalledTimes(3)
    const pages = spy.mock.calls.map((c) => JSON.parse(String(c[1]?.body)).data.page)
    expect(pages).toEqual(['home', 'sign_up', 'tasks'])
  })
})

describe('siteError telemetry', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('dedupes identical (where, code, status), caps at 5 per load, and scrubs PII', () => {
    const spy = mockFetchOk()

    const err1 = Object.assign(new Error("That code isn't right. [403]"), {
      code: 'functions/permission-denied',
    })
    reportSiteError({ page: 'sign_up', where: 'checkLoginCode', error: err1 })
    reportSiteError({ page: 'sign_up', where: 'checkLoginCode', error: err1 })
    expect(spy).toHaveBeenCalledTimes(1)

    const firstPayload = JSON.parse(String(spy.mock.calls[0][1]?.body)).data
    expect(firstPayload).toMatchObject({
      campaignId: import.meta.env.CAMPAIGN_ID,
      page: 'sign_up',
      where: 'checkLoginCode',
      code: 'permission-denied',
      status: 403,
      message: "That code isn't right. [403]",
    })

    for (let i = 2; i <= 6; i++) {
      const e = Object.assign(new Error(`Error ${i} for Wei Jie at a@b.com https://x.co/p?q=1 [500]`), {
        code: 'functions/internal',
      })
      reportSiteError({ page: 'tasks', where: `call${i}`, error: e, knownName: 'Wei Jie' })
    }

    // 1 initial + 4 more = max 5; 6th distinct error is ignored.
    expect(spy).toHaveBeenCalledTimes(5)

    const lastPayload = JSON.parse(String(spy.mock.calls[4][1]?.body)).data
    expect(lastPayload.message).not.toContain('Wei Jie')
    expect(lastPayload.message).not.toContain('a@b.com')
    expect(lastPayload.message).not.toContain('q=1')
  })

  it('omits code and status on crash errors and never throws when fetch rejects', () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))

    expect(() =>
      reportSiteError({
        page: 'tasks',
        where: 'crash',
        error: new Error('Boom for Nurul'),
        knownName: 'Nurul',
      }),
    ).not.toThrow()

    expect(spy).toHaveBeenCalledTimes(1)
    const [url, init] = spy.mock.calls[0]
    expect(url).toBe(import.meta.env.SITE_ERROR_PATH)

    const payload = JSON.parse(String(init?.body)).data
    expect(payload.where).toBe('crash')
    expect(payload.page).toBe('tasks')
    expect('code' in payload).toBe(false)
    expect('status' in payload).toBe(false)
    expect(payload.message).not.toContain('Nurul')
  })
})
