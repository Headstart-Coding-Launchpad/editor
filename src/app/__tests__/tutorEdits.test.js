import { describe, expect, it } from 'vitest'
import { claimTutorEdit, isClassScreen } from '../tutorEdits'

const never = { editApplied: () => false }
const had = { editApplied: () => true }

describe('isClassScreen', () => {
  const at = (phase, session, currentTaskId = 2) => isClassScreen({ phase, session, currentTaskId })

  it("is the class's task or the tutor's sandbox, once the page has caught up", () => {
    expect(at('lesson', { state: 'active', currentTaskId: 2 })).toBe(true)
    expect(at('lesson', { state: 'active', currentTaskId: 1 })).toBe(false)
    expect(at('lesson', { state: 'sandbox', currentTaskId: 2 })).toBe(false)
    expect(at('sandbox', { state: 'sandbox', currentTaskId: 1 })).toBe(true)
    expect(at('sandbox', { state: 'active', currentTaskId: 2 })).toBe(false)
  })

  it('is never a page still loading, or one whose class has ended', () => {
    expect(at('loading', { state: 'active', currentTaskId: 2 })).toBe(false)
    expect(at('ended', { state: 'ended', currentTaskId: 2 })).toBe(false)
  })

  it("is the child's own page in solo, whatever the class is on", () => {
    expect(at('solo', { state: 'active', currentTaskId: 1 })).toBe(true)
    expect(at('solo', { state: 'sandbox', currentTaskId: 2 })).toBe(true)
  })
})

describe('claimTutorEdit', () => {
  it('an edit that comes while the page is open applies once, in every open tab', () => {
    const gate = {}
    claimTutorEdit(gate, { editAt: undefined, ready: true, store: had })
    const edit = { editAt: 10, ready: true, store: had }
    expect(claimTutorEdit(gate, edit)).toBe(true)
    expect(claimTutorEdit(gate, edit)).toBe(false)
    claimTutorEdit(gate, { ...edit, ready: false })
    expect(claimTutorEdit(gate, edit)).toBe(false)
    expect(claimTutorEdit(gate, { ...edit, editAt: 11 })).toBe(true)
  })

  it("a fresh page waits for the class's screen, then applies only what it has not had", () => {
    for (const [store, applies] of [
      [never, true],
      [had, false],
    ]) {
      const gate = {}
      expect(claimTutorEdit(gate, { editAt: 10, ready: false, store })).toBe(false)
      expect(claimTutorEdit(gate, { editAt: 10, ready: true, store })).toBe(applies)
      expect(claimTutorEdit(gate, { editAt: 10, ready: true, store })).toBe(false)
    }
  })

  it('an edit made before the class came to this screen was for another one', () => {
    const late = { editAt: 10, ready: true, store: never }
    const since = (currentTaskStartedAt) => ({ phase: 'lesson', session: { currentTaskStartedAt } })
    expect(claimTutorEdit({}, { ...late, ...since(20) })).toBe(false)
    expect(claimTutorEdit({}, { ...late, ...since(5) })).toBe(true)
    const sandbox = { phase: 'sandbox', session: { currentTaskStartedAt: 5, sandboxEnteredAt: 20 } }
    expect(claimTutorEdit({}, { ...late, ...sandbox })).toBe(false)
    // Back from a sandbox visit: currentTaskStartedAt is later, the task's own start is not.
    const back = { currentTaskId: 3, taskStartTimes: { 3: 5 }, currentTaskStartedAt: 20 }
    expect(claimTutorEdit({}, { ...late, phase: 'lesson', session: back })).toBe(true)
    const pushed = { phase: 'sandbox', session: { sandboxEnteredAt: 5, sandboxCodePushedAt: 20 } }
    expect(claimTutorEdit({}, { ...late, ...pushed })).toBe(false)
    // The latest of them: HTML files have a time of their own, next to an older code push.
    const files = { sandboxEnteredAt: 5, sandboxCodePushedAt: 6, sandboxFilesUpdatedAt: 20 }
    expect(claimTutorEdit({}, { ...late, phase: 'sandbox', session: files })).toBe(false)
    const older = { ...files, sandboxFilesUpdatedAt: 7 }
    expect(claimTutorEdit({}, { ...late, phase: 'sandbox', session: older })).toBe(true)
  })

  it("a page that was here already applies it, even by another tutor's slow clock", () => {
    const gate = { ready: true, editAt: null }
    const session = { currentTaskStartedAt: 20 }
    const edit = { editAt: 10, ready: true, phase: 'lesson', session, store: never }
    expect(claimTutorEdit(gate, edit)).toBe(true)
  })
})
