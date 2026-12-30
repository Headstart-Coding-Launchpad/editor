import { test, expect } from '@playwright/test'
import { openShot } from './fixtures/shot.js'
import { ROOM_LESSON } from './fixtures/lessons.js'

// The roomier Scratch screen (sketch OK'd 29 Dec 2026): the block list tucks away once a block
// from it lands, and the task card folds sideways to a strip. Real Chromium and real Blockly, as
// what can go wrong (a script that jumps, a block that lands elsewhere) never shows in jsdom.

const blocks = (page) => page.getByTestId('scratch-blocks')
const scriptBlock = (page, type) =>
  blocks(page).locator(`svg.blocklySvg g.${type}`).filter({ visible: true })
const listBlock = (page, type) =>
  blocks(page).locator(`svg.blocklyFlyout g.${type}`).filter({ visible: true }).first()
const toggle = (page) => page.getByTestId('scratch-palette-toggle')
const expectList = (page, open) =>
  expect(toggle(page)).toHaveAttribute('aria-expanded', String(open))
const settle = (page) => page.waitForTimeout(900)

async function open(page, { taskId = 1, lesson = ROOM_LESSON } = {}) {
  const errors = await openShot(page, lesson, taskId)
  await expect(blocks(page).locator('svg.blocklySvg').first()).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(1200)
  return errors
}

async function topLeft(locator) {
  const b = await locator.boundingBox()
  return { x: b.x, y: b.y }
}
function expectStill(actual, expected, label, tolerance = 2) {
  expect(Math.abs(actual.x - expected.x), `${label}: x moved`).toBeLessThanOrEqual(tolerance)
  expect(Math.abs(actual.y - expected.y), `${label}: y moved`).toBeLessThanOrEqual(tolerance)
}

// One drag, by mouse or by a real touch (CDP), held `offset` px inside the block's top left.
async function drag(page, block, to, { touch = false, offset = { x: 12, y: 15 } } = {}) {
  const from = await topLeft(block)
  const start = { x: from.x + offset.x, y: from.y + offset.y }
  // Sideways first: on touch a drag along the list scrolls it instead.
  const path = [{ x: start.x + 40, y: start.y + 5 }]
  for (let i = 1; i <= 12; i++) {
    path.push({
      x: path[0].x + ((to.x - path[0].x) * i) / 12,
      y: path[0].y + ((to.y - path[0].y) * i) / 12,
    })
  }
  if (touch) {
    const cdp = await page.context().newCDPSession(page)
    const send = (type, points) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    await send('touchStart', [start])
    for (const point of path) await send('touchMove', [point])
    // Stops before letting go, as a finger does: Chromium swallows the tap after a flung release.
    await page.waitForTimeout(150)
    await send('touchMove', [{ x: to.x + 0.5, y: to.y }])
    await send('touchEnd', [])
  } else {
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    for (const point of path) await page.mouse.move(point.x, point.y)
    await page.mouse.up()
  }
  return { x: to.x - offset.x, y: to.y - offset.y }
}

// An empty spot of the script area, right of the open list.
async function spot(page, dx = 0, dy = 0) {
  const area = await blocks(page).boundingBox()
  const list = await blocks(page)
    .locator('svg.blocklyFlyout')
    .filter({ visible: true })
    .evaluateAll((els) => Math.max(0, ...els.map((el) => el.getBoundingClientRect().right)))
  return { x: Math.max(list, area.x + 100) + 50 + dx, y: area.y + 190 + dy }
}

const SCREENS = [
  ['recording 1271x715, mouse', { width: 1271, height: 715 }, false],
  ['laptop 1366x768, mouse', { width: 1366, height: 768 }, false],
  ['laptop 1366x768, touch', { width: 1366, height: 768 }, true],
  ['tablet 768x1024, touch', { width: 768, height: 1024 }, true],
  ['tablet 1024x768, touch', { width: 1024, height: 768 }, true],
]

