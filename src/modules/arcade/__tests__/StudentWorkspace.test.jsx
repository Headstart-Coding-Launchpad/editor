import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace'

vi.mock('../../python/PythonEditor', () => ({
  default: () => <div>python-editor</div>,
}))
vi.mock('../ArcadePreview', () => ({
  default: ({ assets }) => (
    <div data-testid="preview" data-assets={assets.map((a) => a.name).join()}>
      arcade-preview
    </div>
  ),
}))
vi.mock('../ArcadeDesignStudio', () => ({
  default: () => <div>arcade-design-studio</div>,
}))
vi.mock('../../../shared/AssetBrowser', () => ({
  default: ({ storageAssets }) => (
    <div>asset-browser:{storageAssets.map((a) => a.name).join(',')}</div>
  ),
}))
vi.mock('../../../shared/useLessonStorageAssets', () => ({
  useLessonStorageAssets: () => ({
    storageAssets: [
      { name: 'shown.png', url: 'https://storage.test/shown.png', showInEditor: true },
      { name: 'hidden.png', url: 'https://storage.test/hidden.png', showInEditor: false },
      { name: 'legacy.png', url: 'https://storage.test/legacy.png' },
    ],
  }),
}))
vi.mock('../../../shared/useTypeAssets', () => ({
  useTypeAssets: () => ({
    typeStorageAssets: [
      {
        name: 'shared-shown.png',
        url: 'https://storage.test/shared-shown.png',
        showInEditor: true,
      },
      {
        name: 'shared-hidden.png',
        url: 'https://storage.test/shared-hidden.png',
        showInEditor: false,
      },
    ],
  }),
}))

const lesson = { id: 'lesson-1', tasks: [], storageAssets: [] }
const cs = {
  code: '',
  arcadeDesign: {},
  handleCodeChange: vi.fn(),
  handleResetCode: vi.fn(),
  handleArcadeDesignChange: vi.fn(),
  readSavedTaskCode: vi.fn(),
}

describe('Arcade StudentWorkspace asset filtering', () => {
  it('only lists lesson and shared storage assets flagged for the web editor', () => {
    render(
      <StudentWorkspace
        task={{}}
        lessonId="lesson-1"
        lesson={lesson}
        cs={cs}
        isMobile={false}
        viewingTaskId={null}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
        displayCode=""
        displayArcadeDesign={null}
        teacherLiveCode=""
        teacherLiveArcadeDesign={null}
        teacherLiveWorkspace="code"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /Assets/ }))
    const assetBrowserText = screen.getByText(/^asset-browser:/).textContent
    expect(assetBrowserText).toContain('shown.png')
    expect(assetBrowserText).toContain('shared-shown.png')
    expect(assetBrowserText).toBe('asset-browser:shown.png,shared-shown.png')
  })
})

describe('Arcade StudentWorkspace onVisiblePanesChange reporting (teacher live-status badge)', () => {
  it('reports the active workspace tab, and adds "running" while the game is running', () => {
    const onVisiblePanesChange = vi.fn()
    render(
      <StudentWorkspace
        task={{ arcadeTools: 'both' }}
        lessonId="lesson-1"
        lesson={lesson}
        cs={cs}
        isMobile={false}
        viewingTaskId={null}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
        displayCode=""
        displayArcadeDesign={null}
        teacherLiveCode=""
        teacherLiveArcadeDesign={null}
        teacherLiveWorkspace="code"
        onVisiblePanesChange={onVisiblePanesChange}
      />
    )

    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['code'])

    fireEvent.click(screen.getByText('Sprites'))
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['sprites'])

    fireEvent.click(screen.getByText('Code'))
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['code', 'running'])

    fireEvent.click(screen.getByText('Stop'))
    expect(onVisiblePanesChange).toHaveBeenLastCalledWith(['code'])
  })
})

describe('Arcade StudentWorkspace copy code panel', () => {
  const copyTask = { arcadeTools: 'both', copyCode: 'player = Sprite("cat")' }

  function renderWorkspace(props = {}) {
    return render(
      <StudentWorkspace
        task={copyTask}
        lessonId="lesson-1"
        lesson={lesson}
        cs={cs}
        isMobile={false}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
        {...props}
      />
    )
  }

  it('shows the reference code on the Code tab only', () => {
    renderWorkspace()

    expect(screen.getByLabelText('Python reference code')).toHaveTextContent(
      'player = Sprite("cat")'
    )

    fireEvent.click(screen.getByText('Sprites'))
    expect(screen.queryByLabelText('Python reference code')).toBeNull()

    fireEvent.click(screen.getByText('Code'))
    expect(screen.getByLabelText('Python reference code')).toBeInTheDocument()
  })

  it('still shows the reference code in read-only states', () => {
    renderWorkspace({ isForcedTeacherLive: true, displayCode: '' })
    expect(screen.getByLabelText('Python reference code')).toBeInTheDocument()
  })

  it('hides the reference code in the sandbox, personal sandbox, or when blank', () => {
    const { unmount } = renderWorkspace({ isSandbox: true })
    expect(screen.queryByLabelText('Python reference code')).toBeNull()
    unmount()

    const personal = renderWorkspace({ cs: { ...cs, inPersonalSandbox: true } })
    expect(screen.queryByLabelText('Python reference code')).toBeNull()
    personal.unmount()

    renderWorkspace({ task: { copyCode: '   ' } })
    expect(screen.queryByLabelText('Python reference code')).toBeNull()
  })
})

describe('Arcade StudentWorkspace code checks', () => {
  it('evaluates the task checks against the code each time Play is pressed', () => {
    const handleArcadeRun = vi.fn()
    render(
      <StudentWorkspace
        task={{}}
        lessonId="lesson-1"
        lesson={lesson}
        cs={{ ...cs, code: 'game.run()', handleArcadeRun }}
        isMobile={false}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isTeacherEditing={false}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(handleArcadeRun).toHaveBeenCalledWith('game.run()')
  })
})

describe('Arcade StudentWorkspace looking back', () => {
  it('shows a carrying task never opened with the carried art, not just its starter', () => {
    const picture = (name, colour) => ({
      id: name,
      name,
      width: 1,
      height: 1,
      frames: [[colour]],
    })
    const tasks = [
      { id: 't1', starterCode: 'a = 1' },
      {
        id: 't2',
        carryCodeFrom: 't1',
        arcadeDesign: { sprites: [picture('coin.png', 'yellow')] },
      },
    ]
    const saved = {
      t1: { code: 'a = 2', arcadeDesign: { sprites: [picture('hero.png', 'blue')] } },
    }
    render(
      <StudentWorkspace
        task={tasks[1]}
        lessonId="lesson-1"
        lesson={{ ...lesson, tasks }}
        cs={{ ...cs, readSavedTaskCode: (id) => saved[id] ?? null }}
        isMobile={false}
        viewingTaskId="t2"
        isViewingPrev
        isForcedTeacherLive={false}
        isTeacherEditing={false}
      />
    )
    const given = screen.getByTestId('preview').dataset.assets.split(',')
    expect(given).toEqual(expect.arrayContaining(['hero.png', 'coin.png']))
  })
})

it('stops the game before "Bring back my last code" swaps the code and drawings', () => {
  const swap = vi.fn()
  const lastCode = { back: false, swap }
  render(<StudentWorkspace task={{}} lesson={lesson} cs={{ ...cs, code: 'x', lastCode }} />)
  fireEvent.click(screen.getByRole('button', { name: /Play/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Bring back my last code' }))
  expect(swap).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: /Play/ })).toBeInTheDocument()
})
