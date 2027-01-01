// A child whose work is shown to the class: what they publish, and when viewers' web previews
// rebuild.
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTeacherLivePublish } from '../useTeacherLivePublish'
import { getLessonModule } from '../../../modules/registry'

const ref = (current) => ({ current })
const lesson = { type: 'html', tasks: [{ id: 't1' }] }

function render({ live, identity = null, inPersonalSandbox = false, workRef, output = '' }) {
  const updateTeacherLive = vi.fn()
  const props = (teacherLive) => ({
    teacherPresentation: false,
    identityRef: ref(identity),
    sessionRef: ref({ teacherLive }),
    lessonRef: ref(lesson),
    currentTaskIdRef: ref('t1'),
    inPersonalSandboxRef: ref(inPersonalSandbox),
    codeRef: ref(''),
    filesRef: ref([]),
    activeFileRef: ref(''),
    outputRef: ref(output),
    workRef,
    runStatusRef: ref(null),
    readWorkValue: () => ({
      files: [{ name: 'index.html', content: '<p>2</p>' }],
      activeFile: 'index.html',
    }),
    editorSelectionRef: ref(null),
    editorActivityRef: ref(null),
    lesson,
    session: { teacherLive },
    identity,
    currentTaskId: 't1',
    files: [],
    code: workRef?.current.value,
    updateTeacherLive,
  })
  const hook = renderHook((p) => useTeacherLivePublish(p), { initialProps: props(live) })
  return { ...hook, updateTeacherLive, change: (next) => hook.rerender(props(next)) }
}

const shown = {
  active: true,
  source: 'student',
  sourceStudentId: 'kid',
  taskId: 't1',
  updatedAt: 1,
  files: { index__dot__html: '<p>1</p>' },
}

afterEach(() => vi.restoreAllMocks())

describe('a shown child in their personal sandbox', () => {
  it('publishes nothing to the class', () => {
    const identity = { anonymousId: 'kid', displayName: 'Sam' }
    const h = render({ live: shown, identity, inPersonalSandbox: true })
    expect(h.result.current.canPublishTeacherLive()).toBe(false)
    expect(h.updateTeacherLive).not.toHaveBeenCalled()
  })
})

describe("viewers' web preview of a shown child", () => {
  const spy = () =>
    vi.spyOn(getLessonModule('html').runtime, 'buildPreviewSrc').mockReturnValue('blob:x')

  it('rebuilds when the child runs, not on each edit', () => {
    const build = spy()
    const h = render({ live: shown })
    expect(build).toHaveBeenCalledTimes(1)
    const edited = { ...shown, updatedAt: 2, files: { index__dot__html: '<p>12</p>' } }
    h.change(edited)
    expect(build).toHaveBeenCalledTimes(1)
    h.change({ ...edited, updatedAt: 3, ranAt: 3 })
    expect(build).toHaveBeenCalledTimes(2)
  })

  it('still follows every tutor publish', () => {
    const build = spy()
    const tutor = { ...shown, source: 'teacher', sourceStudentId: null }
    const h = render({ live: tutor })
    h.change({ ...tutor, updatedAt: 2 })
    expect(build).toHaveBeenCalledTimes(2)
  })
})

describe('what a shown child sends', () => {
  const identity = { anonymousId: 'kid', displayName: 'Sam' }
  const work = (taskId) => ref({ moduleType: 'html', taskId, value: null })

  it("waits for the new task's work before publishing the new task", () => {
    const workRef = work('t0')
    const h = render({ live: { ...shown, taskId: 't0' }, identity, workRef })
    h.result.current.publishTeacherLive()
    expect(h.updateTeacherLive).not.toHaveBeenCalled()
    workRef.current = { moduleType: 'html', taskId: 't1', value: null }
    h.change({ ...shown, taskId: 't0' })
    expect(h.updateTeacherLive).toHaveBeenLastCalledWith(
      expect.objectContaining({ taskId: 't1', ranAt: expect.any(Number) })
    )
  })

  it('marks the first publish over a seeded broadcast, so previews rebuild', () => {
    const h = render({ live: shown, identity, workRef: work('t1') })
    expect(h.updateTeacherLive).toHaveBeenLastCalledWith(
      expect.objectContaining({ ranAt: expect.any(Number) })
    )
  })

  it('trims or clears fields over the database caps', () => {
    const h = render({ live: shown, identity, output: 'a' + 'b'.repeat(200000) })
    h.result.current.publishTeacherLive({
      code: 'x'.repeat(500001),
      files: { a: 'x'.repeat(200001) },
      answer: 'x'.repeat(100001),
      variablesPanel: { v: 'x'.repeat(100001) },
    })
    const sent = h.updateTeacherLive.mock.lastCall[0]
    expect(sent.output).toBe('b'.repeat(200000))
    expect(sent.files.a).toHaveLength(200000)
    // Cleared, so viewers are not left with an earlier value.
    expect(sent).toMatchObject({ code: '', answer: null, variablesPanel: null })
  })
})