for (const [name, viewport, touch] of SCREENS) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: touch })

    test('Fun moment: drop a block and the list gets out of the way, the block stays put', async ({
      page,
    }) => {
      const errors = await open(page)
      await expectList(page, true)
      const landing = await drag(
        page,
        listBlock(page, 'event_whenthisspriteclicked'),
        await spot(page),
        { touch }
      )
      const hat = scriptBlock(page, 'event_whenthisspriteclicked')
      await expectList(page, false)
      await expect(hat).toHaveCount(1)
      await expect(listBlock(page, 'looks_sayforsecs')).toHaveCount(0)
      expectStill(await topLeft(hat), landing, 'on drop', 20)
      const dropped = await topLeft(hat)
      await settle(page)
      expectStill(await topLeft(hat), dropped, 'after the tuck')

      // The colours stay: one tap brings the list back, and the script does not move.
      const looks = page.getByRole('button', { name: 'Looks', exact: true })
      await (touch ? looks.tap() : looks.click())
      await expectList(page, true)
      await settle(page)
      expectStill(await topLeft(hat), dropped, 'after the list reopens')

      // A second block snaps on under the first, and the list tucks again.
      const box = await hat.boundingBox()
      const under = { x: box.x + 14, y: box.y + box.height + 17 }
      await drag(page, listBlock(page, 'looks_sayforsecs'), under, { touch })
      await expectList(page, false)
      await settle(page)
      await expect(hat.locator('g.looks_sayforsecs')).toHaveCount(1)
      expectStill(await topLeft(hat), dropped, 'after the second block')
      expect(errors).toEqual([])
    })

    test('a block dragged back to the open list is deleted, and the list stays open', async ({
      page,
    }) => {
      const errors = await open(page)
      const hat = scriptBlock(page, 'event_whenthisspriteclicked')
      await drag(page, listBlock(page, 'event_whenthisspriteclicked'), await spot(page), { touch })
      await expectList(page, false)
      await toggle(page).click()
      await settle(page)
      const list = await listBlock(page, 'looks_sayforsecs').boundingBox()
      await drag(page, hat, { x: list.x + 40, y: list.y + 90 }, { touch })
      await expect(hat).toHaveCount(0)
      await settle(page)
      await expectList(page, true)

      // Out of the list and straight back into it: nothing landed, so nothing tucks.
      await drag(
        page,
        listBlock(page, 'event_whenthisspriteclicked'),
        { x: list.x + 60, y: list.y + 110 },
        { touch }
      )
      await settle(page)
      await expect(hat).toHaveCount(0)
      await expectList(page, true)
      expect(errors).toEqual([])
    })

    test('moving a block that is already in the script leaves the list open', async ({ page }) => {
      const errors = await open(page, { taskId: 2 })
      await expectList(page, true)
      const hat = scriptBlock(page, 'event_whenflagclicked').first()
      const at = await topLeft(hat)
      const landing = await drag(page, hat, { x: at.x + 60, y: at.y + 90 }, { touch })
      await settle(page)
      expectStill(await topLeft(hat), landing, 'on drop', 20)
      await expectList(page, true)
      expect(errors).toEqual([])
    })
  })
}

