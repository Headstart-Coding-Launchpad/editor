import { describe, expect, it } from 'vitest'
import {
  buildReadyReport,
  checkAssets,
  collectAssetRefs,
  formatReadySummary,
  judgeTask,
  planTask,
  planTasks,
  validateAsPublished,
} from './lesson-ready.mjs'
import { SETUP_ERROR_TEXT } from '../src/shared/puzzle/setupCode.js'
import {
  getGalleryActivityDefinitions,
  getQuizActivityDefinitions,
} from '../src/activities/registry.pure.js'

const BASE = 'https://example.test/editor/'

function pythonLesson(tasks, extra = {}) {
  return {
    id: 'ready-demo',
    type: 'python',
    title: 'Ready demo',
    description: 'A lesson used to test lessons ready.',
    tasks,
    ...extra,
  }
}

const printTask = {
  id: 1,
  title: 'Say hello',
  instructions: 'Print hello.',
  starterCode: '# print hello here\n',
  codeStages: [
    { role: 'starter', label: 'Starter', code: '# print hello here\n' },
    { role: 'complete', label: 'Complete', code: 'print("hello")\n' },
  ],
  check: { type: 'output', operator: 'contains', value: 'hello', hint: 'Print the word hello.' },
}

const done = (verdict, extra = {}) => ({ status: 'done', verdict, hintShown: null, ...extra })

describe('lessons ready: the Fun moment (a lesson that would break in class is never "ready")', () => {
  it('fails a lesson whose starter code already passes, naming the task', () => {
    const lesson = pythonLesson([printTask])
    const plan = planTask(lesson, printTask)
    const task = judgeTask(plan, { starter: done('passed'), complete: done('passed') })
    const report = buildReadyReport({
      lesson,
      validation: validateAsPublished(lesson),
      assets: { status: 'pass', checked: 0, broken: [], notChecked: [] },
      tasks: [task],
    })
    expect(report.result).toBe('not_ready')
    expect(report.exitCode).toBe(1)
    expect(task.status).toBe('fail')
    expect(task.checks.find((c) => c.name === 'starter does not pass').status).toBe('fail')
    expect(formatReadySummary(report).join('\n')).toMatch(/Task 1 .*starter already passes/i)
  })

  it('never calls a lesson ready when a task was not run', () => {
    const lesson = pythonLesson([printTask])
    const task = judgeTask(planTask(lesson, printTask), {
      starter: { status: 'not_checked', reason: 'no browser run (--no-run)' },
      complete: { status: 'not_checked', reason: 'no browser run (--no-run)' },
    })
    const report = buildReadyReport({
      lesson,
      validation: validateAsPublished(lesson),
      assets: { status: 'pass', checked: 0, broken: [], notChecked: [] },
      tasks: [task],
    })
    expect(task.status).toBe('not_checked')
    expect(report.result).toBe('not_fully_checked')
    expect(report.result).not.toBe('ready')
    expect(report.exitCode).toBe(2)
    expect(formatReadySummary(report)[0]).toMatch(/not fully checked/i)
  })

  it('calls a lesson ready only when every step ran and passed', () => {
    const lesson = pythonLesson([printTask])
    const task = judgeTask(planTask(lesson, printTask), {
      starter: done('failed', { hintShown: 'Print the word hello.' }),
      complete: done('passed'),
    })
    const report = buildReadyReport({
      lesson,
      validation: validateAsPublished(lesson),
      assets: { status: 'pass', checked: 0, broken: [], notChecked: [] },
      tasks: [task],
    })
    expect(task.status).toBe('pass')
    expect(task.hints).toEqual([
      expect.objectContaining({
        hint: 'Print the word hello.',
        status: 'shown',
        seenIn: ['starter'],
      }),
    ])
    expect(report.result).toBe('ready')
    expect(report.exitCode).toBe(0)
  })

  it('fails a quiz whose own answer is marked wrong', () => {
    // The answer names an option the quiz no longer offers: no child can ever pick it.
    const quiz = {
      id: 20,
      title: 'Which prints?',
      taskType: 'quiz',
      quizType: 'multiple_choice',
      options: [
        { id: 'a', text: 'print' },
        { id: 'b', text: 'input' },
      ],
      check: { type: 'answer_equals', value: 'c' },
    }
    const task = judgeTask(planTask(pythonLesson([quiz]), quiz))
    expect(task.status).toBe('fail')
    expect(task.checks.find((c) => c.name === 'model answer passes').status).toBe('fail')
  })

  it('fails an activity that is already passed before the child does anything', () => {
    // Make 0 in binary: every bit starts at 0, so the task is done before the child starts.
    const zero = {
      id: 22,
      title: 'Make zero',
      taskType: 'activity',
      activityType: 'binary',
      mode: 'make_number',
      bits: 8,
      items: [{ id: 'z', target: 0 }],
    }
    const lesson = pythonLesson([zero])
    expect(validateAsPublished(lesson).status).toBe('pass')
    const task = judgeTask(planTask(lesson, zero))
    expect(task.status).toBe('fail')
    expect(task.checks.find((c) => c.name === 'untouched activity does not pass')).toMatchObject({
      status: 'fail',
      detail: expect.stringMatching(/before the child does anything/),
    })
  })

  it('fails a code_arrange task whose model arrangement fails its check', () => {
    const arrange = {
      id: 21,
      title: 'Arrange hello',
      taskType: 'code_arrange',
      moduleType: 'python',
      lines: [{ id: 'l1', parts: [{ type: 'slot', id: 's1', code: 'print("hi")' }] }],
      distractors: [{ id: 'd1', code: 'input("hi")' }],
      check: { type: 'output', operator: 'contains', value: 'hello' },
    }
    const lesson = { ...pythonLesson([arrange]), type: 'composed' }
    const plan = planTask(lesson, arrange)
    expect(plan.status).toBeUndefined()
    expect(plan.runs).toEqual([
      expect.objectContaining({ role: 'complete', code: 'print("hi")', expect: 'pass' }),
    ])
    const task = judgeTask(plan, { complete: done('failed') })
    expect(task.status).toBe('fail')
    expect(task.checks[0]).toMatchObject({ name: 'model arrangement passes', status: 'fail' })
  })

  it('fails a Support stage that already passes: offering it hands over the answer', () => {
    const withSupport = {
      ...printTask,
      codeStages: [
        ...printTask.codeStages,
        { role: 'support', label: 'Nearly there', code: 'print("hello")\n' },
      ],
    }
    const plan = planTask(pythonLesson([withSupport]), withSupport)
    expect(plan.runs.map((r) => [r.key, r.expect])).toEqual([
      ['starter', 'not_pass'],
      ['complete', 'pass'],
      ['support:2', 'not_pass'],
    ])
    const task = judgeTask(plan, {
      starter: done('failed', { hintShown: 'Print the word hello.' }),
      complete: done('passed'),
      'support:2': done('passed'),
    })
    expect(task.status).toBe('fail')
    const support = task.checks.find(
      (c) => c.name.endsWith('does not pass') && c.role === 'support'
    )
    expect(support).toMatchObject({ status: 'fail', name: 'Support: Nearly there does not pass' })
    expect(support.detail).toMatch(/hands the child the answer/)
  })

  it('fails a Run Tests task whose model answer fails its tests', () => {
    const tests = { ...printTask, tests: [{ id: 't1', inputs: [], check: printTask.check }] }
    const lesson = pythonLesson([tests])
    const task = judgeTask(planTask(lesson, tests), {
      starter: done('failed'),
      complete: done('failed'),
    })
    expect(task.status).toBe('fail')
    expect(task.checks.find((c) => c.name === 'complete code passes').status).toBe('fail')
  })

  it('fails a Submit task whose starter already passes', () => {
    const submit = {
      ...printTask,
      interactionMode: 'submit',
      check: { type: 'code', operator: 'contains', value: 'print' },
    }
    const lesson = pythonLesson([submit])
    const task = judgeTask(planTask(lesson, submit), {
      starter: done('passed'),
      complete: done('passed'),
    })
    expect(task.status).toBe('fail')
    expect(task.checks.find((c) => c.name === 'starter does not pass').status).toBe('fail')
  })
})

