// Import mock/backend.js first so its globalThis.fetch interceptor is active before any telemetry fetch runs.
import { call, isSignedIn, signIn, signOut } from '../../mock/backend.js'
import { getConfig } from './config'
import { AppError, parseBackendError } from './errors'
import { PageKind, reportSiteError } from './telemetry'
import { getUtmParams, getVisitorId } from './visitor'

export { isSignedIn, signOut }

export interface TaskOption {
  id: string
  text: string
}

export interface TaskQuestion {
  id: string
  text: string
  options: TaskOption[]
}

export interface CampaignTask {
  id: string
  name: string
  type: 'checkIn' | 'questionnaire'
  done: boolean
  questions?: TaskQuestion[]
}

export interface CampaignMissing {
  fields: string[]
  consents: string[]
}

export interface CampaignData {
  name: string
  live: boolean
  joined: boolean
  leaderboardId: string | null
  firstName: string | null
  tasks: CampaignTask[]
  missing: CampaignMissing
}

export interface RewardItem {
  id: string
  name: string
}

export interface RewardsResult {
  given: RewardItem[]
  gone: RewardItem[]
}

export interface LeaderboardRow {
  name: string
  checkInDays: number
}

export interface LeaderboardData {
  top: LeaderboardRow[]
  mine: { rank: number; checkInDays: number } | null
}

// Layer 2 double-click guard: blocks concurrent identical mutating API calls even before UI re-renders.
const inFlightMutations = new Set<string>()

export class DuplicateCallError extends Error {
  constructor(lockKey: string) {
    super(`Call already in flight: ${lockKey}`)
    this.name = 'DuplicateCallError'
  }
}

async function withMutationLock<T>(lockKey: string, fn: () => Promise<T>): Promise<T> {
  if (inFlightMutations.has(lockKey)) {
    throw new DuplicateCallError(lockKey)
  }
  inFlightMutations.add(lockKey)
  try {
    return await fn()
  } finally {
    inFlightMutations.delete(lockKey)
  }
}

async function invoke<T>(
  name: string,
  data: Record<string, unknown>,
  page: PageKind,
  knownName?: string | null,
): Promise<T> {
  try {
    return (await call(name, data)) as T
  } catch (err) {
    reportSiteError({ page, where: name, error: err, knownName })
    throw new AppError(parseBackendError(err))
  }
}

export async function callVisit(
  page: PageKind,
  options?: { intent?: boolean },
): Promise<{ loginMethods: string[] }> {
  const { campaignId } = getConfig()
  const visitorId = getVisitorId()
  const payload: Record<string, unknown> = {
    campaignId,
    visitorId,
    utm: getUtmParams(),
    referrer: typeof document !== 'undefined' ? document.referrer : '',
  }
  if (options?.intent) {
    payload.intent = true
  }
  return invoke<{ loginMethods: string[] }>('visit', payload, page)
}

export async function callSendLoginCode(page: PageKind, email: string): Promise<{ digits: number }> {
  const { campaignId } = getConfig()
  const visitorId = getVisitorId()
  return withMutationLock('sendLoginCode', () =>
    invoke<{ digits: number }>('sendLoginCode', { email, campaignId, visitorId }, page),
  )
}

export async function callCheckLoginCodeAndSignIn(
  page: PageKind,
  email: string,
  code: string,
): Promise<void> {
  const { campaignId } = getConfig()
  const visitorId = getVisitorId()
  return withMutationLock('checkLoginCode', async () => {
    const { token } = await invoke<{ token: string }>(
      'checkLoginCode',
      { email, code, campaignId, visitorId },
      page,
    )
    try {
      await signIn(token)
    } catch (err) {
      reportSiteError({ page, where: 'signIn', error: err })
      throw new AppError(parseBackendError(err))
    }
  })
}

export async function callShowCampaign(
  page: PageKind,
  knownName?: string | null,
): Promise<CampaignData> {
  const { campaignId } = getConfig()
  return invoke<CampaignData>('showCampaign', { campaignId }, page, knownName)
}

export async function callSaveProfile(
  page: PageKind,
  fields: Record<string, string>,
  consents: Record<string, boolean>,
  knownName?: string | null,
): Promise<void> {
  const { campaignId } = getConfig()
  const visitorId = getVisitorId()
  await withMutationLock('saveProfile', () =>
    invoke<Record<string, never>>(
      'saveProfile',
      { campaignId, visitorId, fields, consents },
      page,
      knownName ?? fields.firstName,
    ),
  )
}

export async function callJoin(
  page: PageKind,
  knownName?: string | null,
): Promise<{ leaderboardId: string | null; rewards: RewardsResult }> {
  const { campaignId } = getConfig()
  const visitorId = getVisitorId()
  return withMutationLock('join', () =>
    invoke<{ leaderboardId: string | null; rewards: RewardsResult }>(
      'join',
      { campaignId, visitorId },
      page,
      knownName,
    ),
  )
}

export async function callCompleteTask(
  page: PageKind,
  taskId: string,
  answers?: Record<string, { options: string[] }>,
  knownName?: string | null,
): Promise<{ rewards: RewardsResult }> {
  const { campaignId } = getConfig()
  const payload: Record<string, unknown> = { campaignId, taskId }
  if (answers !== undefined) {
    payload.answers = answers
  }
  return withMutationLock(`completeTask:${taskId}`, () =>
    invoke<{ rewards: RewardsResult }>('completeTask', payload, page, knownName),
  )
}

export async function callLeaderboard(
  page: PageKind,
  knownName?: string | null,
): Promise<LeaderboardData> {
  const { campaignId } = getConfig()
  return invoke<LeaderboardData>('leaderboard', { campaignId }, page, knownName)
}
