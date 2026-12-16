import { useEffect, useState } from 'react'
import { getRetryCooldownSeconds } from '../lib/errors'

interface ErrorBannerProps {
  message: string
  onRetry?: () => void
  retrying?: boolean
  failureCount?: number
}

export function ErrorBanner({
  message,
  onRetry,
  retrying = false,
  failureCount = 1,
}: ErrorBannerProps) {
  const hasRetry = Boolean(onRetry)
  const [cooldownLeft, setCooldownLeft] = useState(() =>
    hasRetry ? getRetryCooldownSeconds(failureCount) : 0,
  )

  useEffect(() => {
    if (!hasRetry) {
      setCooldownLeft(0)
      return
    }
    setCooldownLeft(getRetryCooldownSeconds(failureCount))
  }, [failureCount, message, hasRetry])

  useEffect(() => {
    if (cooldownLeft <= 0) return
    const timer = window.setInterval(() => {
      setCooldownLeft((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownLeft])

  const retryDisabled = retrying || cooldownLeft > 0
  const retryLabel = retrying
    ? 'Trying again...'
    : cooldownLeft > 0
      ? `Try again in ${cooldownLeft}s`
      : 'Try again'

  return (
    <div className="error-banner" role="alert">
      <p className="error-text">{message}</p>
      {onRetry && failureCount >= 3 && (
        <p className="error-helper">
          Still having trouble reaching Pearl &amp; Co. Please check your connection or try again in
          a moment.
        </p>
      )}
      {onRetry && (
        <button
          type="button"
          className="btn btn-retry"
          onClick={onRetry}
          disabled={retryDisabled}
          aria-busy={retrying}
        >
          {retryLabel}
        </button>
      )}
    </div>
  )
}