describe('quizzes: graded with the quiz’s own grader', () => {
  it("passes every graded quiz type's own default task (the grader round trip holds)", () => {
    for (const def of getQuizActivityDefinitions()) {
      const task = def.defaultTask({ id: 1 })
      const report = judgeTask(planTask(pythonLesson([task]), task))
      if (report.status === 'nothing_to_run' || !def.solutionState) continue
      expect([def.id, report.status, report.checks]).toEqual([def.id, 'pass', expect.any(Array)])
    }
  })

  const mc = {
    id: 30,
    title: 'Pick print',
    taskType: 'quiz',
    quizType: 'multiple_choice',
    options: [
      { id: 'a', text: 'print' },
      { id: 'b', text: 'input' },
    ],
    check: { type: 'answer_equals', value: 'a' },
  }

  it('passes when the model answer passes and a blank answer does not', () => {
    const task = judgeTask(planTask(pythonLesson([mc]), mc))
    expect(task.checks.map((c) => [c.name, c.status])).toEqual([
      ['blank answer does not pass', 'pass'],
      ['model answer passes', 'pass'],
    ])
    expect(task.status).toBe('pass')
  })

  it('judges fill-in-the-gaps answers', () => {
    const gaps = {
      id: 31,
      title: 'Fill',
      taskType: 'quiz',
      quizType: 'fill_blank',
      text: 'Use ___ to show text.',
      blanks: [{ id: 'b1', answer: 'print' }],
      distractors: [{ id: 'd1', text: 'input' }],
    }
    expect(judgeTask(planTask(pythonLesson([gaps]), gaps)).status).toBe('pass')
  })

  it('fails a fill-in-the-gaps quiz with more blanks than ___ gaps (one can never be filled)', () => {
    const gaps = {
      id: 34,
      title: 'Fill',
      taskType: 'quiz',
      quizType: 'fill_blank',
      text: 'Use ___ to show text.',
      blanks: [
        { id: 'b1', answer: 'print' },
        { id: 'b2', answer: 'input' },
      ],
    }
    const task = judgeTask(planTask(pythonLesson([gaps]), gaps))
    expect(task.status).toBe('fail')
    const check = task.checks.find((c) => c.name === 'every blank has a gap')
    expect(check).toMatchObject({
      status: 'fail',
      detail: expect.stringMatching(/2 blanks.*1 ___/),
    })
    // A gap in inline code and in a code block counts, as the student view draws them.
    const inCode = { ...gaps, id: 35, text: 'Use `___("hi")` then:\n```python\nx = ___()\n```' }
    expect(judgeTask(planTask(pythonLesson([inCode]), inCode)).status).toBe('pass')
  })

  it('accepts a numeric answer for an option id written as a number', () => {
    const numbered = {
      ...mc,
      id: 36,
      options: [
        { id: '1', text: 'print' },
        { id: '2', text: 'input' },
      ],
      check: { type: 'answer_equals', value: 1 },
    }
    expect(validateAsPublished(pythonLesson([numbered])).status).toBe('pass')
    const task = judgeTask(planTask(pythonLesson([numbered]), numbered))
    expect(task.checks.map((c) => [c.name, c.status])).toEqual([
      ['blank answer does not pass', 'pass'],
      ['model answer passes', 'pass'],
    ])
  })

  it('has nothing to judge on an ungraded quiz, and does not guess a typed answer', () => {
    const poll = { ...mc, id: 32, quizType: 'poll', check: undefined }
    expect(planTask(pythonLesson([poll]), poll).status).toBe('nothing_to_run')
    const typed = {
      id: 33,
      title: 'Name it',
      taskType: 'quiz',
      quizType: 'short_answer',
      check: { type: 'answer_equals', value: 'print' },
    }
    const plan = planTask(pythonLesson([typed]), typed)
    expect(plan.status).toBe('not_checked')
    expect(plan.reason).toMatch(/model answer/)
  })
})

