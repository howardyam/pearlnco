import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CampaignData } from '../../src/lib/api'
import { SignUpScreen } from '../../src/screens/SignUpScreen'

const mocks = vi.hoisted(() => ({
  saveProfile: vi.fn(),
  join: vi.fn(),
  showCampaign: vi.fn(),
  sendPageEvent: vi.fn(),
}))

vi.mock('../../src/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/api')>()
  return {
    ...actual,
    callSaveProfile: mocks.saveProfile,
    callJoin: mocks.join,
    callShowCampaign: mocks.showCampaign,
  }
})

vi.mock('../../src/lib/telemetry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/telemetry')>()
  return {
    ...actual,
    sendPageEvent: mocks.sendPageEvent,
  }
})

describe('SignUpScreen missing details and join flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders only missing items and explicitly sends marketing: false when unticked', async () => {
    const partialCampaign: CampaignData = {
      name: 'Sip Streak',
      live: true,
      joined: false,
      leaderboardId: null,
      firstName: 'Mei',
      tasks: [],
      missing: { fields: [], consents: ['privacy', 'marketing'] },
    }
    const joinedCampaign: CampaignData = { ...partialCampaign, joined: true, missing: { fields: [], consents: [] } }

    mocks.saveProfile.mockResolvedValue(undefined)
    mocks.join.mockResolvedValue({ leaderboardId: 'me', rewards: { given: [], gone: [] } })
    mocks.showCampaign.mockResolvedValue(joinedCampaign)
    const onReadyForTasks = vi.fn()

    render(
      <SignUpScreen
        initialStep="details"
        initialCampaign={partialCampaign}
        onBackToHome={vi.fn()}
        onUnauthenticated={vi.fn()}
        onReadyForTasks={onReadyForTasks}
      />,
    )

    // First name is NOT missing, so its input must not render.
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument()

    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(2)
    fireEvent.click(checkboxes[0]) // Tick privacy only; leave marketing unticked.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    })

    await vi.waitFor(() => expect(onReadyForTasks).toHaveBeenCalledTimes(1))
    expect(mocks.saveProfile).toHaveBeenCalledWith(
      'sign_up',
      {},
      { privacy: true, marketing: false },
      'Mei',
    )
    expect(mocks.join).toHaveBeenCalledTimes(1)
  })

  it('skips saveProfile and calls join directly when joined is false and missing is empty', async () => {
    const savedButUnjoined: CampaignData = {
      name: 'Sip Streak',
      live: true,
      joined: false,
      leaderboardId: null,
      firstName: 'Jun',
      tasks: [],
      missing: { fields: [], consents: [] },
    }
    mocks.join.mockResolvedValue({ leaderboardId: 'me', rewards: { given: [], gone: [] } })
    mocks.showCampaign.mockResolvedValue({ ...savedButUnjoined, joined: true })
    const onReadyForTasks = vi.fn()

    render(
      <SignUpScreen
        initialStep="details"
        initialCampaign={savedButUnjoined}
        onBackToHome={vi.fn()}
        onUnauthenticated={vi.fn()}
        onReadyForTasks={onReadyForTasks}
      />,
    )

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Join' }))
    })

    await vi.waitFor(() => expect(onReadyForTasks).toHaveBeenCalledTimes(1))
    expect(mocks.saveProfile).not.toHaveBeenCalled()
    expect(mocks.join).toHaveBeenCalledTimes(1)
  })
})
