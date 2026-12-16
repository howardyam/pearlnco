import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const EVIDENCE_DIR = path.resolve(process.cwd(), 'screenshots-and-videos')
const SCREENSHOTS_DIR = EVIDENCE_DIR
const VIDEOS_DIR = EVIDENCE_DIR
const RAW_VIDEOS_DIR = path.join(os.tmpdir(), 'sip-streak-e2e-videos')

fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true })
fs.mkdirSync(VIDEOS_DIR, { recursive: true })
fs.mkdirSync(RAW_VIDEOS_DIR, { recursive: true })

async function installDeterministicBackend(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as { __randomQueue?: number[] }
    const stored = sessionStorage.getItem('__e2e_init_queue')
    if (stored) {
      sessionStorage.removeItem('__e2e_init_queue')
      try {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          win.__randomQueue = parsed
        }
      } catch {
        // ignore malformed queue
      }
    }
    Math.random = () => {
      const fromBackend = new Error().stack?.includes('backend.js') ?? false
      if (fromBackend && win.__randomQueue && win.__randomQueue.length > 0) {
        return win.__randomQueue.shift()!
      }
      return 0.25
    }
  })
}

async function queueRandom(page: Page, values: number[]) {
  await page.evaluate((nums) => {
    const win = window as unknown as { __randomQueue?: number[] }
    win.__randomQueue = [...(win.__randomQueue ?? []), ...nums]
  }, values)
}

async function queueRandomOnNextLoad(page: Page, values: number[]) {
  await page.evaluate((nums) => {
    sessionStorage.setItem('__e2e_init_queue', JSON.stringify(nums))
  }, values)
}

async function showChapterCard(
  page: Page,
  badge: string,
  title: string,
  subtitle: string,
  durationMs = 3200,
) {
  await page.evaluate(
    ({ b, t, s }) => {
      document.getElementById('e2e-chapter-card')?.remove()
      const card = document.createElement('div')
      card.id = 'e2e-chapter-card'
      card.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:99999',
        'background:#4A2545',
        'color:#FFF8F0',
        'display:flex',
        'flex-direction:column',
        'justify-content:center',
        'align-items:flex-start',
        'gap:14px',
        'padding:28px',
        'font-family:system-ui,-apple-system,sans-serif',
      ].join(';')

      const pill = document.createElement('span')
      pill.textContent = b
      pill.style.cssText =
        'background:#FF6F59;color:#FFF8F0;font-size:12px;font-weight:700;letter-spacing:0.08em;padding:6px 12px;border-radius:999px;'

      const heading = document.createElement('h2')
      heading.textContent = t
      heading.style.cssText = 'margin:0;font-size:24px;line-height:1.25;font-weight:800;'

      const copy = document.createElement('p')
      copy.textContent = s
      copy.style.cssText =
        'margin:0;font-size:15px;line-height:1.5;color:#F7E8D8;max-width:320px;'

      card.append(pill, heading, copy)
      document.body.appendChild(card)
    },
    { b: badge, t: title, s: subtitle },
  )
  await page.waitForTimeout(durationMs)
  await page.evaluate(() => {
    document.getElementById('e2e-chapter-card')?.remove()
  })
}

async function assertNoHorizontalOverflow(page: Page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth)
}

async function saveVideo(page: Page, filename: string) {
  const video = page.video()
  await page.close()
  if (video) {
    await video.saveAs(path.join(VIDEOS_DIR, filename))
  }
}

