// Every way work is replaced from outside (the child's Reset, stage and solution; Send to all; a
// tutor's edit), for every code module, in every situation: what is on screen, what is saved as the
// task's own work, and what a reload then opens. The one rule is persistRestoredWork
// (useStudentCodeState.js); a fresh hook on the same localStorage is a reload.
import { act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ANON,
  actSync,
  fileKey,
  makeSession,
  mockHtmlPreview,
  mockModuleRun,
  personalSandboxFileKey,
  personalSandboxKey,
  readStored,
  renderStudentCodeState,
  taskKey,
} from '../../../test/studentCodeStateHarness'
import {
  arcadeLesson,
  htmlLesson,
  normalisedArcadeDesign,
  pythonLesson,
  turtleLesson,
} from '../../../test/fixtures/studentCodeStateLessons'

const inbox = vi.hoisted(() => ({ read: async () => null }))

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)
vi.mock('../../../shared/roster/crossLessonCarryService', async (importOriginal) => ({
  ...(await importOriginal()),
  readCarryInbox: (...args) => inbox.read(...args),
}))

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

// ── The modules: each piece of work is written as one string (both files, or code | design). ──

const codeOf = (record) => record?.code ?? null
const designed = (code, design) => `${code} | ${design?.sprites?.[0]?.id ?? 'none'}`
const bothFiles = (read) => {
  const [html, css] = ['index.html', 'style.css'].map(read)
  return html == null && css == null ? null : `${html} | ${css}`
}
const stringModule = (make) => ({
  make,
  hasCarry: true,
  works: {
    starter: 'print("start")',
    stage: '# stage 0',
    complete: 'print("hi")',
    solution: 'print("hi")  # complete stage', // the child's own Show solution
    sandbox: '# sandbox starter',
    mine: 'mine',
    newest: 'newest',
    carried: 'carried',
    pushed: 'pushed',
    tutor: 'tutor',
  },
  // Reset in a tutor's sandbox goes back to what the tutor sent, or the lesson's sandbox starter.
  sandboxReset: (pushed) => (pushed ? 'pushed' : 'sandbox'),
  screen: (h) => h.result.current.code,
  saved: (taskId) => codeOf(readStored(taskKey(taskId))),
  savedSandbox: () => codeOf(readStored(personalSandboxKey())),
  type: (h, text) => h.result.current.handleCodeChange(text),
  echo: (h) => h.result.current.handleCodeChange(h.result.current.code),
  // What the watching tutor was last sent (Arcade: its code; the design has its own mirror).
  sent: (h) => h.writers.writeStudentCode.mock.lastCall?.[1],
  seen: (h) => h.result.current.code,
  inbox: { kind: 'code', code: 'carried' },
  push: { sandboxCode: 'pushed', sandboxCodePushedAt: 9 },
  edit: { teacherEditApplyCode: 'tutor' },
})

