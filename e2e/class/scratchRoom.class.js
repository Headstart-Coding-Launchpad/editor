import { test, expect } from './classTest.js'
import { ROOM_LESSON } from '../fixtures/lessons.js'

// The roomier Scratch screen with a tutor watching: the student's block list tucking away and their
// task card folding are theirs alone. The tutor's Student View and a classmate's screen in Go Live
// have no list of their own, and their copy of the script must not shift.

const lesson = { ...ROOM_LESSON, id: 'scratch-room', tasks: [ROOM_LESSON.tasks[1]] }

const script = (root) => root.locator('svg.blocklySvg g.event_whenflagclicked').first()
const where = async (locator) => {
  const { x, y } = await locator.boundingBox()
  return { x: Math.round(x), y: Math.round(y) }
}

// Takes a Looks block out of the student's list and drops it well clear of the script.
async function dropSayBlock(page, dy) {
  await page.getByRole('button', { name: 'Looks', exact: true }).click()
  await page.waitForTimeout(900)
  const blocks = page.getByTestId('scratch-blocks')
  const block = blocks.locator('svg.blocklyFlyout g.looks_sayforsecs').filter({ visible: true })
  const from = await block.first().boundingBox()
  const pane = await blocks.boundingBox()
  await page.mouse.move(from.x + 12, from.y + 15)
  await page.mouse.down()
  await page.mouse.move(from.x + 52, from.y + 20, { steps: 5 })
  await page.mouse.move(pane.x + pane.width - 260, pane.y + pane.height - dy, { steps: 15 })
  await page.mouse.up()
  await expect(page.getByTestId('scratch-palette-toggle')).toHaveAttribute('aria-expanded', 'false')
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
  await view.getByRole('button', { name: 'Tools' }).click()
  await tutor.page.getByRole('button', { name: /Switch to this/ }).click()
  await expect(one.page.getByTestId('scratch-goal')).toHaveCount(0)
  await expect(one.page.getByText('Give the dog a script too.')).toBeVisible()

  // A highlighted category with the list tucked away: the ring is on Blocks, which brings it back.
  await view.getByRole('button', { name: 'Tools' }).click()
  await tutor.page.getByTitle('Pulses the Looks heading in the block palette').click()
  const ring = one.page.locator('.control-highlight-ring')
  await expect(ring).toBeVisible()
  const [pulse, button] = await Promise.all([
    ring.first().boundingBox(),
    one.page.getByTestId('scratch-palette-toggle').boundingBox(),
  ])
  expect(Math.abs(pulse.x + pulse.width / 2 - (button.x + button.width / 2))).toBeLessThan(6)
})

test('Go Live: the classmate’s copy stays still while the list tucks, and their own list is as they left it after', async ({
  classroom,
}) => {
  const { tutor, one, two } = await classroom.start(lesson)
  const list = two.page.getByTestId('scratch-palette-toggle')
  await expect(list).toHaveAttribute('aria-expanded', 'true')
  await tutor.openStudent('Student One')
  await tutor.studentModal.getByRole('button', { name: 'Live', exact: true }).click()
  await tutor.page.getByRole('button', { name: /Take over every screen/ }).click()
  // Read only: no list and no Blocks button on the classmate's screen.
  await expect(list).toHaveCount(0)
  await expect(script(two.page)).toBeVisible()
  await two.page.waitForTimeout(1500)
  const before = await where(script(two.page))

  await dropSayBlock(one.page, 200)
  await expect(two.page.locator('svg.blocklySvg g.looks_sayforsecs')).toHaveCount(1)
  await two.page.waitForTimeout(1000)
  expect(await where(script(two.page))).toEqual(before)

  await tutor.studentModal.getByRole('button', { name: /Stop Live/ }).click()
  await expect(list).toHaveAttribute('aria-expanded', 'true')
  await expect(two.page.locator('svg.blocklySvg g.looks_sayforsecs')).toHaveCount(0)
})
