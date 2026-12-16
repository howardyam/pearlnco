import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CampaignData } from '../../src/lib/api'
import { SignUpScreen } from '../../src/screens/SignUpScreen'
import { TodayScreen } from '../../src/screens/TodayScreen'

function createDeferred<T>() {
  let resolve!: (val: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const mocks = vi.hoisted(() => ({
  sendLoginCode: vi.fn(),
  checkAndSignIn: vi.fn(),
  showCampaign: vi.fn(),
  saveProfile: vi.fn(),
  join: vi.fn(),
  completeTask: vi.fn(),
  sendPageEvent: vi.fn(),
}))

vi.mock('../../src/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/api')>()
  return {
    ...actual,
    callSendLoginCode: mocks.sendLoginCode,
    callCheckLoginCodeAndSignIn: mocks.checkAndSignIn,
    callShowCampaign: mocks.showCampaign,
    callSaveProfile: mocks.saveProfile,
    callJoin: mocks.join,
    callCompleteTask: mocks.completeTask,
  }
})

vi.mock('../../src/lib/telemetry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/telemetry')>()
  return {
    ...actual,
    sendPageEvent: mocks.sendPageEvent,
  }
})

const ACTIVE_CAMPAIGN: CampaignData = {
  name: 'Sip Streak',
  live: true,
  joined: true,
  leaderboardId: 'me',
  firstName: 'Aisyah',
  tasks: [
    { id: 'checkin', name: 'Check in today', type: 'checkIn', done: false },
    {
      id: 'poll',
      name: "Today's poll",
      type: 'questionnaire',
      done: false,
      questions: [
        {
          id: 'q1',
          text: "What's your go-to drink?",
          options: [
            { id: 'brown-sugar', text: 'Brown sugar milk' },
            { id: 'taro', text: 'Taro milk tea' },
            { id: 'jasmine', text: 'Jasmine green tea' },
            { id: 'mango', text: 'Mango yakult' },
          ],
        },
      ],
    },
  ],
  missing: { fields: [], consents: [] },
}

describe('sub-render rapid double-click protection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends only 1 request when Send code or Log in are double-clicked synchronously', async () => {
    const codeDeferred = createDeferred<{ digits: number }>()
    mocks.sendLoginCode.mockReturnValue(codeDeferred.promise)

    render(
      <SignUpScreen
        initialStep="email"
        initialCampaign={null}
        onBackToHome={vi.fn()}
        onUnauthenticated={vi.fn()}
        onReadyForTasks={vi.fn()}
      />,
    )

    fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
      target: { value: 'a@b.com' },
    })
    const sendBtn = screen.getByRole('button', { name: 'Send code' })
    fireEvent.click(sendBtn)
    fireEvent.click(sendBtn)
    expect(mocks.sendLoginCode).toHaveBeenCalledTimes(1)

    await act(async () => {
      codeDeferred.resolve({ digits: 6 })
    })
    await screen.findByText('Check your email')

    const verifyDeferred = createDeferred<void>()
    mocks.checkAndSignIn.mockReturnValue(verifyDeferred.promise)

    fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '123456' } })
    const loginBtn = screen.getByRole('button', { name: 'Log in' })
    fireEvent.click(loginBtn)
    fireEvent.click(loginBtn)
    expect(mocks.checkAndSignIn).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Send a new code' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()

    await act(async () => {
      verifyDeferred.reject(new Error('done'))
    })
    await screen.findByRole('alert')
  })

  it('sends only 1 Check-in call on synchronous rapid double-click', async () => {
    const deferred = createDeferred<{ rewards: { given: []; gone: [] } }>()
    mocks.completeTask.mockReturnValue(deferred.promise)

    render(
      <TodayScreen
        campaign={ACTIVE_CAMPAIGN}
        onRefreshCampaign={vi.fn().mockResolvedValue(ACTIVE_CAMPAIGN)}
        onRewards={vi.fn()}
        onSwitchTab={vi.fn()}
        onSignOut={vi.fn()}
        onUnauthenticated={vi.fn()}
      />,
    )

    const checkInBtn = screen.getByRole('button', { name: 'Check in' })
    fireEvent.click(checkInBtn)
    fireEvent.click(checkInBtn)
    expect(mocks.completeTask).toHaveBeenCalledTimes(1)

    await act(async () => {
      deferred.resolve({ rewards: { given: [], gone: [] } })
    })
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Check in' })).not.toBeDisabled())
  })

  it('locks all 4 poll option buttons simultaneously and blocks rapid second option tap', async () => {
    const deferred = createDeferred<{ rewards: { given: []; gone: [] } }>()
    mocks.completeTask.mockReturnValue(deferred.promise)

    render(
      <TodayScreen
        campaign={ACTIVE_CAMPAIGN}
        onRefreshCampaign={vi.fn().mockResolvedValue(ACTIVE_CAMPAIGN)}
        onRewards={vi.fn()}
        onSwitchTab={vi.fn()}
        onSignOut={vi.fn()}
        onUnauthenticated={vi.fn()}
      />,
    )

    const taroBtn = screen.getByRole('button', { name: 'Taro milk tea' })
    const mangoBtn = screen.getByRole('button', { name: 'Mango yakult' })

    // Synchronous taps on two different drinks before re-render.
    fireEvent.click(taroBtn)
    fireEvent.click(mangoBtn)
    expect(mocks.completeTask).toHaveBeenCalledTimes(1)
    expect(mocks.completeTask).toHaveBeenCalledWith(
      'tasks',
      'poll',
      { q1: { options: ['taro'] } },
      'Aisyah',
    )

    expect(screen.getByRole('button', { name: 'Brown sugar milk' })).toBeDisabled()
    expect(taroBtn).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Jasmine green tea' })).toBeDisabled()
    expect(mangoBtn).toBeDisabled()

    await act(async () => {
      deferred.resolve({ rewards: { given: [], gone: [] } })
    })
    await vi.waitFor(() => expect(taroBtn).not.toBeDisabled())
  })
})
