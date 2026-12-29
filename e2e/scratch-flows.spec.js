import { test, expect } from '@playwright/test'
import { openShot } from './fixtures/shot.js'
import { SCRATCH_EXPLAINERS, SCRATCH_LESSON } from './fixtures/lessons.js'

// Scratch as a child uses it, in real Chromium with the real Blockly and the calm screen (palette
// closed behind Blocks): press Run, drag blocks, open and close the palette, change task. Each
// flow guards a bug that only showed in a browser (9e27624a, fdb96040, 61a2cbbb). Runs on the
// no-session #/shot page (e2e/fixtures/shot.js): nothing touches Firebase.

test.use({ viewport: { width: 1366, height: 768 } })

// Blocks in the script area (the flyout and the drag surface are separate SVGs).
const scriptBlock = (page, type) =>
  page.getByTestId('scratch-blocks').locator(`svg.blocklySvg g.${type}`)
const paletteBlock = (page, type) =>
  page.getByTestId('scratch-blocks').locator(`svg.blocklyFlyout g.${type}`).first()

async function openScratch(page, taskId) {
  const errors = await openShot(page, SCRATCH_LESSON, taskId)
  await expect(scriptBlock(page, 'event_whenflagclicked').first()).toBeVisible({ timeout: 30_000 })
  // Let the script's arrival placement finish before measuring anything.
  await page.waitForTimeout(1000)
  return errors
}

async function topLeft(locator) {
  const b = await locator.boundingBox()
  return { x: Math.round(b.x), y: Math.round(b.y) }
}

// A pointer drag with intermediate moves, as a finger or mouse makes, so Blockly sees a drag.
// Grabs `offset` px inside the block's top-left and returns where the block should land.
async function dragBlock(page, block, to, offset = { x: 12, y: 15 }) {
  const from = await topLeft(block)
  await page.mouse.move(from.x + offset.x, from.y + offset.y)
  await page.mouse.down()
  await page.mouse.move(from.x + offset.x + 30, from.y + offset.y + 30, { steps: 5 })
  await page.mouse.move(to.x, to.y, { steps: 15 })
  await page.mouse.up()
  return { x: to.x - offset.x, y: to.y - offset.y }
}

function expectNear(actual, expected, tolerance, label) {
  expect(Math.abs(actual.x - expected.x), `${label} x`).toBeLessThanOrEqual(tolerance)
  expect(Math.abs(actual.y - expected.y), `${label} y`).toBeLessThanOrEqual(tolerance)
}

test('Run: the green flag moves the cat and the check passes', async ({ page }) => {
  const errors = await openScratch(page, 1)
  await page.getByRole('button', { name: 'Run', exact: true }).click()

  // The sprite settings row (open because the check reads x) shows where the cat is now.
  const settings = page.getByTestId('scratch-sprite-settings').locator('..')
  await expect(settings.getByRole('spinbutton').first()).toHaveValue('100', { timeout: 15_000 })
  await expect(page.getByTestId('task-hint')).toContainText('Correct!')
  expect(errors).toEqual([])
})

test('a block dragged out of the palette lands under the pointer and stays', async ({ page }) => {
  const errors = await openScratch(page, 1)
  await page.getByTestId('scratch-palette-toggle').click()
  const moves = scriptBlock(page, 'motion_movesteps')
  await expect(moves).toHaveCount(1)

  const landing = await dragBlock(page, paletteBlock(page, 'motion_movesteps'), { x: 800, y: 500 })
  await expect(moves).toHaveCount(2)
  const dropped = moves.nth(1)
  expectNear(await topLeft(dropped), landing, 20, 'on drop')
  await page.waitForTimeout(1500)
  expectNear(await topLeft(dropped), landing, 20, 'a moment later')
  expect(errors).toEqual([])
})

test('opening and closing the palette keeps the script still', async ({ page }) => {
  const errors = await openScratch(page, 1)
  const toggle = page.getByTestId('scratch-palette-toggle')
  const hat = scriptBlock(page, 'event_whenflagclicked').first()

  // The first open may slide the script clear of the palette; after that it never moves.
  await toggle.click()
  await page.waitForTimeout(600)
  const settled = await topLeft(hat)
  for (let i = 0; i < 4; i++) {
    await toggle.click()
    await page.waitForTimeout(600)
    expectNear(await topLeft(hat), settled, 2, `after toggle ${i + 1}`)
  }
  expect(errors).toEqual([])
})

// The canvas itself: the script area also holds the category buttons, beside it or above it.
const canvasBox = (page) =>
  page
    .getByTestId('scratch-blocks')
    .locator('svg.blocklySvg')
    .filter({ visible: true })
    .boundingBox()

test('a script dropped where the closed palette opens stays put', async ({ page }) => {
  const errors = await openScratch(page, 1)
  const hat = scriptBlock(page, 'event_whenflagclicked').first()
  // Far left of the canvas, low down: under the palette when it is open.
  const canvas = await canvasBox(page)
  const target = { x: Math.round(canvas.x) + 40, y: Math.round(canvas.y + canvas.height) - 120 }

  const landing = await dragBlock(page, hat, target)
  expectNear(await topLeft(hat), landing, 20, 'on drop')
  await page.waitForTimeout(1500)
  expectNear(await topLeft(hat), landing, 20, 'a moment later')
  expect(errors).toEqual([])
})

