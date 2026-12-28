// Scratch work loss (tutor report, 1 Dec 2026): a tutor sandbox saved over the child's task
// blocks, a pushed set of blocks came back over newer work, and a workspace's last save went to
// whichever store the screen had just switched to.
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RecorderContext } from '../../recording/recorderContext'
import { ephemeralStorage } from '../../studentStorage'
import {
  ANON,
  LESSON_ID,
  actSync,
  makeSession,
  renderStudentCodeState,
  taskKey,
  writeStored,
} from '../../../test/studentCodeStateHarness'
import { scratchBlocks, scratchLesson } from '../../../test/fixtures/studentCodeStateLessons'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

const read = (key) => JSON.parse(localStorage.getItem(key))
const sandboxKey = `headstart_${LESSON_ID}_teachersandbox_${ANON}`
const personalKey = `headstart_${LESSON_ID}_personalsandbox_${ANON}`
const sandboxSession = (extra = {}) => makeSession({ state: 'sandbox', createdAt: 5, ...extra })
const pushed = (at, label) => ({
  sandboxCode: JSON.stringify(scratchBlocks(label)),
  sandboxCodePushedAt: at,
})
const render = (extra) =>
  renderStudentCodeState({ lesson: scratchLesson(), currentTaskId: 't1', ...extra })

describe('tutor sandbox work is kept apart from the task', () => {
  it('saves sandbox blocks under the sandbox key and leaves the task save alone', () => {
    writeStored(taskKey('t1'), { state: scratchBlocks('mine') })
    const h = render({ phase: 'sandbox', session: sandboxSession() })
    actSync(() => h.result.current.handleScratchChange(scratchBlocks('sandbox')))
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('mine') })
    expect(read(sandboxKey).state).toEqual(scratchBlocks('sandbox'))
    expect(h.result.current.readTeacherSandboxWork()).toEqual(scratchBlocks('sandbox'))
  })

  it('does not offer a sandbox save from an earlier session', () => {
    writeStored(sandboxKey, { state: scratchBlocks('old'), session: 1, pushedAt: null })
    const h = render({ phase: 'sandbox', session: sandboxSession() })
    expect(h.result.current.readTeacherSandboxWork()).toBe(null)
  })

  it('applies a push once: a reload keeps the newer sandbox work, a new push replaces it', () => {
    const first = render({ phase: 'sandbox', session: sandboxSession(pushed(10, 'push')) })
    expect(first.result.current.scratchSandboxProject).toEqual(scratchBlocks('push'))
    actSync(() => first.result.current.handleScratchChange(scratchBlocks('newer')))
    first.unmount()

    const again = render({ phase: 'sandbox', session: sandboxSession(pushed(10, 'push')) })
    expect(again.result.current.scratchSandboxProject).toBe(null)
    again.updateSession(pushed(11, 'push2'))
    expect(again.result.current.scratchSandboxProject).toEqual(scratchBlocks('push2'))
  })
})

describe('pushed blocks are used once', () => {
  it('forgets them when the workspace says it has loaded them', () => {
    const h = render({ phase: 'lesson' })
    actSync(() => h.result.current.handleShowCodeStage(0))
    expect(h.result.current.scratchExternalState).toEqual(scratchBlocks('stage0'))
    actSync(() => h.result.current.consumePushedWork(false))
    expect(h.result.current.scratchExternalState).toBe(null)

    const s = render({ phase: 'sandbox', session: sandboxSession(pushed(10, 'push')) })
    actSync(() => s.result.current.consumePushedWork(true))
    expect(s.result.current.scratchSandboxProject).toBe(null)
  })
})

describe("a leaving workspace's last save goes where its blocks came from", () => {
  it('entering the personal sandbox: the task flush stays on the task', () => {
    writeStored(personalKey, { state: scratchBlocks('sandbox') })
    const h = render({ phase: 'solo' })
    const flush = h.result.current.handleScratchChange
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    actSync(() => flush(scratchBlocks('task')))
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('task') })
    expect(read(personalKey)).toEqual({ state: scratchBlocks('sandbox') })
  })

  it('leaving the personal sandbox: the sandbox flush stays in the sandbox', () => {
    writeStored(taskKey('t1'), { state: scratchBlocks('task') })
    const h = render({ phase: 'solo' })
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    const flush = h.result.current.handleScratchChange
    actSync(() => h.result.current.handleLeavePersonalSandbox())
    actSync(() => flush(scratchBlocks('sandbox')))
    expect(read(personalKey)).toEqual({ state: scratchBlocks('sandbox') })
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('task') })
  })
})

