import { test, expect } from '@playwright/test'
import { openShot } from './fixtures/shot.js'
import { PY_HINT, STUDENT_LESSON } from './fixtures/lessons.js'

// What a child does in a lesson, in real Chromium: run Python, change task, answer a quiz, finish
// the lesson. Each flow runs on the no-session #/shot page (e2e/fixtures/shot.js), so Pyodide,
// CodeMirror, the task slide and the quiz cards are the real ones and nothing touches Firebase.

test.use({ viewport: { width: 1366, height: 768 } })

// Replaces everything in the task's editor. insertText types it as one edit, so CodeMirror's
// bracket closing can't add a second `)`.
async function replaceCode(page, code) {
  const editor = page.getByTestId('editor-panel').locator('.cm-content')
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.insertText(code)
}

async function run(page) {
  const button = page.locator('[data-highlight-target~="run"]').first()
  // Python says "Getting Python ready…" on the button until Pyodide has loaded from its CDN.
  await expect(button).toHaveText(/^Run$/, { timeout: 90_000 })
  await button.click()
  await expect(button).toHaveText(/^Run$/, { timeout: 60_000 })
}

test('Python: a wrong Run shows the hint, the right one prints Hello and passes', async ({
  page,
}) => {
  const errors = await openShot(page, STUDENT_LESSON, 1)
  const hint = page.getByTestId('task-hint')
  const output = page.getByTestId('output-panel')

  await replaceCode(page, 'print("Bye")\n')
  await run(page)
  await expect(output).toContainText('Bye', { timeout: 30_000 })
  await expect(hint).toContainText(PY_HINT)

  await replaceCode(page, 'print("Hello")\n')
  await run(page)
  await expect(output).toContainText('Hello', { timeout: 30_000 })
  await expect(hint).toContainText('Correct!')
  expect(errors).toEqual([])
})

test('changing task: Next opens the quiz on its own, Previous brings the code back', async ({
  page,
}) => {
  const errors = await openShot(page, STUDENT_LESSON, 1)
  await replaceCode(page, 'print("kept")\n')

  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('Task 2 of 2')).toBeVisible()
  await expect(page.getByRole('radio', { name: /for/ })).toBeVisible()
  // Once the slide has finished, the Python task (its editor) is gone, not left behind.
  await expect(page.getByTestId('editor-panel')).toHaveCount(0, { timeout: 10_000 })

  await page.getByRole('button', { name: 'Previous', exact: true }).click()
  await expect(page.getByText('Task 1 of 2')).toBeVisible()
  await expect(page.getByTestId('editor-panel').locator('.cm-content')).toContainText(
    'print("kept")'
  )
  await expect(page.getByRole('radio')).toHaveCount(0, { timeout: 10_000 })
  expect(errors).toEqual([])
})

test('quiz: a wrong answer shows its feedback, the right one is Correct', async ({ page }) => {
  const errors = await openShot(page, STUDENT_LESSON, 2)

  await page.getByRole('radio', { name: /while/ }).click()
  await expect(page.getByText('This runs until a condition is false.')).toBeVisible()

  await page.getByRole('radio', { name: /for/ }).click()
  await expect(page.getByText('Correct!')).toBeVisible()
  await expect(page.getByText('This runs until a condition is false.')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('lesson complete: Next after the last task shows the celebration', async ({ page }) => {
  const errors = await openShot(page, STUDENT_LESSON, 2)
  await page.getByRole('radio', { name: /for/ }).click()
  await expect(page.getByText('Correct!')).toBeVisible()

  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Lesson complete!' })).toBeVisible()
  await expect(page.getByText(`Well done finishing ${STUDENT_LESSON.title}.`)).toBeVisible()
  expect(errors).toEqual([])
})
