import { useCallback, useEffect, useRef, useState } from 'react'
import { DesktopGate } from './components/DesktopGate'
import { ErrorBanner } from './components/ErrorBanner'
import { ErrorBoundary } from './components/ErrorBoundary'
import { RewardModal } from './components/RewardModal'
import {
  CampaignData,
  RewardsResult,
  callShowCampaign,
  callVisit,
  isSignedIn,
  signOut,
} from './lib/api'
import { AppError, GENERIC_ERROR_MESSAGE } from './lib/errors'
import {
  PageKind,
  installGlobalCrashHandlers,
  sendPageEvent,
  trackPageShown,
} from './lib/telemetry'
import { clearActiveMemberKey } from './lib/visitor'
import { HomeScreen } from './screens/HomeScreen'
import { LeaderboardScreen } from './screens/LeaderboardScreen'
import { SignUpScreen } from './screens/SignUpScreen'
import { TodayScreen } from './screens/TodayScreen'

type ViewState =
  | 'home'
  | 'loading_campaign'
  | 'sign_up_email'
  | 'sign_up_details'
  | 'tasks'
  | 'leaderboard'

function checkDesktop(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 640px)').matches
}

function viewToPageKind(isDesktop: boolean, view: ViewState): PageKind {
  if (isDesktop) return 'other'
  if (view === 'home') return 'home'
  if (view === 'sign_up_email' || view === 'sign_up_details') return 'sign_up'
  if (view === 'tasks') return 'tasks'
  if (view === 'leaderboard') return 'leaderboard'
  return 'other'
}

