# Pearl & Co. — Sip Streak Campaign Page

## What:

This is the mobile web page for Pearl & Co.'s **Sip Streak** promotion in Malaysia:

- **On a computer:** Shows a simple message and a QR code so members can scan and open the page on their phone.
- **On a phone (Home):** Introduces Sip Streak with a **How it works** pop-up and a **Join Sip Streak** button.
- **Signing in & joining:** Members sign in with their email and a 6-digit code, then fill in only the details still missing (first name, required privacy notice, and optional news/offers consent).
- **Today screen:** Greets the member by first name, lets them **Check in** once a day (winning a free topping pop-up on their first check-in), and lets them vote in **Today's poll**.
- **Leaderboard:** Shows the Top 10 members and pins the member's own rank at the bottom.
- **Slow or weak connections:** Every button clearly shows when it is waiting and never leaves the member on a blank screen, a stuck spinner, or a dead end.

---

## Why:

Here are the choices we made for the member—including the concerns we thought through—and why each one works best:

### 1. Not retrying automatically in the background + slowing down repeated "Try again" taps
- **The concern:** On a weak phone signal, silently retrying a failed action in the background sounds helpful, but it can cause real problems: retrying a code request can send two emails, retrying a sign-in or check-in when the server *already* saved it makes the member see a confusing *"already checked in"* error, and retrying during a real server outage doubles traffic on a struggling server.
- **What happens if a member keeps tapping "Try again" during a real outage?** If the server is genuinely down and a member repeatedly mashes **Try again**, every tap keeps hitting the server while showing the same failure over and over.
- **Our final solution:**
  1. **No silent background retries:** Every request only runs once when the member taps, so members never get duplicate emails or surprise errors, and every failure shows cleanly under the button that failed.
  2. **Immediate retry on a one-off glitch, gentle pause during a real outage:** On a **1st** failure, **Try again** works right away with zero wait. If the **same** action fails repeatedly in a row, **Try again** adds a short pause (`3s`, then `6s`, up to `10s`) and shows a calm message: *"Still having trouble reaching Pearl & Co. Please check your connection or try again in a moment."* As soon as anything succeeds, the pause resets to zero.

### 2. Locking buttons instantly against accidental double-taps
- **The concern:** If someone taps twice very quickly on a phone, a button can sometimes send two requests in the split second before the screen updates to "Loading...".
- **Our final solution:** Every button locks immediately at the moment of the first tap (and on Today's poll, all 4 drink buttons lock together) so an accidental double-tap can never send the same action twice.

### 3. Moving forward smoothly if a reply was lost *after* the action already succeeded
- **The concern:** Sometimes a weak connection cuts off *after* the server has already saved a member's join or check-in. When they tap **Try again**, the server replies that they have already joined or already checked in today—which would trap the member if the page stopped there.
- **Our final solution:** When **Try again** gets an *"already joined"* or *"already checked in"* reply, the page shows the message calmly and refreshes their status right away so they move to Today or see **"Checked in today ✓"**. If that happened on their very first check-in, we also add a gentle note letting them know their check-in went through (and if it was their first check-in, their free topping is saved to their account) rather than guessing or showing an unconfirmed reward pop-up.

### 4. Soft loading placeholders instead of blank screens or jumpy text
- **The concern:** Because every call takes a noticeable moment on mobile data, a plain spinner or empty box can make the page feel broken or jump around when the leaderboard loads.
- **Our final solution:** The page shows calm placeholder bars while loading returning details or the Top 10 leaderboard, and keeps the Today / Leaderboard tabs usable so the member is never stuck waiting on one panel.

### 5. Today's poll, ended promotions, out-of-stock rewards, and switching accounts
- **Today's poll:** Tapping a drink submits the vote in one tap (easier on a phone). Afterward, the card shows **"Thanks for voting ✓"** and highlights the drink they picked on this phone for the day—falling back cleanly to **"Thanks for voting ✓"** if opened on another device, since the backend only records that they voted today.
- **If the promotion has ended:** Tasks and sign-up are hidden behind a calm *"Sip Streak has ended"* message, while joined members can still view the final **Leaderboard**.
- **If a reward runs out of stock:** Instead of showing nothing, a polite pop-up lets the member know all free toppings have been claimed and thanks them for checking in.
- **Sign out link:** Added a small **Sign out** link at the top of Today and Leaderboard so members (or reviewers testing different emails) can switch accounts cleanly.

### 6. Computer QR screen and behind-the-scenes error logging
- **Computer screen:** Shows the exact QR screen from the screen guide using an offline QR code (no internet dependency), counts the view under `other`, and skips counting a mobile `visit` unless opened on a phone-sized screen.
- **Behind-the-scenes error logging:** Logs every failed call and any unexpected crash once per distinct issue (up to 5 per visit), while automatically removing any email addresses, member names, or link query details.