describe('a recorded view that has gone saves nothing more', () => {
  it('a late Scratch save cannot bring back a take Restart task discarded', () => {
    const wrapper = ({ children }) =>
      createElement(RecorderContext.Provider, { value: { recording: true } }, children)
    const h = render({ phase: 'solo', previewMode: 'recording', wrapper })
    const flush = h.result.current.handleScratchChange
    const saved = () => ephemeralStorage.loadSavedCode(LESSON_ID, 't1', ANON)
    actSync(() => flush(scratchBlocks('take')))
    expect(saved()).toEqual({ state: scratchBlocks('take') })
    h.unmount()
    ephemeralStorage.saveCode(LESSON_ID, 't1', ANON, { state: scratchBlocks('clean') })
    flush(scratchBlocks('take'))
    expect(saved()).toEqual({ state: scratchBlocks('clean') })
  })
})

describe('a tutor Edit Blocks is applied once on this device', () => {
  const edit = (at, label) => ({
    teacherEditAppliedAt: at,
    teacherEditApplyCode: JSON.stringify(scratchBlocks(label)),
  })
  const inClass = (taskId = 't1') =>
    makeSession({ currentTaskId: taskId, student: edit(10, 'tutor') })

  it('a reload keeps the newer work; a later edit still applies', () => {
    const first = render({ session: inClass() })
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('tutor') })
    actSync(() => first.result.current.handleScratchChange(scratchBlocks('newer')))
    first.unmount()

    const again = render({ session: inClass() })
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('newer') })
    expect(again.result.current.scratchExternalState).toBe(null)
    again.updateStudent(edit(11, 'tutor2'))
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('tutor2') })
  })

  it("waits for the class's task before writing", () => {
    writeStored(taskKey('t1'), { state: scratchBlocks('first task') })
    const h = render({ phase: 'loading', session: inClass('t2') })
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('first task') })
    h.update({ phase: 'lesson' })
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('first task') })
    expect(read(taskKey('t2'))).toBe(null)
    h.update({ currentTaskId: 't2' })
    expect(read(taskKey('t2'))).toEqual({ state: scratchBlocks('tutor') })
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('first task') })
  })

  it('in the tutor sandbox it saves to the sandbox record, not the task', () => {
    writeStored(taskKey('t1'), { state: scratchBlocks('mine') })
    const h = render({ phase: 'sandbox', session: sandboxSession({ currentTaskId: 't1' }) })
    h.updateStudent(edit(10, 'tutor'))
    expect(read(taskKey('t1'))).toEqual({ state: scratchBlocks('mine') })
    expect(read(sandboxKey).state).toEqual(scratchBlocks('tutor'))
    expect(h.result.current.scratchExternalState).toBe(null)
  })
  it('in the tutor sandbox the workspace is handed the edit once', () => {
    const h = render({ phase: 'sandbox', session: sandboxSession({ currentTaskId: 't1' }) })
    h.updateStudent(edit(10, 'tutor'))
    expect(h.result.current.scratchSandboxProject).toEqual(scratchBlocks('tutor'))
    actSync(() => h.result.current.consumePushedWork(true))
    expect(h.result.current.scratchSandboxProject).toBe(null)
    h.updateSession({ activeStudentView: null })
    expect(h.result.current.scratchSandboxProject).toBe(null)
  })

  it('in a composed lesson, blocks sent to a Scratch task never land on a later Python task', () => {
    const lesson = {
      id: LESSON_ID,
      type: 'composed',
      title: 'composed',
      tasks: [
        { id: 's1', title: 'Blocks', moduleType: 'scratch', starterBlocks: scratchBlocks('s') },
        { id: 'p1', title: 'Python', moduleType: 'python', starterCode: 'x = 1' },
      ],
    }
    const h = renderStudentCodeState({
      lesson,
      currentTaskId: 's1',
      session: makeSession({ currentTaskId: 's1', student: edit(10, 'tutor') }),
    })
    expect(read(taskKey('s1'))).toEqual({ state: scratchBlocks('tutor') })
    h.update({ currentTaskId: 'p1' })
    h.updateSession({ currentTaskId: 'p1' })
    expect(read(taskKey('p1'))).toBe(null)
    expect(h.result.current.code).toBe('x = 1')
  })
})
