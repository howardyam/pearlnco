# AI Log — Sip Streak Campaign Page

> *Living log (kept to <= 1 page and updated as testing & deployment complete).*

## 1. AI Tools Used
- **Antigravity CLI:** Auditing the brief/contract/mock backend, drafting client clarifications and `PRD.md` / `TESTING.md`, building the Vite + React + TypeScript app, and (next) running separate test passes.
- **Gemini (Web):** Independent cross-check of `README.md`, `CONTRACT.md`, `design/screens.md`, and `mock/backend.js` before emailing Ms. Lynn.
- **Rules / context files given to AI:** None *(all project rules documented in `PRD.md` & `TESTING.md`)*.

## 2. Key Prompts (Copied Word for Word)
1. `look through this project , list out what's the main task and what to take care ,and also find "flaws" that's in this project as this is a test, there's something i need to clarify with my client`  
   *Why it mattered:* Surfaced missing `firstName` on `showCampaign` and `afterWork` network-drop traps before writing any code.
2. `also the md file you did still too technical use simple jargon and its a clarifcation no need suggestion`  
   *Why it mattered:* Removed technical jargon and suggestions so the clarification email was easy for a non-technical stakeholder (Ms. Lynn) to act on.
3. `ok i think you need to read through ... again to double confirm your claifcation is valid`  
   *Why it mattered:* Caught an invalid clarification question already answered in `CONTRACT.md` before sending the email.
4. `so here's a scenario what if the server really really crach and the user keep pressing try again button ?`  
   *Why it mattered:* Drove the outage-safe retry design (`0` silent background retries + progressive `Try again` cooldown and calm helper note).
5. *(To be added during Testing / Deployment.)*

## 3. Where the AI Got Something Wrong & How I Caught It
1. **Asked a question already answered in `CONTRACT.md`:** Drafted a question on `unavailable` errors even though `CONTRACT.md` (line 74) lists `unavailable` as user-facing. *Fix:* Made the AI re-read all source files and removed it.
2. **Drafted an overly technical, UI-heavy clarification list:** Early drafts mixed code identifiers and pure UI choices despite the brief focusing on backend behavior. *Fix:* Filtered to pure contract/backend gaps in plain English, which prompted the client team to update `CONTRACT.md` and `mock/backend.js` (`firstName`, per-email members).
3. **Skipped `STATUS` initially & misquoted line numbers across sessions:** CLI AI glossed over `STATUS` until challenged, and web Gemini misquoted `call()` lines. *Fix:* Checked `mock/backend.js` directly before preparing screenshots.
4. **Pushed `.env.example` & initially suggested silent auto-retry:** Round 1 initially included `.env.example` in git, and Round 2 initially proposed silent auto-retry on reads. *Fix:* Rebuilt root commit to exclude all `.env*` files, and challenged silent auto-retry against real server outages and duplicate-call risks.

## 4. What I Deliberately Checked Myself (Not Trusting AI)
- Inspected `mock/backend.js` directly (`STATUS` map, `call()` cut-off logic, exact lines) and diffed the updated 15-12-2026 package against the original files.
- Verified `.gitignore` excludes all `.env` and `.env.*` files so nothing `.env`-related is pushed to GitHub.
- Flagged sub-render rapid double-click protection (synchronous ref + API lock beyond React `disabled`) and separated curated `screenshots/` + `test-videos/` from gitignored scratch reports.
- Evaluated HTTP retry best practices against outage retry storms and chose `0` silent auto-retries + progressive `Try again` cooldown (`0s -> 3s -> 6s -> 10s`), documented in plain English in `CHANGES.md`.
- Tested the local `localhost:5173` flow in browser and verified all 4 updated 15-12-2026 rules (`showCampaign.firstName`, per-email members, explicit `marketing: false`, `>= 8`-char `visitorId`). *(Automated test passes & real-phone checks to be added next.)*

## 5. Rough Time Breakdown
- **Spec audit, cross-check, client clarification & planning (`PRD.md`, `TESTING.md`):** ~1 hr 15 min
- **Development (Push 2: Vite/React/TS app, retry cooldown, reload-safe poll highlight, `CHANGES.md`):** ~1 hr
- **Testing, polish & deployment (Push 3–5):** *(to be logged as completed)*
