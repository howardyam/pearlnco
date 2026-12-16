# How to Run — Pearl & Co. Sip Streak

Quick setup guide for running the Sip Streak campaign page locally, running all automated tests, and deploying to Vercel.

---

## 1. Prerequisites
- **Node.js** 18+ and **npm**
- Windows / macOS / Linux (for Playwright E2E on Windows, Microsoft Edge is used by default)

---

## 2. Environment Settings
Because `.env` and `.env.*` files are excluded from Git, create a local `.env` file at the project root with the three required settings from the task brief:

```env
CAMPAIGN_ID=pearlco-sip-streak-my
PAGE_EVENT_PATH=/pageEvent
SITE_ERROR_PATH=/siteError
```

All three settings are read via Vite environment config in [src/lib/config.ts](../src/lib/config.ts) and [vite.config.ts](../vite.config.ts) — never hardcoded in source files.

---

## 3. Run Locally
```bash
npm install
npm run dev
```

Open `http://localhost:5173`:
- **Phone view (`< 640px`, e.g., `390 × 844`):** full Sip Streak campaign flow (login code is always `123456`).
- **Desktop view (`>= 640px`):** QR code gate pointing to the current page URL.
- **Console telemetry:** open DevTools -> Console (with Info logs shown) to inspect `[mock] /pageEvent` and `[mock] /siteError`.

To test the production build locally:
```bash
npm run build
npm run preview
```

---

## 4. Run Automated Tests (4 Independent Passes)
```bash
npm run lint         # Pass 1: ESLint checks
npm run typecheck    # Pass 1: strict TypeScript check
npm run test:unit    # Pass 2: Vitest unit tests (errors, telemetry, visitorId)
npm run test:flow    # Pass 3: React Testing Library flow & double-tap/retry tests
npm run test:e2e     # Pass 4: Playwright browser tests (desktop QR, 320px/390px, 3G CDP, error recovery)
```

---

## 5. Deploy to Vercel
1. Import the `main` branch of this repository into Vercel.
2. Framework preset: **Vite** (`npm run build`, output directory `dist`).
3. Add `CAMPAIGN_ID`, `PAGE_EVENT_PATH`, and `SITE_ERROR_PATH` in Vercel **Project Settings -> Environment Variables** before deploying.

---

## 6. Repository Map
- `src/` — React + TypeScript application
- `mock/backend.js` — untouched fake backend provided in the brief
- `tests/` — Vitest unit (`tests/unit/`) and React Testing Library flow (`tests/flow/`) tests
- `e2e/` — Playwright end-to-end tests
- `screenshots-and-videos/` — mobile & error screenshots (`01`–`20`) plus `error-and-retry.webm`
- `readme/` — project notes (`CHANGES.md`, `PRD.md`, `TESTING.md`, `AI_LOG.md`, `CONTRACT.md`, `HOW_TO_RUN.md`)
- `README.md` — original task brief at repo root
