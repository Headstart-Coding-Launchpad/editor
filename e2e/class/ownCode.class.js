import { test, expect } from './classTest.js'
import { readDatabase, writeDatabase } from './emulators.js'
import { STARTER_CODE } from './lesson.js'

// Whose code is on the screen, and whose is kept (src/app/liveCodeTrail.js): in one class a child
// always gets their own code back; a new class opens the starter; opening a task saves nothing.

const LESSON = 'pretend-class'
const saved = async (student, taskId) =>
  JSON.parse((await student.savedWork(LESSON, taskId)) ?? 'null')?.code ?? null

/** The editor holds this and nothing else (its lines, without the line breaks). */
const expectCode = (student, text) => expect(student.code).toHaveText(text)

/** Sends the class to a sandbox that starts with some code. */
async function openSandbox(tutor) {
  await tutor.page.getByRole('button', { name: 'Sandbox', exact: true }).click()
  await tutor.page.locator('.cm-content[contenteditable="true"]').last().click()
  await tutor.page.keyboard.type('ours = 0')
  await tutor.page.getByRole('button', { name: 'Go Live & Send to Students' }).click()
  await expect(tutor.page.getByRole('button', { name: 'Deactivate Sandbox' })).toBeVisible()
}

test('a new class opens the starter, and the code of the last class is still stored', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('last_week = 1')
  await tutor.moveClassTo('Say goodbye')
  await one.expectTask('Say goodbye')
  await tutor.endSession()
  await expect(one.page.getByText('Session ended')).toBeVisible()
  await tutor.restartSession()
  await one.reload()
  await one.enterName()

  await one.expectTask('Say hello')
  await expectCode(one, STARTER_CODE)
  // Opened, left and looked back at, with nothing typed: the starter each time.
  await tutor.moveClassTo('Say goodbye')
  await one.expectTask('Say goodbye')
  await one.lookBackAt('Say hello')
  await expectCode(one, STARTER_CODE)
  await one.reload()
  await one.expectTask('Say goodbye')
  await tutor.moveClassTo('Say hello')
  await one.expectTask('Say hello')
  await expectCode(one, STARTER_CODE)
  expect(await saved(one, 1)).toContain('last_week = 1')

  // Their first change in this class is what a reload brings back from now on.
  await one.typeCode('this_week = 2')
  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('this_week = 2')
  await expect(one.code).not.toContainText('last_week')
})

test('the newest code still follows the child after a reload', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('first = 1')
  await tutor.moveClassTo('Say goodbye')
  await one.expectTask('Say goodbye')
  await one.typeCode('newest = 2')

  await one.reload()
  await one.expectTask('Say goodbye')
  await expect(one.code).toContainText('newest = 2')
  await tutor.moveClassTo('Say hello')
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('newest = 2')
  // Only looked at, so the first task keeps its own code, and a reload shows the same again.
  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('newest = 2')
  expect(await saved(one, 1)).toContain('first = 1')
  expect(await saved(one, 1)).not.toContain('newest')
})

test('a tutor edit made while the student is away arrives once', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await tutor.openStudent(one.name)
  await tutor.studentModal.getByRole('button', { name: 'Tools' }).click()
  await tutor.page.getByRole('button', { name: 'Edit their code' }).click()
  await one.page.getByRole('button', { name: 'Allow' }).click()
  await expect(tutor.studentModal.getByText('You are editing')).toBeVisible()
  const context = one.page.context()
  await one.page.close()

  await tutor.studentModal.locator('.cm-content[contenteditable="true"]').click()
  await tutor.page.keyboard.press('Control+End')
  await tutor.page.keyboard.type(' # while away')
  await tutor.studentModal.getByRole('button', { name: 'Done Editing' }).click()
  await tutor.closeStudent()
  // A whole sandbox visit, also while away, changes nothing: it is the same task afterwards.
  await openSandbox(tutor)
  await tutor.page.getByRole('button', { name: 'Deactivate Sandbox' }).click()
  await expect(tutor.page.getByRole('button', { name: 'Deactivate Sandbox' })).toHaveCount(0)

  one.page = await context.newPage()
  await one.page.goto('#/room/pretend')
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('mine = 1 # while away')
  await one.typeCode('\nnewer = 2')
  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('# while away')
  await expect(one.code).toContainText('newer = 2')
})

test('the tutor reloading or losing the connection is still the same class', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await tutor.page.reload()
  await expect(tutor.page.getByRole('button', { name: 'End Session' })).toBeVisible()
  const tutorsHere = async () =>
    Object.keys((await readDatabase(`${classroom.sessionPath}/teacherPresence`)) ?? {}).length
  await expect.poll(tutorsHere).toBe(1)
  await tutor.page.context().setOffline(true)
  await expect.poll(tutorsHere, { timeout: 60_000 }).toBe(0)
  await tutor.page.context().setOffline(false)
  await expect.poll(tutorsHere, { timeout: 60_000 }).toBe(1)

  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('mine = 1')
})

