import { test, expect } from './classTest.js'
import { STARTER_CODE } from './lesson.js'

// Leaving the Python task other than by F5, and what is there on the way back.
// Same cause as the reload in flows.class.js.

const WHY = 'A fresh page opens the starter in a live lesson and saves it over the own code'

async function expectOwnWork(student, text) {
  expect.soft(await student.savedWork('pretend-class', 1), 'stored copy').toContain(text)
  await expect(student.code).toContainText(text, { timeout: 5_000 })
}

test('closing the tab and opening the class link again gives the work back', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')

  await one.reopenLink()
  // Straight back in as the same Student One, with no name asked.
  await one.expectTask('Say hello')
  await expect(one.code).toContainText(STARTER_CODE)
  await expect(tutor.page.getByTestId('student-row')).toHaveCount(2)
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'online')

  test.fail(true, WHY)
  await expectOwnWork(one, 'mine = 1')
})

test('the browser Back and then Forward buttons give the work back', async ({ classroom }) => {
  const { one } = await classroom.start()
  await one.typeCode('mine = 1')

  await one.page.goBack()
  await expect(one.code).toHaveCount(0)
  await one.page.goForward()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText(STARTER_CODE)

  test.fail(true, WHY)
  await expectOwnWork(one, 'mine = 1')
})

test('work on an earlier task survives a reload on a later one, then the class going back', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await tutor.moveClassTo('Say goodbye')
  await one.expectTask('Say goodbye')

  await one.reload()
  await one.expectTask('Say goodbye')
  // Still there, so far: the reload only opened the second task.
  expect(await one.savedWork('pretend-class', 1)).toContain('mine = 1')

  await tutor.moveClassTo('Say hello')
  await one.expectTask('Say hello')
  await expect(one.code).toContainText(STARTER_CODE)

  test.fail(true, 'After a reload an earlier task counts as new, so its starter replaces the work')
  await expectOwnWork(one, 'mine = 1')
})