const MODULES = {
  python: stringModule(pythonLesson),
  turtle: stringModule(turtleLesson),
  arcade: {
    ...stringModule(arcadeLesson),
    hasCarry: false,
    works: {
      starter: 'player = 1 | starter',
      stage: '# arcade stage 0 | stage0',
      complete: 'player = 2 | complete',
      solution: 'player = 2 | complete',
      sandbox: '# arcade sandbox | none',
      mine: 'mine | mine',
      newest: 'newest | newest',
      pushed: 'pushed | mine', // a push keeps the design on screen
      tutor: 'tutor | tutor',
    },
    sandboxReset: () => 'starter',
    screen: (h) => designed(h.result.current.code, h.result.current.arcadeDesign),
    saved: (taskId) => {
      const record = readStored(taskKey(taskId))
      return record && designed(record.code, record.arcadeDesign)
    },
    savedSandbox: () => {
      const record = readStored(personalSandboxKey())
      return record && designed(record.code, record.arcadeDesign)
    },
    type: (h, text) => {
      h.result.current.handleCodeChange(text)
      h.result.current.handleArcadeDesignChange(normalisedArcadeDesign(text))
    },
    edit: {
      teacherEditApplyCode: 'tutor',
      teacherEditApplyArcadeDesign: normalisedArcadeDesign('tutor'),
    },
  },
  html: {
    make: htmlLesson,
    hasCarry: true,
    works: {
      starter: '<p>start</p> | p {}',
      stage: '<p>stage 0</p> | /* stage 0 */',
      complete: '<h1>done</h1> | h1 {}',
      solution: '<h1>done</h1> | h1 {}',
      sandbox: '<p>sandbox</p> | null',
      mine: 'mine | mine',
      newest: 'newest | newest',
      carried: 'carried | carried',
      pushed: 'pushed | pushed',
      tutor: 'tutor | tutor',
    },
    sandboxReset: () => 'starter',
    screen: (h) =>
      bothFiles(
        (name) => h.result.current.files.find((file) => file.name === name)?.content ?? null
      ),
    saved: (taskId) => bothFiles((name) => readStored(fileKey(taskId, name))?.content ?? null),
    savedSandbox: () =>
      bothFiles((name) => readStored(personalSandboxFileKey(name))?.content ?? null),
    type: (h, text) => {
      for (const name of ['index.html', 'style.css'])
        actSync(() => h.result.current.handleFileChange(name, text))
    },
    echo: (h) => h.result.current.handleFileChange('index.html', h.result.current.files[0].content),
    sent: (h) => {
      const files = h.writers.writeStudentFiles.mock.lastCall?.[1]
      return files && `${files['index.html']} | ${files['style.css']}`
    },
    seen: (h) => MODULES.html.screen(h),
    inbox: {
      kind: 'files',
      files: ['index.html', 'style.css'].map((name) => ({ name, content: 'carried' })),
    },
    push: {
      sandboxFiles: { index__dot__html: 'pushed', style__dot__css: 'pushed' },
      sandboxFilesUpdatedAt: 9,
      sandboxCodePushedAt: 9,
    },
    edit: { teacherEditApplyFiles: { index__dot__html: 'tutor', style__dot__css: 'tutor' } },
  },
}

// ── The ways work is replaced: `shows` the work each puts on the screen. ──

const push = (action) => (h) =>
  h.updateStudent({ remoteResetPushedAt: 20, remoteResetAction: action })
const PATHS = {
  Reset: { by: 'child', shows: 'starter', run: (h) => h.result.current.handleResetCode() },
  'Show stage': {
    by: 'child',
    shows: 'stage',
    run: (h) => h.result.current.handleShowCodeStage(0),
  },
  'Show solution': {
    by: 'child',
    shows: 'solution',
    run: (h) => h.result.current.handleShowCompleteCode(),
  },
  'Send to all: starter': { by: 'push', shows: 'starter', run: push('starter') },
  'Send to all: stage': { by: 'push', shows: 'stage', run: push('stage_0') },
  'Send to all: solution': { by: 'push', shows: 'complete', run: push('complete') },
  "the tutor's edit": {
    by: 'edit',
    shows: 'tutor',
    run: (h, mod) => h.updateStudent({ teacherEditAppliedAt: 30, ...mod.edit }),
  },
}

// ── The situations. ──

function lessonFor(mod, { carry = false, sandboxFiles = true } = {}) {
  const lesson = mod.make()
  delete lesson.tasks[1].carryCodeFrom
  if (carry) lesson.tasks[0].carryCodeFromLesson = { lesson: 'lesson-0', task: 't9' }
  if (!sandboxFiles) delete lesson.sandboxStarterFiles
  return lesson
}
/** Opens task 1 as a page load does, with the tutor watching this student. */
async function open(lesson, { phase = 'lesson', ...session } = {}) {
  const h = renderStudentCodeState({
    lesson,
    phase,
    currentTaskId: 't1',
    session: makeSession({
      state: 'active',
      createdAt: 5,
      currentTaskId: 't1',
      activeStudentView: ANON,
      ...session,
    }),
  })
  await act(async () => {})
  return h
}
const moveTo = (h, taskId) => {
  actSync(() => h.result.current.saveCurrentWork())
  h.update({ currentTaskId: taskId })
  h.updateSession({ currentTaskId: taskId })
}
const FOUND = { carryStatus: { [ANON]: { t1: { status: 'found', at: 1 } } } }
const enterSandbox = (h, extra = {}) => {
  h.updateSession({ state: 'sandbox', sandboxEnteredAt: 8, ...extra })
  h.update({ phase: 'sandbox' })
}
const leaveSandbox = (h) => {
  h.updateSession({ state: 'active', sandboxCode: null, sandboxFiles: null })
  h.update({ phase: 'lesson' })
}
const typed = async (mod, lesson, options) => {
  const h = await open(lesson, options)
  actSync(() => mod.type(h, 'mine'))
  return h
}

