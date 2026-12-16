import { getConfig } from './config'
import { parseBackendError, sanitizeErrorMessage } from './errors'
import { getVisitorId } from './visitor'

export type PageKind = 'home' | 'sign_up' | 'tasks' | 'leaderboard' | 'other'
export type PageEventName = 'page_shown' | 'login_chosen' | 'tapped'
export type TappedButton = 'start' | 'next' | 'back' | 'retry' | 'close' | 'help'

const MAX_SITE_ERRORS_PER_LOAD = 5
const sentSiteErrorKeys = new Set<string>()
let siteErrorsSentCount = 0
let lastShownPage: PageKind | null = null

export function resetTelemetryState(): void {
  sentSiteErrorKeys.clear()
  siteErrorsSentCount = 0
  lastShownPage = null
}

function postKeepalive(path: string, data: Record<string, unknown>): void {
  try {
    void fetch(path, {
      method: 'POST',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data }),
    }).catch(() => {})
  } catch {
    // Telemetry must never block or throw.
  }
}

export function sendPageEvent(
  page: PageKind,
  name: PageEventName,
  extra?: { login?: 'email'; button?: TappedButton },
): void {
  try {
    const { campaignId, pageEventPath } = getConfig()
    const visitorId = getVisitorId()
    postKeepalive(pageEventPath, {
      campaignId,
      visitorId,
      page,
      name,
      ...(extra ?? {}),
    })
  } catch {
    // Ignore telemetry failures.
  }
}

/** Sends page_shown only when the active page kind changes. */
export function trackPageShown(page: PageKind): void {
  if (lastShownPage === page) return
  lastShownPage = page
  sendPageEvent(page, 'page_shown')
}

export interface SiteErrorInput {
  page: PageKind
  where: string
  error: unknown
  knownName?: string | null
}

/** Reports each distinct error once per page load (max 5), never waiting or throwing. */
export function reportSiteError({ page, where, error, knownName }: SiteErrorInput): void {
  try {
    if (siteErrorsSentCount >= MAX_SITE_ERRORS_PER_LOAD) return

    const { campaignId, siteErrorPath } = getConfig()
    const visitorId = getVisitorId()

    if (where === 'crash') {
      const rawCrash = error instanceof Error ? error.message : String(error ?? 'Uncaught error')
      const message = sanitizeErrorMessage(rawCrash, knownName)
      const dedupeKey = `crash|${message}`
      if (sentSiteErrorKeys.has(dedupeKey)) return

      sentSiteErrorKeys.add(dedupeKey)
      siteErrorsSentCount++
      // CONTRACT.md: a crash has neither code nor status.
      postKeepalive(siteErrorPath, {
        campaignId,
        visitorId,
        page,
        where: 'crash',
        message,
      })
      return
    }

    const parsed = parseBackendError(error)
    const message = sanitizeErrorMessage(parsed.rawMessage, knownName)
    const dedupeKey = `${where}|${parsed.code}|${parsed.status}`
    if (sentSiteErrorKeys.has(dedupeKey)) return

    sentSiteErrorKeys.add(dedupeKey)
    siteErrorsSentCount++
    postKeepalive(siteErrorPath, {
      campaignId,
      visitorId,
      page,
      where,
      code: parsed.code,
      status: parsed.status,
      message,
    })
  } catch {
    // Telemetry must never throw.
  }
}

export function installGlobalCrashHandlers(
  getPage: () => PageKind,
  getKnownName: () => string | null,
): () => void {
  const onError = (event: ErrorEvent) => {
    reportSiteError({
      page: getPage(),
      where: 'crash',
      error: event.error ?? event.message,
      knownName: getKnownName(),
    })
  }

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    reportSiteError({
      page: getPage(),
      where: 'crash',
      error: event.reason,
      knownName: getKnownName(),
    })
  }

  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onUnhandledRejection)

  return () => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onUnhandledRejection)
  }
}