describe('activities: marked with the activity’s own grader, never called passed', () => {
  const report = (lesson, tasks) =>
    buildReadyReport({
      lesson,
      validation: validateAsPublished(lesson),
      assets: { status: 'pass', checked: 0, broken: [], notChecked: [] },
      tasks,
    })

  it("judges every activity's own default task, and leaves playing it to be tried by hand", () => {
    for (const def of getGalleryActivityDefinitions()) {
      const task = { ...def.defaultTask(), id: 1, title: def.label }
      const judged = judgeTask(planTask(pythonLesson([task]), task))
      expect([def.id, judged.checks.map((c) => [c.name, c.status])]).toEqual([
        def.id,
        [
          ['untouched activity does not pass', 'pass'],
          ['model answer passes', 'pass'],
          ['played on its own screen', 'not_checked'],
        ],
      ])
      // Its screen (keys, drags, a game) is not played, so the task is never called passed.
      expect(judged.status).toBe('not_checked')
      const lessonReport = report(pythonLesson([task]), [judged])
      expect(lessonReport.result).toBe('not_fully_checked')
      expect(lessonReport.summary.passed).toBe(0)
    }
  })

  it('fails an activity whose marking stops with an error', () => {
    const add = {
      id: 2,
      title: 'Add',
      taskType: 'activity',
      activityType: 'binary',
      mode: 'add',
      items: [{ id: 's' }],
    }
    const task = judgeTask(planTask(pythonLesson([add]), add))
    expect(task.status).toBe('fail')
    expect(task.checks[0].detail).toMatch(/^grading stopped/)
  })

  it('does not judge an activity this app does not know', () => {
    const odd = { id: 3, title: 'Odd', taskType: 'activity', activityType: 'not_built_yet' }
    const plan = planTask(pythonLesson([odd]), odd)
    expect(plan.status).toBe('not_checked')
    expect(plan.reason).toMatch(/not one this app knows/)
  })
})

describe('code_arrange: the model arrangement runs as the host module’s code', () => {
  const indent = {
    id: 40,
    title: 'Square',
    taskType: 'code_arrange',
    moduleType: 'turtle',
    arrangeMode: 'indent',
    lines: [
      { id: 'L1', code: 'import turtle', depth: 0, locked: true },
      { id: 'L2', code: 'for side in range(4):', depth: 0, locked: true },
      { id: 'L3', code: 'turtle.forward(100)', depth: 1 },
      { id: 'L4', code: 'turtle.left(90)', depth: 1 },
    ],
    check: { type: 'turtle_segment_count', operator: 'equals', value: '4' },
  }
  const composed = (task) => ({ ...pythonLesson([task]), type: 'composed' })

  it('runs the start depths (must not pass) and the model depths (must pass) in indent mode', () => {
    const plan = planTask(composed(indent), indent)
    expect(plan.module).toBe('turtle')
    expect(plan.runs.map((r) => [r.role, r.expect, r.code])).toEqual([
      [
        'starter',
        'not_pass',
        'import turtle\nfor side in range(4):\nturtle.forward(100)\nturtle.left(90)',
      ],
      [
        'complete',
        'pass',
        'import turtle\nfor side in range(4):\n    turtle.forward(100)\n    turtle.left(90)',
      ],
    ])
    const task = judgeTask(plan, { starter: done('failed'), complete: done('passed') })
    expect(task.status).toBe('pass')
  })

  it('runs a Support stage on an arrangement: it must not pass the checks', () => {
    const withSupport = {
      ...indent,
      codeStages: [
        {
          role: 'support',
          label: 'Nearly',
          code: 'import turtle\nfor side in range(4):\n    turtle.forward(100)\n    turtle.left(90)',
        },
      ],
    }
    const plan = planTask(composed(withSupport), withSupport)
    expect(plan.runs.map((r) => [r.key, r.expect])).toEqual([
      ['starter', 'not_pass'],
      ['complete', 'pass'],
      ['support:0', 'not_pass'],
    ])
    const task = judgeTask(plan, {
      starter: done('failed'),
      complete: done('passed'),
      'support:0': done('passed'),
    })
    expect(task.status).toBe('fail')
    expect(task.checks.find((c) => c.role === 'support').detail).toMatch(/hands the child/)
  })

  it('treats an indent arrangement checked only by run_attempted as run and read', () => {
    const runAttempted = { ...indent, id: 42, check: { type: 'run_attempted' } }
    const plan = planTask(composed(runAttempted), runAttempted)
    // Any run passes, so the start depths are not expected to fail; the model is run for errors.
    expect(plan.runs.map((r) => [r.role, r.expect])).toEqual([['complete', 'runs_clean']])
    expect(judgeTask(plan, { complete: done('passed') }).status).toBe('pass')
    // requireSuccess: an error fails the run, so the start depths must still not pass.
    const strict = { ...indent, id: 43, check: { type: 'run_attempted', requireSuccess: true } }
    expect(planTask(composed(strict), strict).runs.map((r) => r.expect)).toEqual([
      'not_pass',
      'pass',
    ])
  })

  it('carries the model arrangement into a task that carries code from an arrangement', () => {
    const next = {
      id: 44,
      title: 'Then',
      moduleType: 'turtle',
      carryCodeFrom: 40,
      codeStages: [{ role: 'complete', label: 'Complete', code: 'import turtle\n' }],
      check: { type: 'turtle_segment_count', operator: 'equals', value: '8' },
    }
    const plan = planTask(composed(indent), next)
    const starter = plan.runs.find((r) => r.role === 'starter')
    expect(starter.skip).toBeUndefined()
    expect(starter.code).toMatch(/^ {4}turtle\.forward\(100\)$/m)
    expect(starter.note).toMatch(/model arrangement/)
  })

  it('reports an HTML arrangement as not checked (a frozen module)', () => {
    const html = { ...indent, id: 41, moduleType: 'html', arrangeMode: undefined }
    expect(planTask(composed(html), html).status).toBe('not_checked')
  })
})