// `expected(path, mod)`: the screen, the task's save, and what a reload opens (`works` names).
// `after`: what happens next, before the page is closed. `reload`: how the next page finds it.
const all = (work) => ({ screen: work, saved: work, reload: work })
const SITUATIONS = {
  'an ordinary live task': {
    start: (mod) => typed(mod, lessonFor(mod)),
    expected: ({ shows }) => ({ ...all(shows), sent: true }),
  },
  'an older task showing the newest code': {
    start: async (mod) => {
      const h = await typed(mod, lessonFor(mod))
      moveTo(h, 't2')
      actSync(() => mod.type(h, 'newest'))
      moveTo(h, 't1')
      expect(mod.screen(h)).toBe(mod.works.newest)
      return h
    },
    expected: ({ shows }) => all(shows),
    then: (mod) => expect(mod.saved('t2')).toBe(mod.works.newest),
  },
  'a task held for work from an earlier lesson': {
    needsCarry: true,
    start: async (mod) => {
      const h = await open(lessonFor(mod, { carry: true }))
      expect(h.result.current.crossLessonCarry.state).toBe('hold')
      return h
    },
    // No workspace is on screen, so no editor hands anything back. Then the tutor matches them.
    after: async (h, mod, { by }) => {
      actSync(() => h.result.current.saveCurrentWork())
      expect(mod.saved('t1')).toBeNull()
      h.updateSession(FOUND)
      await act(async () => {})
      expect(mod.screen(h)).toBe(mod.works[by === 'edit' ? 'tutor' : 'carried'])
    },
    // The tutor's edit waits for the task to open: it would go with the starter held there.
    expected: ({ by, shows }) =>
      by === 'edit'
        ? { screen: 'starter', saved: 'tutor', reload: 'tutor' }
        : { screen: shows, saved: null, reload: 'carried' },
    reload: (mod) => open(lessonFor(mod, { carry: true }), FOUND),
  },
  'a task showing carried work, untouched': {
    needsCarry: true,
    start: async (mod) => {
      const h = await open(lessonFor(mod, { carry: true }), FOUND)
      expect(mod.screen(h)).toBe(mod.works.carried)
      return h
    },
    expected: ({ shows }) => all(shows),
    reload: (mod) => open(lessonFor(mod, { carry: true }), FOUND),
  },
  "the tutor's sandbox, nothing sent": {
    start: async (mod) => {
      const h = await typed(mod, lessonFor(mod, { sandboxFiles: false }))
      enterSandbox(h)
      expect(mod.screen(h)).toBe(mod.works.mine)
      return h
    },
    // Send to all is for the task, so nothing happens here. The child's own code is on screen until
    // something replaces it, so a tutor's edit of it is the task's work (classroom-behaviours.md).
    expected: ({ by, shows }, mod, name) => {
      if (by === 'push') return all('mine')
      if (by === 'edit') return all('tutor')
      const screen = name === 'Reset' ? mod.sandboxReset(false) : shows
      return { screen, saved: 'mine', reload: 'mine' }
    },
    after: (h, mod) => {
      actSync(() => mod.echo(h))
      actSync(() => h.result.current.saveCurrentWork())
      leaveSandbox(h)
    },
  },
  "the tutor's sandbox, with work sent": {
    start: async (mod) => {
      const h = await typed(mod, lessonFor(mod))
      enterSandbox(h, mod.push)
      expect(mod.screen(h)).toBe(mod.works.pushed)
      return h
    },
    expected: ({ by, shows }, mod, name) => {
      const reset = name === 'Reset' ? mod.sandboxReset(true) : shows
      return { screen: by === 'push' ? 'pushed' : reset, saved: 'mine', reload: 'mine' }
    },
    after: (h, mod) => {
      actSync(() => mod.echo(h))
      actSync(() => h.result.current.saveCurrentWork())
      leaveSandbox(h)
    },
  },
  "the child's own sandbox": {
    start: async (mod) => {
      const h = await typed(mod, lessonFor(mod))
      actSync(() => h.result.current.handleEnterPersonalSandbox())
      expect(mod.screen(h)).toBe(mod.works.sandbox)
      return h
    },
    // Send to all and the edit replace what is on screen there, as before: never the task.
    expected: ({ shows }, mod, name) => ({
      screen: name === 'Reset' ? 'sandbox' : shows,
      saved: 'mine',
      reload: 'mine',
      sandbox: true,
    }),
    after: (h, mod) => {
      actSync(() => mod.echo(h))
      actSync(() => h.result.current.handleLeavePersonalSandbox())
      expect(mod.screen(h)).toBe(mod.works.mine)
    },
  },
  solo: {
    start: (mod) => typed(mod, lessonFor(mod), { phase: 'solo' }),
    // The tutor's edit too: the child was asked (Allow), and the tutor sees them type.
    expected: ({ shows }) => all(shows),
    reload: (mod) => open(lessonFor(mod), { phase: 'solo' }),
  },
  'browser storage full or blocked': {
    start: async (mod) => {
      const h = await typed(mod, lessonFor(mod))
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError')
      })
      return h
    },
    expected: ({ shows }) => ({ screen: shows, sent: true, saved: 'mine', reload: 'mine' }),
    then: () =>
      expect(console.warn).toHaveBeenCalledWith(
        'Failed to save the restored work:',
        expect.any(DOMException)
      ),
  },
}