// At 1024 the fold also makes the blocks a touch bigger and moves the category colours to the side.
for (const viewport of [
  { width: 1271, height: 715 },
  { width: 1024, height: 768 },
]) {
  test.describe(`the task card folds sideways at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport })

    test('Fun moment: fold the task and the script gets the room, with the goal still in sight', async ({
      page,
    }) => {
      const errors = await open(page)
      await drag(page, listBlock(page, 'event_whenthisspriteclicked'), await spot(page))
      await expectList(page, false)
      await settle(page)
      const hat = scriptBlock(page, 'event_whenthisspriteclicked')
      const canvas = page.locator('svg.blocklySvg').filter({ visible: true })
      const before = await canvas.boundingBox()
      const inPane = (await topLeft(hat)).x - before.x

      await page.getByTestId('task-instructions').getByRole('button').first().click()
      const goal = page.getByTestId('scratch-goal')
      await expect(goal).toHaveText('🐼 Build a script so a clicked panda says your words.')
      await settle(page)
      const after = await canvas.boundingBox()
      expect(after.width - before.width).toBeGreaterThan(60)
      expect(Math.abs((await topLeft(hat)).x - after.x - inPane)).toBeLessThanOrEqual(2)
      // One line: the goal never makes the Blocks row taller.
      expect((await goal.boundingBox()).height).toBeLessThanOrEqual(44)

      await page.getByRole('button', { name: 'Show the task' }).click()
      await expect(goal).toHaveCount(0)
      await expect(page.getByText('Choose what a just-woken panda would say.')).toBeVisible()
      await settle(page)
      const again = await canvas.boundingBox()
      expect(Math.abs((await topLeft(hat)).x - again.x - inPane)).toBeLessThanOrEqual(2)
      expect(errors).toEqual([])
    })

    test('folding with the list open keeps the script clear of the list', async ({ page }) => {
      const errors = await open(page, { taskId: 2 })
      const hat = scriptBlock(page, 'event_whenflagclicked').first()
      const gap = async () => (await topLeft(hat)).x - ((await spot(page)).x - 50) // from the list's right edge
      const before = await gap()
      await page.getByTestId('task-instructions').getByRole('button').first().click()
      await settle(page)
      expect(Math.abs((await gap()) - before)).toBeLessThanOrEqual(2)
      await page.getByRole('button', { name: 'Show the task' }).click()
      await settle(page)
      expect(Math.abs((await gap()) - before)).toBeLessThanOrEqual(2)
      expect(errors).toEqual([])
    })
  })
}

// A failed check's hint shows in the same place as a tutor's (scratchRoom.class.js has the tutor's).
const HINT =
  'Look in the purple Looks blocks. Find the one that makes the dog say something, then snap it under the green flag block.'
function hintLesson(hint, explainer) {
  const task = ROOM_LESSON.tasks[1]
  const long = { ...task, check: { ...task.check, hint }, explainer: explainer ?? task.explainer }
  return { ...ROOM_LESSON, tasks: [ROOM_LESSON.tasks[0], long] }
}
const hidden = (locator) => locator.evaluate((el) => el.scrollHeight - el.clientHeight)

for (const [name, viewport, touch] of SCREENS.filter(([, v]) => v.width > v.height)) {
  test.describe(`UX fixes, ${name}`, () => {
    test.use({ viewport, hasTouch: touch })

    test('Fun moment: a longer hint is there in full, the card growing down into the free space', async ({
      page,
    }) => {
      const errors = await open(page, { taskId: 2, lesson: hintLesson(HINT) })
      await page.getByRole('button', { name: 'Run', exact: true }).click()
      const hint = page.getByTestId('task-hint')
      await expect(hint).toHaveAttribute('data-tone', 'fail')
      await settle(page)
      expect(await hidden(hint)).toBeLessThanOrEqual(1)
      expect(await hidden(page.locator('[data-explainer-footer]'))).toBeLessThanOrEqual(1)
      await expect(page.locator('[data-more-below]')).toHaveCount(0)
      // The hint sits straight under the steps, with no empty gap opened between them.
      const steps = await page.getByText('Give the dog a script too.').boundingBox()
      const box = await hint.boundingBox()
      expect(box.y - (steps.y + steps.height)).toBeLessThan(40)
      expect(errors).toEqual([])
    })

    test('a hint and steps too long for the screen both keep room, and say there is more', async ({
      page,
    }) => {
      const steps = Array.from({ length: 14 }, (_, i) => `- Step ${i + 1}: build it.`).join('\n')
      const errors = await open(page, {
        taskId: 2,
        lesson: hintLesson(`${HINT} `.repeat(5), steps),
      })
      await page.getByRole('button', { name: 'Run', exact: true }).click()
      await expect(page.getByTestId('task-hint')).toHaveAttribute('data-tone', 'fail')
      await settle(page)
      const footer = page.locator('[data-explainer-footer]')
      const text = page.locator('[data-explainer-content]').filter({ visible: true })
      for (const part of [footer, text]) {
        expect(await hidden(part)).toBeGreaterThan(20)
        expect((await part.boundingBox()).height).toBeGreaterThan(150)
      }
      const more = page.locator('[data-more-below]')
      await expect(more).toHaveCount(2)
      await footer.evaluate((el) => el.scrollTo(0, el.scrollHeight))
      await text.evaluate((el) => el.scrollTo(0, el.scrollHeight))
      await expect(more).toHaveCount(0)
      expect(errors).toEqual([])
    })

    test('with the list tucked away the category colours still look like buttons', async ({
      page,
    }) => {
      const errors = await open(page, { taskId: 2 })
      await toggle(page).click()
      await expectList(page, false)
      const buttons = page.getByRole('group', { name: 'Block categories' }).getByRole('button')
      const looks = await buttons.evaluateAll((all) =>
        all.map((el) => {
          const box = el.getBoundingClientRect()
          const row = el.parentElement.getBoundingClientRect()
          return {
            name: el.textContent,
            outlined: el.clientTop >= 1,
            tall: box.height >= 44,
            wordsFit: el.scrollWidth <= el.clientWidth,
            inside: box.right <= row.right && box.bottom <= row.bottom,
          }
        })
      )
      expect(looks).toHaveLength(8)
      for (const button of looks) {
        expect(button).toEqual({
          name: button.name,
          outlined: true,
          tall: true,
          wordsFit: true,
          inside: true,
        })
      }
      expect(errors).toEqual([])
    })

    test('a script built at the left once the list has tucked away is never under the reopened list', async ({
      page,
    }) => {
      const errors = await open(page, { taskId: 2 })
      const hat = scriptBlock(page, 'event_whenflagclicked').first()
      const opens = [toggle(page), page.getByRole('button', { name: 'Looks', exact: true })]
      for (const opener of opens) {
        await toggle(page).click()
        await expectList(page, false)
        await settle(page)
        const canvas = await blocks(page).locator('svg.blocklySvg').first().boundingBox()
        await drag(page, hat, { x: canvas.x + 24, y: canvas.y + 120 }, { touch })
        await settle(page)
        expect((await topLeft(hat)).x).toBeLessThan(canvas.x + 60)
        await (touch ? opener.tap() : opener.click())
        await expectList(page, true)
        await settle(page)
        const clear = (await spot(page)).x - 50 // the list's right edge
        expect((await topLeft(hat)).x).toBeGreaterThanOrEqual(clear)
        expect((await topLeft(hat)).x).toBeLessThan(clear + 60)
      }
      expect(errors).toEqual([])
    })
  })
}

test.describe('tablet 768x1024, long steps and a short hint', () => {
  test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true })

  test('the short hint is there in full; the long steps scroll', async ({ page }) => {
    const steps = Array.from({ length: 14 }, (_, i) => `- Step ${i + 1}: build it.`).join('\n')
    // As tall as a short tutor's hint with its "Got it" (which needs a session).
    const lesson = hintLesson(`${HINT} Then press Run.`, steps)
    const errors = await open(page, { taskId: 2, lesson })
    await page.getByRole('button', { name: 'Run', exact: true }).click()
    await expect(page.getByTestId('task-hint')).toHaveAttribute('data-tone', 'fail')
    await settle(page)
    expect(await hidden(page.locator('[data-explainer-footer]'))).toBeLessThanOrEqual(1)
    const text = page.locator('[data-explainer-content]').filter({ visible: true })
    expect(await hidden(text)).toBeGreaterThan(20)
    await expect(page.locator('[data-more-below]')).toHaveCount(1)
    expect(errors).toEqual([])
  })
})

test.describe('around the list', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('making a variable leaves the list open, and its block still tucks it', async ({ page }) => {
    const errors = await open(page, { taskId: 2 })
    await page.getByRole('button', { name: 'Variables', exact: true }).click()
    await settle(page)
    await blocks(page).getByText('Make a Variable').filter({ visible: true }).click()
    await page.getByLabel('New variable name').fill('score')
    await page.getByRole('button', { name: 'Create' }).click()
    await settle(page)
    await expectList(page, true)
    await drag(page, listBlock(page, 'data_setvariableto'), await spot(page, 60, 200))
    await expectList(page, false)
    await expect(scriptBlock(page, 'data_setvariableto')).toHaveCount(1)
    expect(errors).toEqual([])
  })

  test('folding the task never replays a result already read in the card; a new one pops up', async ({
    page,
  }) => {
    const errors = await open(page, { taskId: 2 })
    const popup = page.locator('.check-feedback-popup')
    const hint = page.getByTestId('task-hint')
    const run = page.getByRole('button', { name: 'Run', exact: true })
    const fold = () => page.getByTestId('task-instructions').getByRole('button').first().click()
    const unfold = () => page.getByRole('button', { name: 'Show the task' }).click()
    const replaysNothing = async () => {
      await fold()
      await expect(hint).toBeHidden()
      await settle(page)
      await expect(popup).toHaveCount(0)
      await unfold()
      await expect(hint).toBeVisible()
    }
    // A fail read in the card.
    await run.click()
    await expect(hint).toHaveAttribute('data-tone', 'fail')
    await replaysNothing()

    // Its fix, run with the card folded: the pass is new, so it pops up, once.
    await page.getByRole('button', { name: 'Looks', exact: true }).click()
    await settle(page)
    await drag(page, listBlock(page, 'looks_sayforsecs'), await spot(page, 40, 250))
    await fold()
    await run.click()
    await expect(popup).toContainText('Correct!')
    await unfold()
    await expect(hint).toHaveAttribute('data-tone', 'pass')
    await expect(popup).toHaveCount(0)
    await replaysNothing()
    expect(errors).toEqual([])
  })

  test('each sprite keeps its script still, and Reset Blocks and task changes behave', async ({
    page,
  }) => {
    const errors = await open(page, { taskId: 2 })
    const hat = scriptBlock(page, 'event_whenflagclicked').first()
    const cat = await topLeft(hat)
    await page.getByRole('button', { name: /Dog/ }).click()
    await settle(page)
    const landing = await drag(
      page,
      listBlock(page, 'event_whenthisspriteclicked'),
      await spot(page)
    )
    await expectList(page, false)
    await settle(page)
    const dogHat = scriptBlock(page, 'event_whenthisspriteclicked')
    expectStill(await topLeft(dogHat), landing, 'the dog block', 20)
    const dog = await topLeft(dogHat)

    await page.getByRole('button', { name: /Cat/ }).click()
    await settle(page)
    await expectList(page, false)
    expectStill(await topLeft(hat), cat, 'the cat script, list tucked by the dog')
    await page.getByRole('button', { name: /Dog/ }).click()
    await settle(page)
    expectStill(await topLeft(dogHat), dog, 'the dog script')

    // Reset Blocks (the cat has starter blocks): its extra block goes, its script is on screen.
    await page.getByRole('button', { name: /Cat/ }).click()
    await page.getByRole('button', { name: 'Looks', exact: true }).click()
    await settle(page)
    await drag(page, listBlock(page, 'looks_sayforsecs'), await spot(page, 40, 250))
    await expectList(page, false)
    await expect(scriptBlock(page, 'looks_sayforsecs')).toHaveCount(1)
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Reset Blocks' }).click()
    await expect(scriptBlock(page, 'looks_sayforsecs')).toHaveCount(0)
    await settle(page)
    await expectList(page, false)
    expectStill(await topLeft(hat), cat, 'the cat script after Reset Blocks')

    // A new task starts with its list open again.
    await page.getByRole('button', { name: 'Previous', exact: true }).click()
    await expect(page.getByText('Task 1 of 2')).toBeVisible()
    await page.waitForTimeout(1500)
    await expectList(page, true)
    expect(errors).toEqual([])
  })

  test('a lesson with scratchPaletteClosed starts tucked, opens, and tucks again', async ({
    page,
  }) => {
    const errors = await open(page, {
      taskId: 2,
      lesson: { ...ROOM_LESSON, scratchPaletteClosed: true },
    })
    await expectList(page, false)
    await page.getByRole('button', { name: 'Looks', exact: true }).click()
    await expectList(page, true)
    await settle(page)
    const hat = scriptBlock(page, 'event_whenflagclicked').first()
    const at = await topLeft(hat)
    await drag(page, listBlock(page, 'looks_sayforsecs'), await spot(page, 40, 250))
    await expectList(page, false)
    await settle(page)
    expectStill(await topLeft(hat), at, 'the starter script')
    expect(errors).toEqual([])
  })
})
