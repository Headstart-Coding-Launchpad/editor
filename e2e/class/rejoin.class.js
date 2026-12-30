import { test, expect } from './classTest.js'
import { readDatabase } from './emulators.js'

// Getting back into a running class by the class link. The link works only while
// rooms/{handle} is there, which the tutor's page keeps (src/app/hooks/useTutorRoom.js).

/** The class link takes the student to the running lesson, not to the waiting page. */
async function expectLinkWorks(student) {
  await expect(student.page.locator('h2')).toHaveText(['Say hello'], { timeout: 8_000 })
}

test('the class link still works after the tutor reloads their page', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await tutor.page.reload()
  await expect(tutor.page.getByRole('button', { name: 'End Session' })).toBeVisible()
  await expect(tutor.page.getByTestId('student-row')).toHaveCount(2)
  await one.reopenLink()
  await expectLinkWorks(one)
})

test("the class link still works after the tutor's connection drops for a moment", async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await tutor.page.context().setOffline(true)
  await expect.poll(() => readDatabase(classroom.roomPath), { timeout: 60_000 }).toBeNull()
  await tutor.page.context().setOffline(false)
  // The tutor is back and sees the class: nothing on their screen says the link is dead.
  const here = async () =>
    Object.keys((await readDatabase(`${classroom.sessionPath}/teacherPresence`)) ?? {}).length
  await expect.poll(here, { timeout: 60_000 }).toBe(1)
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'online')

  await one.reopenLink()
  await expectLinkWorks(one)
})

test('the class link still works after the tutor closes a second dashboard tab', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  const second = await tutor.page.context().newPage()
  await second.goto(`#/lesson/${classroom.lesson.id}?teacher=true`)
  await expect(second.getByRole('button', { name: 'End Session' })).toBeVisible()
  await expect(second.getByTestId('student-row')).toHaveCount(2)
  await second.close()
  await expect(tutor.page.getByRole('button', { name: 'End Session' })).toBeVisible()
  await expect(one.page.locator('h2')).toHaveText(['Say hello'])

  await one.reopenLink()
  await expectLinkWorks(one)
})

test('the class link works while the class is in the tutor’s sandbox', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await tutor.page.getByRole('button', { name: 'Sandbox', exact: true }).click()
  await tutor.page.getByRole('button', { name: 'Go Live & Send to Students' }).click()
  await expect(one.page.getByText('SANDBOX', { exact: true })).toBeVisible()

  await one.reopenLink()
  await expect(one.page.getByText('SANDBOX', { exact: true })).toBeVisible({ timeout: 8_000 })
})

test('the class link closes when the session ends, with two dashboard tabs open', async ({
  classroom,
}) => {
  const { tutor } = await classroom.start()
  const second = await tutor.page.context().newPage()
  await second.goto(`#/lesson/${classroom.lesson.id}?teacher=true`)
  await expect(second.getByRole('button', { name: 'End Session' })).toBeVisible()

  await tutor.endSession()
  await expect(second.getByRole('button', { name: 'Restart Session' })).toBeVisible()
  await expect.poll(() => readDatabase(classroom.roomPath)).toBeNull()
})
