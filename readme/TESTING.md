# Testing Plan — Pearl & Co. Sip Streak

Testing is intentionally separated into **5 independent passes** (static checks, unit tests, component/flow tests, Playwright E2E, and real-phone manual checks) so failures are isolated cleanly rather than squeezed into one pass.

> **Important:** `mock/backend.js` stays completely untouched. For deterministic tests, stub `Math.random` (to control the 1-in-8 network cut and `afterWork` branch) or mock the thin `src/lib/api.ts` boundary in component tests.

---

## Pass 1 — Static Quality & Config Guardrails

**Goal:** Catch type errors, lint issues, hardcoded config values, or `.env` leaks before running any suite.

- **Commands (separate runs):**
  - `npm run lint` (ESLint across `src/`, `tests/`, `e2e/`)
  - `npx tsc --noEmit` (strict TypeScript typecheck)
  - `npm run build` (verify Vite bundles cleanly)
- **Config & `.env` Hygiene Checks:**
  - Verify `src/` contains **zero** hardcoded occurrences of `pearlco-sip-streak-my`, `/pageEvent`, or `/siteError`.
  - Verify `git check-ignore -v .env` confirms `.env` is ignored and `git status` shows no `.env` staged or tracked.

---

## Pass 2 — Unit Tests (`Vitest` — Pure Contract & Telemetry Logic)

**Goal:** Verify edge cases the mock backend never triggers on its own (`out-of-range`, `unavailable`, `internal [500]`, crashes, PII scrubbing).

- **Command:** `npm run test:unit` (`vitest run tests/unit`)
- **Files & Cases:**
  1. `tests/unit/errors.test.ts`
     - All 9 user-facing codes (`invalid-argument`, `permission-denied`, `not-found`, `resource-exhausted`, `unauthenticated`, `unavailable` `[503]`, `failed-precondition`, `already-exists`, `out-of-range` `[400]`) strip trailing ` [NNN]` and show the backend message verbatim.
     - Classifies strictly by `error.code`, NOT HTTP status (`503` on `unavailable` still shows message; `500` on `internal` shows generic message).
     - `internal` (`[0]` & `[500]`), unknown `functions/*` codes, and `signIn`'s plain `Error('auth/invalid-custom-token')` return `"Something went wrong. Please try again."`.
     - `getRetryCooldownSeconds(1..5)` returns `0, 3, 6, 10, 10` (immediate 1st retry, progressive cooldown capped at 10s for consecutive failures).
     - `sanitizeForSiteError`: preserves raw backend message while stripping email addresses, known member names, and cutting any URL inside a message to its pathname (no `?` or `#`).
  2. `tests/unit/telemetry.test.ts`
     - `sendPageEvent` sends `{ data: { campaignId, visitorId, page, name, ...extra } }` to configured `PAGE_EVENT_PATH` with `keepalive: true`, never throws if `fetch` rejects.
     - `page_shown` helper only fires when `page` kind changes (`home | sign_up | tasks | leaderboard | other`).
     - `reportSiteError`: dedupes identical `(where, code, status)` errors per page load, stops after 5 total errors per page load, uses the 5 `page` enum values, and **omits `code` and `status`** when `where === 'crash'`.
  3. `tests/unit/visitor.test.ts`
     - `getVisitorId()` persists in `localStorage`, always >= 8 chars, and falls back to `crypto.getRandomValues` when `crypto.randomUUID` is unavailable.
     - `getUtmParams()` keeps only `utm_*` params (ignores unrelated params like `fbclid`) and returns `{}` when none exist.
     - `getMalaysiaDateKey()` formats `YYYY-MM-DD` accurately across UTC+8 midnight boundaries.

---

## Pass 3 — Component & Flow Integration Tests (`Vitest` + React Testing Library)

**Goal:** Verify React UI state transitions, double-tap locks, and recovery from slow or dropped calls.

