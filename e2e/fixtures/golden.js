/* global window, document -- only inside page callbacks, which run in Chromium */
import { Buffer } from 'node:buffer'
import { expect } from '@playwright/test'

// Helpers that make a golden shot (e2e/golden-shots.spec.js) come out the same on every run.

// The clock starts here and flows in real time, so nothing on screen depends on the day.
export const FIXED_TIME = new Date('2026-01-05T10:00:00Z')

const UID = 'golden-student'

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

// An unsigned ID token: the Auth SDK only decodes it, and nothing here checks a signature.
function fakeIdToken() {
  const iat = Math.floor(FIXED_TIME.getTime() / 1000)
  const payload = {
    iss: 'https://securetoken.google.com/demo-hsc-test',
    aud: 'demo-hsc-test',
    auth_time: iat,
    user_id: UID,
    sub: UID,
    iat,
    exp: iat + 3600,
    firebase: { identities: {}, sign_in_provider: 'anonymous' },
  }
  return `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url(payload)}.sig`
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
}

function json(route, body) {
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
  return route.fulfill({
    status: 200,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

// The page's Firebase is a made-up demo project (playwright.config.js), so sign-in would fail
// after a few retries and show a red "Couldn't connect" banner at a time that varies. Here the
// anonymous sign-in succeeds at once with a fake token, and every other Firebase call goes nowhere
// the same way each run: Firestore is refused (the Topic library chip settles), and the Realtime
// Database socket opens to nothing (never connected). Nothing reaches a real Firebase project.
async function offlineFirebase(page) {
  await page.route('https://identitytoolkit.googleapis.com/**', (route) => {
    const url = route.request().url()
    if (url.includes('accounts:signUp')) {
      return json(route, {
        kind: 'identitytoolkit#SignupNewUserResponse',
        idToken: fakeIdToken(),
        refreshToken: 'golden-refresh',
        expiresIn: '3600',
        localId: UID,
      })
    }
    if (url.includes('accounts:lookup')) {
      return json(route, {
        users: [{ localId: UID, lastLoginAt: String(FIXED_TIME.getTime()), providerUserInfo: [] }],
      })
    }
    return json(route, {})
  })
  await page.route('https://securetoken.googleapis.com/**', (route) =>
    json(route, {
      access_token: fakeIdToken(),
      id_token: fakeIdToken(),
      refresh_token: 'golden-refresh',
      expires_in: '3600',
      user_id: UID,
    })
  )
  await page.route('https://firestore.googleapis.com/**', (route) => route.abort())
  await page.route(/firebaseio\.com/, (route) => route.abort())
  await page.routeWebSocket(/firebaseio\.com/, () => {})
}

// A fixed clock and a seeded Math.random (shuffles and generated ids repeat), plus offline
// Firebase. Call before openShot.
export async function prepareGoldenPage(page) {
  await page.clock.install({ time: FIXED_TIME })
  await page.clock.resume()
  await page.addInitScript(() => {
    let seed = 0x2f6b1d3
    window.Math.random = () => {
      // mulberry32
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  })
  await offlineFirebase(page)
}

// Waits for what loads late on every screen: web fonts, images and the Topic library chip.
export async function settle(page) {
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByText('Loading library...')).toHaveCount(0, { timeout: 60_000 })
  await expect
    .poll(() => page.evaluate(() => Array.from(document.images).every((img) => img.complete)), {
      timeout: 30_000,
    })
    .toBe(true)
}