const cases = Object.entries(SITUATIONS).flatMap(([situation, setting]) =>
  Object.keys(MODULES)
    .filter((name) => !setting.needsCarry || MODULES[name].hasCarry)
    .map((module) => [situation, module])
)

describe.each(cases)('%s: %s', (situation, moduleName) => {
  const mod = MODULES[moduleName]
  const setting = SITUATIONS[situation]

  it.each(Object.keys(PATHS))('%s', async (name) => {
    inbox.read = async () => mod.inbox
    const path = PATHS[name]
    const h = await setting.start(mod)
    const expected = setting.expected(path, mod, name)
    if (path.by === 'child') actSync(() => path.run(h, mod))
    else path.run(h, mod)
    expect(mod.screen(h), 'on screen').toBe(mod.works[expected.screen])
    // The run and its result went with the old code.
    if (expected.screen === path.shows && !expected.sandbox) {
      expect(h.result.current.output).toBe('')
      expect(h.result.current.runStatus).toBeNull()
    }

    if (setting.after) await setting.after(h, mod, path)
    else {
      // The editor hands the new work back, and the class moves on.
      actSync(() => mod.echo(h))
      if (expected.sent) expect(mod.sent(h), 'sent to the tutor').toBe(mod.seen(h))
      actSync(() => h.result.current.saveCurrentWork())
    }
    expect(mod.saved('t1'), 'saved').toBe(expected.saved && mod.works[expected.saved])
    if (expected.sandbox) expect(mod.savedSandbox(), 'own sandbox').toBe(mod.works[expected.screen])
    setting.then?.(mod)
    h.unmount()
    vi.mocked(Storage.prototype.setItem).mockRestore?.()

    const again = await (setting.reload?.(mod) ?? open(lessonFor(mod)))
    expect(mod.screen(again), 'after a reload').toBe(mod.works[expected.reload])
  })
})

// ── Around the rule ──

describe.each(['arcade', 'html'])("%s: Reset in the tutor's empty sandbox", (name) => {
  it('what is typed after it is not the task’s either', async () => {
    const mod = MODULES[name]
    const h = await typed(mod, lessonFor(mod, { sandboxFiles: false }))
    enterSandbox(h)
    actSync(() => h.result.current.handleResetCode())
    actSync(() => mod.type(h, 'newest'))
    expect(mod.saved('t1')).toBe(mod.works.mine)
    leaveSandbox(h)
    expect(mod.screen(h)).toBe(mod.works.mine)
  })
})

