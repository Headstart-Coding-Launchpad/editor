import { test, expect } from './classTest.js'

// A student the tutor has removed, a class ended and started again, and a second device.

test('a removed student who comes back has their name on the tutor’s list', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await tutor.removeStudent('Student One')
  // Nothing tells the student: their lesson carries on as before.
  await one.expectTask('Say hello')

  await one.reopenLink()
  await one.expectTask('Say hello')
  await expect(tutor.page.getByTestId('student-row')).toHaveCount(2)

  test.fail(true, 'They skip the name screen and nothing writes their name, so the row is nameless')
  await expect(tutor.studentRow('Student One')).toHaveCount(1, { timeout: 5_000 })
})

test('students join in again by themselves when the tutor restarts an ended class', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await tutor.endSession()
  await expect(one.page.getByText('Session ended')).toBeVisible()
  await tutor.restartSession()

  test.fail(true, 'The end screen ignores the new session; only a reload asks for a name again')
  await expect(one.page.getByLabel("What's your name?")).toBeVisible({ timeout: 8_000 })
})

test('the same name on another device joins beside the first one', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.page.close()
  await expect(tutor.studentRow('Student One')).toHaveCount(1)

  const other = await classroom.student('Student One')
  await expect(other.page.getByText("You'll join as")).toBeVisible()
  await other.page.getByRole('button', { name: 'Join as Student One-2' }).click()
  await other.expectTask('Say hello')
  await expect(tutor.studentRow('Student One-2')).toHaveAttribute('data-status', 'online')
  await expect(tutor.page.getByTestId('student-row')).toHaveCount(3)
})
