// A child whose work is shown to the class: what they publish, and when viewers' web previews
// rebuild.
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTeacherLivePublish } from '../useTeacherLivePublish'
import { getLessonModule } from '../../../modules/registry'

const ref = (current) => ({ current })
const lesson = { type: 'html', tasks: [{ id: 't1' }] }

function render({ live, identity = null, inPersonalSandbox = false }) {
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
    outputRef: ref(''),
    runStatusRef: ref(null),
    readWorkValue: () => null,
    editorSelectionRef: ref(null),
    editorActivityRef: ref(null),
    lesson,
    session: { teacherLive },
    identity,
    currentTaskId: 't1',
    files: [],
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