describe.each(['python', 'turtle', 'html'])('%s: work carried from an earlier lesson', (name) => {
  const mod = MODULES[name]
  const lesson = () => lessonFor(mod, { carry: true })
  const failures = [
    ['cannot be read', () => Promise.reject(new Error('offline'))],
    ['is empty', async () => null],
  ]

  it.each(failures)('comes back untouched when the inbox %s at a reload', async (_how, read) => {
    inbox.read = async () => mod.inbox
    const first = await open(lesson(), FOUND)
    expect(mod.screen(first)).toBe(mod.works.carried)
    actSync(() => mod.echo(first))
    first.unmount()
    inbox.read = read
    for (let reload = 0; reload < 2; reload += 1) {
      const again = await open(lesson(), FOUND)
      expect(again.result.current.crossLessonCarry.state).toBe('missing')
      expect(mod.screen(again)).toBe(mod.works.carried)
      actSync(() => mod.echo(again))
      again.unmount()
    }
    expect(mod.saved('t1')).toBeNull()
    // Left, and come back to after the reload.
    const last = await open(lesson(), FOUND)
    moveTo(last, 't2')
    moveTo(last, 't1')
    await act(async () => {})
    expect(mod.screen(last)).toBe(mod.works.carried)
    actSync(() => mod.type(last, 'mine'))
    last.unmount()
    expect(mod.screen(await open(lesson(), FOUND))).toBe(mod.works.mine)
  })

  it('comes back too when the tutor has since picked "No class"', async () => {
    inbox.read = async () => mod.inbox
    ;(await open(lesson(), FOUND)).unmount()
    const again = await open(lesson(), { ...FOUND, classChosenAt: 7 })
    expect(again.result.current.crossLessonCarry.state).toBe('no_class')
    expect(mod.screen(again)).toBe(mod.works.carried)
  })

  it.each(failures)('an inbox that %s at first still arrives later', async (_how, read) => {
    inbox.read = read
    const first = await open(lesson(), FOUND)
    expect(mod.screen(first)).toBe(mod.works.starter)
    actSync(() => mod.echo(first))
    first.unmount()
    inbox.read = async () => mod.inbox
    expect(mod.screen(await open(lesson(), FOUND))).toBe(mod.works.carried)
  })

  it.each(failures)(
    'an inbox that %s at first arrives after a reload back on the task, once left',
    async (_how, read) => {
      inbox.read = read
      const first = await open(lesson(), FOUND)
      expect(mod.screen(first)).toBe(mod.works.starter)
      moveTo(first, 't2')
      first.unmount()
      inbox.read = async () => mod.inbox
      const h = await open(lesson(), FOUND)
      await act(async () => {})
      expect(mod.screen(h)).toBe(mod.works.carried)
      // Their own work on it, from now on.
      actSync(() => mod.type(h, 'mine'))
      actSync(() => h.result.current.handleEnterPersonalSandbox())
      actSync(() => h.result.current.handleLeavePersonalSandbox())
      expect(mod.screen(h)).toBe(mod.works.mine)
    }
  )

  it('is the last class’s in a new class, so not shown when the inbox cannot be read', async () => {
    inbox.read = async () => mod.inbox
    ;(await open(lesson(), FOUND)).unmount()
    inbox.read = async () => null
    const next = await open(lesson(), { ...FOUND, createdAt: 6 })
    expect(mod.screen(next)).toBe(mod.works.starter)
  })

  it('still arrives after a visit to the tutor’s sandbox while waiting for it', async () => {
    inbox.read = async () => mod.inbox
    const h = await open(lessonFor(mod, { carry: true, sandboxFiles: false }))
    expect(h.result.current.crossLessonCarry.state).toBe('hold')
    enterSandbox(h)
    actSync(() => mod.echo(h))
    actSync(() => mod.type(h, 'newest'))
    actSync(() => h.result.current.saveCurrentWork())
    expect(mod.saved('t1')).toBeNull()
    leaveSandbox(h)
    expect(h.result.current.crossLessonCarry.state).toBe('hold')
    h.unmount()
    expect(mod.screen(await open(lesson(), FOUND))).toBe(mod.works.carried)
  })
})

