import { useRef, useState } from 'react'
import { ErrorBanner } from '../components/ErrorBanner'
import { Modal } from '../components/Modal'
import { sendPageEvent } from '../lib/telemetry'

interface HomeScreenProps {
  visitStatus: 'loading' | 'ready' | 'error'
  visitError: string | null
  visitFailures: number
  loginMethods: string[]
  onRetryVisit: () => void
  onStartSignUp: () => Promise<void>
}

export function HomeScreen({
  visitStatus,
  visitError,
  visitFailures,
  loginMethods,
  onRetryVisit,
  onStartSignUp,
}: HomeScreenProps) {
  const [showHowItWorks, setShowHowItWorks] = useState(false)
  const [starting, setStarting] = useState(false)
  const startBusyRef = useRef(false)

  const canJoin = visitStatus === 'ready' && loginMethods.includes('email')
  const isBusy = visitStatus === 'loading' || starting

  const handleJoinClick = async () => {
    if (startBusyRef.current || !canJoin) return
    startBusyRef.current = true
    setStarting(true)
    sendPageEvent('home', 'tapped', { button: 'start' })
    try {
      await onStartSignUp()
    } finally {
      startBusyRef.current = false
      setStarting(false)
    }
  }

  const handleOpenHelp = () => {
    sendPageEvent('home', 'tapped', { button: 'help' })
    setShowHowItWorks(true)
  }

  const handleCloseHelp = () => {
    sendPageEvent('home', 'tapped', { button: 'close' })
    setShowHowItWorks(false)
  }

  return (
    <section className="screen screen-home">
      <div className="hero-card">
        <p className="brand-eyebrow">Pearl &amp; Co.</p>
        <h1 className="hero-title">Sip Streak</h1>
        <p className="hero-copy">
          Check in every day. Top the board. Your first check-in gets you a free topping.
        </p>

        <button
          type="button"
          className="btn btn-primary btn-lg"
          onClick={handleJoinClick}
          disabled={!canJoin || isBusy}
          aria-busy={isBusy}
        >
          {visitStatus === 'loading' ? (
            <span className="btn-busy">
              <span className="spinner" aria-hidden="true" />
              Loading...
            </span>
          ) : starting ? (
            <span className="btn-busy">
              <span className="spinner" aria-hidden="true" />
              Opening...
            </span>
          ) : (
            'Join Sip Streak'
          )}
        </button>

        {visitStatus === 'error' && visitError && (
          <ErrorBanner
            message={visitError}
            failureCount={visitFailures}
            onRetry={() => {
              sendPageEvent('home', 'tapped', { button: 'retry' })
              onRetryVisit()
            }}
          />
        )}

        {visitStatus === 'ready' && !loginMethods.includes('email') && (
          <ErrorBanner message="Sign-up is not available right now. Please try again later." />
        )}

        <button type="button" className="link-button" onClick={handleOpenHelp}>
          How it works
        </button>
      </div>

      {showHowItWorks && (
        <Modal title="How it works" onClose={handleCloseHelp} closeLabel="Got it">
          <ol className="steps-list">
            <li>Sign in quickly with your email and a 6-digit code.</li>
            <li>Check in once a day and vote in today&apos;s drink poll.</li>
            <li>Get a free topping on your first check-in and climb the leaderboard.</li>
          </ol>
        </Modal>
      )}
    </section>
  )
}
