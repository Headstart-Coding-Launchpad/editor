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
const sendComplete = { remoteResetPushedAt: 10, remoteResetAction: 'complete' }
const status = (value) => ({ carryStatus: { [ANON]: { t1: { status: value, at: 1 } } } })
const render = () =>
  renderStudentCodeState({ lesson: lesson(), session: makeSession({ currentTaskId: 't1' }) })
const endHold = async (h, value) => {
  h.updateSession(status(value))
  await waitFor(() => expect(h.result.current.crossLessonCarry.state).toBe(value))
}
// [status the tutor's client writes, state the wait ends on]
const NOTHING_CARRIED = ['none', 'starter']

describe('blocks sent while carried blocks are still loading', () => {
  it("do not replace the child's carried work", async () => {
    const h = render()
    expect(h.result.current.crossLessonCarry.state).toBe('hold')
    h.updateStudent(sendStage)
    await endHold(h, 'found')

    expect(h.result.current.scratchExternalState).toBe(null)
    expect(h.result.current.scratchActiveStageIndex).toBe(null)
  })

  it.each(NOTHING_CARRIED)('still arrive when nothing is carried (%s)', async (value) => {
    const h = render()
    h.updateStudent(sendStage)
    await endHold(h, value)

    expect(h.result.current.scratchExternalState).toEqual(scratchBlocks('stage0'))
    expect(h.result.current.scratchActiveStageIndex).toBe(0)
  })

  it.each([
    ['found', null],
    ['none', scratchBlocks('stage0')],
  ])('wait out the own sandbox correctly (%s)', async (value, expected) => {
    const h = render()
    h.updateStudent(sendStage)
    actSync(() => h.result.current.handleEnterPersonalSandbox())
    await endHold(h, value)
    actSync(() => h.result.current.handleLeavePersonalSandbox())

    expect(h.result.current.scratchExternalState).toEqual(expected)
  })

  it('still reach the workspace when sent after the wait', async () => {
    const h = render()
    await endHold(h, 'found')

    h.updateStudent(sendStage)

    expect(h.result.current.scratchExternalState).toEqual(scratchBlocks('stage0'))
    expect(h.result.current.scratchActiveStageIndex).toBe(0)
  })
})

describe('complete code sent while carried blocks are still loading', () => {
  it('is not marked as shown when it is dropped', async () => {
    const h = render()
    h.updateStudent(sendComplete)
    await endHold(h, 'found')
    actSync(() => h.result.current.consumePushedWork(false))

    expect(h.writers.recordCompleteShownSignal).not.toHaveBeenCalled()
  })

  it('is marked as shown once the workspace loads it', async () => {
    const h = render()
    h.updateStudent(sendComplete)
    await endHold(h, 'none')
    expect(h.writers.recordCompleteShownSignal).not.toHaveBeenCalled()

    actSync(() => h.result.current.consumePushedWork(false))

    expect(h.writers.recordCompleteShownSignal.mock.calls).toEqual([[ANON, 't1', 'teacherReset']])
  })
})
