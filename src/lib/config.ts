export interface AppConfig {
  campaignId: string
  pageEventPath: string
  siteErrorPath: string
}

function readRequiredEnv(value: string | undefined, name: string): string {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) {
    throw new Error(`Missing required environment setting: ${name}`)
  }
  return trimmed
}

/** Reads campaign configuration strictly from environment variables (never hardcoded). */
export function getConfig(): AppConfig {
  return {
    campaignId: readRequiredEnv(import.meta.env.CAMPAIGN_ID, 'CAMPAIGN_ID'),
    pageEventPath: readRequiredEnv(import.meta.env.PAGE_EVENT_PATH, 'PAGE_EVENT_PATH'),
    siteErrorPath: readRequiredEnv(import.meta.env.SITE_ERROR_PATH, 'SITE_ERROR_PATH'),
  }
}
