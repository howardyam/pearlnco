# PRD — Pearl & Co. Sip Streak Campaign Page

> **Repository:** https://github.com/howardyam/pearlnco  
> **Live URL:** https://pearlnco.vercel.app

## 1. Overview & Goal

Build the mobile-first campaign web page for **Pearl & Co. — Sip Streak (Malaysia)**, backed by `mock/backend.js` and governed strictly by `CONTRACT.md`.

- **Scope:** ~4 hours, small, plain, easy-to-follow codebase ready for a 30-minute walkthrough and live edit.
- **Core focus:** What the member experiences **while a backend call is running, after it succeeds, and when it fails** (the fake backend takes 300–1500ms and randomly drops ~1 in 8 calls, half of them *after* mutating server state).
- **UI & Visual Spec:** Covered by `design/screens.md` (390 × 844 down to 320px wide; deep plum `#4A2545`, milk white `#FFF8F0`, coral `#FF6F59`). No separate UI design plan is needed here.

---

## 2. Baseline Spec (Updated 15-12-2026 Package)

Exact contract rules from the updated `README.md`, `CONTRACT.md`, and `mock/backend.js`:

- **Visitor ID:** Random string of at least 8 characters (e.g., `crypto.randomUUID()` with `crypto.getRandomValues` fallback for non-HTTPS LAN phone testing) created once, persisted in `localStorage`, and sent as `visitorId` on every call that expects it.
- **`visit` & login flow:**
  - Call `visit({ campaignId, visitorId, utm, referrer: document.referrer })` on page open (`utm` contains only `utm_*` query params, or `{}`).
  - Returns `{ loginMethods: ['email'] }`. Here email is the only option, so **Join Sip Streak** goes straight to the email step.
  - Send `visit` again with `intent: true` once per page load when the member taps **Join Sip Streak**.
- **Email OTP auth & per-email members:**
  - `sendLoginCode({ email, campaignId, visitorId })` -> `{ digits: 6 }`.
  - `checkLoginCode({ email, code, campaignId, visitorId })` -> `{ token }`, then `signIn(token)`.
  - Login persists across reloads (`isSignedIn()` checks auth state; `signOut()` clears it). Each email is stored as its own separate member (`s.members[email]`).
- **Campaign & joining (`showCampaign`, `saveProfile`, `join`):**
  - `showCampaign({ campaignId })` returns `{ name, live, joined, leaderboardId, firstName, tasks, missing }`, where `firstName` is `string | null` and questionnaire tasks include `questions: [{ id, text, options: [{ id, text }] }]`.
  - While `missing` lists anything, render a form for **exactly** those items: `firstName` (required 1–40 chars), `privacy` (must be `true`), `marketing` (optional, **must** explicitly send `marketing: false` when unticked).
  - Call `saveProfile(...)` then `join(...)` -> `{ leaderboardId, rewards: { given, gone } }`.
- **Daily tasks (`completeTask`) & Malaysia time:**
  - Both `checkIn` and `questionnaire` (`answers: { [questionId]: { options: [optionId] } }`) reset daily at midnight Malaysia time (UTC+8).
  - Returns `{ rewards: { given: [{ id, name }], gone: [{ id, name }] } }`.
- **Leaderboard (`leaderboard`):**
  - `leaderboard({ campaignId })` returns `{ top: [{ name, checkInDays }], mine: { rank, checkInDays } | null }`.
  - Ordered by `checkInDays` descending; `mine.rank` is placed after anyone with the same days, and each `top` row ranks sequentially by its list position.
