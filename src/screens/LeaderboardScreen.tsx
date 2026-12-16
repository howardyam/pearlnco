import { useCallback, useEffect, useRef, useState } from 'react'
import { ErrorBanner } from '../components/ErrorBanner'
import { DuplicateCallError, LeaderboardData, callLeaderboard } from '../lib/api'
import { AppError, GENERIC_ERROR_MESSAGE } from '../lib/errors'
import { sendPageEvent } from '../lib/telemetry'

interface LeaderboardScreenProps {
  firstName: string | null
  onSwitchTab: (tab: 'tasks' | 'leaderboard') => void
  onSignOut: () => void
  onUnauthenticated: (message: string) => void
}

function formatDays(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

export function LeaderboardScreen({
  firstName,
  onSwitchTab,
  onSignOut,
  onUnauthenticated,
}: LeaderboardScreenProps) {
  const [board, setBoard] = useState<LeaderboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [failureCount, setFailureCount] = useState(0)
  const loadingRef = useRef(false)

  const loadBoard = useCallback(async () => {
    if (loadingRef.current) return
    loadingRef.current = true
    setLoading(true)
    setErrorMsg(null)

    try {
      const data = await callLeaderboard('leaderboard', firstName)
      setFailureCount(0)
      setBoard(data)
    } catch (err) {
      if (err instanceof DuplicateCallError) return
      if (err instanceof AppError) {
        if (err.code === 'unauthenticated') {
          onUnauthenticated(err.userMessage)
          return
        }
        setFailureCount((n) => n + 1)
        setErrorMsg(err.userMessage)
      } else {
        setFailureCount((n) => n + 1)
        setErrorMsg(GENERIC_ERROR_MESSAGE)
      }
    } finally {
      loadingRef.current = false
      setLoading(false)
    }
  }, [firstName, onUnauthenticated])

  useEffect(() => {
    void loadBoard()
  }, [loadBoard])

  return (
    <section className="screen screen-with-tabs screen-leaderboard">
      <header className="top-bar">
        <div>
          <p className="brand-eyebrow">Pearl &amp; Co. · Sip Streak</p>
          <h1 className="title">Leaderboard</h1>
        </div>
        <button type="button" className="link-button" onClick={onSignOut}>
          Sign out
        </button>
      </header>

      <div className="card stack">
        <h2 className="card-title">Top 10</h2>

        {loading && !board && (
          <div className="skeleton-stack" role="status" aria-label="Loading standings">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="skeleton-row" />
            ))}
          </div>
        )}

        {errorMsg && (
          <ErrorBanner
            message={errorMsg}
            retrying={loading}
            failureCount={failureCount}
            onRetry={() => {
              sendPageEvent('leaderboard', 'tapped', { button: 'retry' })
              void loadBoard()
            }}
          />
        )}

        {board && (
          <ol className="board-list">
            {board.top.map((row, idx) => {
              const rank = idx + 1
              const isMe = board.mine?.rank === rank
              return (
                <li
                  key={`${rank}-${row.name}`}
                  className={`board-row ${isMe ? 'board-row-me' : ''}`}
                >
                  <span className="board-rank">#{rank}</span>
                  <span className="board-name">{row.name}</span>
                  <span className="board-days">{formatDays(row.checkInDays)}</span>
                </li>
              )
            })}
          </ol>
        )}
      </div>

      {board?.mine && (
        <div className="pinned-rank" aria-label="Your rank">
          You: #{board.mine.rank}, {formatDays(board.mine.checkInDays)}
        </div>
      )}

      <nav className="tab-bar" aria-label="Primary navigation">
        <button type="button" className="tab-btn" onClick={() => onSwitchTab('tasks')}>
          Today
        </button>
        <button type="button" className="tab-btn tab-btn-active" aria-current="page">
          Leaderboard
        </button>
      </nav>
    </section>
  )
}