export function App() {
  const [isDesktop, setIsDesktop] = useState(checkDesktop)
  const [view, setView] = useState<ViewState>(() => (isSignedIn() ? 'loading_campaign' : 'home'))
  const [visitStatus, setVisitStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [visitError, setVisitError] = useState<string | null>(null)
  const [visitFailures, setVisitFailures] = useState(0)
  const [loginMethods, setLoginMethods] = useState<string[]>([])

  const [campaign, setCampaign] = useState<CampaignData | null>(null)
  const [campaignError, setCampaignError] = useState<string | null>(null)
  const [campaignFailures, setCampaignFailures] = useState(0)
  const [campaignLoading, setCampaignLoading] = useState(false)
  const [activeRewards, setActiveRewards] = useState<RewardsResult | null>(null)
  const [authNotice, setAuthNotice] = useState<string | null>(null)

  const initialVisitDoneRef = useRef(false)
  const intentSentRef = useRef(false)
  const pageRef = useRef<PageKind>(viewToPageKind(isDesktop, view))
  const knownNameRef = useRef<string | null>(null)

  const currentPageKind = viewToPageKind(isDesktop, view)
  pageRef.current = currentPageKind
  knownNameRef.current = campaign?.firstName ?? null

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)')
    const onChange = () => setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    trackPageShown(currentPageKind)
  }, [currentPageKind])

  useEffect(() => {
    return installGlobalCrashHandlers(
      () => pageRef.current,
      () => knownNameRef.current,
    )
  }, [])

  const runVisit = useCallback(async () => {
    setVisitStatus('loading')
    setVisitError(null)
    try {
      const offered = await callVisit('home')
      setLoginMethods(offered.loginMethods ?? [])
      setVisitFailures(0)
      setVisitStatus('ready')
    } catch (err) {
      setVisitFailures((n) => n + 1)
      setVisitStatus('error')
      setVisitError(err instanceof AppError ? err.userMessage : GENERIC_ERROR_MESSAGE)
    }
  }, [])

  const loadCampaign = useCallback(async (page: PageKind): Promise<CampaignData | null> => {
    setCampaignLoading(true)
    setCampaignError(null)
    try {
      const data = await callShowCampaign(page, knownNameRef.current)
      setCampaignFailures(0)
      setCampaign(data)
      if (!data.live || data.joined) {
        setView((prev) => (prev === 'leaderboard' ? 'leaderboard' : 'tasks'))
      } else {
        setView('sign_up_details')
      }
      return data
    } catch (err) {
      if (err instanceof AppError && err.code === 'unauthenticated') {
        signOut()
        setCampaign(null)
        setCampaignFailures(0)
        setAuthNotice(err.userMessage)
        setView('home')
        return null
      }
      setCampaignFailures((n) => n + 1)
      setCampaignError(err instanceof AppError ? err.userMessage : GENERIC_ERROR_MESSAGE)
      return null
    } finally {
      setCampaignLoading(false)
    }
  }, [])

  // Run initial visit + returning-member campaign fetch on phone view.
  useEffect(() => {
    if (isDesktop) return
    if (!initialVisitDoneRef.current) {
      initialVisitDoneRef.current = true
      void runVisit()
      if (isSignedIn()) {
        void loadCampaign('tasks')
      }
    }
  }, [isDesktop, runVisit, loadCampaign])

  const handleStartSignUp = async () => {
    setAuthNotice(null)
    if (!intentSentRef.current) {
      intentSentRef.current = true
      try {
        await callVisit('home', { intent: true })
      } catch {
        // Error already reported to siteError; do not trap member on Home.
      }
    }
    setView('sign_up_email')
  }

  const handleUnauthenticated = useCallback((message: string) => {
    signOut()
    clearActiveMemberKey()
    setCampaign(null)
    setAuthNotice(message)
    setView('home')
  }, [])

  const handleSignOut = useCallback(() => {
    signOut()
    clearActiveMemberKey()
    setCampaign(null)
    setActiveRewards(null)
    setAuthNotice(null)
    setView('home')
  }, [])

  const refreshActiveCampaign = useCallback(async (): Promise<CampaignData | null> => {
    try {
      const data = await callShowCampaign(pageRef.current, knownNameRef.current)
      setCampaign(data)
      return data
    } catch (err) {
      if (err instanceof AppError && err.code === 'unauthenticated') {
        handleUnauthenticated(err.userMessage)
      }
      return null
    }
  }, [handleUnauthenticated])

  if (isDesktop) {
    return (
      <ErrorBoundary getPage={() => pageRef.current} getKnownName={() => knownNameRef.current}>
        <DesktopGate />
      </ErrorBoundary>
    )
  }

  return (
    <ErrorBoundary getPage={() => pageRef.current} getKnownName={() => knownNameRef.current}>
      <main className="phone-shell">
        {authNotice && view === 'home' && <p className="info-banner">{authNotice}</p>}

        {view === 'home' && (
          <HomeScreen
            visitStatus={visitStatus}
            visitError={visitError}
            visitFailures={visitFailures}
            loginMethods={loginMethods}
            onRetryVisit={() => void runVisit()}
            onStartSignUp={handleStartSignUp}
          />
        )}

        {view === 'loading_campaign' && (
          <section className="screen">
            <div className="card stack">
              <p className="brand-eyebrow">Pearl &amp; Co. · Sip Streak</p>
              <h1 className="title">Welcome back</h1>
              {campaignLoading && (
                <div className="skeleton-stack" role="status" aria-label="Loading your Sip Streak">
                  <div className="skeleton-line skeleton-line-lg" />
                  <div className="skeleton-line" />
                  <div className="skeleton-line skeleton-line-sm" />
                </div>
              )}
              {campaignError && (
                <ErrorBanner
                  message={campaignError}
                  retrying={campaignLoading}
                  failureCount={campaignFailures}
                  onRetry={() => {
                    sendPageEvent('other', 'tapped', { button: 'retry' })
                    void loadCampaign('other')
                  }}
                />
              )}
            </div>
          </section>
        )}

        {(view === 'sign_up_email' || view === 'sign_up_details') && (
          <SignUpScreen
            initialStep={view === 'sign_up_details' ? 'details' : 'email'}
            initialCampaign={campaign}
            onBackToHome={() => setView('home')}
            onUnauthenticated={handleUnauthenticated}
            onReadyForTasks={(loadedCampaign, joinRewards) => {
              setCampaign(loadedCampaign)
              setView('tasks')
              if (joinRewards && (joinRewards.given.length > 0 || joinRewards.gone.length > 0)) {
                setActiveRewards(joinRewards)
              }
            }}
          />
        )}

        {view === 'tasks' && campaign && (
          <TodayScreen
            campaign={campaign}
            onRefreshCampaign={refreshActiveCampaign}
            onRewards={(rewards) => setActiveRewards(rewards)}
            onSwitchTab={(tab) => setView(tab)}
            onSignOut={handleSignOut}
            onUnauthenticated={handleUnauthenticated}
          />
        )}

        {view === 'leaderboard' && (
          <LeaderboardScreen
            firstName={campaign?.firstName ?? null}
            onSwitchTab={(tab) => setView(tab)}
            onSignOut={handleSignOut}
            onUnauthenticated={handleUnauthenticated}
          />
        )}

        {activeRewards && (
          <RewardModal
            rewards={activeRewards}
            onClose={() => {
              sendPageEvent(pageRef.current, 'tapped', { button: 'close' })
              setActiveRewards(null)
            }}
          />
        )}
      </main>
    </ErrorBoundary>
  )
}
