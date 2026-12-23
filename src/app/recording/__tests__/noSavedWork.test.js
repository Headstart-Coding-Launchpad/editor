import { describe, expect, it, vi } from 'vitest'
import {
  actSync,
  personalSandboxKey,
  renderStudentCodeState,
  storedKeys,
  writeStored,
} from '../../../test/studentCodeStateHarness'
import { pythonLesson } from '../../../test/fixtures/studentCodeStateLessons'

vi.mock('../../../modules/python/pyodide', async () =>
  (await import('../../../test/studentCodeStateMocks')).pyodideMock()
)
vi.mock('../../../shared/useTypeAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).typeAssetsMock()
)
vi.mock('../../../shared/useLessonStorageAssets', async () =>
  (await import('../../../test/studentCodeStateMocks')).lessonStorageAssetsMock()
)

describe('the personal sandbox while recording', () => {
  it('stays in memory: the saved one is neither shown nor written over, even after Stop', () => {
    writeStored(personalSandboxKey(), { code: 'saved before' })
    const h = renderStudentCodeState({
      lesson: pythonLesson(),
      currentTaskId: 't1',
      phase: 'solo',
      previewMode: 'recording',
    })
    const hook = () => h.result.current
    const enter = () => actSync(() => hook().handleEnterPersonalSandbox())
    const leave = () => actSync(() => hook().handleLeavePersonalSandbox())

    enter()
    expect(hook().code).toBe('# sandbox starter')
    actSync(() => hook().handleCodeChange('print("filmed")'))
    leave()
    enter()
    expect(hook().code).toBe('print("filmed")')
    h.update({ previewMode: true }) // Stop: the same view, still showing the recorded code
    leave()

    expect(localStorage.getItem(personalSandboxKey())).toBe('{"code":"saved before"}')
    expect(storedKeys()).toEqual([personalSandboxKey()])
  })
})