test('1. Mobile happy path (390x844), screenshots 01-08, reload persistence & per-email isolation', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await installDeterministicBackend(page)

  const pageEvents: string[] = []
  page.on('console', (msg) => {
    const text = msg.text()
    if (text.includes('[mock] /pageEvent')) {
      pageEvents.push(text)
    }
  })

  await page.goto('/?utm_source=instagram')

  // 01 Home
  const joinCta = page.getByRole('button', { name: 'Join Sip Streak' })
  await expect(joinCta).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01-home.png'), fullPage: true })

  // How it works modal
  await page.getByRole('button', { name: 'How it works' }).click()
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible()
  await expect(page.locator('ol li')).toHaveCount(3)
  await page.getByRole('button', { name: 'Got it' }).click()
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeHidden()

  // 02 Sign up Step 1 (email)
  await joinCta.click()
  await expect(page.getByRole('heading', { name: 'Enter your email' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await page.screenshot({
    path: path.join(SCREENSHOTS_DIR, '02-signup-email.png'),
    fullPage: true,
  })

  await page.getByPlaceholder('you@example.com').fill('aisyah@example.com')
  await page.getByRole('button', { name: 'Send code' }).click()

  // 03 Sign up Step 2 (code)
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(page.getByText('We sent a 6-digit code to your email.')).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await page.screenshot({
    path: path.join(SCREENSHOTS_DIR, '03-signup-code.png'),
    fullPage: true,
  })

  await page.getByPlaceholder('123456').fill('123456')
  await page.getByRole('button', { name: 'Log in' }).click()

  // 04 Sign up Step 3 (details)
  await expect(page.getByRole('heading', { name: 'Almost there' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await page.screenshot({
    path: path.join(SCREENSHOTS_DIR, '04-signup-details.png'),
    fullPage: true,
  })

  await page.getByPlaceholder('Your first name').fill('Aisyah')
  await page.getByLabel(/I agree to the privacy notice/i).check()
  await page.getByRole('button', { name: 'Join' }).click()

  // 05 Today
  await expect(page.getByRole('heading', { name: 'Hi, Aisyah' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05-today.png'), fullPage: true })

  // 06 Check in -> Reward pop-up
  await page.getByRole('button', { name: 'Check in' }).click()
  await expect(page.getByRole('heading', { name: 'Reward unlocked!' })).toBeVisible()
  await expect(page.getByText('You got a free topping!')).toBeVisible()
  await page.screenshot({
    path: path.join(SCREENSHOTS_DIR, '06-reward-popup.png'),
    fullPage: true,
  })
  await page.getByRole('button', { name: 'Got it' }).click()
  await expect(page.getByText('Checked in today ✓')).toBeVisible()

  // 07 Poll
  await page.getByRole('button', { name: 'Taro milk tea' }).click()
  await expect(page.getByText('Thanks for voting ✓')).toBeVisible()
  await expect(page.locator('.poll-option-picked')).toContainText('Taro milk tea')
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07-poll-done.png'), fullPage: true })

  // Reload persistence
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Hi, Aisyah' })).toBeVisible()
  await expect(page.getByText('Checked in today ✓')).toBeVisible()
  await expect(page.getByText('Thanks for voting ✓')).toBeVisible()

  // 08 Leaderboard
  await page.getByRole('button', { name: 'Leaderboard' }).click()
  await expect(page.getByRole('heading', { name: 'Leaderboard' })).toBeVisible()
  await expect(page.locator('.board-list li')).toHaveCount(10)
  await expect(page.locator('[aria-label="Your rank"]')).toContainText('You: #15, 1 day')
  await assertNoHorizontalOverflow(page)
  await page.screenshot({
    path: path.join(SCREENSHOTS_DIR, '08-leaderboard.png'),
    fullPage: true,
  })

  // Sign out & per-email isolation check
  await page.getByRole('button', { name: 'Today' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Join Sip Streak' })).toBeVisible()

  await page.getByRole('button', { name: 'Join Sip Streak' }).click()
  await page.getByPlaceholder('you@example.com').fill('weijie@example.com')
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await page.getByPlaceholder('123456').fill('123456')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'Almost there' })).toBeVisible()

  expect(pageEvents.length).toBeGreaterThan(0)
  await context.close()
})

test('2. Narrow phone (320x568) renders every screen with zero horizontal overflow', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 },
  })
  const page = await context.newPage()
  await installDeterministicBackend(page)

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Join Sip Streak' })).toBeVisible()
  await assertNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'How it works' }).click()
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Got it' }).click()

  await page.getByRole('button', { name: 'Join Sip Streak' }).click()
  await expect(page.getByRole('heading', { name: 'Enter your email' })).toBeVisible()
  await assertNoHorizontalOverflow(page)

  await page.getByPlaceholder('you@example.com').fill('narrow@example.com')
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await assertNoHorizontalOverflow(page)

  await page.getByPlaceholder('123456').fill('123456')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'Almost there' })).toBeVisible()
  await assertNoHorizontalOverflow(page)

  await page.getByPlaceholder('Your first name').fill('Mei')
  await page.getByLabel(/I agree to the privacy notice/i).check()
  await page.getByRole('button', { name: 'Join' }).click()
  await expect(page.getByRole('heading', { name: 'Hi, Mei' })).toBeVisible()
  await assertNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Check in' }).click()
  await expect(page.getByRole('heading', { name: 'Reward unlocked!' })).toBeVisible()
  await assertNoHorizontalOverflow(page)
  await page.getByRole('button', { name: 'Got it' }).click()

  await page.getByRole('button', { name: 'Brown sugar milk' }).click()
  await expect(page.getByText('Thanks for voting ✓')).toBeVisible()
  await assertNoHorizontalOverflow(page)

  await page.getByRole('button', { name: 'Leaderboard' }).click()
  await expect(page.getByRole('heading', { name: 'Leaderboard' })).toBeVisible()
  await assertNoHorizontalOverflow(page)

  await context.close()
})

