// A fake of our backend for the take-home task. It runs in the browser and keeps its state in localStorage, so a
// reload keeps the member logged in and joined. It is slow and sometimes fails on purpose, as real phones on real
// networks do. Read CONTRACT.md for what each call takes and answers.
//
//   import { call, signIn, signOut, isSignedIn, resetMock } from './mock/backend.js'
//
// The login code is always 123456. resetMock() clears everything, as if the member had never come.

const STORE = 'mock-backend'
const CAMPAIGN_ID = 'pearlco-sip-streak-my'

const load = () => JSON.parse(localStorage.getItem(STORE) || '{}')
const save = (s) => localStorage.setItem(STORE, JSON.stringify(s))
/** Today's date in Malaysia (UTC+8), as the Campaign's day runs from midnight there. */
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const STATUS = {
  'invalid-argument': 400, 'failed-precondition': 400, 'out-of-range': 400, unauthenticated: 401,
  'permission-denied': 403, 'not-found': 404, 'already-exists': 409, 'resource-exhausted': 429,
  internal: 500, unavailable: 503,
}

/** Throws an error shaped like Firebase's FunctionsError. */
function refuse(code, message, status = STATUS[code]) {
  const e = new Error(`${message} [${status}]`)
  e.code = `functions/${code}`
  throw e
}

const OTHERS = [
  ['Aisyah', 9], ['Wei Jie', 9], ['Priya', 8], ['Daniel', 8], ['Mei Ling', 7], ['Hafiz', 7], ['Jun', 6],
  ['Nurul', 6], ['Arjun', 5], ['Siti', 5], ['Kenneth', 4], ['Farah', 3], ['Ravi', 2], ['Chloe', 1],
]

const TASKS = [
  { id: 'checkin', name: 'Check in today', type: 'checkIn' },
  {
    id: 'poll', name: "Today's poll", type: 'questionnaire',
    questions: [{ id: 'q1', text: "What's your go-to drink?", options: [
      { id: 'brown-sugar', text: 'Brown sugar milk' }, { id: 'taro', text: 'Taro milk tea' },
      { id: 'jasmine', text: 'Jasmine green tea' }, { id: 'mango', text: 'Mango yakult' },
    ] }],
  },
]

const calls = {
  visit({ campaignId, visitorId }) {
    need(campaignId, visitorId)
    return { loginMethods: ['email'] }
  },

  sendLoginCode({ email, campaignId, visitorId }) {
    need(campaignId, visitorId)
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) refuse('invalid-argument', 'Enter a valid email address.')
    const s = load()
    s.code = { email: email.trim().toLowerCase(), tries: 5 }
    save(s)
    return { digits: 6 }
  },

  checkLoginCode({ email, code, campaignId, visitorId }) {
    need(campaignId, visitorId)
    const s = load()
    if (!s.code || s.code.email !== String(email).trim().toLowerCase()) refuse('failed-precondition', 'Ask for a code first.')
    if (s.code.tries <= 0) refuse('resource-exhausted', 'Too many tries. Ask for a new code.')
    if (String(code).trim() !== '123456') {
      s.code.tries--
      save(s)
      refuse('permission-denied', s.code.tries ? `That code isn't right. ${s.code.tries} ${s.code.tries === 1 ? 'try' : 'tries'} left.` : 'Too many tries. Ask for a new code.')
    }
    s.token = `token-${s.code.email}`
    delete s.code
    save(s)
    return { token: s.token }
  },

  showCampaign({ campaignId }) {
    const m = member(campaignId)
    const missing = { fields: m.firstName ? [] : ['firstName'], consents: ['privacy', 'marketing'].filter((c) => !(c in (m.consents ?? {}))) }
    return {
      name: 'Sip Streak', live: true, joined: !!m.joined, leaderboardId: m.joined ? 'me' : null, firstName: m.firstName ?? null,
      tasks: TASKS.map((t) => ({ ...t, done: (m.done?.[t.id] ?? '') === today() })),
      missing,
    }
  },

  saveProfile({ campaignId, visitorId, fields, consents }) {
    need(campaignId, visitorId)
    fields ??= {}
    consents ??= {}
    const s = load(), m = member(campaignId, s)
    if ('firstName' in fields) {
      const name = typeof fields.firstName === 'string' ? fields.firstName.trim() : ''
      if (!name || name.length > 40) refuse('invalid-argument', 'Enter your first name, up to 40 characters.')
      m.firstName = name
    }
    if ('privacy' in consents && consents.privacy !== true) refuse('failed-precondition', 'Please agree to the privacy notice to join.')
    m.consents = { ...m.consents, ...consents }
    save(s)
    return {}
  },

  join({ campaignId, visitorId }) {
    need(campaignId, visitorId)
    const s = load(), m = member(campaignId, s)
    if (!m.firstName || m.consents?.privacy !== true || !('marketing' in (m.consents ?? {}))) refuse('failed-precondition', 'Fill in your details first.')
    if (m.joined) refuse('already-exists', "You've already joined.")
    m.joined = true
    m.days = 0
    save(s)
    return { leaderboardId: 'me', rewards: { given: [], gone: [] } }
  },

  completeTask({ campaignId, taskId, answers }) {
    const s = load(), m = member(campaignId, s)
    if (!m.joined) refuse('failed-precondition', 'Join Sip Streak first.')
    const task = TASKS.find((t) => t.id === taskId)
    if (!task) refuse('not-found', 'No such task.')
    if (m.done?.[taskId] === today()) refuse('already-exists', taskId === 'checkin' ? "You've checked in today. Come back tomorrow." : "You've answered today's poll.")
    if (task.type === 'questionnaire') {
      const picked = answers?.q1?.options
      if (!Array.isArray(picked) || picked.length !== 1 || !task.questions[0].options.some((o) => o.id === picked[0])) {
        refuse('invalid-argument', 'Pick one answer.')
      }
    }
    m.done = { ...m.done, [taskId]: today() }
    const given = []
    if (taskId === 'checkin') {
      m.days = (m.days ?? 0) + 1
      if (m.days === 1) given.push({ id: 'topping', name: 'A free topping' })
    }
    save(s)
    return { rewards: { given, gone: [] } }
  },

  leaderboard({ campaignId }) {
    const m = member(campaignId)
    const all = [...OTHERS.map(([name, checkInDays]) => ({ name, checkInDays }))]
    if (m.joined) all.push({ name: m.firstName, checkInDays: m.days ?? 0, me: true })
    all.sort((a, b) => b.checkInDays - a.checkInDays)
    const rank = all.findIndex((e) => e.me) + 1
    return {
      top: all.slice(0, 10).map(({ name, checkInDays }) => ({ name, checkInDays })),
      mine: m.joined ? { rank, checkInDays: m.days ?? 0 } : null,
    }
  },
}