describe('validateAsPublished', () => {
  it('runs the full rules on a Draft (the draft flag is ignored)', () => {
    // A Draft skips the check rules, so this broken setupCode validates clean as a Draft.
    const broken = pythonLesson([{ ...printTask, intent: 'Print.', setupCode: 'x = (\n' }], {
      draft: true,
    })
    const result = validateAsPublished(broken)
    expect(result.status).toBe('fail')
    expect(result.wasDraft).toBe(true)
    expect(result.errors.join('\n')).toMatch(/setupCode has a syntax problem/)
  })

  it('passes a valid lesson', () => {
    expect(validateAsPublished(pythonLesson([printTask])).status).toBe('pass')
  })
})

describe('collectAssetRefs', () => {
  it('finds Markdown images, img src and URL fields, but not code', () => {
    const lesson = pythonLesson(
      [
        {
          ...printTask,
          instructions:
            'Look: ![a cat](https://storage.test/cat.png) and <img src="https://storage.test/dog.png">',
          explainer:
            '![logo](/assets/logo.png) ![local](cat.png) ![inline](data:image/png;base64,AA)',
          starterCode: 'print("https://example.test/not-an-asset.png")\n',
        },
      ],
      {
        storageAssets: [{ name: 'cat.png', url: 'https://storage.test/cat.png' }],
        assetsPath: '/assets/ready-demo/',
      }
    )
    const refs = collectAssetRefs(lesson, { base: BASE })
    const urls = refs.map((r) => r.url)
    expect(urls).toContain('https://storage.test/cat.png')
    expect(urls).toContain('https://storage.test/dog.png')
    expect(urls).toContain('https://example.test/editor/assets/logo.png')
    expect(urls).not.toContain('https://example.test/not-an-asset.png')
    // A folder is not a file to fetch.
    expect(urls.some((u) => u?.endsWith('/'))).toBe(false)
    // One entry per URL, listing every place it is used.
    const cat = refs.find((r) => r.url === 'https://storage.test/cat.png')
    expect(cat.where).toEqual(expect.arrayContaining(['task 1 instructions', 'storageAssets']))
    // A relative path can't be checked from here: it is reported, not guessed.
    const local = refs.find((r) => r.ref === 'cat.png')
    expect(local.url).toBeNull()
    expect(local.reason).toMatch(/relative/)
    expect(refs.some((r) => r.ref?.startsWith('data:'))).toBe(false)
  })
})

describe('checkAssets', () => {
  it('reports broken URLs and unresolvable refs', async () => {
    const refs = [
      { url: 'https://storage.test/ok.png', where: ['task 1 instructions'] },
      { url: 'https://storage.test/gone.png', where: ['task 2 explainer'] },
      { url: null, ref: 'cat.png', where: ['task 3 explainer'], reason: 'relative path' },
    ]
    const fetchImpl = async (url) => ({
      ok: url.endsWith('ok.png'),
      status: url.endsWith('ok.png') ? 206 : 404,
    })
    const result = await checkAssets(refs, { fetchImpl })
    expect(result.status).toBe('fail')
    expect(result.checked).toBe(2)
    expect(result.broken).toEqual([
      expect.objectContaining({ url: 'https://storage.test/gone.png', status: 404 }),
    ])
    expect(result.notChecked).toEqual([expect.objectContaining({ ref: 'cat.png' })])
  })

  it('tries a busy server (408, 429, 5xx, no answer) once more, never a 404', async () => {
    const answers = { 'https://s.test/busy.png': [503, 206], 'https://s.test/down.png': [500, 502] }
    const calls = []
    const fetchImpl = async (url) => {
      calls.push(url)
      const status = (answers[url] ?? [404]).shift()
      return { ok: status === 206, status }
    }
    const refs = ['busy', 'down', 'gone'].map((n) => ({
      url: `https://s.test/${n}.png`,
      where: [],
    }))
    const result = await checkAssets(refs, { fetchImpl })
    expect(result.broken.map((b) => [b.url, b.status]).sort()).toEqual([
      ['https://s.test/down.png', 502],
      ['https://s.test/gone.png', 404],
    ])
    expect(calls.filter((u) => u.endsWith('gone.png'))).toHaveLength(1)
  })

  it('is not_checked (never pass) when only unresolvable refs exist', async () => {
    const result = await checkAssets(
      [{ url: null, ref: 'cat.png', where: ['task 1'], reason: 'relative path' }],
      { fetchImpl: async () => ({ ok: true, status: 200 }) }
    )
    expect(result.status).toBe('not_checked')
  })
})

