import { test, expect } from './classTest.js'
import { ROOM_LESSON } from '../fixtures/lessons.js'

// The roomier Scratch screen with a tutor watching: the student's block list tucking away and their
// task card folding are theirs alone. The tutor's Student View and a student's screen in Go Live have
// no Blocks button, and their copy of the script must not shift.

// A session starts on task 1.
const task = { ...ROOM_LESSON.tasks[1], id: 1 }
const lesson = { ...ROOM_LESSON, id: 'scratch-room', tasks: [task] }

const script = (root) => root.locator('svg.blocklySvg g.event_whenflagclicked').first()
const where = async (locator) => {
  const { x, y } = await locator.boundingBox()
  return { x: Math.round(x), y: Math.round(y) }
}

// Takes a Looks block out of the student's list and drops it well clear of the script.
async function dropSayBlock(page, dy, dx = 260) {
  await page.getByRole('button', { name: 'Looks', exact: true }).click()
  await page.waitForTimeout(900)
  const blocks = page.getByTestId('scratch-blocks')
  const block = blocks.locator('svg.blocklyFlyout g.looks_sayforsecs').filter({ visible: true })
  const from = await block.first().boundingBox()
  const pane = await blocks.boundingBox()
  await page.mouse.move(from.x + 12, from.y + 15)
  await page.mouse.down()
  await page.mouse.move(from.x + 52, from.y + 20, { steps: 5 })
  await page.mouse.move(pane.x + pane.width - dx, pane.y + pane.height - dy, { steps: 15 })
  await page.mouse.up()
  await expect(page.getByTestId('scratch-palette-toggle')).toHaveAttribute('aria-expanded', 'false')
}

// The tutor's Tools menu, with its More items.
async function openTools(tutor) {
  await tutor.studentModal.getByRole('button', { name: 'Tools' }).click()
  await tutor.page.getByRole('button', { name: /^More/ }).last().click()
}

test('the tutor sees the block land and their view stays still; Instructions and highlights still reach a folded, tucked screen', async ({
  classroom,
}) => {
  const tutor = await classroom.tutor(lesson)
  await tutor.startSession()
  const one = await classroom.student('Student One')
  await expect(script(one.page)).toBeVisible()
  await tutor.openStudent('Student One')
  const view = tutor.studentModal
  await expect(script(view)).toBeVisible()
  await tutor.page.waitForTimeout(1500)
  const before = await where(script(view))

  await dropSayBlock(one.page, 200)
  await expect(view.locator('svg.blocklySvg g.looks_sayforsecs')).toHaveCount(1)
  await tutor.page.waitForTimeout(1000)
  expect(await where(script(view))).toEqual(before)
  // The student opens their list again: nothing moves for the tutor.
  await one.page.getByTestId('scratch-palette-toggle').click()
  await tutor.page.waitForTimeout(1000)
  expect(await where(script(view))).toEqual(before)
  await one.page.getByTestId('scratch-palette-toggle').click()

  // The student folds the task; the tutor's Switch to this opens it again.
  await one.page.getByTestId('task-instructions').getByRole('button').first().click()
  await expect(one.page.getByTestId('scratch-goal')).toBeVisible()
  await tutor.page.waitForTimeout(1000)
  expect(await where(script(view))).toEqual(before)
  await openTools(tutor)
  await tutor.page.getByRole('button', { name: /Switch to this/ }).click()
  await expect(one.page.getByTestId('scratch-goal')).toHaveCount(0)
  await expect(one.page.getByText('Give the dog a script too.')).toBeVisible()

  // A highlighted category with the list tucked away: the ring is on Blocks, which brings it back.
  await openTools(tutor)
  await tutor.page.getByTitle('Pulses the Looks heading in the block palette').click()
  const ring = one.page.locator('.control-highlight-ring')
  await expect(ring).toBeVisible()
  const [pulse, button] = await Promise.all([
    ring.first().boundingBox(),
    one.page.getByTestId('scratch-palette-toggle').boundingBox(),
  ])
  expect(Math.abs(pulse.x + pulse.width / 2 - (button.x + button.width / 2))).toBeLessThan(6)
})

