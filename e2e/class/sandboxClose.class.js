import { test, expect } from './classTest.js'

// Closing the tutor's sandbox leaves nothing of it on the task: no program still running, and no
// "ran" mark on the tutor's screen for a task the child has not run.

async function openSandbox(tutor, student) {
  await tutor.page.getByRole('button', { name: 'Sandbox', exact: true }).click()
  await tutor.page.getByRole('button', { name: 'Go Live & Send to Students' }).click()
  await expect(student.page.getByText('SANDBOX', { exact: true })).toBeVisible()
  // The lesson's workspace has slid out.
  await expect(student.code).toHaveCount(1)
}

async function closeSandbox(tutor, student) {
  await tutor.page.getByRole('button', { name: /Deactivate|End Sandbox|Close Sandbox/i }).click()
  await expect(student.page.getByText('SANDBOX', { exact: true })).toHaveCount(0)
  await expect(student.code).toHaveCount(1)
}

const stop = (student) => student.page.getByRole('button', { name: 'Stop', exact: true })

test('a sandbox program waiting at input() is stopped when the sandbox closes', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('print("mine")')
  await openSandbox(tutor, one)
  await one.typeCode('\nname = input("Name?")')
  await one.run()
  await expect(stop(one)).toBeVisible({ timeout: 60_000 })
  await closeSandbox(tutor, one)

  await expect(one.code).toContainText('print("mine")')
  await expect(stop(one)).toHaveCount(0)
  await expect(one.page.getByText('Name?')).toHaveCount(0)
  await one.run()
  await expect(one.output).toContainText('mine')
})

test('a sandbox Run leaves no run on the task in the tutor’s view', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await openSandbox(tutor, one)
  await one.typeCode('\nprint("play")')
  await one.run()
  await expect(one.output).toContainText('play')
  await closeSandbox(tutor, one)

  await tutor.openStudent(one.name)
  await expect(tutor.studentModal).not.toContainText('Ran OK')
  await expect(tutor.studentModal).not.toContainText('Last run')
})

test('a Run from before the sandbox still shows after a sandbox Run', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('\nprint("Hello")')
  await one.run()
  await expect(one.hint).toContainText('Correct!')
  await openSandbox(tutor, one)
  await one.typeCode('\nraise ValueError("play")')
  await one.run()
  await expect(one.output).toContainText('ValueError')
  await closeSandbox(tutor, one)

  await tutor.openStudent(one.name)
  await expect(tutor.studentModal).toContainText('Ran OK')
})
