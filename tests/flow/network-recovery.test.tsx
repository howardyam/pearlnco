import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErrorBanner } from '../../src/components/ErrorBanner'
import { CampaignData } from '../../src/lib/api'
import { AppError, GENERIC_ERROR_MESSAGE } from '../../src/lib/errors'
import { SignUpScreen } from '../../src/screens/SignUpScreen'
import { TodayScreen } from '../../src/screens/TodayScreen'

const mocks = vi.hoisted(() => ({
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

const BASE_CAMPAIGN: CampaignData = {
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

describe('network recovery and outage retry cooldown', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('applies 0s -> 3s -> 6s progressive cooldown and outage helper note without silent auto-retries', () => {
    vi.useFakeTimers()
    const onRetry = vi.fn()

    const { rerender } = render(
      <ErrorBanner message={GENERIC_ERROR_MESSAGE} failureCount={1} onRetry={onRetry} />,
    )

    // 1st failure: immediately clickable (0s cooldown).
    const firstBtn = screen.getByRole('button', { name: 'Try again' })
    expect(firstBtn).not.toBeDisabled()
    fireEvent.click(firstBtn)
    expect(onRetry).toHaveBeenCalledTimes(1)

    // 2nd failure: 3s cooldown ticking down cleanly.
    rerender(<ErrorBanner message={GENERIC_ERROR_MESSAGE} failureCount={2} onRetry={onRetry} />)
    expect(screen.getByRole('button', { name: 'Try again in 3s' })).toBeDisabled()
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByRole('button', { name: 'Try again' })).not.toBeDisabled()

    // 3rd failure: 6s cooldown + calm helper text.
    rerender(<ErrorBanner message={GENERIC_ERROR_MESSAGE} failureCount={3} onRetry={onRetry} />)
    expect(screen.getByText(/Still having trouble reaching Pearl & Co\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again in 6s' })).toBeDisabled()
  })

  it('reconciles afterWork already-exists on join retry via showCampaign', async () => {
    const unjoined: CampaignData = {
      ...BASE_CAMPAIGN,
      joined: false,
      missing: { fields: [], consents: [] },
    }
    const joined: CampaignData = { ...BASE_CAMPAIGN, joined: true }

    mocks.join
      .mockRejectedValueOnce(
        new AppError({
          code: 'internal',
          status: 0,
          rawMessage: 'internal [0]',
          userMessage: GENERIC_ERROR_MESSAGE,
        }),
      )
      .mockRejectedValueOnce(
        new AppError({
          code: 'already-exists',
          status: 409,
          rawMessage: "You've already joined. [409]",
          userMessage: "You've already joined.",
        }),
      )
    mocks.showCampaign.mockResolvedValue(joined)
    const onReadyForTasks = vi.fn()

    render(
      <SignUpScreen
        initialStep="details"
        initialCampaign={unjoined}
        onBackToHome={vi.fn()}
        onUnauthenticated={vi.fn()}
        onReadyForTasks={onReadyForTasks}
      />,
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    })
    const retryBtn = await screen.findByRole('button', { name: 'Try again' })
    expect(mocks.join).toHaveBeenCalledTimes(1) // zero silent auto-retry

    await act(async () => {
      fireEvent.click(retryBtn)
    })
    await vi.waitFor(() => expect(onReadyForTasks).toHaveBeenCalledWith(joined))
  })

  it('reconciles afterWork check-in drop with calm Day-1 note and supports Poll Try again', async () => {
    mocks.completeTask
      .mockRejectedValueOnce(
        new AppError({
          code: 'internal',
          status: 0,
          rawMessage: 'internal [0]',
          userMessage: GENERIC_ERROR_MESSAGE,
        }),
      )
      .mockRejectedValueOnce(
        new AppError({
          code: 'already-exists',
          status: 409,
          rawMessage: "You've checked in today. Come back tomorrow. [409]",
          userMessage: "You've checked in today. Come back tomorrow.",
        }),
      )
      .mockRejectedValueOnce(
        new AppError({
          code: 'internal',
          status: 0,
          rawMessage: 'internal [0]',
          userMessage: GENERIC_ERROR_MESSAGE,
        }),
      )
      .mockResolvedValueOnce({ rewards: { given: [], gone: [] } })

    const onRefreshCampaign = vi.fn().mockResolvedValue(BASE_CAMPAIGN)
    const onRewards = vi.fn()

    render(
      <TodayScreen
        campaign={BASE_CAMPAIGN}
        onRefreshCampaign={onRefreshCampaign}
        onRewards={onRewards}
        onSwitchTab={vi.fn()}
        onSignOut={vi.fn()}
        onUnauthenticated={vi.fn()}
      />,
    )

    expect(screen.getByText('Hi, Aisyah')).toBeInTheDocument()

    // Check-in drops, then retry hits already-exists -> reconciles calmly without faking reward modal.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Check in' }))
    })
    const checkRetry = await screen.findByRole('button', { name: 'Try again' })
    await act(async () => {
      fireEvent.click(checkRetry)
    })

    await screen.findByText(/your free topping is saved to your account\./i)
    expect(onRefreshCampaign).toHaveBeenCalledTimes(1)
    expect(onRewards).not.toHaveBeenCalled()

    // Poll drops, then Try again retries the exact tapped drink option.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Taro milk tea' }))
    })
    const pollRetry = await screen.findByRole('button', { name: 'Try again' })
    await act(async () => {
      fireEvent.click(pollRetry)
    })

    await vi.waitFor(() => expect(onRefreshCampaign).toHaveBeenCalledTimes(2))
    expect(mocks.completeTask).toHaveBeenLastCalledWith(
      'tasks',
      'poll',
      { q1: { options: ['taro'] } },
      'Aisyah',
    )
  })

  it('shows ended notice when live is false while keeping Leaderboard tab interactive', () => {
    const onSwitchTab = vi.fn()
    render(
      <TodayScreen
        campaign={{ ...BASE_CAMPAIGN, live: false }}
        onRefreshCampaign={vi.fn()}
        onRewards={vi.fn()}
        onSwitchTab={onSwitchTab}
        onSignOut={vi.fn()}
        onUnauthenticated={vi.fn()}
      />,
    )

    expect(screen.getByText('Sip Streak has ended')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Check in' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Leaderboard' }))
    expect(onSwitchTab).toHaveBeenCalledWith('leaderboard')
  })
})
