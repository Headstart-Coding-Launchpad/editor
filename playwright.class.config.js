import { defineConfig, devices } from '@playwright/test'
import { DEMO_FIREBASE_ENV } from './playwright.config.js'

// The pretend class (e2e/class/, `npm run test:class`): one tutor and two students in real
// Chromium on the local Firebase emulators, with the real security rules. Needs Java 21 on PATH
// and firebase-tools (docs/TESTING.md). Kept apart from playwright.config.js, whose tests need no
// emulator: the flows here end in .class.js, which neither that config nor vitest picks up.
const PORT = 5180
const LOCAL_HOSTS = ['localhost', '127.0.0.1']

export default defineConfig({
  testDir: './e2e/class',
  testMatch: '**/*.class.js',
  // The first Python load (Pyodide from its CDN) is slow; every wait is on something visible.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  forbidOnly: !!process.env.CI,
  // No retries: a flow that fails now and then is a bug in the flow or in the product.
  retries: 0,
  // One class at a time: they share one set of emulators.
  workers: 1,
  fullyParallel: false,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}/editor/`,
    // Pictures of a failure, one per person, come from the classroom fixture.
    trace: 'retain-on-failure',
    launchOptions: {
      // The browser itself can look up no other host, so even a request the flows' own guard
      // missed (classTest.js) could not reach the live project.
      args: [
        `--host-resolver-rules=MAP * ~NOTFOUND , ${[...LOCAL_HOSTS, 'cdn.jsdelivr.net']
          .map((host) => `EXCLUDE ${host}`)
          .join(' , ')}`,
      ],
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'emulators',
      // `--project demo-…` is what keeps the CLI off every real project.
      command: `firebase emulators:start --only auth,database,firestore,storage --project ${DEMO_FIREBASE_ENV.VITE_FIREBASE_PROJECT_ID}`,
      wait: { stdout: /All emulators ready/ },
      timeout: 120_000,
      gracefulShutdown: { signal: 'SIGINT', timeout: 10_000 },
    },
    {
      name: 'vite',
      command: `npx vite --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}/editor/`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...DEMO_FIREBASE_ENV,
        VITE_FIRESTORE_DATABASE_ID: 'london',
        VITE_FIREBASE_EMULATORS: 'true',
      },
    },
  ],
})
