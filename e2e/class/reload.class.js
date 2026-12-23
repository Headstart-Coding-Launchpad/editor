import { test, expect } from './classTest.js'
import { publishLesson, readDatabase } from './emulators.js'

// What a reload gives back, by kind of task. Python is in flows.class.js. Python, Turtle, Arcade and
// web pages give back a task the student typed on in this class (src/app/ownTyping.js); Scratch, quizzes and
// activities read their own save first.

const lessonOf = (id, ...tasks) => ({
  id,
  type: 'composed',
  title: 'Reload lesson',
  description: 'Made-up lesson for the reload flows.',
  tasks: tasks.map((task, index) => ({ id: index + 1, explainer: 'Have a go.', ...task })),
})
const starter = (code) => [{ label: 'Starter', role: 'starter', code: `${code}\n` }]

/** The student's own work for a task is on their screen, and still stored in their browser. */
async function expectOwnWork(student, lesson, taskId, text) {
  expect.soft(await student.savedWork(lesson.id, taskId), 'stored copy').toContain(text)
  await expect(student.code).toContainText(text, { timeout: 5_000 })
}

for (const moduleType of ['turtle', 'arcade']) {
  test(`a reload gives back the student's own ${moduleType} code`, async ({ classroom }) => {
    const lesson = lessonOf(`reload-${moduleType}`, {
      moduleType,
      title: 'Make it yours',
      codeStages: starter('# Start here'),
    })
    const { one } = await classroom.start(lesson)
    await one.typeCode('mine = 1')

    await one.reload()
    await one.expectTask('Make it yours')
    await expect(one.code).toContainText('# Start here')

    await expectOwnWork(one, lesson, 1, 'mine = 1')
  })
}

test('a reload gives back work done on top of code carried from an earlier task', async ({
  classroom,
}) => {
  const lesson = lessonOf(
    'reload-carry',
    { moduleType: 'python', title: 'Begin it', codeStages: starter('# Start here') },
    {
      moduleType: 'python',
      title: 'Carry it on',
      codeStages: starter('# Not used'),
      carryCodeFrom: 1,
    }
  )
  const { tutor, one } = await classroom.start(lesson)
  await one.typeCode('begun = 1')
  await tutor.moveClassTo('Carry it on')
  await one.expectTask('Carry it on')
  await expect(one.code).toContainText('begun = 1')
  await one.typeCode('\nbuilt_on = 2')

  await one.reload()
  await one.expectTask('Carry it on')
  await expect(one.code).toContainText('begun = 1')

  await expectOwnWork(one, lesson, 2, 'built_on = 2')
})

const webPage = lessonOf('reload-html', {
  moduleType: 'html',
  title: 'Make a page',
  starterFiles: [{ name: 'index.html', type: 'html', content: '<p>start</p>\n' }],
})

test('a reload gives back the student’s own web page', async ({ classroom }) => {
  const { one } = await classroom.start(webPage)
  await one.typeCode('<p>mine</p>')

  await one.reload()
  await one.expectTask('Make a page')
  await expect(one.code).toContainText('<p>start</p>')

  await expectOwnWork(one, webPage, 1, '<p>mine</p>')
})

test('after Reset, a reload keeps the reset files that were not edited', async ({ classroom }) => {
  const lesson = lessonOf('reload-html-reset', {
    moduleType: 'html',
    title: 'Make a page',
    starterFiles: [
      { name: 'index.html', type: 'html', content: '<p>start</p>\n' },
      { name: 'style.css', type: 'css', content: 'p { color: red }\n' },
    ],
  })
  const { one } = await classroom.start(lesson)
  const tab = (name) => one.page.getByRole('button', { name, exact: true })
  await tab('style.css').click()
  await one.typeCode('h1 { color: blue }')
  one.page.once('dialog', (dialog) => dialog.accept())
  await one.page.getByRole('button', { name: 'Reset Code' }).click()
  await expect(one.code).not.toContainText('blue')
  await tab('index.html').click()
  await one.typeCode('<p>mine</p>')

  await one.reload()
  await one.expectTask('Make a page')

  await expect(one.code).toContainText('<p>mine</p>')
  await tab('style.css').click()
  await expect(one.code).toContainText('color: red')
  await expect(one.code).not.toContainText('blue')
})