// The class ends: the page saves, then shows "Session ended", whose Download saves once more.
describe.each(Object.keys(MODULES))('%s: after the class has ended', (name) => {
  const mod = MODULES[name]
  const end = (h) => {
    actSync(() => h.result.current.saveCurrentWork())
    h.updateSession({ state: 'ended' })
    h.update({ phase: 'ended' })
    actSync(() => h.result.current.saveCurrentWork())
  }
  const solo = () => open(lessonFor(mod), { phase: 'solo' })

  it('the own code stays saved, and solo carries on with it', async () => {
    const h = await typed(mod, lessonFor(mod))
    end(h)
    expect(mod.saved('t1')).toBe(mod.works.mine)
    h.unmount()
    expect(mod.screen(await solo())).toBe(mod.works.mine)
  })

  it('an older task showing the newest code keeps its own', async () => {
    const h = await SITUATIONS['an older task showing the newest code'].start(mod)
    end(h)
    expect(mod.saved('t1')).toBe(mod.works.mine)
    expect(mod.saved('t2')).toBe(mod.works.newest)
  })

  it('a task only opened keeps the save of an earlier class', async () => {
    ;(await typed(mod, lessonFor(mod), { createdAt: 4 })).unmount()
    const h = await open(lessonFor(mod))
    // The starter code. (Arcade shows the drawings last saved, whatever the class, as before.)
    if (name !== 'arcade') expect(mod.screen(h)).toBe(mod.works.starter)
    else expect(h.result.current.code).toBe('player = 1')
    end(h)
    expect(mod.saved('t1')).toBe(mod.works.mine)
  })

  it("the tutor's sandbox is not saved over the task", async () => {
    const h = await SITUATIONS["the tutor's sandbox, with work sent"].start(mod)
    end(h)
    expect(mod.saved('t1')).toBe(mod.works.mine)
  })
})

describe.each(Object.keys(MODULES))("%s: a tutor's edit in solo", (name) => {
  it('is not put back over newer work by a reload', async () => {
    const mod = MODULES[name]
    const edit = { teacherEditAppliedAt: 30, ...mod.edit }
    const h = await typed(mod, lessonFor(mod), { phase: 'solo' })
    h.updateStudent(edit)
    expect(mod.screen(h)).toBe(mod.works.tutor)
    actSync(() => mod.type(h, 'newest'))
    h.unmount()
    const again = await open(lessonFor(mod), { phase: 'solo', student: edit })
    expect(mod.screen(again)).toBe(mod.works.newest)
    expect(mod.saved('t1')).toBe(mod.works.newest)
  })

  it('found as the page opens is not put on the task that happens to be there', async () => {
    const mod = MODULES[name]
    ;(await typed(mod, lessonFor(mod), { phase: 'solo' })).unmount()
    // Solo does not wait for the session, which then comes with the edit already in it.
    const h = renderStudentCodeState({
      lesson: lessonFor(mod),
      currentTaskId: 't1',
      phase: 'solo',
      session: null,
    })
    const student = { teacherEditAppliedAt: 30, ...mod.edit }
    h.update({ session: makeSession({ state: 'active', createdAt: 5, student }) })
    expect(mod.screen(h)).toBe(mod.works.mine)
    // One made from now on is.
    h.updateStudent({ teacherEditAppliedAt: 31 })
    expect(mod.screen(h)).toBe(mod.works.tutor)
  })
})

describe.each(['python', 'turtle', 'html'])('%s: a tutor’s edit on a carried task', (name) => {
  it('made while the child was away arrives once the carried work has loaded', async () => {
    const mod = MODULES[name]
    inbox.read = async () => mod.inbox
    const lesson = () => lessonFor(mod, { carry: true })
    ;(await open(lesson(), FOUND)).unmount()
    const away = { ...FOUND, student: { teacherEditAppliedAt: 30, ...mod.edit } }
    const back = await open(lesson(), away)
    expect(mod.screen(back)).toBe(mod.works.tutor)
    expect(mod.saved('t1')).toBe(mod.works.tutor)
    back.unmount()
    const again = await open(lesson(), away)
    expect(mod.screen(again)).toBe(mod.works.tutor)
    actSync(() => mod.type(again, 'mine'))
    again.unmount()
    expect(mod.screen(await open(lesson(), away))).toBe(mod.works.mine)
  })
})

