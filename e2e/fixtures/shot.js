/* global window -- only inside page callbacks, which run in Chromium */

// Opens one lesson on the app's no-session `#/shot` page (src/app/views/ShotView.jsx), the page
// `hsc lessons screenshot` uses. The lesson is handed to the page before it loads, so nothing is
// read from or written to Firebase: StudentView runs in preview mode and keeps work in memory.
// Returns the list of uncaught page errors, which a flow asserts is empty at the end.
export async function openShot(page, lesson, taskId = lesson.tasks[0].id) {
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.addInitScript(
    (data) => {
      window.__HSC_SHOT__ = data
    },
    { lesson, taskId }
  )
  await page.goto('#/shot')
  await page.getByTestId('shot-page').waitFor({ timeout: 30_000 })
  return errors
}