test('3. Desktop QR gate (1280x800) works with zero external network requests', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  })
  const page = await context.newPage()
  await installDeterministicBackend(page)

  const externalRequests: string[] = []
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (
      !url.startsWith('http://localhost:4173') &&
      !url.startsWith('ws://localhost:4173') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      externalRequests.push(url)
      return route.abort()
    }
    return route.continue()
  })

  const pageEvents: string[] = []
  page.on('console', (msg) => {
    const text = msg.text()
    if (text.includes('[mock] /pageEvent')) {
      pageEvents.push(text)
    }
  })

  await page.goto('/')
  await expect(page.getByText('Sip Streak is made for your phone.')).toBeVisible()
  await expect(page.locator('.qr-frame svg')).toBeVisible()
  await expect(page.getByText("Scan it with your phone's camera.")).toBeVisible()
  expect(externalRequests).toEqual([])
  expect(pageEvents.some((line) => line.includes('other') && line.includes('page_shown'))).toBe(
    true,
  )

  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '09-desktop-qr.png'), fullPage: true })
  await context.close()
})

test('4. Every-screen busy states, intentional refusals, drops before/after work, outage cooldown & Try again recovery', async ({
  browser,
}) => {
  test.setTimeout(120_000)

  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    recordVideo: { dir: RAW_VIDEOS_DIR, size: { width: 390, height: 844 } },
  })
  const page = await context.newPage()
  await installDeterministicBackend(page)

  const siteErrors: string[] = []
  page.on('console', (msg) => {
    const text = msg.text()
    if (text.includes('[mock] /siteError')) {
      siteErrors.push(text)
    }
  })

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Join Sip Streak' })).toBeVisible()

  // Chapter 1: Home (visit drop + busy Loading state + Try again)
  await showChapterCard(
    page,
    'TEST 1 OF 7',
    'Home: Slow Load & Drop',
    'Initial visit drops on a weak connection. Verifies busy Loading state, calm error, and Try again recovery.',
  )
  await queueRandomOnNextLoad(page, [0.7, 0.05, 0.75])
  await page.reload()
  const loadingBtn = page.getByRole('button', { name: 'Loading...' })
  await expect(loadingBtn).toBeVisible()
  await expect(loadingBtn).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  const homeRetryBtn = page.getByRole('button', { name: 'Try again' })
  await expect(homeRetryBtn).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '10-error-home-visit.png'), fullPage: true })
  await page.waitForTimeout(900)
  await homeRetryBtn.click()
  const joinSipBtn = page.getByRole('button', { name: 'Join Sip Streak' })
  await expect(joinSipBtn).toBeVisible()
  await expect(joinSipBtn).toBeEnabled()
  await joinSipBtn.click()

  // Chapter 2: Sign Up Step 1 (bad email refusal + Send code drop + Try again)
  await expect(page.getByRole('heading', { name: 'Enter your email' })).toBeVisible()
  await showChapterCard(
    page,
    'TEST 2 OF 7',
    'Sign Up: Email Errors',
    'Tests invalid email refusal (no Try again), then a dropped Send code call with busy state & Try again.',
  )
  await page.getByPlaceholder('you@example.com').fill('not-an-email')
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByRole('alert')).toContainText('Enter a valid email address.')
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '11-error-email-invalid.png'), fullPage: true })
  await page.waitForTimeout(900)

  await page.getByPlaceholder('you@example.com').fill('test@example.com')
  await queueRandom(page, [0.6, 0.05, 0.75])
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByRole('button', { name: 'Sending code...' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  const sendRetryBtn = page.getByRole('button', { name: 'Try again' })
  await expect(sendRetryBtn).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '12-error-email-drop.png'), fullPage: true })
  await page.waitForTimeout(900)
  await sendRetryBtn.click()

  // Chapter 3: Sign Up Step 2 (wrong code tries + Log in drop + screenshot 10 + siteError check)
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await showChapterCard(
    page,
    'TEST 3 OF 7',
    'Sign Up: Code & Login Drop',
    'Tests wrong 6-digit code tries counter, then a dropped Log in call, siteError reporting, and Try again.',
  )
  await page.getByPlaceholder('123456').fill('000000')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('alert')).toContainText("That code isn't right. 4 tries left.")
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '13-error-code-wrong.png'), fullPage: true })
  await page.waitForTimeout(900)

  await page.getByPlaceholder('123456').fill('123456')
  await queueRandom(page, [0.6, 0.05, 0.75])
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('button', { name: 'Logging in...' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  const loginRetryBtn = page.getByRole('button', { name: 'Try again' })
  await expect(loginRetryBtn).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '14-error-code-drop.png'), fullPage: true })

  expect(siteErrors.length).toBeGreaterThan(0)
  for (const log of siteErrors) {
    expect(log).not.toContain('test@example.com')
  }

  await page.waitForTimeout(900)
  await loginRetryBtn.click()

  // Chapter 4: Sign Up Step 3 (privacy refusal + join drop AFTER work -> reconciles cleanly)
  await expect(page.getByRole('heading', { name: 'Almost there' })).toBeVisible()
  await showChapterCard(
    page,
    'TEST 4 OF 7',
    'Join: Drop After Work',
    'Tests unticked privacy refusal, then a connection drop AFTER Join saved on backend so Try again reconciles cleanly.',
  )
  await page.getByPlaceholder('Your first name').fill('Test')
  await page.getByRole('button', { name: 'Join' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'Please agree to the privacy notice to join.',
  )
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '15-error-details-privacy.png'), fullPage: true })
  await page.waitForTimeout(900)

  await page.getByLabel(/I agree to the privacy notice/i).check()
  await queueRandom(page, [0.25, 0.5, 0.5, 0.6, 0.05, 0.1])
  await page.getByRole('button', { name: 'Join' }).click()
  await expect(page.getByRole('button', { name: 'Joining...' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  await expect(
    page.getByText('Your details are saved. Tap below to finish joining.'),
  ).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '16-error-join-drop.png'), fullPage: true })
  const joinRetryBtn = page.getByRole('button', { name: 'Try again' })
  await page.waitForTimeout(900)
  await joinRetryBtn.click()

  // Chapter 5: Today Check-In (drop AFTER work recovery)
  await expect(page.getByRole('heading', { name: 'Hi, Test' })).toBeVisible()
  await showChapterCard(
    page,
    'TEST 5 OF 7',
    'Check-In: Drop After Work',
    'Day-1 check-in saves on backend then drops. Try again reconciles to Checked in today with a topping note.',
  )
  await queueRandom(page, [0.6, 0.05, 0.1])
  await page.getByRole('button', { name: 'Check in' }).click()
  await expect(page.getByRole('button', { name: 'Checking in...' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  const checkInRetryBtn = page.getByRole('button', { name: 'Try again' })
  await expect(checkInRetryBtn).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '17-error-checkin-drop.png'), fullPage: true })
  await page.waitForTimeout(900)
  await checkInRetryBtn.click()
  await expect(page.getByText('Checked in today ✓')).toBeVisible()
  await expect(page.locator('.info-banner')).toContainText('free topping is saved to your account')
  await page.waitForTimeout(1000)

  // Chapter 6: Today Poll (drop BEFORE work + Try again)
  await showChapterCard(
    page,
    'TEST 6 OF 7',
    'Today Poll: Drop & Retry',
    'Poll vote drops before reaching backend. Shows inline error under Poll card and Try again submits the picked drink.',
  )
  await queueRandom(page, [0.6, 0.05, 0.75])
  await page.getByRole('button', { name: 'Jasmine green tea' }).click()
  await expect(page.getByText('Saving your vote...')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  const pollRetryBtn = page.getByRole('button', { name: 'Try again' })
  await expect(pollRetryBtn).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '18-error-poll-drop.png'), fullPage: true })
  await page.waitForTimeout(900)
  await pollRetryBtn.click()
  await expect(page.getByText('Thanks for voting ✓')).toBeVisible()
  await expect(page.locator('.poll-option-picked')).toContainText('Jasmine green tea')
  await page.waitForTimeout(800)

  // Chapter 7: Leaderboard (3 consecutive drops -> outage cooldown 0s -> 3s -> 6s -> recovery)
  await showChapterCard(
    page,
    'TEST 7 OF 7',
    'Leaderboard: Outage Cooldown',
    '3 consecutive drops trigger progressive cooldown (0s -> 3s -> 6s) and calm outage note, then recover to Top 10.',
  )
  await queueRandom(page, [0.4, 0.05, 0.75, 0.4, 0.05, 0.75, 0.4, 0.05, 0.75])
  await page.getByRole('button', { name: 'Leaderboard' }).click()
  await expect(page.locator('[aria-label="Loading standings"]')).toBeVisible()

  // 1st drop -> immediate Try again
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  const boardRetry1 = page.getByRole('button', { name: 'Try again', exact: true })
  await expect(boardRetry1).toBeEnabled()
  await page.waitForTimeout(800)
  await boardRetry1.click()

  // 2nd drop -> 3s cooldown
  await expect(page.getByRole('button', { name: /Try again in \ds/ })).toBeDisabled()
  const boardRetry2 = page.getByRole('button', { name: 'Try again', exact: true })
  await expect(boardRetry2).toBeEnabled({ timeout: 10_000 })
  await boardRetry2.click()

  // 3rd drop -> 6s cooldown + outage helper note
  await expect(page.getByText(/Still having trouble reaching Pearl & Co\./)).toBeVisible()
  await expect(page.getByRole('button', { name: /Try again in \ds/ })).toBeDisabled()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '19-error-leaderboard-outage.png'), fullPage: true })
  const boardRetry3 = page.getByRole('button', { name: 'Try again', exact: true })
  await expect(boardRetry3).toBeEnabled({ timeout: 12_000 })
  await boardRetry3.click()

  // Recovery
  await expect(page.locator('.board-list li')).toHaveCount(10)
  await expect(page.locator('[aria-label="Your rank"]')).toContainText('You: #15, 1 day')
  await page.waitForTimeout(1000)

  await saveVideo(page, 'error-and-retry.webm')
  await context.close()
})