// A run that waits (an input() prompt, a page still drawing) ends on another screen than the one it
// started on. Arcade reports a run as it starts, so it can't.
describe.each(['python', 'turtle', 'html'])('%s: a run that ends late', (name) => {
  const mod = MODULES[name]
  /** Presses Run; the returned function lets the run end. */
  async function startRun(h, press = (cs) => cs.handleRun()) {
    let finish
    const running = new Promise((resolve) => (finish = resolve))
    if (name === 'html') mockHtmlPreview().wait.mockReturnValue(running.then(() => ''))
    else mockModuleRun(name, () => running.then(() => ({ status: 'success' })))
    await act(async () => {
      press(h.result.current)
    })
    return () => act(async () => finish())
  }
  const reopened = async () => mod.screen(await open(lessonFor(mod)))

  it("from the tutor's sandbox, once it has closed, leaves the task alone", async () => {
    const h = await SITUATIONS["the tutor's sandbox, with work sent"].start(mod)
    const finish = await startRun(h)
    leaveSandbox(h)
    expect(mod.screen(h)).toBe(mod.works.mine)
    await finish()
    expect(mod.saved('t1')).toBe(mod.works.mine)
    h.unmount()
    expect(await reopened()).toBe(mod.works.mine)
  })

  it("from the tutor's sandbox, once the class has ended, leaves the task alone", async () => {
    const h = await SITUATIONS["the tutor's sandbox, with work sent"].start(mod)
    const finish = await startRun(h)
    h.updateSession({ state: 'ended' })
    h.update({ phase: 'ended' })
    await finish()
    expect(mod.saved('t1')).toBe(mod.works.mine)
  })

  it('from the own sandbox, once it has closed, leaves the task alone', async () => {
    const h = await SITUATIONS["the child's own sandbox"].start(mod)
    const finish = await startRun(h)
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    await finish()
    expect(mod.saved('t1')).toBe(mod.works.mine)
    expect(mod.savedSandbox()).toBe(mod.works.sandbox)
    h.unmount()
    expect(await reopened()).toBe(mod.works.mine)
  })

  it('from the task, once the own sandbox has opened, leaves that alone', async () => {
    const h = await typed(mod, lessonFor(mod))
    const finish = await startRun(h)
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    actSync(() => mod.type(h, 'newest'))
    const sandbox = mod.savedSandbox()
    await finish()
    expect(mod.savedSandbox()).toBe(sandbox)
    expect(mod.saved('t1')).toBe(mod.works.mine)
  })

  it('on the task it started on is saved with it', async () => {
    const h = await typed(mod, lessonFor(mod))
    const finish = await startRun(h)
    await finish()
    expect(mod.saved('t1')).toBe(mod.works.mine)
    if (name !== 'html') expect(readStored(taskKey('t1')).runStatus).toBe('success')
  })

  it('from a task the class has left is still saved to that task', async () => {
    const h = await open(lessonFor(mod)) // untouched: the run is what saves it
    const finish = await startRun(h)
    moveTo(h, 't2')
    await finish()
    expect(mod.saved('t1')).toBe(mod.works.starter)
    expect(mod.saved('t2')).toBeNull()
  })
  if (name !== 'html')
    it("the tests of the tutor's sandbox code leave the task alone", async () => {
      const lesson = lessonFor(mod)
      lesson.tasks[0].tests = [
        { id: 'a', inputs: [], check: { type: 'output_contains', value: '' } },
      ]
      const h = await typed(mod, lesson)
      enterSandbox(h, mod.push)
      const finish = await startRun(h, (cs) => cs.handleRunTests())
      leaveSandbox(h)
      await finish()
      expect(mod.saved('t1')).toBe(mod.works.mine)
    })
})
