/* global window, document */
import { test, expect, TUTOR } from './classTest.js'
import { refuseStudentWrites } from './emulators.js'

// When something fails underneath: the connection, the database, the browser's storage, a sign-in.

test('work done offline reaches the tutor when the connection is back', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('first = 1')
  await tutor.openStudent('Student One')
  await expect(tutor.studentCode).toContainText('first = 1')

  await one.page.context().setOffline(true)
  await one.typeCode('\nprint("Hello")')
  // Both are told.
  await expect(one.page.getByTestId('offline-banner')).toContainText("You're offline")
  await expect(tutor.studentModal.getByTestId('student-modal-status')).toContainText(/offline/i)
  await one.run()
  await expect(one.hint).toContainText('Correct!')

  await one.page.context().setOffline(false)
  await expect(tutor.studentCode).toContainText('print("Hello")')
  await tutor.closeStudent()
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'finished')
})

test('a run the database refused reaches the tutor in the end', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('print("Hello")')
  await refuseStudentWrites(true)
  await one.run()
  await expect(one.hint).toContainText('Correct!')
  await refuseStudentWrites(false)
  // Refused writes throw uncaught errors, which are not what this test is about.
  await one.typeCode(' # still here')
  classroom.errors.splice(0)

  test.fail(true, 'A refused run is dropped without a word: the tutor never hears of the pass')
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'finished', {
    timeout: 8_000,
  })
})

test('a full browser storage does not break the lesson', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('first = 1')
  await one.page.evaluate(() => {
    for (let size = 512 * 1024, n = 0; size >= 1; size = Math.floor(size / 2)) {
      try {
        for (;;) localStorage.setItem(`filler_${n++}`, 'x'.repeat(size))
      } catch {
        // No room for this size: try half.
      }
    }
  })
  await one.typeCode('\nprint("Hello")')
  await tutor.moveClassTo('Say goodbye')

  test.fail(true, 'The save throws as the class moves on, and the whole page is replaced')
  await expect(one.page.locator('h2')).toHaveText(['Say goodbye'], { timeout: 8_000 })
})

test('signing in again or a new token, in this tab or another, leaves the dashboard alone', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await tutor.openStudent('Student One')
  await tutor.page.evaluate(() => {
    window.modalBefore = document.querySelector('[data-testid="student-modal-header"]')
  })
  // The app's own sign-in module, asked for a fresh token as it asks by itself every hour.
  const newToken = (page) =>
    page.evaluate(async () => {
      const { auth } = await import('/editor/src/shared/firebase.js')
      await auth.currentUser.getIdToken(true)
    })
  await newToken(tutor.page)
  const other = await tutor.page.context().newPage()
  await other.goto('#/login')
  await other.getByLabel('Email').fill(TUTOR.email)
  await other.getByLabel('Password').fill(TUTOR.password)
  await other.getByRole('button', { name: 'Sign in' }).click()
  await expect(other.getByLabel('Password')).toHaveCount(0)
  await newToken(other)

  await one.typeCode(' # still live')
  await expect(tutor.studentCode).toContainText('mine = 1 # still live')
  // The very same Student View, never closed and opened again.
  expect(await tutor.page.evaluate(() => window.modalBefore.isConnected)).toBe(true)
})
