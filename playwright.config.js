import { defineConfig, devices } from '@playwright/test'

// Browser tests (e2e/). The dev server is always our own, on its own port, with a made-up
// Firebase project: Vite prefers variables already in the environment over any .env file, so
// these runs can never reach the live project, and never reuse a dev server someone else started.
const PORT = 5179

export const DEMO_FIREBASE_ENV = {
  VITE_FIREBASE_API_KEY: 'demo-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'demo-hsc-test.firebaseapp.com',
  VITE_FIREBASE_DATABASE_URL: 'https://demo-hsc-test-default-rtdb.firebaseio.com',
  VITE_FIREBASE_PROJECT_ID: 'demo-hsc-test',
  VITE_FIREBASE_STORAGE_BUCKET: 'demo-hsc-test.appspot.com',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '0',
  VITE_FIREBASE_APP_ID: 'demo-app',
}

export default defineConfig({
  testDir: './e2e',
  // A first Python load (Pyodide from its CDN) on a cold runner takes far more than 30 s.
  timeout: 180000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  // One browser at a time: parallel runs make the drag checks flaky on a busy PC.
  workers: 1,
  // Never serve the report and wait after a failure: jobs would hang.
  reporter: [['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}/editor/`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  // Golden shots (e2e/golden-shots.spec.js): baselines live in e2e/golden/, named for the OS that
  // made them; only the Linux ones (made on the CI runner) are committed. CI never writes a missing
  // baseline (a retry would then pass against it); it fails and keeps the actual picture instead.
  snapshotPathTemplate: '{testDir}/golden/{arg}-{platform}{ext}',
  updateSnapshots: process.env.CI ? 'none' : 'missing',
  expect: {
    toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css' },
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /golden-shots\.spec\.js/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'golden',
      testMatch: /golden-shots\.spec\.js/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/editor/`,
    reuseExistingServer: false,
    timeout: 120000,
    env: DEMO_FIREBASE_ENV,
  },
})
