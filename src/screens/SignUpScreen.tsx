import { FormEvent, useEffect, useRef, useState } from 'react'
import { ErrorBanner } from '../components/ErrorBanner'
import { Modal } from '../components/Modal'
import {
  CampaignData,
  DuplicateCallError,
  RewardsResult,
  callCheckLoginCodeAndSignIn,
  callJoin,
  callSaveProfile,
  callSendLoginCode,
  callShowCampaign,
} from '../lib/api'
import { AppError, GENERIC_ERROR_MESSAGE } from '../lib/errors'
import { sendPageEvent } from '../lib/telemetry'
import { setActiveMemberKey } from '../lib/visitor'

type SignUpStep = 'email' | 'code' | 'details'
type RetryAction = 'sendCode' | 'resend' | 'verify' | 'join'

interface SignUpScreenProps {
  initialStep: 'email' | 'details'
  initialCampaign: CampaignData | null
  onBackToHome: () => void
  onUnauthenticated: (message: string) => void
  onReadyForTasks: (campaign: CampaignData, joinRewards?: RewardsResult) => void
}

function isTransientError(err: unknown): boolean {
  if (!(err instanceof AppError)) return true
  return err.code === 'internal' || err.code === 'unavailable'
}

export function SignUpScreen({
  initialStep,
  initialCampaign,
  onBackToHome,
  onUnauthenticated,
  onReadyForTasks,
}: SignUpScreenProps) {
  const [step, setStep] = useState<SignUpStep>(initialStep)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [digits, setDigits] = useState(6)
  const [campaign, setCampaign] = useState<CampaignData | null>(initialCampaign)

  // Missing-details form values
  const [firstName, setFirstName] = useState('')
  const [privacyChecked, setPrivacyChecked] = useState(false)
  const [marketingChecked, setMarketingChecked] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [showPrivacyModal, setShowPrivacyModal] = useState(false)

  // Async & feedback states
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorRetryable, setErrorRetryable] = useState(false)
  const [consecutiveFailures, setConsecutiveFailures] = useState(0)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)

  const busyRef = useRef(false)
  const loginChosenSentRef = useRef(false)
  const lastActionRef = useRef<RetryAction | null>(null)

  useEffect(() => {
    if (step === 'email' && !loginChosenSentRef.current) {
      loginChosenSentRef.current = true
      sendPageEvent('sign_up', 'login_chosen', { login: 'email' })
    }
  }, [step])

  const resetErrorState = () => {
    setErrorMsg(null)
    setErrorRetryable(false)
    setConsecutiveFailures(0)
  }

  const handleApiError = (action: RetryAction, err: unknown) => {
    if (err instanceof DuplicateCallError) return
    lastActionRef.current = action

    if (err instanceof AppError) {
      if (err.code === 'unauthenticated') {
        onUnauthenticated(err.userMessage)
        return
      }
      setErrorMsg(err.userMessage)
      const transient = isTransientError(err)
      setErrorRetryable(transient)
      setConsecutiveFailures((n) => (transient ? n + 1 : 0))
      return
    }

    setErrorMsg(GENERIC_ERROR_MESSAGE)
    setErrorRetryable(true)
    setConsecutiveFailures((n) => n + 1)
  }

  const runSendCode = async (isResend: boolean, isRetry = false) => {
    if (busyRef.current) return
    busyRef.current = true
    const action: RetryAction = isResend ? 'resend' : 'sendCode'
    setBusyAction(action)
    setErrorMsg(null)
    setInfoMsg(null)
    if (!isResend && !isRetry) {
      sendPageEvent('sign_up', 'tapped', { button: 'next' })
    }

    try {
      const res = await callSendLoginCode('sign_up', email)
      setDigits(res.digits || 6)
      resetErrorState()
      setStep('code')
      if (isResend) {
        setCode('')
        setInfoMsg('New code sent.')
      }
    } catch (err) {
      handleApiError(action, err)
    } finally {
      busyRef.current = false
      setBusyAction(null)
    }
  }

  const handleEmailSubmit = (e: FormEvent) => {
    e.preventDefault()
    void runSendCode(false)
  }

  const runVerifyCode = async (isRetry = false) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusyAction('verify')
    setErrorMsg(null)
    setInfoMsg(null)
    if (!isRetry) {
      sendPageEvent('sign_up', 'tapped', { button: 'next' })
    }

    try {
      await callCheckLoginCodeAndSignIn('sign_up', email, code)
      setActiveMemberKey(email)
      const fresh = await callShowCampaign('sign_up')
      resetErrorState()
      if (!fresh.live || fresh.joined) {
        onReadyForTasks(fresh)
        return
      }
      setCampaign(fresh)
      setProfileSaved(false)
      setStep('details')
    } catch (err) {
      handleApiError('verify', err)
    } finally {
      busyRef.current = false
      setBusyAction(null)
    }
  }

  const handleVerifyCode = (e: FormEvent) => {
    e.preventDefault()
    void runVerifyCode(false)
  }

  const missingFields = campaign?.missing.fields ?? []
  const missingConsents = campaign?.missing.consents ?? []
  const needsFirstName = missingFields.includes('firstName')
  const needsPrivacy = missingConsents.includes('privacy')
  const needsMarketing = missingConsents.includes('marketing')
  const hasMissing = !profileSaved && (needsFirstName || needsPrivacy || needsMarketing)

  const runJoin = async (isRetry = false) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusyAction('join')
    setErrorMsg(null)
    setInfoMsg(null)
    if (!isRetry) {
      sendPageEvent('sign_up', 'tapped', { button: 'next' })
    }

    const knownName = needsFirstName ? firstName.trim() : campaign?.firstName

    try {
      if (hasMissing) {
        const fields: Record<string, string> = {}
        const consents: Record<string, boolean> = {}
        if (needsFirstName) fields.firstName = firstName.trim()
        if (needsPrivacy) consents.privacy = privacyChecked
        // Always send marketing explicitly (false when unticked) per CONTRACT.md.
        if (needsMarketing) consents.marketing = marketingChecked

        await callSaveProfile('sign_up', fields, consents, knownName)
        setProfileSaved(true)
      }

      const joinedResult = await callJoin('sign_up', knownName)
      const updated = await callShowCampaign('sign_up', knownName)
      resetErrorState()
      onReadyForTasks(updated, joinedResult.rewards)
    } catch (err) {
      if (err instanceof AppError && err.code === 'already-exists') {
        // Reconcile if an earlier join attempt succeeded on the backend before dropping.
        resetErrorState()
        setInfoMsg(err.userMessage)
        try {
          const reconciled = await callShowCampaign('sign_up', knownName)
          if (reconciled.joined || !reconciled.live) {
            onReadyForTasks(reconciled)
            return
          }
          setCampaign(reconciled)
        } catch (reconcileErr) {
          handleApiError('join', reconcileErr)
        }
      } else {
        handleApiError('join', err)
      }
    } finally {
      busyRef.current = false
      setBusyAction(null)
    }
  }

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault()
    void runJoin(false)
  }

  const handleRetryLastAction = () => {
    sendPageEvent('sign_up', 'tapped', { button: 'retry' })
    const action = lastActionRef.current
    if (action === 'sendCode') void runSendCode(false, true)
    else if (action === 'resend') void runSendCode(true, true)
    else if (action === 'verify') void runVerifyCode(true)
    else if (action === 'join') void runJoin(true)
  }

  const isBusy = busyAction !== null

  return (
    <section className="screen">
      <div className="card stack">
        <div className="screen-top">
          <p className="brand-eyebrow">Pearl &amp; Co. · Sip Streak</p>
          {step !== 'details' && (
            <button
              type="button"
              className="link-button"
              disabled={isBusy}
              onClick={() => {
                if (busyRef.current) return
                sendPageEvent('sign_up', 'tapped', { button: 'back' })
                resetErrorState()
                setInfoMsg(null)
                if (step === 'code') {
                  setStep('email')
                } else {
                  onBackToHome()
                }
              }}
            >
              Back
            </button>
          )}
        </div>

        {step === 'email' && (
          <form className="stack" onSubmit={handleEmailSubmit} noValidate>
            <h1 className="title">Enter your email</h1>
            <p className="body-text">We&apos;ll send you a 6-digit login code.</p>

            <label className="field">
              <span className="field-label">Email address</span>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  if (errorMsg) resetErrorState()
                }}
                placeholder="you@example.com"
                autoComplete="email"
                inputMode="email"
                disabled={isBusy}
                required
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isBusy}
              aria-busy={busyAction === 'sendCode'}
            >
              {busyAction === 'sendCode' ? (
                <span className="btn-busy">
                  <span className="spinner" aria-hidden="true" />
                  Sending code...
                </span>
              ) : (
                'Send code'
              )}
            </button>

            {errorMsg && (
              <ErrorBanner
                message={errorMsg}
                retrying={isBusy}
                failureCount={consecutiveFailures}
                onRetry={errorRetryable ? handleRetryLastAction : undefined}
              />
            )}
          </form>
        )}

        {step === 'code' && (
          <form className="stack" onSubmit={handleVerifyCode} noValidate>
            <h1 className="title">Check your email</h1>
            <p className="body-text">
              We sent a {digits}-digit code to your email.
            </p>

            <label className="field">
              <span className="field-label">{digits}-digit code</span>
              <input
                type="text"
                className="input input-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value)
                  if (errorMsg) resetErrorState()
                }}
                placeholder="123456"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={digits}
                disabled={isBusy}
                required
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isBusy}
              aria-busy={busyAction === 'verify'}
            >
              {busyAction === 'verify' ? (
                <span className="btn-busy">
                  <span className="spinner" aria-hidden="true" />
                  Logging in...
                </span>
              ) : (
                'Log in'
              )}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={isBusy}
              aria-busy={busyAction === 'resend'}
              onClick={() => void runSendCode(true)}
            >
              {busyAction === 'resend' ? 'Sending new code...' : 'Send a new code'}
            </button>

            {infoMsg && <p className="info-banner">{infoMsg}</p>}
            {errorMsg && (
              <ErrorBanner
                message={errorMsg}
                retrying={isBusy}
                failureCount={consecutiveFailures}
                onRetry={errorRetryable ? handleRetryLastAction : undefined}
              />
            )}
          </form>
        )}

        {step === 'details' && (
          <form className="stack" onSubmit={handleJoinSubmit} noValidate>
            <h1 className="title">Almost there</h1>
            <p className="body-text">
              {hasMissing
                ? 'Just a few details to join Sip Streak.'
                : 'Your details are saved. Tap below to finish joining.'}
            </p>

            {hasMissing && needsFirstName && (
              <label className="field">
                <span className="field-label">First name</span>
                <input
                  type="text"
                  className="input"
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value)
                    if (errorMsg) resetErrorState()
                  }}
                  placeholder="Your first name"
                  autoComplete="given-name"
                  maxLength={40}
                  disabled={isBusy}
                  required
                />
              </label>
            )}

            {hasMissing && needsPrivacy && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={privacyChecked}
                  onChange={(e) => {
                    setPrivacyChecked(e.target.checked)
                    if (errorMsg) resetErrorState()
                  }}
                  disabled={isBusy}
                />
                <span>
                  I agree to the{' '}
                  <button
                    type="button"
                    className="inline-link"
                    onClick={() => setShowPrivacyModal(true)}
                  >
                    privacy notice
                  </button>
                  .
                </span>
              </label>
            )}

            {hasMissing && needsMarketing && (
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={marketingChecked}
                  onChange={(e) => setMarketingChecked(e.target.checked)}
                  disabled={isBusy}
                />
                <span>Send me Pearl &amp; Co. news and offers</span>
              </label>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isBusy}
              aria-busy={busyAction === 'join'}
            >
              {busyAction === 'join' ? (
                <span className="btn-busy">
                  <span className="spinner" aria-hidden="true" />
                  Joining...
                </span>
              ) : (
                'Join'
              )}
            </button>

            {infoMsg && <p className="info-banner">{infoMsg}</p>}
            {errorMsg && (
              <ErrorBanner
                message={errorMsg}
                retrying={isBusy}
                failureCount={consecutiveFailures}
                onRetry={errorRetryable ? handleRetryLastAction : undefined}
              />
            )}
          </form>
        )}
      </div>

      {showPrivacyModal && (
        <Modal
          title="Privacy notice"
          onClose={() => {
            sendPageEvent('sign_up', 'tapped', { button: 'close' })
            setShowPrivacyModal(false)
          }}
          closeLabel="Close"
        >
          <p className="body-text">
            Pearl &amp; Co. uses your email and first name to run Sip Streak, track daily check-ins,
            show your first name on the leaderboard, and issue your rewards. Marketing updates are
            only sent if you tick the optional box.
          </p>
        </Modal>
      )}
    </section>
  )
}
