import { test, expect } from './classTest.js'

// A tutor's finished "Edit their code" stays on the student's class record until the class moves
// on (teacherEditApplyCode, teacherEditAppliedAt), and a fresh page applies it again.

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

  test.fail(true, "The old edit is saved as the lesson's first task, before the class's task opens")
  await expect(one.code).toContainText('my_first_task = 1', { timeout: 5_000 })
})

test("a tutor's old edit does not replace what the student typed after it", async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await tutor.editCodeOf(one, ' # tutor helped')
  await one.typeCode('\nnewer = 2')

  // The one live reload that gives the own work back today: the "Python fell asleep" button, which
  // leaves this note (src/app/pythonReload.js). Without the note the starter would hide the fault.
  await one.page.evaluate(
    (lessonId) =>
      localStorage.setItem(
        'headstart_reload_resume',
        JSON.stringify({ lessonId, taskId: '1', at: Date.now() })
      ),
    classroom.lesson.id
  )
  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('mine = 1 # tutor helped')

  test.fail(true, 'The old edit is applied and saved again before the own work is read back')
  await expect(one.code).toContainText('newer = 2', { timeout: 5_000 })
})
