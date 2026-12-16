# AI Log — Sip Streak Campaign Page

> *Living log started during planning (will be kept to <= 1 page and updated as development, testing, and deployment progress).*

## 1. AI Tools Used
- **Antigravity CLI:** Auditing the brief, contract, and mock backend; catching spec gaps; drafting client clarifications and `PRD.md` / `TESTING.md`; and (next) implementing and testing the app.
- **Gemini (Web):** Independent cross-check of `README.md`, `CONTRACT.md`, `design/screens.md`, and `mock/backend.js` before sending clarifications to Ms. Lynn.
- **Rules / context files given to AI:** None yet *(update and commit if added)*.

## 2. Key Prompts (Copied Word for Word)
1. `look through this project , list out what's the main task and what to take care ,and also find "flaws" that's in this project as this is a test, there's something i need to clarify with my client`  
   *Why it mattered:* Surfaced missing `firstName` on `showCampaign` and `afterWork` network-drop traps before writing any code.
2. `did you really read through all the files? what about this const STATUS = { 'invalid-argument': 400, 'failed-precondition': 400, 'out-of-range': 400, ... } in mock/backend.js`  
   *Why it mattered:* Forced a line-by-line check of Firebase's multi-`400` status map and confirmed errors must classify by `error.code`, not HTTP status.
3. `also the md file you did still too technical use simple jargon and its a clarifcation no need suggestion`  
   *Why it mattered:* Removed technical jargon and suggestions so the clarification email was easy for a non-technical stakeholder (Ms. Lynn) to act on.
4. `ok i think you need to read through ... again to double confirm your claifcation is valid`  
   *Why it mattered:* Caught an invalid clarification question already answered in `CONTRACT.md` before sending the email.
5. *(To be added during development & testing — e.g., core build / test pass prompt.)*

## 3. Where the AI Got Something Wrong & How I Caught It
1. **Asked a question already answered in `CONTRACT.md`:** The AI drafted a question about whether `unavailable` errors show the backend message or generic fallback, even though `CONTRACT.md` explicitly lists `unavailable` as user-facing. *Fix:* Re-read all source files against the draft and removed that question.
2. **Drafted an overly technical, UI-heavy clarification list:** Early drafts included code names, unsolicited suggestions, and pure UI choices despite the brief focusing on backend behavior. *Fix:* Filtered to pure backend/contract gaps and rewrote in plain English — which directly led the client team to update `CONTRACT.md` and `mock/backend.js` (`firstName`, per-email members).
3. **Skipped `STATUS` initially & misquoted line numbers across sessions:** The CLI AI overlooked `STATUS` until challenged, and the web cross-check misquoted `call()` as lines 124–133 (actually lines 165–175). *Fix:* Verified exact lines directly in `mock/backend.js` before attaching screenshots.

## 4. What I Deliberately Checked Myself (Not Trusting AI)
- Inspected `mock/backend.js` directly (`STATUS` map, `call()` cut-off logic, exact lines for screenshots) and diffed the updated 15-12-2026 package against the original files.
- Verified `.gitignore` excludes all `.env` and `.env.*` files (including `.env.example`) so nothing `.env`-related gets pushed to GitHub.
- Flagged sub-render rapid double-click protection (synchronous ref + API lock beyond React `disabled`) and separated curated `screenshots/` + `test-videos/` from gitignored scratch reports so reviewers can inspect automated test evidence directly on GitHub.
- *(To be updated after build: separate lint/unit/component/Playwright runs and real-phone testing at 390×844 & 320px.)*

## 5. Rough Time Breakdown
- **Spec audit, cross-check, client clarification & planning (`PRD.md`, `TESTING.md`):** ~1 hr 15 min
- **Development, testing, polish & deployment:** *(to be logged as each push completes)*