- **Command:** `npm run test:flow` (`vitest run tests/flow`)
- **Files & Cases:**
  1. `tests/flow/double-submit.test.tsx`
     - **Synchronous rapid double-click test (sub-render):** Fire back-to-back clicks without awaiting a re-render (`fireEvent.click(btn); fireEvent.click(btn);`) on **Send code**, **Log in**, **Join**, **Check in**, and **Today's poll** option buttons to verify synchronous `useRef` + `api.ts` locks emit strictly **1** API call.
     - While any Poll option request is in flight, **all 4 option buttons** are disabled simultaneously.
  2. `tests/flow/signup-missing.test.tsx`
     - Dynamic `missing` form renders only fields/consents listed in `showCampaign().missing`.
     - Leaving marketing unticked sends `consents: { privacy: true, marketing: false }` explicitly.
     - When `joined: false` and `missing` is empty (partial save recovery), renders a single **Join Sip Streak** button and skips redundant `saveProfile`.
  3. `tests/flow/network-recovery.test.tsx`
     - Initial `visit` or `showCampaign` failure shows calm inline error + **Try again** (`tapped: 'retry'`), never a blank screen or stuck spinner.
     - **Zero silent auto-retries & progressive outage cooldown:** Verify a dropped call fires only **1** request (never silently retried), **Try again** is immediately enabled on 1st failure (`0s`), enforces `3s` cooldown on 2nd consecutive failure, enforces `6s` cooldown + displays the calm *"Still having trouble reaching Pearl & Co."* helper note on 3rd failure, and resets cooldown on success.
     - **Poll retry:** Transient failure on Today's poll surfaces **Try again** (`tapped: 'retry'`) and retries the last picked drink option cleanly.
     - Simulated `afterWork` drop (`internal [0]`) followed by retry returning `already-exists` on `join` or `completeTask` displays the refusal message and reconciles cleanly via `showCampaign`.
     - Returning signed-in user renders `"Hi, <firstName>"` directly from `showCampaign().firstName`, and `live === false` renders the ended-promotion notice.

---

## Pass 4 — End-to-End Browser Tests (`Playwright`)

**Goal:** Verify real browser layout, mobile viewports, `localStorage` persistence, `mock/backend.js` console telemetry, and capture submission screenshots.

