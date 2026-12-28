import { test, expect } from './classTest.js'

// A tutor's "Send to all" made while a student is away takes effect when they come back, and it
// does not come back over what they type afterwards.

test('a stage sent while the student was away replaces their old code, once', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  const lessonUrl = one.page.url()

  await one.page.goto('about:blank')
  tutor.page.once('dialog', (dialog) => dialog.accept())
  await tutor.page.getByTitle("Send this stage's code to all students").click()

  await one.page.goto(lessonUrl)
  await one.expectTask('Say hello')
  await expect(one.code).toBeVisible()
  await expect(one.code).not.toContainText('mine = 1')

  await one.typeCode('\nnewer = 2')
  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('newer = 2', { timeout: 5_000 })
})
