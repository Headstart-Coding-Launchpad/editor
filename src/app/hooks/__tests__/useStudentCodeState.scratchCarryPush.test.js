// A tutor's Send to all while a child's blocks from an earlier lesson are still on their way:
// the child's own carried work wins, as it does in a code lesson. Pushed blocks held for the
// workspace must not load over the carried ones when it opens.
import { waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ANON,
  actSync,
  makeSession,
  renderStudentCodeState,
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
vi.mock('../../../shared/roster/crossLessonCarryService', async (importOriginal) => ({
  ...(await importOriginal()),
  readCarryInbox: vi.fn(async () => ({
    kind: 'blocks',
    scratchState: { cat: { blocks: { carried: { opcode: 'carried' } } } },
  })),
}))

afterEach(() => {
  localStorage.clear()
})

const lesson = () =>
  scratchLesson({
    tasks: [
      {
        id: 't1',
        title: 'Task 1',
        starterBlocks: scratchBlocks('starter'),
        carryBlocksFromLesson: { lesson: 'scratch-1-1', task: 2 },
        codeStages: [{ label: 'Stage', blocks: scratchBlocks('stage0') }],
      },
    ],
  })
const sendStage = { remoteResetPushedAt: 10, remoteResetAction: 'stage_0' }
const status = (value) => ({ carryStatus: { [ANON]: { t1: { status: value, at: 1 } } } })
const render = () =>
  renderStudentCodeState({ lesson: lesson(), session: makeSession({ currentTaskId: 't1' }) })

describe('blocks sent while carried blocks are still loading', () => {
  it.each(['found', 'none'])("do not replace the child's work (%s)", async (value) => {
    const h = render()
    expect(h.result.current.crossLessonCarry.state).toBe('hold')
    h.updateStudent(sendStage)

    h.updateSession(status(value))
    await waitFor(() => expect(h.result.current.crossLessonCarry.state).toBe(value))

    expect(h.result.current.scratchExternalState).toBe(null)
    expect(h.result.current.scratchActiveStageIndex).toBe(null)
  })

  it('stay away when the wait ends while the child is in their own sandbox', async () => {
    const h = render()
    h.updateStudent(sendStage)
    actSync(() => h.result.current.handleEnterPersonalSandbox())

    h.updateSession(status('found'))
    await waitFor(() => expect(h.result.current.crossLessonCarry.state).toBe('found'))
    actSync(() => h.result.current.handleLeavePersonalSandbox())

    expect(h.result.current.scratchExternalState).toBe(null)
  })

  it('still reach the workspace when sent after the wait', async () => {
    const h = render()
    h.updateSession(status('found'))
    await waitFor(() => expect(h.result.current.crossLessonCarry.state).toBe('found'))

    h.updateStudent(sendStage)

    expect(h.result.current.scratchExternalState).toEqual(scratchBlocks('stage0'))
    expect(h.result.current.scratchActiveStageIndex).toBe(0)
  })
})