- **Command:** `npm run test:e2e` (`playwright test`)
- **Scenarios:**
  1. **Phone Viewport (`390 × 844`) & Narrow Phone (`320 × 568`):**
     - Assert `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow) on every screen.
     - Full happy path (with `Math.random` seeded/stubbed cleanly in page init): Home (`?utm_source=instagram`) -> **How it works** modal -> **Join Sip Streak** -> Email -> OTP `123456` -> Missing Details -> Today (`"Hi, <firstName>"`) -> Check-in + `"You got a free topping!"` pop-up -> Poll (`"Thanks for voting ✓"`) -> Leaderboard (Top 10 + pinned bottom rank) -> Reload persistence -> **Sign out** -> Log in with a 2nd email and verify isolated member state.
  2. **Desktop Viewport (`1280 × 800`):**
     - Verify `"Sip Streak is made for your phone."`, SVG QR code rendered locally (no external image/API requests), and `"Scan it with your phone's camera."`.
     - Verify `[mock] /pageEvent` logs `page_shown` with `page: 'other'` and `visit` is skipped on desktop.
  3. **Every-Screen Errors, Refusals, Cooldown & Console Telemetry (`screenshots-and-videos/error-and-retry.webm`):**
     - 7 titled chapters with ~3s Pearl & Co. chapter cards covering:
       1. Home (`visit` drop + `Loading...` -> **Try again**)
       2. Sign up Step 1 (`invalid-argument` email + `Send code` drop -> **Try again**)
       3. Sign up Step 2 (wrong OTP `000000` tries countdown + `Log in` drop -> `siteError` check with zero leaked email -> **Try again**)
       4. Sign up Step 3 (unticked privacy refusal + `join` drop **after** work -> **Try again** reconciles cleanly to Today)
       5. Today Check-in (Day-1 drop **after** work -> **Try again** reconciles to `Checked in today ✓` + free topping note)
       6. Today Poll (drop before work -> **Try again** submits picked drink)
       7. Leaderboard (3 consecutive drops -> `0s -> 3s -> 6s` progressive cooldown + calm outage note -> recovery to Top 10)
  4. **Real Browser `3G` Network Throttling (CDP) & Reload Drop Recovery:**
     - Uses Playwright CDP (`Network.setCacheDisabled(true)` + `Network.emulateNetworkConditions` at 3G latency/throughput) on a `326 × 659` cold load -> verifies zero horizontal overflow and zero console errors.
     - Reloads while signed in with `showCampaign` forced to drop -> verifies `Welcome back` skeleton -> inline error + **Try again** recovery.
  5. **Phone Screenshot & Video Capture:**
     - Save clean `390 × 844` happy-path screenshots (`01`–`08`) + Desktop QR (`09`) + per-step error screenshots (`10`–`20` covering Home `visit` drop, bad email, `Send code` drop, wrong OTP, `Log in` drop, privacy refusal, `Join` drop, Check-in drop, Poll drop, Leaderboard 3-drop outage cooldown, and returning-session reload drop) into `screenshots-and-videos/` for submission.
     - Save the lightweight `.webm` Playwright recording (`error-and-retry.webm`) alongside them in `screenshots-and-videos/` so reviewers can inspect the full error and retry flow directly from GitHub.
- **What Gets Committed vs. Ignored on GitHub:**
  - **Tracked & pushed:** `tests/`, `e2e/` (automated test source code), `readme/` (all project docs & logs while keeping original `README.md` at root), and `screenshots-and-videos/` (all curated phone/error screenshots & Playwright recordings).
  - **Gitignored (local scratch only):** raw temporary outputs (`playwright-report/`, `test-results/`, `blob-report/`, `coverage/`).

---

## Manual Browser Lag & Drop Checks (Chrome / Edge DevTools)

- **Cold-load throttling (`Slow 4G` / `3G` + `Disable cache`):** In Chrome/Edge DevTools **Network**, tick **Disable cache** and pick **3G** or **Slow 4G** before hard-refreshing (`Ctrl+Shift+R`) at `390 × 844` or `326 × 659`. This tests downloading HTML/JS/CSS over a slow phone connection.
- **Why `Offline` in DevTools does not stop `mock/backend.js`:** After the page opens, `mock/backend.js` simulates `300ms–1500ms` latency and 1-in-8 connection drops purely inside JavaScript (`setTimeout` + `localStorage`), making no real network requests.
- **Force drops on demand in DevTools Console (before clicking any button):**
  - Drop **before** backend work: `(() => { const orig = Math.random, q = [0.9, 0.05, 0.8]; Math.random = () => q.length ? q.shift() : orig(); })();`
  - Drop **after** backend work (`Join` / `Check in`): `(() => { const orig = Math.random, q = [0.9, 0.05, 0.1]; Math.random = () => q.length ? q.shift() : orig(); })();`
  - Force 3 consecutive drops (cooldown & outage note): `(() => { const orig = Math.random, q = [0.5,0.05,0.8, 0.5,0.05,0.8, 0.5,0.05,0.8]; Math.random = () => q.length ? q.shift() : orig(); })();`

---

## Pass 5 — Real-Phone Manual Verification (Post-Deploy)

**Goal:** Confirm real mobile usability on the live Vercel/Netlify link before emailing Ms. Lynn.

- [ ] Open desktop live URL on laptop and scan the rendered QR code with a real phone camera.
- [ ] Complete a full sign-up, check-in, poll vote, and leaderboard check over mobile data / Wi-Fi.
- [ ] Verify mobile keyboard hints (`email`, numeric `one-time-code`), tap targets, safe-area padding, and natural slow/error recovery feel.
- [ ] Log observed manual checks and any findings into `AI_LOG.md`.