test('a reload in solo gives back the student’s own web page', async ({ classroom }) => {
  await publishLesson(webPage)
  classroom.lesson = webPage
  const one = await classroom.visitor('Solo Child')
  await one.page.goto(`#/lesson/${webPage.id}?solo=true`)
  await one.expectTask('Make a page')
  await one.typeCode('<p>mine</p>')

  await one.reload()
  await one.expectTask('Make a page')

  await expectOwnWork(one, webPage, 1, '<p>mine</p>')
})

test('a reload keeps a quiz answer and Scratch blocks', async ({ classroom }) => {
  const lesson = {
    ...lessonOf(
      'reload-safe',
      {
        taskType: 'quiz',
        title: 'Pick one',
        explainer: 'Which word starts a counted loop?',
        options: [
          { id: 'a', text: 'while' },
          { id: 'b', text: 'for' },
        ],
        check: { type: 'answer_equals', value: 'b' },
      },
      {
        moduleType: 'scratch',
        title: 'Add a block',
        sprites: [
          { id: 'sprite1', name: 'Cat', type: 'cat', x: 0, y: 0, size: 100, direction: 90 },
        ],
        starterBlocks: {
          sprite1: {
            blocks: {
              languageVersion: 0,
              blocks: [{ type: 'event_whenflagclicked', x: 220, y: 60 }],
            },
          },
        },
      }
    ),
    scratchPaletteClosed: true,
  }
  const tutor = await classroom.tutor(lesson)
  await tutor.startSession()
  const one = await classroom.student('Student One')

  const question = one.page.getByText('Which word starts a counted loop?')
  await expect(question).toBeVisible()
  const answer = one.page.getByRole('radio', { name: 'for' })
  await answer.click()
  await expect(answer).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => one.savedWork(lesson.id, 1)).toBe('{"content":"b"}')
  await one.reload()
  await expect(question).toBeVisible()
  await expect(answer).toHaveAttribute('aria-checked', 'true')

  await tutor.moveClassTo('Add a block')
  await one.expectTask('Add a block')
  const blocks = one.page.getByTestId('scratch-blocks')
  const hat = blocks.locator('svg.blocklySvg g.event_whenflagclicked').first()
  const moves = blocks.locator('svg.blocklySvg g.motion_movesteps')
  await expect(hat).toBeVisible()
  await one.page.getByTestId('scratch-palette-toggle').click()
  const inPalette = blocks.locator('svg.blocklyFlyout g.motion_movesteps').first()
  // The palette slides in: pick the block up once it has stopped, and let go over the scripts.
  await expect(async () => {
    const before = await inPalette.boundingBox()
    await one.page.waitForTimeout(200)
    expect(await inPalette.boundingBox()).toEqual(before)
  }).toPass()
  const from = await inPalette.boundingBox()
  await one.page.mouse.move(from.x + 12, from.y + 15)
  await one.page.mouse.down()
  await one.page.mouse.move(from.x + 42, from.y + 45, { steps: 5 })
  await one.page.mouse.move(800, 500, { steps: 15 })
  await one.page.mouse.up()
  await expect(moves).toHaveCount(1)
  await expect.poll(() => one.savedWork(lesson.id, 2)).toContain('motion_movesteps')

  await one.reload()
  await expect(moves).toHaveCount(1)
})

test('a reload keeps an answer typed but not yet sent', async ({ classroom }) => {
  const lesson = lessonOf('reload-draft', {
    taskType: 'quiz',
    quizType: 'short_answer',
    title: 'Say why',
    explainer: 'Why do we use a loop?',
    check: null,
  })
  const tutor = await classroom.tutor(lesson)
  await tutor.startSession()
  const one = await classroom.student('Student One')
  const box = one.page.getByRole('textbox')
  await box.click()
  await one.page.keyboard.type('because it repeats things')
  // The tutor has it (an unsent draft is mirrored to them), so it was really typed and kept.
  await expect
    .poll(async () => JSON.stringify(await readDatabase(`${classroom.sessionPath}/students`)))
    .toContain('because it repeats things')

  await one.reload()
  await expect(one.page.getByText('Why do we use a loop?')).toBeVisible()
  await expect(box).toBeVisible()

  test.fail(true, 'An unsent short answer is never saved in the browser, so the box opens empty')
  await expect(box).toHaveValue('because it repeats things', { timeout: 5_000 })
})
