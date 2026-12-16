/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly CAMPAIGN_ID: string
  readonly PAGE_EVENT_PATH: string
  readonly SITE_ERROR_PATH: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '../../mock/backend.js' {
  export function call<T = unknown>(name: string, data?: Record<string, unknown>): Promise<T>
  export function signIn(token: string): Promise<void>
  export function signOut(): void
  export function isSignedIn(): boolean
  export function resetMock(): void
}