function need(campaignId, visitorId) {
  if (campaignId !== CAMPAIGN_ID) refuse('not-found', 'No such Campaign.')
  if (typeof visitorId !== 'string' || visitorId.length < 8) refuse('invalid-argument', 'Send the visitorId.')
}

/** The logged-in member's record, one per email, refusing a call without a login. */
function member(campaignId, s = load()) {
  if (campaignId !== CAMPAIGN_ID) refuse('not-found', 'No such Campaign.')
  if (!s.session || s.session !== s.token) refuse('unauthenticated', 'Log in first.')
  return ((s.members ??= {})[s.token.slice('token-'.length)] ??= {})
}

/**
 * Calls the fake backend: slow, and about 1 call in 8 is cut off as on a weak connection. Half of those are cut on the
 * way there, so nothing happened; the other half on the way back, after the backend had already done the work.
 */
export async function call(name, data = {}) {
  await wait(300 + Math.random() * 1200)
  const cut = Math.random() < 1 / 8
  const afterWork = Math.random() < 1 / 2
  if (cut && !afterWork) refuse('internal', 'internal', 0)
  const fn = calls[name]
  if (!fn) refuse('not-found', `No call named ${name}.`)
  const answer = JSON.parse(JSON.stringify(fn(data)))
  if (cut) refuse('internal', 'internal', 0)
  return answer
}

/** Logs in with the token checkLoginCode gave, as Firebase's signInWithCustomToken does. */
export async function signIn(token) {
  await wait(300)
  const s = load()
  if (!token || token !== s.token) throw new Error('auth/invalid-custom-token')
  s.session = token
  save(s)
}

export function signOut() {
  const s = load()
  delete s.session
  save(s)
}

/** Whether a member is logged in, as Firebase's currentUser would say. */
export const isSignedIn = () => { const s = load(); return !!s.session && s.session === s.token }

/** Clears everything, as if the member had never come. */
export function resetMock() {
  localStorage.removeItem(STORE)
}

// /pageEvent and /siteError on the page's own host: caught here and logged, so you can see what you send. It also works
// in a test setup with no fetch of its own, such as Jest's jsdom.
const realFetch = globalThis.fetch?.bind(globalThis)
globalThis.fetch = async (input, init) => {
  const path = String(input?.url ?? input)
  const kind = ['/pageEvent', '/siteError'].find((p) => new URL(path, globalThis.location?.href ?? 'http://localhost').pathname === p)
  if (!kind) {
    if (!realFetch) throw new TypeError('fetch is not available here')
    return realFetch(input, init)
  }
  const body = JSON.parse(init?.body ?? '{}')
  console.info(`[mock] ${kind}`, body.data)
  return typeof Response === 'function'
    ? new Response('{"result":null}', { status: 200, headers: { 'content-type': 'application/json' } })
    : { ok: true, status: 200, json: async () => ({ result: null }) }
}