test('5. Real browser 3G throttling (CDP) cold load & returning-session reload drop recovery', async ({
  browser,
}) => {
  test.setTimeout(90_000)

  const context = await browser.newContext({
    viewport: { width: 326, height: 659 },
  })
  const page = await context.newPage()
  await installDeterministicBackend(page)

  const pageErrors: Error[] = []
  page.on('pageerror', (err) => pageErrors.push(err))

  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (400 * 1024) / 8,
  })

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Join Sip Streak' })).toBeVisible({
    timeout: 30_000,
  })
  await assertNoHorizontalOverflow(page)
  expect(pageErrors).toEqual([])

  // Restore fast asset loading so backend onboarding runs normally before testing reload drop
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })

  await page.getByRole('button', { name: 'Join Sip Streak' }).click()
  await page.getByPlaceholder('you@example.com').fill('reload@example.com')
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await page.getByPlaceholder('123456').fill('123456')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(page.getByRole('heading', { name: 'Almost there' })).toBeVisible()
  await page.getByPlaceholder('Your first name').fill('Wei')
  await page.getByLabel(/I agree to the privacy notice/i).check()
  await page.getByRole('button', { name: 'Join' }).click()
  await expect(page.getByRole('heading', { name: 'Hi, Wei' })).toBeVisible()

  // Queue reload drop specifically on concurrent showCampaign (visit finishes first at 300ms, showCampaign cuts at 1140ms)
  await queueRandomOnNextLoad(page, [0.0, 0.7, 0.5, 0.5, 0.05, 0.75])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Something went wrong. Please try again.')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '20-error-reload-campaign.png'), fullPage: true })
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Hi, Wei' })).toBeVisible()

  await context.close()
})