- **Error display rules:**
  - Refused calls throw `error.code = 'functions/<code>'` and `error.message` ending with ` [status]`.
  - Strip trailing ` [NNN]` and show the backend message verbatim for: `invalid-argument`, `permission-denied`, `not-found`, `resource-exhausted`, `unauthenticated`, `unavailable` (503), `failed-precondition`, `already-exists`, and `out-of-range` (400).
  - Show `"Something went wrong. Please try again."` for `internal` (`[0]`/`[500]`) and anything else (including `signIn`'s plain `Error('auth/invalid-custom-token')`).
  - Always classify by `error.code`, never by HTTP status.
- **Page events (`PAGE_EVENT_PATH`):**
  - Fire-and-forget `fetch(..., { method: 'POST', keepalive: true })` with `{ data: { campaignId, visitorId, page, name, ...extra } }`; never await, ignore failures.
  - `page`: `home | sign_up | tasks | leaderboard | other` (`tasks` = Today screen, `other` = computer QR screen).
  - `name`: `page_shown` (only when `page` kind changes), `login_chosen` (`{ login: 'email' }` as the email step opens), and `tapped` (`button` in `start | next | back | retry | close | help`).
- **Error reporting (`SITE_ERROR_PATH`):**
  - Fire-and-forget `fetch(..., { method: 'POST', keepalive: true })` with `{ data: { campaignId, visitorId, page, where, code?, status?, message } }`.
  - `page`: one of the 5 screen values above.
  - `where`: failed call name (e.g., `checkLoginCode`) or `crash` for uncaught errors.
  - `code` and `status`: sent on failed calls (`code` without `functions/`, `status` number or `0` if cut); **omitted** on `crash`.
  - `message`: raw error message as it came, scrubbed to **never** include email addresses, member names, or full URLs (cut any URL in a message to its path without `?` or `#`).
  - Dedupe each distinct error once per page load, max 5 per page load, never wait, never throw.

---

## 3. 7-Call Behavior Matrix

| Backend Call | While Running (Busy State) | After It Succeeds | When It Fails |
| --- | --- | --- | --- |
| **`visit`** (open & `intent: true`) | Home renders immediately (never blank); **Join Sip Streak** shows calm loading/disabled state during initial `visit`. | Enables **Join Sip Streak**; tap fires `tapped: 'start'`, `visit(intent: true)` once per load, opens Email step, and fires `login_chosen: 'email'`. | Initial `visit`: inline error + **Try again** (`tapped: 'retry'`). `intent: true`: log `siteError` without blocking Sign up. |
| **`sendLoginCode`** | **Send code** / **Send a new code** disabled with spinner (no double-tap). | Advances to Step 2 with dynamic `${digits}-digit code` prompt; on resend, shows calm *"New code sent."* and clears prior error. | Inline error under button (backend message stripped of `[NNN]` or generic fallback). |
| **`checkLoginCode` + `signIn`** | **Log in**, **Send a new code**, and **Back** locked while verifying. | Transitions smoothly into loading `showCampaign` (never blank). | Inline error (`"That code isn't right. 1 try left."`, `"Too many tries..."`, `"Ask for a code first."`, or generic) with **Send a new code** ready. |
| **`showCampaign`** | Calm loading card (never blank or stuck spinner). | Uses `campaign.firstName`; routes to Ended (`!live`), Step 3 (`!joined`), or Today (`joined`). | Calm error card + **Try again** (`tapped: 'retry'`). On `unauthenticated`, runs `signOut()` and returns cleanly to login. |
| **`saveProfile` + `join`** | **Join** button locked with busy state. | Opens Today screen (and shows reward modal if `join` returns `rewards.given` or `rewards.gone`). | Inline error + retry; skips `saveProfile` if already saved; on `already-exists`, shows message & reconciles via `showCampaign` to Today. |
| **`completeTask`** (Check-in & Poll) | Check-in button locks; Poll locks **all 4 option buttons** simultaneously. | Check-in -> `"Checked in today ✓"` + reward/out-of-stock modal; Poll -> `"Thanks for voting ✓"` (+ highlights local pick for today, falling back cleanly if opened on another device). | Inline error under only the failed card + **Try again**; on `already-exists`, reconciles via `showCampaign` (plus gentle Day-1 reassurance if dropped after 1st check-in attempt). |
| **`leaderboard`** | Calm loading state inside Leaderboard area (tab bar stays interactive). | Top 10 (`#1`–`#10`, singular/plural `day`/`days`) + pinned `"You: #N, X days"` footer. | Inline error inside Leaderboard area + **Try again** (`tapped: 'retry'`); tab bar stays usable. |

### 3.1 Rapid / Accidental Double-Click Protection (3-Layer Guard)

Relying only on React's `disabled` prop leaves a tiny sub-frame window before React re-renders where an accidental rapid double-click (or fast keyboard `Enter`) can fire two API requests. We prevent this structurally with 3 layers:

1. **Synchronous `useRef` lock:** Every async action handler checks and sets `inFlightRef.current = true` synchronously on its very first line (reset inside `finally`), so a second click milliseconds later returns immediately before touching the API.
2. **In-flight action guard in `src/lib/api.ts`:** Track active mutating calls (`sendLoginCode`, `checkLoginCode`, `saveProfile`, `join`, `completeTask`) in an in-flight set/map so concurrent duplicate calls for the same action are blocked at the API layer too.
3. **UI busy state (`disabled` + `aria-busy`):** Lock the active button visually (plus all 4 Poll option buttons simultaneously, and `Send a new code`/`Back` while `checkLoginCode` runs) and block duplicate form `Enter` submits until settled.

---

## 4. Product Decisions (Developer-Owned — for PR **Why:**)

Per Ms. Lynn's reply, every choice below is decided with the member first and will be explained in plain English in the PR's **Why:** section:

1. **Promotion ended (`live === false`):** Show a calm *"Sip Streak has ended"* notice and hide sign-up/task actions, while still letting already-joined members open **Leaderboard** to view final standings.
2. **Today's poll UX & after-vote state:** Tapping a drink option submits immediately while locking all 4 option buttons to prevent double-taps. After voting, display `"Thanks for voting ✓"` and highlight the member's picked drink on this device for that Malaysia day (UTC+8) using a non-PII session hash (falling back cleanly to `"Thanks for voting ✓"` on another device, since the backend only tracks that they voted today).
3. **Out-of-stock rewards (`rewards.gone`) & `join` rewards:** Inspect `rewards.given` and `rewards.gone` on both `join` and `completeTask`. Normalize `"A free topping"` -> `"You got a free topping!"`. If `rewards.gone` is non-empty, show a calm pop-up: *"All free toppings have been claimed — thanks for checking in!"*
4. **Post-mutation drop recovery (`internal [0]` -> `already-exists`):** Show the backend refusal message calmly **and** immediately reconcile via `showCampaign` so the member moves to Today (`join`) or sees `"Checked in today ✓"` / `"Thanks for voting ✓"` (`completeTask`) instead of getting trapped. On a dropped Day-1 check-in retry, show a gentle inline reassurance note without fabricating an unconfirmed reward pop-up.
5. **Partial save (`joined: false` with empty `missing`):** Skip redundant `saveProfile` and display a single **Join Sip Streak** button to finish `join`.
6. **`siteError` scope:** Report every failed backend call (matching `README.md` *"report each failure"* and `CONTRACT.md`'s `checkLoginCode` example) plus uncaught `crash` errors (omitting `code`/`status`), deduplicated by `(where, code, status)` per page load and capped at 5.
7. **Computer QR screen (`>= 640px`):** Render `design/screens.md`'s exact message with a locally generated SVG QR code (`qrcode`, zero external calls), send `page_shown` with `page: 'other'`, and skip `visit` on desktop (run `visit` if resized down to phone width).
8. **Account switching & helper pop-ups:** Add a subtle **Sign out** link in the Today/Leaderboard header (supports switching between per-email member accounts), 3 short steps in the **"How it works"** pop-up, and a short privacy summary pop-up when tapping *"privacy notice"*.
9. **No silent auto-retry + progressive `Try again` cooldown + calm loading placeholders:**
   - *The concern:* Silent background retries risk sending duplicate login codes, confusing members on non-idempotent writes (`afterWork` drops), and hammering an already struggling server; meanwhile, mashing **Try again** during a real outage creates a retry storm.
   - *Final solution:* Keep **0 silent auto-retries** (`retry: 0` across all calls). Show a consistent **Try again** button (`tapped: 'retry'`) on transient failures across every screen (Home, Welcome back, Sign up, Check-in, Poll, Leaderboard). Allow instant retry (`0s`) on the 1st failure, then apply a short progressive cooldown (`3s` -> `6s` -> `10s` cap, resetting on success) plus a calm *"Still having trouble reaching Pearl & Co..."* helper line from the 3rd consecutive failure. Use soft skeleton placeholders on Welcome back & Leaderboard to prevent layout jump during slow `0.3s–1.5s` loads.

*(See `CHANGES.md` for the plain-English **What / Why** PR description written for non-coders.)*

---

## 5. Tech Stack, Config & Security Rules

- **Stack:** Vite + React + TypeScript + `qrcode` (offline SVG) + ESLint + Vitest + React Testing Library + Playwright.
- **Environment variables:** Read `CAMPAIGN_ID`, `PAGE_EVENT_PATH`, and `SITE_ERROR_PATH` from `.env` via Vite `envPrefix: ['VITE_', 'CAMPAIGN_', 'PAGE_EVENT_', 'SITE_ERROR_']` (zero hardcoded config values in `src/`).
- **Git safety:** All `.env` and `.env.*` files (including `.env.example`) are excluded via `.gitignore` so nothing `.env`-related is **ever** pushed to GitHub.
- **Tracked test, doc & evidence folders:** Automated test code (`tests/`, `e2e/`), project docs (`readme/`, while keeping original `README.md` untouched at root), and curated proof (`screenshots-and-videos/` containing happy-path & per-step error screenshots `01`–`20` plus `error-and-retry.webm`) **are** committed and pushed to GitHub so reviewers can inspect them. Only noisy temporary scratch reports (`playwright-report/`, `test-results/`, `blob-report/`, `coverage/`) are gitignored.
- **Read-only mock:** `mock/backend.js` stays completely untouched and is imported first in `src/main.tsx` so its `globalThis.fetch` interceptor runs before any telemetry request.

---

## 6. 5-Round GitHub Push Cadence

| Round | Stage | Contents (Verified Before Push) |
| --- | --- | --- |
| **Push 1** | Planning | Updated starter files + `.gitignore`, `PRD.md`, `TESTING.md`, `AI_LOG.md` (no `.env`) |
| **Push 2** | Development | Vite/React/TS app scaffold, `src/lib/*` contract/telemetry/error layer, all screens, CSS, `CHANGES.md` (**What/Why** draft) |
| **Push 3** | Testing | Separate passes per `TESTING.md`: ESLint/TS, `tests/` (unit + RTL flow), `e2e/` (Playwright), plus curated `test-videos/` |
| **Push 4** | Iteration & Polish | Fixes from tests/manual checks, curated `screenshots/` (every phone screen incl. error), final `README.md`, `CHANGES.md` (PR **What/Why**), `AI_LOG.md` (<= 1 page) |
| **Push 5** | Deploy | Live Vercel/Netlify deployment (env vars configured in hosting dashboard) + real-phone verification |

---

## 7. Submission Deliverables Checklist (`README.md`)

- [x] GitHub repo link (`https://github.com/howardyam/pearlnco` — no `.env` or `.env.*` files committed)
- [x] Live deployed link (`https://pearlnco.vercel.app`) verified end-to-end (16/16 live checks)
- [x] Plain-English **What:** and **Why:** summary for non-coders (`readme/CHANGES.md`)
- [x] High-signal automated tests (`lint`, `typecheck`, 12 unit, 9 flow, 5 Playwright E2E)
- [x] `readme/AI_LOG.md` (<= 1 page: tools, verbatim prompts, 5 AI mistakes caught, manual checks, time breakdown)
- [x] Phone screenshots of every screen and error state (`01`–`20`) + `error-and-retry.webm` in `screenshots-and-videos/`
- [x] Run & deployment guide (`readme/HOW_TO_RUN.md`) with original `README.md` kept at root
