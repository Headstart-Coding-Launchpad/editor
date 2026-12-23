/* global document */
import { createElement as h } from 'react'
import { render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import {
  RUN_ERROR,
  guardDecision,
  readShotVerdict,
  runAnswering,
  runPlannedTasks,
  runTaskCopy,
} from './lesson-ready-run.mjs'
import { getTaskFormat } from '../src/activities/registry.pure.js'
import CheckFeedbackBanner from '../src/app/components/CheckFeedbackBanner.jsx'
import OutputPanel from '../src/app/components/OutputPanel.jsx'
import { SETUP_ERROR_TEXT } from '../src/shared/puzzle/setupCode.js'
import { getPredictRunLock } from '../src/shared/variablesPanel/variablesPanel.js'

const read = () => readShotVerdict([SETUP_ERROR_TEXT, RUN_ERROR.source])

afterEach(cleanup)

// `lessons ready` reads the verdict from what the child sees. These render the real components
// it reads, so a UI change that would make it misread a run fails here, not in a lesson check.
describe('readShotVerdict reads the real check banner and output panel', () => {
  it('reads a pass', () => {
    render(h(CheckFeedbackBanner, { passed: true }))
    expect(read()).toMatchObject({ verdict: 'passed', hintShown: null })
  })

  it('reads a fail and the hint the child sees', () => {
    render(h(CheckFeedbackBanner, { passed: false, suggestion: 'Print the word **hello**.' }))
    const seen = read()
    expect(seen.verdict).toBe('failed')
    expect(seen.hintShown).toContain('Print the word hello.')
  })

  it('reads the docked (calm screen) banner too', () => {
    render(
      h(CheckFeedbackBanner, {
        passed: false,
        docked: true,
        settled: true,
        suggestion: 'Try a loop.',
      })
    )
    expect(read()).toMatchObject({ verdict: 'failed', hintShown: 'Try a loop.' })
  })

  it('reads Run Tests badges when no banner shows (a tests task with no check)', () => {
    const badges = (...words) =>
      h('div', { 'data-testid': 'test-results' }, ...words.map((w) => h('span', { key: w }, w)))
    render(badges('Pass Ava', 'Check Ben'))
    expect(read()).toMatchObject({ verdict: 'failed', hintShown: null })
    cleanup()
    render(badges('Pass Ava', 'Pass Ben'))
    expect(read().verdict).toBe('passed')
  })

  it('has no verdict without a banner', () => {
    render(h('div', { role: 'status' }, 'Getting Python ready…'))
    expect(read().verdict).toBeNull()
  })

  it('reads the output, a run error and a setup error', async () => {
    render(
      h(OutputPanel, {
        output: `Traceback (most recent call last):\nNameError: name 'x' is not defined\n${SETUP_ERROR_TEXT}`,
        runStatus: 'error',
        collapsible: false,
      })
    )
    await waitFor(() => expect(read().setupError).toBe(true))
    const seen = read()
    expect(seen.runError).toBe(true)
    expect(seen.output).toContain('NameError')
    expect(seen.output.startsWith('Output')).toBe(false)
  })

  // The error help's question and button (OutputPanel errorHelp) are not program output.
  it("leaves the error help's question out of the output", async () => {
    render(
      h(OutputPanel, {
        output: "Line 1: NameError: name 'x' is not defined",
        runStatus: 'error',
        errorHelp: true,
        typewriter: false,
        collapsible: false,
      })
    )
    await waitFor(() => expect(document.body.textContent).toContain('Yes, help me'))
    const seen = read()
    expect(seen.output).toContain('NameError')
    expect(seen.output).not.toMatch(/Want some help|Yes, help me/)
    expect(seen.runError).toBe(true)
  })

  it('reads a run error from the status word when no traceback shows', async () => {
    render(
      h(OutputPanel, { output: 'turtle has no Turtle', runStatus: 'error', collapsible: false })
    )
    await waitFor(() => expect(read().output).toContain('turtle has no Turtle'))
    expect(read()).toMatchObject({ runError: true, setupError: false })
  })

  it('a program that prints "Error:" on purpose did not error', async () => {
    render(
      h(OutputPanel, {
        output: 'Error: wrong password\n',
        runStatus: 'success',
        collapsible: false,
      })
    )
    await waitFor(() => expect(read().output).toContain('wrong password'))
    expect(read().runError).toBe(false)
  })

  it('a clean run has no error', async () => {
    render(h(OutputPanel, { output: 'hello\n', runStatus: 'success', collapsible: false }))
    await waitFor(() => expect(read().output).toContain('hello'))
    expect(read()).toMatchObject({ runError: false, setupError: false })
  })
})

describe('runTaskCopy', () => {
  it("runs a code_arrange task's program as its host module's code task", () => {
    const arrange = {
      id: 5,
      title: 'Arrange',
      taskType: 'code_arrange',
      moduleType: 'python',
      lines: [{ id: 'l1', parts: [{ type: 'slot', id: 's1', code: 'print("hi")' }] }],
      distractors: [{ id: 'd1', code: 'input()' }],
      check: { type: 'output', operator: 'contains', value: 'hi' },
    }
    const lesson = { id: 'l', type: 'composed', title: 'L', tasks: [arrange] }
    const task = runTaskCopy(lesson, 5, 'print("hi")')
    expect(getTaskFormat(task)).toBe('code')
    expect(task).toMatchObject({ moduleType: 'python', check: arrange.check })
    expect(task.lines).toBeUndefined()
    expect(task.codeStages).toEqual([
      expect.objectContaining({ role: 'starter', code: 'print("hi")' }),
    ])
  })

  it('opens predict mode’s Run lock only when the run asks for it', () => {
    const predict = {
      id: 8,
      title: 'Predict',
      starterCode: 'x = 3\n',
      showVariables: { mode: 'predict', predict: ['x'] },
      check: { type: 'run_attempted' },
    }
    const lesson = { id: 'l', type: 'python', title: 'L', tasks: [predict] }
    expect(getPredictRunLock(runTaskCopy(lesson, 8, 'x = 3\n'), null)).not.toBeNull()
    const open = runTaskCopy(lesson, 8, 'x = 3\n', { unlockPredict: true })
    expect(getPredictRunLock(open, null)).toBeNull()
    expect(open.showVariables).toMatchObject({ mode: 'predict', predict: ['x'], lockRun: false })
  })
})

describe('runAnswering: how long a run is waited for', () => {
  // A page whose run lasts `ms` on a fake clock: the Run button says Stop until then.
  function pageRunningFor(ms) {
    vi.useFakeTimers()
    const end = Date.now() + ms
    const one = {
      waitFor: async () => {},
      click: async () => {},
      isVisible: async () => false,
      evaluate: async () => '',
      textContent: async () => (Date.now() < end ? 'Stop' : 'Run'),
    }
    const locator = () => ({ first: () => one })
    return {
      locator,
      getByRole: locator,
      getByPlaceholder: locator,
      waitForTimeout: async (n) => void vi.advanceTimersByTime(n),
    }
  }
  afterEach(() => vi.useRealTimers())

  it('allows 60 seconds for each test one Run Tests press runs', async () => {
    await expect(runAnswering(pageRunningFor(150_000), [], 'tests', 3)).resolves.toBeUndefined()
    await expect(runAnswering(pageRunningFor(150_000), [], 'tests', 2)).rejects.toThrow(
      'did not finish within 120 seconds'
    )
  })

  it('allows 60 seconds for one Run', async () => {
    await expect(runAnswering(pageRunningFor(70_000), [])).rejects.toThrow(
      'did not finish within 60 seconds'
    )
  })
})

describe('runPlannedTasks: a crashed browser page', () => {
  // As Chromium: once a page's renderer crashes, nothing on that page works again.
  const fakeBrowser = () => {
    const context = {
      route: async () => {},
      routeWebSocket: async () => {},
      addInitScript: async () => {},
      close: async () => {},
      newPage: async () => ({ crashed: false, close: async () => {} }),
    }
    return { newContext: async () => context, isConnected: () => true, close: async () => {} }
  }
  const lesson = { type: 'python', tasks: [{ id: 1, title: 'One' }] }
  const plans = [{ id: 1, runs: [{ role: 'starter' }, { role: 'complete' }] }]
  const run = (crashes) => {
    let calls = 0
    return runPlannedTasks({
      lesson,
      plans,
      base: 'http://x/',
      launch: async () => fakeBrowser(),
      runOne: async (page) => {
        if (crashes(++calls)) page.crashed = true
        return page.crashed
          ? { status: 'not_checked', reason: 'the run could not be made: Page crashed' }
          : { status: 'done', verdict: 'passed' }
      },
    })
  }

  it('tries the run again in a new page, and the later runs still happen', async () => {
    const { results } = await run((call) => call === 1)
    expect(Object.values(results[1]).map((r) => r.status)).toEqual(['done', 'done'])
  })

  it('leaves a run that crashes twice unchecked and carries on', async () => {
    const { results } = await run((call) => call <= 2)
    expect(Object.values(results[1]).map((r) => r.status)).toEqual(['not_checked', 'done'])
  })
})

describe('runPlannedTasks: a crash that a wait reports as something else', () => {
  it('is still tried again in a new page', async () => {
    const page = () => {
      let onCrash
      return { on: (_, fn) => (onCrash = fn), crash: () => onCrash(), close: async () => {} }
    }
    const context = {
      route: async () => {},
      routeWebSocket: async () => {},
      addInitScript: async () => {},
      newPage: async () => page(),
    }
    let calls = 0
    const { results } = await runPlannedTasks({
      lesson: { type: 'python', tasks: [{ id: 1, title: 'One' }] },
      plans: [{ id: 1, runs: [{ role: 'starter' }] }],
      base: 'http://x/',
      launch: async () => ({
        newContext: async () => context,
        isConnected: () => true,
        close: async () => {},
      }),
      runOne: async (current) => {
        if (++calls > 1) return { status: 'done', verdict: 'passed' }
        current.crash()
        return { status: 'not_checked', reason: 'Python did not finish loading within 90 seconds' }
      },
    })
    expect(Object.values(results[1]).map((r) => r.status)).toEqual(['done'])
  })
})

describe('guardDecision', () => {
  it('blocks every Firebase request that could write', () => {
    for (const url of [
      'https://firestore.googleapis.com/google.firestore.v1.Firestore/Write/channel',
      'https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel',
      'https://hsc-default-rtdb.europe-west1.firebasedatabase.app/.json',
      'https://hsc.firebaseio.com/.lp',
      'https://identitytoolkit.googleapis.com/v1/accounts:signUp',
      'https://securetoken.googleapis.com/v1/token',
      'https://europe-west2-hsc.cloudfunctions.net/createAccount',
    ]) {
      expect(guardDecision(url, 'POST'), url).toBe('block')
    }
    expect(guardDecision('https://firebasestorage.googleapis.com/v0/b/x/o', 'POST')).toBe('block')
  })

  it('allows Storage reads and everything else', () => {
    expect(guardDecision('https://firebasestorage.googleapis.com/v0/b/x/o/cat.png', 'GET')).toBe(
      'allow'
    )
    expect(guardDecision('https://cdn.jsdelivr.net/pyodide/v0.26.0/full/pyodide.js')).toBe('allow')
    expect(guardDecision('https://headstart-coding-launchpad.github.io/editor/')).toBe('allow')
  })
})
