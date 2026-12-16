import { useEffect, useRef, useState } from 'react'
import { ErrorBanner } from '../components/ErrorBanner'
import {
  CampaignData,
  CampaignTask,
  DuplicateCallError,
  RewardsResult,
  callCompleteTask,
} from '../lib/api'
import { AppError, GENERIC_ERROR_MESSAGE } from '../lib/errors'
import { sendPageEvent } from '../lib/telemetry'
import { getLocalPollPick, getMalaysiaDateKey, saveLocalPollPick } from '../lib/visitor'

interface TodayScreenProps {
  campaign: CampaignData
  onRefreshCampaign: () => Promise<CampaignData | null>
  onRewards: (rewards: RewardsResult) => void
  onSwitchTab: (tab: 'tasks' | 'leaderboard') => void
  onSignOut: () => void
  onUnauthenticated: (message: string) => void
}

function isTransientError(err: unknown): boolean {
  if (!(err instanceof AppError)) return true
  return err.code === 'internal' || err.code === 'unavailable'
}

export function TodayScreen({
  campaign,
  onRefreshCampaign,
  onRewards,
  onSwitchTab,
  onSignOut,
  onUnauthenticated,
}: TodayScreenProps) {
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null)
  const [taskErrors, setTaskErrors] = useState<Record<string, string>>({})
  const [taskRetryable, setTaskRetryable] = useState<Record<string, boolean>>({})
  const [taskFailureCounts, setTaskFailureCounts] = useState<Record<string, number>>({})
  const [lastPollAttempt, setLastPollAttempt] = useState<
    Record<string, { questionId: string; optionId: string }>
  >({})
  const [taskNotes, setTaskNotes] = useState<Record<string, string>>({})
  const [droppedCheckIn, setDroppedCheckIn] = useState(false)
  const [malaysiaDay, setMalaysiaDay] = useState(() => getMalaysiaDateKey())
  const [pollPicks, setPollPicks] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const task of campaign.tasks) {
      if (task.type === 'questionnaire') {
        const saved = getLocalPollPick(task.id)
        if (saved) initial[task.id] = saved
      }
    }
    return initial
  })

  // Synchronous Layer 1 ref lock per taskId to prevent accidental rapid double-taps.
  const taskBusyRef = useRef<Set<string>>(new Set())

  // Refresh tasks automatically if Malaysia time crosses midnight while the page stays open.
  useEffect(() => {
    const checkRollover = () => {
      const current = getMalaysiaDateKey()
      if (current !== malaysiaDay) {
        setMalaysiaDay(current)
        void onRefreshCampaign()
      }
    }
    window.addEventListener('focus', checkRollover)
    document.addEventListener('visibilitychange', checkRollover)
    return () => {
      window.removeEventListener('focus', checkRollover)
      document.removeEventListener('visibilitychange', checkRollover)
    }
  }, [malaysiaDay, onRefreshCampaign])

  const clearTaskError = (taskId: string) => {
    setTaskErrors((prev) => {
      const next = { ...prev }
      delete next[taskId]
      return next
    })
    setTaskRetryable((prev) => {
      const next = { ...prev }
      delete next[taskId]
      return next
    })
  }

  const handleTaskError = async (task: CampaignTask, err: unknown) => {
    if (err instanceof DuplicateCallError) return

    if (err instanceof AppError) {
      if (err.code === 'unauthenticated') {
        onUnauthenticated(err.userMessage)
        return
      }

      if (err.code === 'already-exists') {
        clearTaskError(task.id)
        setTaskFailureCounts((prev) => ({ ...prev, [task.id]: 0 }))
        const note =
          task.type === 'checkIn' && droppedCheckIn
            ? `${err.userMessage} If this was your first check-in, your free topping is saved to your account.`
            : err.userMessage
        setTaskNotes((prev) => ({ ...prev, [task.id]: note }))
        await onRefreshCampaign()
        return
      }

      if (task.type === 'checkIn' && err.code === 'internal') {
        setDroppedCheckIn(true)
      }
      const transient = isTransientError(err)
      setTaskErrors((prev) => ({ ...prev, [task.id]: err.userMessage }))
      setTaskRetryable((prev) => ({ ...prev, [task.id]: transient }))
      setTaskFailureCounts((prev) => ({
        ...prev,
        [task.id]: transient ? (prev[task.id] ?? 0) + 1 : 0,
      }))
      return
    }

    setTaskErrors((prev) => ({ ...prev, [task.id]: GENERIC_ERROR_MESSAGE }))
    setTaskRetryable((prev) => ({ ...prev, [task.id]: true }))
    setTaskFailureCounts((prev) => ({ ...prev, [task.id]: (prev[task.id] ?? 0) + 1 }))
  }

  const handleCheckIn = async (task: CampaignTask) => {
    if (taskBusyRef.current.has(task.id) || task.done) return
    taskBusyRef.current.add(task.id)
    setBusyTaskId(task.id)
    clearTaskError(task.id)
    setTaskNotes((prev) => {
      const next = { ...prev }
      delete next[task.id]
      return next
    })

    try {
      const { rewards } = await callCompleteTask('tasks', task.id, undefined, campaign.firstName)
      setDroppedCheckIn(false)
      setTaskFailureCounts((prev) => ({ ...prev, [task.id]: 0 }))
      await onRefreshCampaign()
      if (rewards.given.length > 0 || rewards.gone.length > 0) {
        onRewards(rewards)
      }
    } catch (err) {
      await handleTaskError(task, err)
    } finally {
      taskBusyRef.current.delete(task.id)
      setBusyTaskId(null)
    }
  }

  const handlePollVote = async (task: CampaignTask, questionId: string, optionId: string) => {
    if (taskBusyRef.current.has(task.id) || task.done) return
    taskBusyRef.current.add(task.id)
    setBusyTaskId(task.id)
    setLastPollAttempt((prev) => ({ ...prev, [task.id]: { questionId, optionId } }))
    clearTaskError(task.id)

    try {
      const { rewards } = await callCompleteTask(
        'tasks',
        task.id,
        { [questionId]: { options: [optionId] } },
        campaign.firstName,
      )
      setTaskFailureCounts((prev) => ({ ...prev, [task.id]: 0 }))
      saveLocalPollPick(task.id, optionId)
      setPollPicks((prev) => ({ ...prev, [task.id]: optionId }))
      await onRefreshCampaign()
      if (rewards.given.length > 0 || rewards.gone.length > 0) {
        onRewards(rewards)
      }
    } catch (err) {
      await handleTaskError(task, err)
    } finally {
      taskBusyRef.current.delete(task.id)
      setBusyTaskId(null)
    }
  }

  const greetingName = campaign.firstName?.trim() || 'there'

  return (
    <section className="screen screen-with-tabs">
      <header className="top-bar">
        <div>
          <p className="brand-eyebrow">Pearl &amp; Co. · Sip Streak</p>
          <h1 className="title">Hi, {greetingName}</h1>
        </div>
        <button type="button" className="link-button" onClick={onSignOut}>
          Sign out
        </button>
      </header>

      {!campaign.live ? (
        <div className="card stack">
          <h2 className="card-title">Sip Streak has ended</h2>
          <p className="body-text">
            Thanks for sipping with us! You can still check the final standings on the Leaderboard.
          </p>
        </div>
      ) : (
        <div className="stack">
          {campaign.tasks.map((task) => {
            const isBusy = busyTaskId === task.id
            const errorMsg = taskErrors[task.id]
            const noteMsg = taskNotes[task.id]
            const failureCount = taskFailureCounts[task.id] ?? 1
            const retryable = taskRetryable[task.id] ?? false

            if (task.type === 'checkIn') {
              return (
                <article key={task.id} className="card stack">
                  <h2 className="card-title">{task.name}</h2>

                  {task.done ? (
                    <div className="done-pill" aria-live="polite">
                      Checked in today ✓
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isBusy}
                      aria-busy={isBusy}
                      onClick={() => void handleCheckIn(task)}
                    >
                      {isBusy ? (
                        <span className="btn-busy">
                          <span className="spinner" aria-hidden="true" />
                          Checking in...
                        </span>
                      ) : (
                        'Check in'
                      )}
                    </button>
                  )}

                  {noteMsg && <p className="info-banner">{noteMsg}</p>}
                  {errorMsg && (
                    <ErrorBanner
                      message={errorMsg}
                      retrying={isBusy}
                      failureCount={failureCount}
                      onRetry={
                        retryable
                          ? () => {
                              sendPageEvent('tasks', 'tapped', { button: 'retry' })
                              void handleCheckIn(task)
                            }
                          : undefined
                      }
                    />
                  )}
                </article>
              )
            }

            const question = task.questions?.[0]
            const savedPick = pollPicks[task.id]
            const retryPollTarget = lastPollAttempt[task.id]

            return (
              <article key={task.id} className="card stack">
                <div className="card-header-row">
                  <h2 className="card-title">{task.name}</h2>
                  {task.done && <span className="done-badge">Thanks for voting ✓</span>}
                </div>

                {question && (
                  <>
                    <p className="body-text">{question.text}</p>
                    <div className="poll-options">
                      {question.options.map((opt) => {
                        const isPicked = task.done && savedPick === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            className={`poll-option ${isPicked ? 'poll-option-picked' : ''}`}
                            disabled={task.done || isBusy}
                            aria-busy={isBusy}
                            onClick={() => void handlePollVote(task, question.id, opt.id)}
                          >
                            <span>{opt.text}</span>
                            {isPicked && <span aria-hidden="true">✓</span>}
                          </button>
                        )
                      })}
                    </div>
                  </>
                )}

                {isBusy && (
                  <p className="hint-text" aria-live="polite">
                    Saving your vote...
                  </p>
                )}
                {noteMsg && <p className="info-banner">{noteMsg}</p>}
                {errorMsg && (
                  <ErrorBanner
                    message={errorMsg}
                    retrying={isBusy}
                    failureCount={failureCount}
                    onRetry={
                      retryable && retryPollTarget
                        ? () => {
                            sendPageEvent('tasks', 'tapped', { button: 'retry' })
                            void handlePollVote(
                              task,
                              retryPollTarget.questionId,
                              retryPollTarget.optionId,
                            )
                          }
                        : undefined
                    }
                  />
                )}
              </article>
            )
          })}
        </div>
      )}

      <nav className="tab-bar" aria-label="Primary navigation">
        <button type="button" className="tab-btn tab-btn-active" aria-current="page">
          Today
        </button>
        <button type="button" className="tab-btn" onClick={() => onSwitchTab('leaderboard')}>
          Leaderboard
        </button>
      </nav>
    </section>
  )
}
