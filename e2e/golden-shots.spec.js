import { test, expect } from '@playwright/test'
import { openShot } from './fixtures/shot.js'
import { prepareGoldenPage, settle } from './fixtures/golden.js'
import { GOLDEN_LESSON } from './fixtures/goldenLesson.js'

// Golden shots (Deep Review T3): each task screen a child sees, at the PC size and a touch tablet
// size, compared pixel by pixel with a committed baseline in e2e/golden/. A layout or CSS change
// that moves anything shows up here as a failing shot with a before / after / diff picture.
//
// The baselines are made on the CI Linux runner (fonts and rendering differ on Windows), so this
// file only runs on Linux unless GOLDEN_ANY_OS=1. To accept a deliberate change, see
// docs/TESTING.md, "Golden shots". HTML, Filesystem and Desktop are frozen modules: not covered.

test.skip(
  process.platform !== 'linux' && !process.env.GOLDEN_ANY_OS,
  'Golden baselines are made on the CI Linux runner (docs/TESTING.md, "Golden shots")'
)

// The task's big button once Python has loaded: until Pyodide arrives from its CDN it says
// "Getting Python ready…".
async function pythonReady(page, name) {
  await expect(page.getByRole('button', { name }).first()).toBeVisible({ timeout: 120_000 })
  await expect(page.getByText(/Getting Python ready/).filter({ visible: true })).toHaveCount(0, {
    timeout: 120_000,
  })
}

const SHOTS = [
  { name: 'python', taskId: 1, ready: (page) => pythonReady(page, /^Run$/) },
  { name: 'turtle', taskId: 2, ready: (page) => pythonReady(page, /Draw$/) },
  { name: 'arcade', taskId: 3, ready: (page) => pythonReady(page, /Play$/) },
  {
    name: 'electronics',
    taskId: 4,
    ready: (page) => expect(page.getByText('Battery').first()).toBeVisible({ timeout: 30_000 }),
  },
  {
    name: 'scratch',
    taskId: 5,
    ready: async (page) => {
      const hat = page
        .getByTestId('scratch-blocks')
        .locator('svg.blocklySvg g.event_whenflagclicked')
      await expect(hat.first()).toBeVisible({ timeout: 30_000 })
    },
  },
  {
    name: 'quiz',
    taskId: 6,
    ready: (page) => expect(page.getByRole('radio', { name: /for/ })).toBeVisible(),
  },
  {
    name: 'binary',
    taskId: 7,
    ready: (page) => expect(page.getByText('0 of 3 done')).toBeVisible(),
  },
  {
    name: 'keyboard',
    taskId: 8,
    ready: (page) => expect(page.getByText('Hello World').first()).toBeVisible(),
  },
  { name: 'code-arrange', taskId: 9, ready: (page) => pythonReady(page, /^Run$/) },
]

const SIZES = [
  { name: 'desktop', use: { viewport: { width: 1366, height: 768 } } },
  // A landscape tablet: touch input, so the touch-only parts (key rows, bigger targets) show.
  {
    name: 'tablet',
    use: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
  },
]

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ deviceScaleFactor: 1, ...size.use })

    for (const shot of SHOTS) {
      test(`${shot.name} task`, async ({ page }) => {
        await prepareGoldenPage(page)
        const errors = await openShot(page, GOLDEN_LESSON, shot.taskId)
        await shot.ready(page)
        await settle(page)
        await expect(page).toHaveScreenshot(`${shot.name}-${size.name}.png`)
        expect(errors).toEqual([])
      })
    }
  })
}
