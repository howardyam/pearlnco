# The calls

Every call goes through `call(name, data)` from `mock/backend.js`, which answers with a promise. In the real job it's Firebase's `httpsCallable`; the shapes below are the same.

## The Visitor ID

The page keeps a **Visitor ID**: a random id of at least 8 characters, such as `crypto.randomUUID()`, made once and kept in `localStorage`. Send it as `visitorId` with every call below that takes it.

## When the page opens: `visit`

```js
const offered = await call('visit', { campaignId, visitorId, utm, referrer: document.referrer })
// { loginMethods: ['email'] }
```

- `utm` is the address's `utm_*` tags as an object, such as `{ utm_source: 'instagram' }`, or `{}`.
- When the member taps the button that opens sign-up, send `visit` again with `intent: true`, once a page load.

## Logging in by email code

```js
await call('sendLoginCode', { email, campaignId, visitorId })   // { digits: 6 }
const { token } = await call('checkLoginCode', { email, code, campaignId, visitorId })
await signIn(token)   // from mock/backend.js; in the real job, Firebase's signInWithCustomToken
```

The login stays in the browser between visits. `isSignedIn()` says whether there is one, as Firebase's `currentUser` would, and `signOut()` ends it. Each email is its own member.

## Joining: `showCampaign`, `saveProfile`, `join`

```js
const campaign = await call('showCampaign', { campaignId })
// {
//   name, live, joined, leaderboardId,
//   firstName,   // the member's, or null until they've given it
//   tasks: [{ id, name, type: 'checkIn' | 'questionnaire', done, questions? }],
//     // questions, on a questionnaire: [{ id, text, options: [{ id, text }] }]
//   missing: { fields: ['firstName'], consents: ['privacy', 'marketing'] },
// }
```

While `missing` lists anything, show a form for exactly that:
- `firstName`: a text box.
- `privacy`: a tick box, "I agree to the privacy notice". It must be ticked to join.
- `marketing`: a tick box, "Send me Pearl & Co. news and offers". It may be left unticked, which is sent as `marketing: false`.

```js
await call('saveProfile', { campaignId, visitorId, fields: { firstName }, consents: { privacy: true, marketing: false } })
const { leaderboardId, rewards } = await call('join', { campaignId, visitorId })
// rewards: { given: [{ id, name }], gone: [{ id, name }] }
```

## Tasks: `completeTask`

```js
const { rewards } = await call('completeTask', { campaignId, taskId, answers? })
// rewards: { given: [{ id, name }], gone: [{ id, name }] }
```

- **Check-in** (`type: 'checkIn'`): nothing more. Once a day, by Malaysia's day, from midnight Malaysia time. The poll too.
- **Poll** (`type: 'questionnaire'`): `answers`, by question id, `{ options: [optionId] }`, such as `{ q1: { options: ['taro'] } }`.

## Leaderboard: `leaderboard`

```js
const board = await call('leaderboard', { campaignId })
// { top: [{ name, checkInDays }], mine: { rank, checkInDays } | null }
```

Ordered by `checkInDays`, most first. `mine.rank` is the member's place in that order, after anyone with the same days, and each row of `top` ranks by its place in the list in the same way. (In the real job the page reads this from the database itself; here it's a call to keep things simple.)

## When a call is refused

A refused call throws an error shaped like Firebase's: `error.code` is `functions/<code>` and `error.message` ends with the HTTP status in brackets, such as `"That code isn't right. 4 tries left. [403]"`.

- For `invalid-argument`, `permission-denied`, `not-found`, `resource-exhausted`, `unauthenticated`, `unavailable`, `failed-precondition`, `already-exists` and `out-of-range`: show the message to the member, **without** the ` [403]` on the end.
- Anything else, `internal` among them, is ours: show "Something went wrong. Please try again." A connection cut off half way comes back as `internal` with `[0]`.

## Page events

What the member does, sent with `fetch` and `keepalive`, so one sent as the tab closes still arrives. Nothing on the page waits for one, and a failed one is ignored.

```js
fetch('/pageEvent', {
  method: 'POST', keepalive: true,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ data: { campaignId, visitorId, page, name, ...extra } }),
})
```

- `page` is one of `home`, `sign_up`, `tasks`, `leaderboard`, `other`. The Today screen is `tasks`, and the computer's screen is `other`.
- `name` is one of:
  - `page_shown`, each time the kind of page changes
  - `login_chosen` with `login: 'email'`, when the member starts a login: here email is the only one, so as the email step opens
  - `tapped` with `button`, one of `start`, `next`, `back`, `retry`, `close`, `help`

The path (`/pageEvent`) comes from the page's settings, not the code.

## When something breaks: `siteError`

So we hear of what a member hit. Nothing the member sees changes.

```js
fetch('/siteError', {
  method: 'POST', keepalive: true,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ data: { campaignId, visitorId, page, where, code, status, message } }),
})
```

- `page`: as in page events, one of the five above.
- `where`: the call that failed, by its name, such as `checkLoginCode`, or `crash` for an uncaught error.
- `code` and `status`, for a failed call: the error's code without `functions/`, and the number in its brackets (0 when no answer came back). A `crash` has neither.
- `message`: the error's message, as it came.
- Send each distinct error once a page load, and 5 at most. Never wait on one, and never let one throw.
- **Never send** an email address, a name, or a full web address: cut any address in a message to its path, with no `?` or `#`.
