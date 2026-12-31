// A watching tutor sees work an Arcade child did not type: Show stage, Show solution and a tutor's
// reset, from any workspace tab (on Sprites or Tilemaps there is no editor to echo the code).
import { describe, expect, it, vi } from 'vitest'
import {
  ANON,
  actSync,
  makeSession,
  renderStudentCodeState,
} from '../../../test/studentCodeStateHarness'
import { arcadeLesson } from '../../../test/fixtures/studentCodeStateLessons'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

const design = (name) => ({
  sprites: [{ id: name, name: `${name}.png`, width: 1, height: 1, frames: [['red']] }],
  maps: [],
})

function lesson() {
  const l = arcadeLesson()
  l.tasks[0].codeStages = [
    { label: 'Step', code: '# step', arcadeDesign: design('step') },
    { label: 'Complete', role: 'complete', code: '# done', arcadeDesign: design('done') },
  ]
  return l
}

function watched() {
  const h = renderStudentCodeState({
    lesson: lesson(),
    currentTaskId: 't1',
    session: makeSession({ activeStudentView: ANON }),
  })
  Object.values(h.writers).forEach((fn) => fn.mockClear())
  return h
}

const ACTIONS = [
  ['Show stage', (h) => actSync(() => h.result.current.handleShowCodeStage(0))],
  ['Show solution', (h) => actSync(() => h.result.current.handleShowCompleteCode())],
  [
    'a tutor reset to a stage',
    (h) => h.updateStudent({ remoteResetPushedAt: 5, remoteResetAction: 'stage_0' }),
  ],
]

describe('Arcade while watched: restored work reaches the tutor', () => {
  it.each(ACTIONS)('%s sends the code and the design', (_name, act) => {
    const h = watched()
    act(h)
    const { code, arcadeDesign } = h.result.current
    expect(h.writers.writeStudentCode.mock.calls.at(-1)).toEqual([ANON, code])
    expect(h.writers.writeStudentArcadeDesign.mock.calls.at(-1)).toEqual([ANON, arcadeDesign])
  })

  it.each(ACTIONS)('%s writes nothing when not watched', (_name, act) => {
    const h = renderStudentCodeState({ lesson: lesson(), currentTaskId: 't1' })
    act(h)
    expect(h.writers.writeStudentCode).not.toHaveBeenCalled()
    expect(h.writers.writeStudentArcadeDesign).not.toHaveBeenCalled()
  })
})
