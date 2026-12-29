import { test, expect } from './classTest.js'

// A student the tutor has removed, a class ended and started again, and a second device.

test('a removed student is asked for their name, and joins again by name', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.code.click()
  await tutor.removeStudent('Student One')

  // Keys still coming from mid-typing must not land in the name box, or be sent with Enter.
  const box = one.page.getByLabel("What's your name?")
  await expect(box).not.toBeFocused()
  await one.page.keyboard.type('still typing')
  await one.page.keyboard.press('Enter')
  await expect(box).toHaveValue('')

  // Coming back through the class link asks too, and the tutor then sees them by name.
  await one.reopenLink()
  await one.enterName()
  await one.expectTask('Say hello')
  await expect(tutor.studentRow('Student One')).toHaveCount(1)
  await expect(tutor.page.getByTestId('student-row')).toHaveCount(2)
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