test('Go Live from Present: the students’ copy stays still while the tutor’s list tucks, and their own list is back after', async ({
  classroom,
}) => {
  const { tutor, one } = await classroom.start(lesson)
  const list = one.page.getByTestId('scratch-palette-toggle')
  await expect(list).toHaveAttribute('aria-expanded', 'true')
  const opening = tutor.page.waitForEvent('popup')
  await tutor.page.getByRole('button', { name: 'Open the presentation window' }).click()
  const present = await opening
  await present.setViewportSize({ width: 1366, height: 768 })
  await expect(script(present)).toBeVisible()
  await present.getByRole('button', { name: 'Go Live to Students' }).click()
  // Read only: no Blocks button on the student's screen.
  await expect(list).toHaveCount(0)
  await expect(script(one.page)).toBeVisible()
  await one.page.waitForTimeout(1500)
  const before = await where(script(one.page))

  await dropSayBlock(present, 200)
  await expect(one.page.locator('svg.blocklySvg g.looks_sayforsecs')).toHaveCount(1)
  await one.page.waitForTimeout(1000)
  expect(await where(script(one.page))).toEqual(before)

  await present.getByRole('button', { name: 'Stop Live to Students' }).click()
  await expect(list).toHaveAttribute('aria-expanded', 'true')

  // Known, not this screen's: a Present window publishes once before its lesson has loaded, and
  // Firebase refuses that first write. Any other page error still fails the test.
  const early = classroom.errors.findIndex((e) => /teacherLiveReference\.lessonType/.test(e))
  if (early >= 0) classroom.errors.splice(early, 1)
})

const HINT =
  'Look in the purple Looks blocks. Find the one that makes the dog say something, then snap it under the green flag block.'

async function sendHint(tutor, name, text) {
  await tutor.studentRow(name).hover()
  await tutor
    .studentRow(name)
    .getByRole('button', { name: `Actions for ${name}` })
    .first()
    .click()
  await tutor.page.getByText('Send hint', { exact: true }).click()
  await tutor.page.getByPlaceholder(/Look at line 3/).fill(text)
  await tutor.page.getByRole('button', { name: 'Send hint', exact: true }).click()
}

test('Fun moment: a tutor’s new hint opens the folded task card, all of it readable; folded again, that hint leaves it folded', async ({
  classroom,
}) => {
  const tutor = await classroom.tutor(lesson)
  await tutor.startSession()
  const one = await classroom.student('Student One')
  await one.page.setViewportSize({ width: 1024, height: 768 })
  await expect(script(one.page)).toBeVisible()
  const fold = () => one.page.getByTestId('task-instructions').getByRole('button').first().click()
  const folded = one.page.getByTestId('scratch-goal')

  await fold()
  await expect(folded).toBeVisible()
  await sendHint(tutor, 'Student One', HINT)
  await expect(folded).toHaveCount(0)
  await expect(one.hint).toContainText('snap it under the green flag block.')
  const card = one.page.locator('[data-explainer-footer]')
  await expect(card.getByRole('button', { name: 'Got it' })).toBeInViewport({ ratio: 1 })
  expect(await card.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)

  // Folded again, the same hint never opens it: not on a Run, a new block, or a reconnect.
  await fold()
  const strip = one.page.getByRole('button', { name: 'Show the task: a hint from your tutor' })
  await expect(strip).toBeVisible()
  await dropSayBlock(one.page, 200, 150)
  await one.page.context().setOffline(true)
  await one.page.waitForTimeout(1500)
  await one.page.context().setOffline(false)
  await one.page.waitForTimeout(3000)
  await expect(strip).toBeVisible()

  // The next hint is news, so it opens the card, even with the same words.
  await sendHint(tutor, 'Student One', HINT)
  await expect(folded).toHaveCount(0)
  await card.getByRole('button', { name: 'Got it' }).click()
  await fold()
  await one.page.waitForTimeout(1000)
  await expect(one.page.getByRole('button', { name: 'Show the task', exact: true })).toBeVisible()

  // The tutor still sees the hint they sent, with the student's work.
  await tutor.openStudent('Student One')
  await expect(tutor.studentModal.getByText(/snap it under the green flag block/)).toBeVisible()
  await expect(tutor.studentModal.locator('svg.blocklySvg g.looks_sayforsecs')).toHaveCount(1)
})
