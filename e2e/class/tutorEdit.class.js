import { test, expect } from './classTest.js'

// A tutor's finished "Edit their code" stays on the student's class record until the class moves
// on (teacherEditApplyCode, teacherEditAppliedAt). A device applies it once: a reload keeps it from
// the student's own save (src/app/ownTyping.js), and never puts it back over newer work.

test("a reload after a tutor's edit leaves the student's other tasks alone", async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('my_first_task = 1')
  await tutor.moveClassTo('Say goodbye')
  await one.expectTask('Say goodbye')
  await one.typeCode('second = 2')
  await tutor.editCodeOf(one, ' # tutor helped')
  expect(await one.savedWork(classroom.lesson.id, 1)).toContain('my_first_task = 1')

  await one.reload()
  await one.expectTask('Say goodbye')
  await one.lookBackAt('Say hello')

  await expect(one.code).toContainText('my_first_task = 1', { timeout: 5_000 })
})

test("a tutor's old edit does not replace what the student typed after it", async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await tutor.editCodeOf(one, ' # tutor helped')
  await one.typeCode('\nnewer = 2')

  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('mine = 1 # tutor helped')

  await expect(one.code).toContainText('newer = 2', { timeout: 5_000 })
})