describe('planTask', () => {
  it('runs Python and Turtle code tasks in the browser', () => {
    const plan = planTask(pythonLesson([printTask]), printTask)
    expect(plan.runs.map((r) => r.role)).toEqual(['starter', 'complete'])
    expect(plan.status).toBeUndefined()
  })

  it('reports frozen modules as not checked, building nothing for them', () => {
    const html = { id: 2, title: 'Page', starterFiles: [{ name: 'index.html', content: '<p>' }] }
    const lesson = { ...pythonLesson([html]), type: 'html' }
    const plan = planTask(lesson, html)
    expect(plan.status).toBe('not_checked')
    expect(plan.reason).toMatch(/frozen/)
    expect(plan.runs).toEqual([])
  })

  it('has nothing to run on an information task', () => {
    const info = { id: 3, title: 'Read me', taskType: 'information', instructions: 'Hi' }
    expect(planTask(pythonLesson([info]), info).status).toBe('nothing_to_run')
  })

  it('does not guess input() answers', () => {
    const ask = {
      ...printTask,
      id: 4,
      codeStages: [
        { role: 'starter', label: 'Starter', code: 'name = input("Name?")\n' },
        {
          role: 'complete',
          label: 'Complete',
          code: 'name = input("Name?")\nprint("hello", name)\n',
        },
      ],
      starterCode: 'name = input("Name?")\n',
    }
    const plan = planTask(pythonLesson([ask]), ask)
    expect(plan.runs.every((r) => r.skip)).toBe(true)
    const task = judgeTask(plan, {})
    expect(task.status).toBe('not_checked')
    expect(task.checks[0].reason).toMatch(/input\(\)/)
  })

  it('expects the starter of a run-and-read task to pass', () => {
    const demo = {
      ...printTask,
      id: 9,
      starterCode: 'print("hello")\n',
      codeStages: [{ role: 'starter', label: 'Starter', code: 'print("hello")\n' }],
      completeCode: 'print("hello")  \n',
    }
    const plan = planTask(pythonLesson([demo]), demo)
    expect(plan.runs).toEqual([expect.objectContaining({ role: 'starter', expect: 'pass' })])
    const task = judgeTask(plan, { starter: done('passed') })
    expect(task.checks[0]).toMatchObject({ name: 'starter passes (run and read)', status: 'pass' })

    const runAttempted = { ...printTask, id: 10, check: { type: 'run_attempted' } }
    expect(planTask(pythonLesson([runAttempted]), runAttempted).runs[0].expect).toBe('pass')
  })

  const predict = {
    ...printTask,
    id: 8,
    starterCode: 'x = 3\nprint(x)\n',
    codeStages: [
      { role: 'starter', label: 'Starter', code: 'x = 3\nprint(x)\n' },
      { role: 'complete', label: 'Complete', code: 'x = 3\nprint(x)\n' },
    ],
    showVariables: { mode: 'predict', predict: ['x'] },
  }

  it('runs a predict task with Run unlocked when no check marks the predictions', () => {
    const plan = planTask(pythonLesson([predict]), predict)
    expect(plan.runs).toHaveLength(1)
    expect(plan.runs[0]).toMatchObject({ role: 'starter', expect: 'pass', unlockPredict: true })
    expect(plan.runs[0].skip).toBeUndefined()
    expect(plan.runs[0].note).toMatch(/predictions/)
    const task = judgeTask(plan, { starter: done('passed') })
    expect(task.checks[0].note).toMatch(/predictions/)
  })

  it('leaves a predict task whose checks mark the predictions to be checked by hand', () => {
    for (const type of ['variables_predicted', 'types_predicted']) {
      const marked = { ...predict, check: [printTask.check, { type }] }
      const plan = planTask(pythonLesson([marked]), marked)
      expect(plan.runs.length).toBeGreaterThan(0)
      expect(plan.runs.every((r) => /predictions/.test(r.skip) && !r.unlockPredict)).toBe(true)
      expect(judgeTask(plan, {}).status).toBe('not_checked')
    }
  })

  it('never runs a Run task whose checks mark the predictions, even with Run unlocked', () => {
    for (const type of ['variables_predicted', 'types_predicted', 'runs_predicted']) {
      const marked = {
        ...predict,
        showVariables: { ...predict.showVariables, lockRun: false },
        check: [printTask.check, { type }],
      }
      const plan = planTask(pythonLesson([marked]), marked)
      expect(plan.runs.length).toBeGreaterThan(0)
      expect(plan.runs.every((r) => /child's predictions|mark the child/.test(r.skip))).toBe(true)
      expect(judgeTask(plan, {}).status).toBe('not_checked')
    }
  })

  // Neither Run Tests nor Run on a task with tests shows a task.check or after-run feedback hint
  // (useStudentCodeState handleRunTests, runJudge.js hasTests).
  it('notes, without blocking ready, hints a Run Tests task can never show', () => {
    const tests = {
      ...printTask,
      id: 5,
      tests: [{ id: 't1', inputs: [], check: printTask.check }],
      feedbackChecks: [
        { type: 'code', operator: 'contains', value: 'while', hint: 'No loop needed.' },
      ],
    }
    const lesson = pythonLesson([tests])
    const task = judgeTask(planTask(lesson, tests), {
      starter: done('failed'),
      complete: done('passed'),
    })
    expect(task.status).toBe('pass')
    expect(task.hints.map((h) => [h.source, h.status])).toEqual([
      ['check[0]', 'never_shown'],
      ['feedbackChecks[0]', 'never_shown'],
    ])
    expect(task.hints[0].reason).toMatch(/Run Tests/)
    const report = buildReadyReport({
      lesson,
      validation: validateAsPublished(lesson),
      assets: { status: 'pass', checked: 0, broken: [], notChecked: [] },
      tasks: [task],
    })
    expect(report.result).toBe('ready')
    expect(formatReadySummary(report).join(' | ')).toMatch(/Task 5 .*2 hint\(s\) no child will see/)
  })

  it('still looks for an on-idle hint on a Run Tests task (it shows while the child types)', () => {
    const tests = {
      ...printTask,
      id: 5,
      tests: [{ id: 't1', inputs: [], check: printTask.check }],
      feedbackChecks: [
        { type: 'code', operator: 'contains', value: 'while', hint: 'No loop.', show: 'on_idle' },
      ],
    }
    const task = judgeTask(planTask(pythonLesson([tests]), tests), {
      starter: done('failed'),
      complete: done('passed'),
    })
    expect(task.hints.find((h) => h.hint === 'No loop.').status).toBe('not_checked')
    expect(task.status).toBe('not_checked')
  })

  it('leaves run-count predictions with no name-tag panel to be checked by hand', () => {
    const counts = {
      ...printTask,
      id: 9,
      runCounts: 'predict',
      codeStages: [
        { role: 'starter', label: 'Starter', code: 'for i in range(3):\n    #@count\n    x = i\n' },
        {
          role: 'complete',
          label: 'Complete',
          code: 'for i in range(3):\n    x = i\n    print("hello")\n',
        },
      ],
    }
    const plan = planTask(pythonLesson([counts]), counts)
    expect(plan.runs.every((r) => /predict/.test(r.skip) && !r.unlockPredict)).toBe(true)
  })

  it('runs input() code with the answers given (--inputs), per task or per run', () => {
    const ask = {
      ...printTask,
      id: 4,
      codeStages: [
        { role: 'starter', label: 'Starter', code: 'name = input("Name?")\n' },
        {
          role: 'complete',
          label: 'Complete',
          code: 'name = input("Name?")\nprint("hello", name)\n',
        },
      ],
    }
    const lesson = pythonLesson([ask])
    const [plan] = planTasks(lesson, { inputs: { 4: ['Ava'] } })
    expect(plan.runs.map((r) => [r.skip, r.inputs])).toEqual([
      [undefined, ['Ava']],
      [undefined, ['Ava']],
    ])
    const perRun = planTask(lesson, ask, { inputs: { complete: ['Ben'] } })
    expect(perRun.runs[0].skip).toMatch(/--inputs/)
    expect(perRun.runs[1].inputs).toEqual(['Ben'])
  })

  it('presses Run Tests on a Python tests task; each test gives its own input() answers', () => {
    const tests = {
      ...printTask,
      id: 5,
      check: undefined,
      codeStages: [
        { role: 'starter', label: 'Starter', code: 'name = input()\n' },
        { role: 'complete', label: 'Complete', code: 'name = input()\nprint("hello", name)\n' },
      ],
      tests: [{ id: 't1', inputs: [{ name: 'name', value: 'Ava' }], check: printTask.check }],
    }
    const plan = planTask(pythonLesson([tests]), tests)
    expect(plan.status).toBeUndefined()
    expect(plan.runs.map((r) => [r.role, r.expect, r.press, r.skip])).toEqual([
      ['starter', 'not_pass', 'tests', undefined],
      ['complete', 'pass', 'tests', undefined],
    ])
  })

  it('presses Submit on a Python submit task, which runs nothing (no setup to judge)', () => {
    const codeCheck = { type: 'code', operator: 'contains', value: 'print' }
    const submit = {
      ...printTask,
      id: 6,
      interactionMode: 'submit',
      setupCode: 'x = 1\n',
      check: codeCheck,
    }
    const plan = planTask(pythonLesson([submit]), submit)
    expect(plan.runs.map((r) => [r.role, r.expect, r.press])).toEqual([
      ['starter', 'not_pass', 'submit'],
      ['complete', 'pass', 'submit'],
    ])
    expect(plan.setup).toBe(false)
    // Submit runs nothing, so "runs without an error" is never claimed from it.
    const attempted = { ...submit, check: { type: 'run_attempted' } }
    const runs = planTask(pythonLesson([attempted]), attempted).runs
    expect(runs.find((r) => r.expect === 'runs_clean').skip).toMatch(/Submit runs nothing/)
    // An output check never passes on Submit (no run), so it must not report a false FAIL.
    const reads = { ...submit, check: printTask.check }
    expect(
      planTask(pythonLesson([reads]), reads).runs.every((r) => /never makes/.test(r.skip))
    ).toBe(true)
    const unchecked = { ...submit, check: undefined }
    expect(planTask(pythonLesson([unchecked]), unchecked)).toMatchObject({
      status: 'nothing_to_run',
      reason: expect.stringMatching(/tutor/),
    })
  })

  it('still reports Turtle tests and submit tasks as not checked (no such buttons there)', () => {
    const tests = { ...printTask, id: 5, tests: [{ id: 't1', inputs: [], check: printTask.check }] }
    const submit = { ...printTask, id: 6, interactionMode: 'submit' }
    const lesson = { ...pythonLesson([tests, submit]), type: 'turtle' }
    expect(planTask(lesson, tests).status).toBe('not_checked')
    expect(planTask(lesson, submit).status).toBe('not_checked')
  })

  it('needs complete code to prove the checks can pass', () => {
    const noComplete = { ...printTask, id: 7, codeStages: [printTask.codeStages[0]] }
    const plan = planTask(pythonLesson([noComplete]), noComplete)
    const task = judgeTask(plan, { starter: done('failed') })
    const complete = task.checks.find((c) => c.name === 'complete code passes')
    expect(complete.status).toBe('not_checked')
    expect(complete.reason).toMatch(/no complete code/)
    expect(task.status).toBe('not_checked')
  })

  it('walks into groups', () => {
    const lesson = pythonLesson([{ type: 'group', title: 'G', subtasks: [printTask] }])
    expect(planTasks(lesson).map((p) => p.id)).toEqual([1])
  })
})

describe('judgeTask', () => {
  it('fails when the complete code does not pass, with the hint the child would see', () => {
    const task = judgeTask(planTask(pythonLesson([printTask]), printTask), {
      starter: done('failed'),
      complete: done('failed', { hintShown: 'Print the word hello.' }),
    })
    const complete = task.checks.find((c) => c.name === 'complete code passes')
    expect(complete.status).toBe('fail')
    expect(complete.detail).toMatch(/Print the word hello/)
  })

  it('fails when setupCode breaks', () => {
    const withSetup = { ...printTask, setupCode: 'x = (\n' }
    const task = judgeTask(planTask(pythonLesson([withSetup]), withSetup), {
      starter: done('failed', { output: SETUP_ERROR_TEXT, setupError: true }),
      complete: done('failed', { output: SETUP_ERROR_TEXT, setupError: true }),
    })
    expect(task.checks.find((c) => c.name === 'setup runs clean').status).toBe('fail')
    expect(task.status).toBe('fail')
  })

  it('reports a run with no verdict as not checked, never a pass', () => {
    const task = judgeTask(planTask(pythonLesson([printTask]), printTask), {
      starter: done(null),
      complete: done(null),
    })
    expect(task.status).toBe('not_checked')
  })

  it('lists hints no run showed as not checked', () => {
    const withNudge = {
      ...printTask,
      feedbackChecks: [
        { type: 'code', operator: 'contains', value: 'while', hint: 'Use print, not a loop.' },
      ],
    }
    const task = judgeTask(planTask(pythonLesson([withNudge]), withNudge), {
      starter: done('failed', { hintShown: 'Print the word hello.' }),
      complete: done('passed'),
    })
    const nudge = task.hints.find((h) => h.hint === 'Use print, not a loop.')
    expect(nudge.status).toBe('not_checked')
    expect(task.status).toBe('not_checked')
  })
})

describe('Scratch tasks: block checks judged on each stage', () => {
  const stack = (...opcodes) =>
    opcodes.reduceRight(
      (next, type) => ({ type, ...(next ? { next: { block: next } } : {}) }),
      null
    )
  const blocksFor = (...stacks) => ({ sprite1: { blocks: { blocks: stacks } } })
  const scratchTask = (overrides = {}) => ({
    id: 7,
    title: 'Move the rocket',
    sprites: [{ id: 'sprite1', name: 'Rocket' }],
    starterBlocks: blocksFor(stack('event_whenflagclicked', 'motion_turnright')),
    completeBlocks: blocksFor(stack('event_whenflagclicked', 'motion_movesteps')),
    check: [{ type: 'block_used', opcode: 'motion_movesteps', hint: 'Use a move block.' }],
    feedbackChecks: [
      { type: 'block_used', opcode: 'motion_turnright', hint: 'Remove the turn block.' },
    ],
    ...overrides,
  })
  const lesson = (task) => ({
    id: 's',
    type: 'scratch',
    title: 'S',
    description: 'd',
    tasks: [task],
  })

  it('passes when the starter fails and the complete blocks pass, with hints found', () => {
    const task = scratchTask()
    const report = judgeTask(planTask(lesson(task), task))
    expect(report.method).toBe('blocks')
    expect(report.checks.map((c) => [c.name, c.status])).toEqual([
      ['starter does not pass', 'pass'],
      ['complete blocks pass', 'pass'],
    ])
    expect(report.hints.map((h) => [h.hint, h.status])).toEqual([
      ['Use a move block.', 'shown'],
      ['Remove the turn block.', 'shown'],
    ])
    expect(report.status).toBe('pass')
  })

  it('fails a starter that already passes', () => {
    const task = scratchTask({
      starterBlocks: blocksFor(stack('event_whenflagclicked', 'motion_movesteps', 'looks_say')),
    })
    const report = judgeTask(planTask(lesson(task), task))
    expect(report.status).toBe('fail')
    expect(report.checks[0].detail).toMatch(/already pass/)
  })

  it('fails a Support stage whose blocks already pass', () => {
    const task = scratchTask({
      codeStages: [
        {
          role: 'support',
          label: 'Hint',
          blocks: blocksFor(stack('event_whenflagclicked', 'motion_movesteps')),
        },
      ],
    })
    const report = judgeTask(planTask(lesson(task), task))
    const support = report.checks.find((c) => c.name === 'support:Hint does not pass')
    expect(support).toMatchObject({ status: 'fail', detail: expect.stringMatching(/answer/) })
    expect(report.status).toBe('fail')
  })

  it('reports run-time checks as not checked', () => {
    const task = scratchTask({
      check: [{ type: 'sprite_property', property: 'x', operator: 'greater_than', value: 5 }],
      feedbackChecks: [],
    })
    const report = judgeTask(planTask(lesson(task), task))
    expect(report.status).toBe('not_checked')
    expect(report.checks.find((c) => c.name === 'complete blocks pass').reason).toMatch(/run/)
  })

  it('never says block checks passed when only run-time checks were left to judge', () => {
    const task = scratchTask({
      check: [{ type: 'sprite_property', property: 'x', operator: 'greater_than', value: 5 }],
      feedbackChecks: [],
      codeStages: [
        {
          role: 'support',
          label: 'Hint',
          blocks: blocksFor(stack('event_whenflagclicked', 'motion_movesteps')),
        },
      ],
    })
    const report = judgeTask(planTask(lesson(task), task))
    const support = report.checks.find((c) => c.name === 'support:Hint does not pass')
    expect(support.status).toBe('not_checked')
    expect(support.reason).not.toMatch(/block checks pass/)
    expect(support.reason).toMatch(/only run-time checks/)
    // With a block check that passes as well, that one is named as judged.
    const mixed = scratchTask({
      check: [
        { type: 'block_used', opcode: 'event_whenflagclicked' },
        { type: 'sprite_property', property: 'x', operator: 'greater_than', value: 5 },
      ],
      feedbackChecks: [],
    })
    const starter = judgeTask(planTask(lesson(mixed), mixed)).checks[0]
    expect(starter.reason).toMatch(/block checks pass; run-time checks not judged/)
  })
})

describe('review fixes', () => {
  it('still runs different complete code on a run_attempted task, for errors', () => {
    const task = {
      ...printTask,
      id: 11,
      check: { type: 'run_attempted' },
      codeStages: [
        { role: 'starter', label: 'Starter', code: '' },
        { role: 'complete', label: 'Complete', code: 'print(oops)\n' },
      ],
      starterCode: '',
    }
    const plan = planTask(pythonLesson([task]), task)
    expect(plan.runs.map((r) => [r.role, r.expect])).toEqual([
      ['starter', 'pass'],
      ['complete', 'runs_clean'],
    ])
    const report = judgeTask(plan, {
      starter: done('passed'),
      complete: done('passed', { runError: true, output: 'NameError' }),
    })
    expect(report.status).toBe('fail')
  })

  it('judges a Scratch task with no starter blocks on an empty workspace', () => {
    const task = {
      id: 12,
      title: 'Blank start',
      sprites: [{ id: 'sprite1', name: 'Cat' }],
      completeBlocks: { sprite1: { blocks: { blocks: [{ type: 'motion_movesteps' }] } } },
      check: [{ type: 'block_used', opcode: 'motion_movesteps' }],
    }
    const lesson = { id: 's', type: 'scratch', title: 'S', description: 'd', tasks: [task] }
    const report = judgeTask(planTask(lesson, task))
    expect(report.checks[0]).toMatchObject({ name: 'starter does not pass', status: 'pass' })
    expect(report.status).toBe('pass')
  })

  it('never fetches assetsPath, with or without a trailing slash', () => {
    const lesson = pythonLesson([printTask], { assetsPath: '/lesson-assets/pets' })
    expect(collectAssetRefs(lesson, { base: BASE })).toEqual([])
  })

  it('matches a hint with a Markdown link by its text', () => {
    const task = {
      ...printTask,
      check: { ...printTask.check, hint: 'Look at [print](https://docs.python.org).' },
    }
    const report = judgeTask(planTask(pythonLesson([task]), task), {
      starter: done('failed', { hintShown: 'Look at print.' }),
      complete: done('passed'),
    })
    expect(report.hints[0].status).toBe('shown')
  })

  it('finds a carryCodeFrom task whose id is written as text', () => {
    // Task 2's complete code is task 1's, so a child carrying task 1's work starts with the
    // answer: that is "starter already passes", never a run-and-read task.
    const second = { ...printTask, id: 2, carryCodeFrom: '1' }
    const plan = planTask(pythonLesson([printTask, second]), second)
    expect(plan.runs[0].expect).toBe('not_pass')
    expect(plan.runs[0]).toMatchObject({
      code: 'print("hello")\n',
      note: expect.stringMatching(/carried/),
    })
  })

  it('counts an empty file (416) as there', async () => {
    const result = await checkAssets([{ url: 'https://storage.test/empty.txt', where: ['x'] }], {
      fetchImpl: async () => ({ ok: false, status: 416 }),
    })
    expect(result.status).toBe('pass')
  })
})