test('Reset code and Send to all are kept by a reload', async ({ classroom }) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  one.page.once('dialog', (dialog) => dialog.accept())
  await one.page.getByRole('button', { name: /reset/i }).first().click()
  await expectCode(one, STARTER_CODE)
  await one.reload()
  await one.expectTask('Say hello')
  await expectCode(one, STARTER_CODE)

  await one.typeCode('mine = 2')
  tutor.page.once('dialog', (dialog) => dialog.accept())
  await tutor.page.getByRole('button', { name: 'Send to all' }).click()
  await expectCode(one, STARTER_CODE)
  await one.reload()
  await one.expectTask('Say hello')
  await expectCode(one, STARTER_CODE)
  expect(await saved(one, 1)).not.toContain('mine')
})

test('Reset code and Send to all are kept on an older task that shows the newest code', async ({
  classroom,
}) => {
  const { tutor, one, two } = await classroom.start()
  for (const student of [one, two]) await student.typeCode('first = 1')
  await tutor.moveClassTo('Say goodbye')
  for (const student of [one, two]) {
    await student.expectTask('Say goodbye')
    await student.typeCode('newest = 2')
  }
  await tutor.moveClassTo('Say hello')
  for (const student of [one, two]) {
    await student.expectTask('Say hello')
    await expect(student.code).toContainText('newest = 2')
  }
  one.page.once('dialog', (dialog) => dialog.accept())
  await one.page.getByRole('button', { name: /reset/i }).first().click()
  await expectCode(one, STARTER_CODE)
  await one.reload()
  await one.expectTask('Say hello')
  await expectCode(one, STARTER_CODE)

  tutor.page.once('dialog', (dialog) => dialog.accept())
  await tutor.page.getByRole('button', { name: 'Send to all' }).click()
  await expectCode(two, STARTER_CODE)
  await two.reload()
  await two.expectTask('Say hello')
  await expectCode(two, STARTER_CODE)
})

test("the tutor's sandbox leaves the student's own code alone", async ({ classroom }) => {
  const { tutor, one, two } = await classroom.start()
  await one.typeCode('mine = 1')
  await two.typeCode('mine = 2')
  await openSandbox(tutor)
  for (const student of [one, two]) {
    await expect(student.page.getByText('SANDBOX', { exact: true })).toBeVisible()
    await expect(student.code).toHaveCount(1)
    await expect(student.code).toContainText('ours = 0')
    await student.typeCode('\nplay = 1')
  }
  // The tutor edits what is on the student's screen: the sandbox, not their task.
  await tutor.editCodeOf(one, ' # tutor helped')
  await two.reload()
  await expect(two.page.getByText('SANDBOX', { exact: true })).toBeVisible()
  await two.typeCode('\nplay = 2')

  await tutor.page.getByRole('button', { name: 'Deactivate Sandbox' }).click()
  for (const [student, code] of [
    [one, 'mine = 1'],
    [two, 'mine = 2'],
  ]) {
    await student.expectTask('Say hello')
    await expect(student.code).toHaveCount(1) // the sandbox has slid out
    await expect(student.code).toContainText(code)
    await expect(student.code).not.toContainText('play')
    await student.reload()
    await student.expectTask('Say hello')
    await expect(student.code).toContainText(code)
    await expect(student.code).not.toContainText('tutor helped')
  }
})

test('a run that ends after the sandbox has closed is not the code of the task', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await openSandbox(tutor)
  await expect(one.page.getByText('SANDBOX', { exact: true })).toBeVisible()
  await expect(one.code).toHaveCount(1)
  await one.typeCode('\nname = input("Who? ")')
  await one.run()
  await expect(one.output).toContainText('Who?')
  await tutor.page.getByRole('button', { name: 'Deactivate Sandbox' }).click()
  await one.expectTask('Say hello')
  await expect(one.code).toHaveCount(1)
  await expect(one.code).toContainText('mine = 1')

  // The question is still there to answer, and the run ends on the task.
  await one.page.getByRole('button', { name: 'Show Output' }).click()
  await one.output.getByRole('textbox').fill('Sam')
  await one.page.keyboard.press('Enter')
  await expect(one.page.locator('[data-highlight-target~="run"]').first()).toHaveText(/^Run$/)
  expect(await saved(one, 1)).toContain('mine = 1')
  await one.reload()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('mine = 1')
  await expect(one.code).not.toContainText('input')
})

test('the class ending in the sandbox, then Download, leaves the code of the task alone', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start()
  await one.typeCode('mine = 1')
  await openSandbox(tutor)
  await expect(one.page.getByText('SANDBOX', { exact: true })).toBeVisible()
  await expect(one.code).toHaveCount(1) // the task has slid out
  await expect(one.code).toContainText('ours = 0')
  await tutor.endSession()
  const download = one.page.waitForEvent('download')
  await one.page.getByRole('button', { name: 'Download all my code' }).click()
  await download
  expect(await saved(one, 1)).toContain('mine = 1')
  await one.page.getByRole('button', { name: 'Go Through the Lesson Again' }).click()
  await one.expectTask('Say hello')
  await expect(one.code).toContainText('mine = 1')
  await expect(one.code).not.toContainText('ours')
})

