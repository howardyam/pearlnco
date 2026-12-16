# Take-home task: a Campaign page

Thanks for taking the time. This is a small version of the real job: a phone page for a brand's promotion, built on our platform's calls. It should take about **4 hours**. Please don't spend much longer: we'd rather see a smaller thing done well.

## The story

**Pearl & Co.**, a bubble tea brand, runs **Sip Streak** in Malaysia: members check in once a day at the page, answer a one-question poll, and climb a leaderboard by how many days they've checked in. A member's first check-in gets them a free topping.

You build the page members use on their phone.

## What to build

1. **When the page opens,** call `visit`. It returns the login choices: here only email, so **Join Sip Streak** goes straight to the email step.
2. **Log in by email code:** the member types their email, gets a code (in this task it's always `123456`), types it, and is logged in.
3. **Join:** if `showCampaign` says something is `missing` (their first name, the privacy notice, the marketing question), show a short form for exactly that, save it with `saveProfile`, then call `join`.
4. **Progress:** show the Tasks from `showCampaign` (today's check-in, the poll) and let the member do them with `completeTask`. Show any reward they get.
5. **Leaderboard:** the top 10, and the member's own rank.
6. **When things go wrong** (and they will: the fake backend is slow and sometimes fails on purpose):
   - show the message we send, as the brief in `CONTRACT.md` says, or "Something went wrong. Please try again." for our own errors
   - let the member try again, and never leave a blank screen or a spinner that never ends
   - report each failure with `siteError`, as `CONTRACT.md` describes
7. **Page events:** send the ones in `CONTRACT.md` (`page_shown`, `login_chosen`, `tapped`).
8. **Phone first:** it must look right at 390 × 844 (and down to 320 wide). On a computer, show the simple screen in `design/screens.md` instead, with a QR code of the page's address.
9. **No settings in the code:** the Campaign id and the paths come from environment settings (an `.env` file or similar), never written into the code.

The screens are described in `design/screens.md`. Keep it clean and simple; we care more about how it behaves than how fancy it looks.

## What we give you

- `CONTRACT.md`: each call, what it takes and what it answers.
- `.env.example`: the Campaign id and the two paths, to read from settings.
- `mock/backend.js`: a fake of our backend. `call(name, data)` answers like ours, slowly, and sometimes fails. It also catches what you send to `/pageEvent` and `/siteError` and logs it to the console, so you can see it. Import it instead of a real backend; nothing in it needs the internet.

Use any framework you like. Ours are React, mostly with Next.js or Vite.

## What to send back

1. A link to a repo (or a zip) with your code.
2. **A live link** (Vercel, Netlify or similar), so we can open it on our phones without setting anything up.
3. **One pull request** (or one `CHANGES.md` if you send a zip) whose description starts with:
   - **What:** in plain words, what the page does
   - **Why:** in plain words, the choices you made and why
   Write it for someone who doesn't code.
4. **A few automated tests** of the rules that matter most to you, for example how an error's message is shown, or that a button can't send twice. A handful done well beats many shallow ones.
5. **`AI_LOG.md`:** we build with AI tools every day, so we want to see how you work with them:
   - which tools you used, and for what
   - two or three of your prompts, as you wrote them
   - where the AI got something wrong, and how you caught it
   - what you checked by hand, on a phone or in the browser
   - roughly how long each part took
   Not using AI at all is fine too: just say so.
6. **Phone screenshots** of each screen, including one error.
7. A short `README` saying how to run it.

If something in the brief is unclear, ask us rather than guess. Asking is a good sign, not a bad one.

## What we look at

- Does it follow `CONTRACT.md` exactly: the right calls, fields and order?
- Do errors and a slow connection feel calm to a member?
- Does it look right on a phone, with nothing cut off and no big empty gaps?
- Is the code small, plain and easy to follow?
- Are the pull request's words clear?
- Do the tests check something that matters?
- Does `AI_LOG.md` show you checking the AI's work, not just accepting it?

In the interview we'll walk through it together for about 30 minutes, then make one small change live.
