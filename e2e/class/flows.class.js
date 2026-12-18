import { test, expect } from './classTest.js'
import { readDatabase } from './emulators.js'
import { HELLO_HINT, STARTER_CODE } from './lesson.js'

// A whole class, both sides: what the students do and what the tutor sees of it.

test('both students join by the class link, and the tutor sees them', async ({ classroom }) => {
  const tutor = await classroom.tutor()

  // One is early and waits; Two arrives once the lesson is running.
  const one = await classroom.student('Student One')
  await expect(one.page.getByText('Your tutor is getting ready')).toBeVisible()
  await expect(tutor.studentRow('Student One')).toBeVisible()

  await tutor.startSession()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText(STARTER_CODE)

  const two = await classroom.student('Student Two')
  await two.expectTask('Say hello')

  await expect(tutor.page.getByTestId('student-row')).toHaveCount(2)
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'online')
  await expect(tutor.studentRow('Student Two')).toHaveAttribute('data-status', 'online')
})

test('the tutor sees code as it is typed, with nothing run or submitted', async ({ classroom }) => {
  const { tutor, one, two } = await classroom.start()
  await one.typeCode('name = "Ada"')
  await two.typeCode('secret = 1')

  // Opening a student fetches what they have so far, then follows every key.
  await tutor.openStudent('Student One')
  await expect(tutor.studentCode).toContainText('name = "Ada"')
  await one.typeCode(' # still going')
  await expect(tutor.studentCode).toContainText('name = "Ada" # still going')

  // The activeStudentView write rule: only the student being watched streams their typing.
  const students = Object.values(await readDatabase(`${classroom.sessionPath}/students`))
  const stored = (name) => students.find((s) => s.displayName === name).currentCode ?? ''
  expect(stored('Student One')).toContain('still going')
  expect(stored('Student Two')).not.toContain('secret')

  // Next student: the stream moves across.
  await tutor.closeStudent()
  await tutor.openStudent('Student Two')
  await expect(tutor.studentCode).toContainText('secret = 1')
})

test("a pass changes that student's status and nobody else's", async ({ classroom }) => {
  const { tutor, one, two } = await classroom.start()

  await one.typeCode('print("Bye")')
  await one.run()
  await expect(one.hint).toContainText(HELLO_HINT)
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'failed')

  await one.typeCode('\nprint("Hello")')
  await one.run()
  await expect(one.output).toContainText('Hello')
  await expect(one.hint).toContainText('Correct!')
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'finished')

  await expect(tutor.studentRow('Student Two')).toHaveAttribute('data-status', 'online')
  await expect(tutor.task('Say hello')).toContainText('1/2 run · 1 ✅')
  await expect(two.hint).not.toContainText('Correct!')
})

test('the class moves on together, and the first task keeps its code', async ({ classroom }) => {
  const { tutor, one, two } = await classroom.start()
  await one.typeCode('print("from One")')
  await two.typeCode('print("from Two")')

  await tutor.moveClassTo('Say goodbye')
  for (const student of [one, two]) {
    await student.expectTask('Say goodbye')
    await expect(student.code).toContainText('# Print Goodbye below')
    await expect(student.code).not.toContainText('from')
  }

  // Nobody has typed on the second task. Had they, going back would open that newer code instead,
  // on purpose ("Newest code follows the child", docs/agents/classroom-behaviours.md).
  // One looks back by themselves, then the tutor takes everyone back.
  await one.lookBackAt('Say hello')
  await expect(one.code).toContainText('print("from One")')
  await tutor.moveClassTo('Say hello')
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('print("from One")')
  await two.expectTask('Say hello')
  await expect(two.code).toContainText('print("from Two")')
})

// A known product bug (found 18 Dec 2026, reported, not fixed here). In a live lesson a reload opens
// the task's starter (src/app/pythonReload.js says so; solo gives the work back), and the starter is
// then saved over the student's own code on that device, so it is gone for good. `test.fail` sits
// right before the line that shows it, so anything else going wrong still fails. Once the bug is
// fixed this test reports "expected to fail, but passed": delete the `test.fail` line.
test('a reload in the middle of a task gives the student their own code back', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('print("my own work")')

  await one.page.reload()
  await one.expectTask('Say hello')
  // Still the same Student One (no name asked, no third student).
  await expect(one.code).toContainText(STARTER_CODE)
  await expect(tutor.page.getByTestId('student-row')).toHaveCount(2)
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'online')

  test.fail(true, 'A live reload opens the starter and the own code is lost')
  await expect(one.code).toContainText('print("my own work")', { timeout: 5_000 })
})