const oneTask = (id, task) => ({
  id,
  type: 'composed',
  title: 'One task',
  description: 'Made-up lesson for whose code is kept.',
  tasks: [{ id: 1, title: 'Make it yours', explainer: 'Have a go.', ...task }],
})

test('work from an earlier lesson arrives after Send to all, and stays when it cannot be read again', async ({
  classroom,
}) => {
  const lesson = oneTask('carry-in', {
    moduleType: 'python',
    codeStages: [{ label: 'Starter', role: 'starter', code: '# Start here\n' }],
    carryCodeFromLesson: { lesson: 'lesson-before', task: 1 },
  })
  const { tutor, one } = await classroom.start(lesson)
  const waiting = one.page.getByText(/Waiting for your tutor/)
  await expect(waiting).toBeVisible()
  tutor.page.once('dialog', (dialog) => dialog.accept())
  await tutor.page.getByRole('button', { name: 'Send to all' }).click()
  const students = () => readDatabase(`${classroom.sessionPath}/students`)
  const [id] = Object.entries(await students()).find(([, s]) => s.displayName === one.name)
  await expect.poll(async () => (await students())[id].remoteResetPushedAt ?? 0).toBeGreaterThan(0)
  await expect(waiting).toBeVisible()

  // The tutor's page finds their work and sends it (crossLessonCarryService.js).
  const inbox = `${classroom.sessionPath.replace('sessions/', 'carryInbox/')}/${id}/1`
  await writeDatabase(inbox, { kind: 'code', payload: JSON.stringify({ code: 'carried = 1' }) })
  await writeDatabase(`${classroom.sessionPath}/carryStatus/${id}/1`, { status: 'found', at: 1 })
  await expectCode(one, 'carried = 1')
  await one.reload()
  await one.expectTask('Make it yours')
  await expectCode(one, 'carried = 1')

  await writeDatabase(inbox, null)
  await one.reload()
  await one.expectTask('Make it yours')
  await expectCode(one, 'carried = 1')
  await one.typeCode(' # mine')
  await one.reload()
  await one.expectTask('Make it yours')
  await expectCode(one, 'carried = 1 # mine')
})

test('Reset in a sandbox the tutor opened with nothing in it leaves the Arcade task alone', async ({
  classroom,
}) => {
  const lesson = oneTask('empty-sandbox', {
    moduleType: 'arcade',
    codeStages: [{ label: 'Starter', role: 'starter', code: '# Start here\n' }],
  })
  const { tutor, one } = await classroom.start(lesson)
  await one.typeCode('mine = 1')
  await tutor.page.getByRole('button', { name: 'Sandbox', exact: true }).click()
  await tutor.page.getByRole('button', { name: 'Go Live & Send to Students' }).click()
  await expect(one.page.getByText('SANDBOX', { exact: true })).toBeVisible()
  await expect(one.code).toHaveCount(1)
  await expect(one.code).toContainText('mine = 1')
  one.page.once('dialog', (dialog) => dialog.accept())
  await one.page.getByRole('button', { name: 'More' }).click()
  await one.page.getByRole('menuitem', { name: 'Reset code' }).click()
  await expectCode(one, '# Start here')
  await one.typeCode('play = 1')

  await tutor.page.getByRole('button', { name: 'Deactivate Sandbox' }).click()
  await expect(one.page.getByText('SANDBOX', { exact: true })).toHaveCount(0)
  for (const reload of [false, true]) {
    if (reload) await one.reload()
    await one.expectTask('Make it yours')
    await expect(one.code).toHaveCount(1)
    await expect(one.code).toContainText('mine = 1')
    await expect(one.code).not.toContainText('play')
  }
})

test('a reset finishes, and reaches the tutor, when the browser storage is blocked', async ({
  classroom,
}) => {
  const { tutor, one, two } = await classroom.start()
  for (const student of [one, two]) {
    await student.typeCode('mine = 1')
    await student.page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('blocked', 'QuotaExceededError')
      }
    })
  }
  await tutor.openStudent(one.name)
  await expect(tutor.studentCode).toContainText('mine = 1')
  one.page.once('dialog', (dialog) => dialog.accept())
  await one.page.getByRole('button', { name: /reset/i }).first().click()
  await expectCode(one, STARTER_CODE)
  await expect(tutor.studentCode).toHaveText(STARTER_CODE)
  await tutor.closeStudent()

  tutor.page.once('dialog', (dialog) => dialog.accept())
  await tutor.page.getByRole('button', { name: 'Send to all' }).click()
  await expectCode(two, STARTER_CODE)
  // Nothing was lost either: the code they had is still stored.
  await two.reload()
  await two.expectTask('Say hello')
  await expect(two.code).toContainText('mine = 1')
})
