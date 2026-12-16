# AI Log — Sip Streak Campaign Page

> *Final log (kept to <= 1 page).*

## 1. AI Tools Used
- **Antigravity CLI:** Auditing the brief/contract/mock backend, drafting client clarifications and `readme/PRD.md` / `readme/TESTING.md`, building the Vite + React + TypeScript app, and writing/running all 4 automated test passes (ESLint/TypeScript, Vitest unit, React Testing Library flows, Playwright E2E).
- **Gemini (Web):** Independent cross-check of `README.md`, `readme/CONTRACT.md`, `design/screens.md`, and `mock/backend.js` before emailing Ms. Lynn.
- **Rules / context files given to AI:** None *(all project rules documented in `readme/PRD.md` & `readme/TESTING.md`)*.

## 2. Key Prompts (Copied Word for Word)
1. `look through this project , list out what's the main task and what to take care ,and also find "flaws" that's in this project as this is a test, there's something i need to clarify with my client`  
   *Why it mattered:* Surfaced missing `firstName` on `showCampaign` and `afterWork` network-drop traps before writing any code.
2. `also the md file you did still too technical use simple jargon and its a clarifcation no need suggestion`  
   *Why it mattered:* Removed technical jargon and suggestions so the clarification email was easy for a non-technical stakeholder (Ms. Lynn) to act on.
3. `ok i think you need to read through ... again to double confirm your claifcation is valid`  
   *Why it mattered:* Caught an invalid clarification question already answered in `CONTRACT.md` before sending the email.
4. `so here's a scenario what if the server really really crach and the user keep pressing try again button ?`  
   *Why it mattered:* Drove the outage-safe retry design (`0` silent background retries + progressive `Try again` cooldown and calm helper note).
5. `ok i check for the error and retry video right does it include the possible error like try again button for each page ... can you gave me like what i can test manually with lkike in gthe image so i can know if the internet is lag how would it response , or you can automate this test as well using playwright?`  
   *Why it mattered:* Expanded Pass 4 to 7 titled chapters covering every screen's `Try again` flow, per-step error screenshots (`10`–`20`), and real 3G CDP throttling.

## 3. Where the AI Got Something Wrong & How I Caught It
1. **Asked a question already answered in `CONTRACT.md`:** Drafted a question on `unavailable` errors even though `CONTRACT.md` (line 74) lists `unavailable` as user-facing. *Fix:* Made the AI re-read all source files and removed it.
2. **Drafted an overly technical, UI-heavy clarification list:** Early drafts mixed code identifiers and pure UI choices despite the brief focusing on backend behavior. *Fix:* Filtered to pure contract/backend gaps in plain English, which prompted the client team to update `CONTRACT.md` and `mock/backend.js` (`firstName`, per-email members).
3. **Skipped `STATUS` initially & misquoted line numbers across sessions:** CLI AI glossed over `STATUS` until challenged, and web Gemini misquoted `call()` lines. *Fix:* Checked `mock/backend.js` directly before preparing screenshots.
4. **Pushed `.env.example` & initially suggested silent auto-retry:** Round 1 initially included `.env.example` in git, and Round 2 initially proposed silent auto-retry on reads. *Fix:* Rebuilt root commit to exclude all `.env*` files, and challenged silent auto-retry against real server outages and duplicate-call risks.
5. **First E2E error video & screenshot only covered one screen (and reload stubs drifted):** Initial Pass 4 only showed one generic error screenshot and Step 2 retry, and Vite/React `Math.random()` calls on reload shifted queued drops. *Fix:* Watched the Playwright recordings myself, asked for 3s chapter cards across every screen's `Try again` + per-step error screenshots (`10`–`20`) + real 3G CDP throttling, scoped test random queues to `mock/backend.js`, and dropped the unneeded happy-path video after reviewing it.

## 4. What I Deliberately Checked Myself (Not Trusting AI)
- Inspected `mock/backend.js` directly (`STATUS` map, `call()` cut-off logic, exact lines) and diffed the updated 15-12-2026 package against the original files.
- Verified `.gitignore` excludes all `.env` and `.env.*` files so nothing `.env`-related is pushed to GitHub, and organized docs into `readme/` (keeping original `README.md` at root) and evidence into `screenshots-and-videos/`.
- Flagged sub-render rapid double-click protection (synchronous ref + API lock beyond React `disabled`) and progressive `Try again` cooldown (`0s -> 3s -> 6s -> 10s`), documented in plain English in `readme/CHANGES.md`.
- Tested locally in browser DevTools (`326 × 659` & throttling dropdown) and verified all 4 automated passes (`0` lint/type errors, `12/12` unit, `9/9` flow, `5/5` E2E, `20` screenshots + `error-and-retry.webm` — watched manually).
- Verified live deployment at `https://pearlnco.vercel.app`: caught missing build-time env vars (`void 0`) on initial Vercel deploy, redeployed with env vars enabled, and confirmed `16/16` live checks (including recovery from a natural 1-in-8 connection drop).

## 5. Rough Time Breakdown
- **Spec audit, cross-check, client clarification & planning (`PRD.md`, `TESTING.md`):** ~1 hr 15 min
- **Development (Push 2: Vite/React/TS app, retry cooldown, reload-safe poll highlight, `CHANGES.md`):** ~1 hr
- **Testing & organization (Push 3: Pass 1–4 automated tests, 20 screenshots, 7-chapter error/retry video, folder cleanup):** ~1 hr 15 min
- **Deployment & live verification (Push 4–5: `HOW_TO_RUN.md`, Vercel deploy & env redeploy, 16/16 live checks):** ~25 min
- **Total:** ~3 hr 55 min
