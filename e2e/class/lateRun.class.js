import { test, expect } from './classTest.js'

// A Run that ends around the moment the class moves on. Both tasks want the same output, so a
// result landing on the wrong task would pass it.

const task = (id, title) => ({
  id,
  moduleType: 'python',
  title,
  explainer: 'Print `Hello`.',
  codeStages: [{ label: 'Starter', role: 'starter', code: `# ${title}\n` }],
  check: { type: 'output', operator: 'contains', value: 'Hello', hint: 'Print Hello.' },
})
const LESSON = {
  id: 'late-run',
  type: 'composed',
  title: 'Late run',
  description: 'Two tasks that the same output passes.',
  tasks: [task(1, 'First go'), task(2, 'Second go')],
}

test('a slow run is stopped by the class moving on and never counts for the next task', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start(LESSON)
  await one.typeCode('import time\ntime.sleep(6)\nprint("Hello")')
  await one.run()
  await expect(one.page.getByRole('button', { name: 'Stop' }).first()).toBeVisible()
  await tutor.moveClassTo('Second go')
  await one.expectTask('Second go')

  // Past the moment the program would have ended; nothing is ever due to show.
  await one.page.waitForTimeout(7_000)
  await expect(one.code).not.toContainText('time.sleep')
  await expect(one.hint).not.toContainText('Correct!')
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'online')
  await expect(tutor.task('Second go')).toContainText('0/2 run · 0 ✅')
})

test('a run whose result reaches the class late counts for its own task only', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start(LESSON)
  await one.typeCode('print("Hello")')
  await one.page.context().setOffline(true)
  await expect(one.page.getByTestId('offline-banner')).toContainText("You're offline")
  await one.run()
  await expect(one.hint).toContainText('Correct!')
  await tutor.moveClassTo('Second go')
  await one.page.context().setOffline(false)
  await one.expectTask('Second go')
  await expect(tutor.studentRow('Student One')).not.toHaveAttribute('data-status', 'offline')
  // The student's own screen is right: a new task, not done yet.
  await expect(one.hint).not.toContainText('Correct!')
  // The late result has arrived once the first task has its run.
  await expect(one.code).not.toContainText('Hello')

  test.fail(true, 'A run result carries no task, so the tutor sees the next task passed')
  await expect(async () => {
    await one.page.waitForTimeout(2_000)
    await expect(tutor.task('Second go')).toContainText('0/2 run · 0 ✅', { timeout: 100 })
  }).toPass({ timeout: 5_000 })
  await expect(tutor.studentRow('Student One')).toHaveAttribute('data-status', 'online')
})