test('a script dropped on the category buttons stays in sight', async ({ page }) => {
  const errors = await openScratch(page, 1)
  const hat = scriptBlock(page, 'event_whenflagclicked').first()
  const buttons = await page.getByRole('group', { name: 'Block categories' }).boundingBox()
  const canvas = await canvasBox(page)

  await dragBlock(page, hat, { x: buttons.x + 40, y: canvas.y + canvas.height - 120 })
  await page.waitForTimeout(1500)
  // Blockly brings it back to the canvas edge: not under the buttons, not across the script.
  expect(Math.abs((await topLeft(hat)).x - canvas.x)).toBeLessThanOrEqual(20)
  expect(errors).toEqual([])
})

// Blockly stops a press on a block from bubbling, so the canvas never counted as touched and the
// script jumped to the left edge after the drop.
test('a script dragged into the middle with the palette closed stays put', async ({ page }) => {
  const errors = await openScratch(page, 1)
  const hat = scriptBlock(page, 'event_whenflagclicked').first()
  const area = await page.getByTestId('scratch-blocks').boundingBox()
  const target = {
    x: Math.round(area.x + area.width / 2),
    y: Math.round(area.y + area.height) - 120,
  }

  const landing = await dragBlock(page, hat, target)
  await page.waitForTimeout(1500)
  expectNear(await topLeft(hat), landing, 20, 'a moment later')
  expect(errors).toEqual([])
})

test('Next and Previous between Scratch tasks keep the explainer in view', async ({ page }) => {
  const errors = await openScratch(page, 1)
  // The explainer column showing a given task's steps. During the task slide the leaving task
  // has a column too, so look for the one with the text rather than "the" column.
  const column = (text) => page.getByTestId('scratch-calm-aside').filter({ hasText: text })
  await expect(column(SCRATCH_EXPLAINERS[0])).toBeVisible()

  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('Task 2 of 2')).toBeVisible()
  // After the task slide has finished, the column is still filled (61a2cbbb: it emptied).
  await page.waitForTimeout(1500)
  await expect(column(SCRATCH_EXPLAINERS[1])).toBeVisible()
  await expect(column(SCRATCH_EXPLAINERS[0])).toHaveCount(0)

  await page.getByRole('button', { name: 'Previous', exact: true }).click()
  await expect(page.getByText('Task 1 of 2')).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(column(SCRATCH_EXPLAINERS[0])).toBeVisible()
  await expect(column(SCRATCH_EXPLAINERS[1])).toHaveCount(0)
  expect(errors).toEqual([])
})

test.describe('sideways phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

  const withVideoPart = (task) => ({
    ...SCRATCH_LESSON,
    recordingUrl: 'https://youtu.be/aaaaaaaaaaa',
    tasks: [{ ...task, recordingPart: { start: 10, end: 40 } }],
  })

  // The video is folded to its button here, and the dock turns into a column: the card went 0px.
  // The card's blue hint sits at its foot, so it is the first thing a squeezed card loses.
  test('a task with a video part still shows its task card and blue hint', async ({ page }) => {
    await openShot(page, withVideoPart(SCRATCH_LESSON.tasks[0]))
    await expect(page.getByRole('button', { name: /Watch this part/ })).toBeVisible()
    const hint = page.getByTestId('task-hint')
    await expect.poll(() => hint.evaluate((el) => el.clientHeight)).toBeGreaterThan(30)
    // Compact: a taller card leaves too little of the blocks to work in.
    const card = await page.getByTestId('task-instructions').boundingBox()
    expect(card.height).toBeLessThanOrEqual(120)
  })

  // A failed check's hint is taller than the nudge: the card grows rather than clipping it.
  test('a failed Run beside a video part shows its whole hint', async ({ page }) => {
    await openShot(page, withVideoPart(SCRATCH_LESSON.tasks[1]))
    await page.getByRole('button', { name: /Run/ }).click()
    const hint = page.getByTestId('task-hint')
    await expect(hint).toHaveAttribute('data-tone', 'fail')
    await expect(hint.getByRole('status')).toBeInViewport({ ratio: 1 })
    // In the viewport is not enough: neither the hint box nor the card's foot may scroll.
    for (const box of [hint, page.locator('[data-explainer-footer]')])
      await expect
        .poll(() => box.evaluate((el) => el.scrollHeight - el.clientHeight))
        .toBeLessThanOrEqual(1)
  })
})

// Blockly leaves the closed trashcan flyout's scrollbar on show: an invisible 25x150 strip over
// the top left of the palette, which swallowed any drag that started there.
test('a palette block near the top can be dragged by its left edge', async ({ page }) => {
  const errors = await openScratch(page, 1)
  await page.getByTestId('scratch-palette-toggle').click()
  const keys = scriptBlock(page, 'event_whenkeypressed')
  await expect(keys).toHaveCount(0)

  const block = paletteBlock(page, 'event_whenkeypressed')
  await expect(block).toBeVisible()
  await dragBlock(page, block, { x: 800, y: 500 }, { x: 5, y: 15 })
  await expect(keys).toHaveCount(1)
  expect(errors).toEqual([])
})
