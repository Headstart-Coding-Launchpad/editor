import React from 'react'
import { render, screen, fireEvent, createEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CodeArrangeTask from '../CodeArrangeTask'

// jsdom in this project has no DragEvent constructor, so
// @testing-library/dom's fireEvent.dragStart falls back to a plain base
// Event — whose constructor silently ignores unknown init fields like
// clientX/clientY (only bubbles/cancelable/composed are part of its init
// dict). Build the event via createEvent, then define the coordinates
// directly on it before dispatching.
function dragStartAt(node, clientX, clientY) {
  const event = createEvent.dragStart(node, { dataTransfer: makeDataTransfer() })
  Object.defineProperty(event, 'clientX', { value: clientX })
  Object.defineProperty(event, 'clientY', { value: clientY })
  fireEvent(node, event)
}

function makeDataTransfer() {
  return {
    effectAllowed: null,
    dropEffect: null,
    setData: vi.fn(),
    getData: vi.fn(() => ''),
    setDragImage: vi.fn(),
  }
}

const PYTHON_TASK = {
  taskType: 'code_arrange',
  moduleType: 'python',
  lines: [
    { id: 'L1', parts: [{ type: 'slot', id: 'L1', code: 'for i in range(5): print(i * 2)' }] },
    { id: 'L2', parts: [{ type: 'slot', id: 'L2', code: 'print("done")' }] },
  ],
  distractors: [{ id: 'D1', code: 'print("wrong")' }],
  check: { type: 'output', operator: 'equals', value: '0\n2\n4\n6\n8' },
}

const INLINE_TASK = {
  taskType: 'code_arrange',
  moduleType: 'python',
  lines: [
    {
      id: 'L1',
      parts: [
        { type: 'text', text: 'for i in range(' },
        { type: 'slot', id: 'S1', code: '5' },
        { type: 'text', text: '):' },
      ],
    },
  ],
  distractors: [{ id: 'S1d1', code: '10' }],
  check: { type: 'output', operator: 'equals', value: '0\n1\n2\n3\n4' },
}

describe('CodeArrangeTask — single-slot ("whole line") lines', () => {
  it('renders one slot per line and every tile in the one shared pool when empty', () => {
    render(<CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} />)

    expect(screen.getAllByText('Empty line')).toHaveLength(2)
    expect(screen.getByText('for i in range(5): print(i * 2)')).toBeInTheDocument()
    expect(screen.getByText('print("done")')).toBeInTheDocument()
    expect(screen.getByText('print("wrong")')).toBeInTheDocument()
  })

  it('disables font ligatures on code tiles so operators like != render literally', () => {
    const task = {
      ...PYTHON_TASK,
      lines: [{ id: 'L1', parts: [{ type: 'slot', id: 'L1', code: 'if x != 3:' }] }],
      distractors: [],
    }
    render(<CodeArrangeTask task={task} moduleType="python" selectedAnswer={{}} />)

    const tile = screen.getByText('if x != 3:')
    expect(tile.style.fontVariantLigatures).toBe('none')
    expect(tile.style.fontFeatureSettings).toContain('"liga" 0')
  })

  it('disables Run until every slot is filled, including when only a distractor is placed', () => {
    const { rerender } = render(
      <CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} onRun={vi.fn()} />
    )
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled()

    rerender(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1' }}
        onRun={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled()

    rerender(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1', L2: 'D1' }}
        onRun={vi.fn()}
      />
    )
    // Complete (every slot filled) even though L2 holds a distractor —
    // completion gates on fill state only, not on tile identity.
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
  })

  it('shows a not-yet-ready Run as a plain outline (readable), and the amber Run once complete', () => {
    const { rerender } = render(
      <CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} onRun={vi.fn()} />
    )
    const waiting = screen.getByRole('button', { name: 'Run' })
    expect(waiting).toHaveClass('btn-ghost-outline')
    expect(waiting).not.toHaveClass('btn-primary')
    expect(waiting.style.opacity).toBe('1')
    rerender(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1', L2: 'L2' }}
        onRun={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Run' })).toHaveClass('btn-primary')
  })

  it('puts Run in a Code row above the board, like the other code workspaces', () => {
    render(
      <CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} onRun={vi.fn()} />
    )
    const row = screen.getByRole('group', { name: 'Code' })
    const run = screen.getByRole('button', { name: 'Run' })
    expect(row).toHaveClass('ui-tabs', 'ui-tabs--code-row')
    expect(row.lastElementChild).toBe(run)
    expect(
      row.compareDocumentPosition(screen.getByText('Code tiles')) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it('calls onRun when Run is clicked with a complete arrangement', async () => {
    const user = userEvent.setup()
    const onRun = vi.fn()
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1', L2: 'L2' }}
        onRun={onRun}
      />
    )
    await user.click(screen.getByRole('button', { name: 'Run' }))
    expect(onRun).toHaveBeenCalledTimes(1)
  })

  it('reports the assembled code once the arrangement is complete', () => {
    const onAssembledCodeChange = vi.fn()
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1', L2: 'L2' }}
        onAssembledCodeChange={onAssembledCodeChange}
      />
    )
    expect(onAssembledCodeChange).toHaveBeenCalledWith(
      'for i in range(5): print(i * 2)\nprint("done")'
    )
  })

  it('does not report assembled code while the arrangement is incomplete', () => {
    const onAssembledCodeChange = vi.fn()
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1' }}
        onAssembledCodeChange={onAssembledCodeChange}
      />
    )
    expect(onAssembledCodeChange).not.toHaveBeenCalled()
  })

  it('places a tile into a slot via tap-to-select then tap-to-place, and removes it from the pool', async () => {
    const user = userEvent.setup()
    let answer = {}
    const onSelectAnswer = vi.fn((next) => {
      answer = next
    })
    const { rerender } = render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={answer}
        onSelectAnswer={onSelectAnswer}
      />
    )

    await user.click(screen.getByText('for i in range(5): print(i * 2)'))
    rerender(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={answer}
        onSelectAnswer={onSelectAnswer}
      />
    )
    await user.click(screen.getAllByText('Tap to place')[0])

    expect(onSelectAnswer).toHaveBeenLastCalledWith({ L1: 'L1' })
  })

  it('never mutates the transform of a pool tile while it is the active native-drag source', () => {
    // Regression test: a CSS transform applied to an element while it is the
    // live source of a native HTML5 drag (dragstart fired, no dragend/drop
    // yet) is a known way to destabilise the drag session in Chromium —
    // reported as "dragging feels wonky / only works from part of the tile".
    // The pool tile may dim (opacity), but must never change size/position.
    render(<CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} />)

    const tile = screen.getByRole('button', { name: 'for i in range(5): print(i * 2)' })
    fireEvent.dragStart(tile, { dataTransfer: makeDataTransfer() })

    expect(tile.style.transform).toBeFalsy()
    expect(tile.style.opacity).toBe('0.35')
  })

  it('still applies the lifted transform for tap-to-select (no native drag session to disrupt)', async () => {
    const user = userEvent.setup()
    render(<CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} />)

    const tile = screen.getByRole('button', { name: 'for i in range(5): print(i * 2)' })
    await user.click(tile)

    expect(tile.style.transform).toBeTruthy()
  })

  it('renders an iframe preview instead of an output panel for HTML tasks', () => {
    const htmlTask = {
      taskType: 'code_arrange',
      moduleType: 'html',
      entryFile: 'index.html',
      lines: [{ id: 'L1', parts: [{ type: 'slot', id: 'L1', code: '<h1>Hello</h1>' }] }],
      check: { type: 'html_element', operator: 'exists', selector: 'h1' },
    }
    render(
      <CodeArrangeTask task={htmlTask} moduleType="html" selectedAnswer={{}} iframeSrc={null} />
    )
    expect(screen.queryByText('Run your code to see output here.')).not.toBeInTheDocument()
  })

  it('hides the Run row and blocks interaction when disabled', () => {
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1', L2: 'L2' }}
        disabled
      />
    )
    expect(screen.queryByRole('button', { name: 'Run' })).not.toBeInTheDocument()
  })
})

describe('CodeArrangeTask — lines with inline blanks', () => {
  it('renders fixed text verbatim and an empty placeholder for an unfilled blank', () => {
    render(<CodeArrangeTask task={INLINE_TASK} moduleType="python" selectedAnswer={{}} />)

    expect(screen.getByText('for i in range(')).toBeInTheDocument()
    expect(screen.getByText('):')).toBeInTheDocument()
    expect(screen.getByText('___')).toBeInTheDocument()
  })

  it('renders the one shared "Code tiles" pool (the blank\'s correct tile + the task\'s distractors)', () => {
    render(<CodeArrangeTask task={INLINE_TASK} moduleType="python" selectedAnswer={{}} />)
    expect(screen.getByText('Code tiles')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText('10')).toBeInTheDocument()
  })

  it('fills the blank in place and reports the spliced-together assembled line', () => {
    const onAssembledCodeChange = vi.fn()
    render(
      <CodeArrangeTask
        task={INLINE_TASK}
        moduleType="python"
        selectedAnswer={{ S1: 'S1' }}
        onAssembledCodeChange={onAssembledCodeChange}
      />
    )
    expect(onAssembledCodeChange).toHaveBeenCalledWith('for i in range(5):')
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
  })

  it('splices a distractor tile into the blank and assembles the resulting (wrong) code for real', () => {
    const onAssembledCodeChange = vi.fn()
    render(
      <CodeArrangeTask
        task={INLINE_TASK}
        moduleType="python"
        selectedAnswer={{ S1: 'S1d1' }}
        onAssembledCodeChange={onAssembledCodeChange}
      />
    )
    expect(onAssembledCodeChange).toHaveBeenCalledWith('for i in range(10):')
  })

  it('places a tile into a blank via tap-to-select then tap-to-place', async () => {
    const user = userEvent.setup()
    let answer = {}
    const onSelectAnswer = vi.fn((next) => {
      answer = next
    })
    const { rerender } = render(
      <CodeArrangeTask
        task={INLINE_TASK}
        moduleType="python"
        selectedAnswer={answer}
        onSelectAnswer={onSelectAnswer}
      />
    )

    await user.click(screen.getByText('5'))
    rerender(
      <CodeArrangeTask
        task={INLINE_TASK}
        moduleType="python"
        selectedAnswer={answer}
        onSelectAnswer={onSelectAnswer}
      />
    )
    await user.click(screen.getByText('Tap to place'))

    expect(onSelectAnswer).toHaveBeenLastCalledWith({ S1: 'S1' })
  })

  it('renders the live drag mirror (dot + ghost tile) from externalDragCursor, positioned by its normalized coordinates', () => {
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{}}
        disabled
        externalDragCursor={{ tileId: 'L2', x: 0.25, y: 0.75, at: Date.now() }}
      />
    )

    const dot = screen.getByTestId('code-arrange-drag-dot')
    const ghost = screen.getByTestId('code-arrange-drag-ghost')
    expect(dot.style.left).toBe('25%')
    expect(dot.style.top).toBe('75%')
    expect(ghost).toHaveTextContent('print("done")')
  })

  it('shows no live drag mirror when no external drag is in progress', () => {
    render(<CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} disabled />)
    expect(screen.queryByTestId('code-arrange-drag-dot')).not.toBeInTheDocument()
  })

  it('shows "Drop here" on empty slots for a read-only viewer while externalDragCursor reports a live drag', () => {
    // Regression test: a live-mirror viewer is always `disabled`/`blocked`
    // (no real interaction there), but the slots must still show the same
    // invite text the teacher sees on their own screen while dragging — a
    // floating ghost tile moving over inert-looking slots is what "doesn't
    // look right" reported.
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{}}
        disabled
        externalDragCursor={{ tileId: 'L1', x: 0.5, y: 0.5, at: Date.now() }}
      />
    )

    expect(screen.getAllByText('Drop here')).toHaveLength(2)
    expect(screen.queryByText('Empty line')).not.toBeInTheDocument()
  })

  it('still shows the plain empty placeholder for a read-only viewer with no live drag', () => {
    render(<CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{}} disabled />)
    expect(screen.getAllByText('Empty line')).toHaveLength(2)
    expect(screen.queryByText('Drop here')).not.toBeInTheDocument()
  })

  it('never shows "Drop here" as an invite to interact for the tile currently placed in that exact slot', () => {
    // canReceive excludes activeId === placedFragmentId — a slot already
    // holding the tile being "dragged" (shouldn't normally happen for a
    // settled mirror, but guards the same rule interactive drags rely on).
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1' }}
        disabled
        externalDragCursor={{ tileId: 'L1', x: 0.5, y: 0.5, at: Date.now() }}
      />
    )

    // Appears twice: once in the filled slot, once in the floating ghost
    // clone (DragCursorMirror) — both expected while a live drag is mirrored.
    expect(screen.getAllByText('for i in range(5): print(i * 2)')).toHaveLength(2)
    expect(screen.getByText('Drop here')).toBeInTheDocument()
    expect(screen.queryByText('Empty line')).not.toBeInTheDocument()
  })

  it('reports its own drag position via onDragCursor the instant a tile is picked up, normalized to the board', () => {
    const getRectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200 })
    const onDragCursor = vi.fn()
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{}}
        onDragCursor={onDragCursor}
      />
    )

    const tile = screen.getByRole('button', { name: 'for i in range(5): print(i * 2)' })
    dragStartAt(tile, 100, 50)

    expect(onDragCursor).toHaveBeenCalledWith(
      expect.objectContaining({ tileId: 'L1', x: 0.25, y: 0.25 })
    )
    getRectSpy.mockRestore()
  })

  it('clears the drag mirror via onDragCursor(null) when the drag ends', () => {
    const getRectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200 })
    const onDragCursor = vi.fn()
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{}}
        onDragCursor={onDragCursor}
      />
    )

    const tile = screen.getByRole('button', { name: 'for i in range(5): print(i * 2)' })
    dragStartAt(tile, 100, 50)
    onDragCursor.mockClear()
    fireEvent.dragEnd(tile)

    expect(onDragCursor).toHaveBeenCalledWith(null)
    getRectSpy.mockRestore()
  })

  it('lets a tile be dragged from the shared pool into a slot on a different line than it was authored under', async () => {
    const user = userEvent.setup()
    const mixedTask = {
      taskType: 'code_arrange',
      moduleType: 'python',
      lines: [
        { id: 'L1', parts: [{ type: 'slot', id: 'L1', code: 'total = 0' }] },
        {
          id: 'L2',
          parts: [
            { type: 'text', text: 'for i in range(' },
            { type: 'slot', id: 'S1', code: '5' },
            { type: 'text', text: '):' },
          ],
        },
      ],
    }
    let answer = {}
    const onSelectAnswer = vi.fn((next) => {
      answer = next
    })
    const { rerender } = render(
      <CodeArrangeTask
        task={mixedTask}
        moduleType="python"
        selectedAnswer={answer}
        onSelectAnswer={onSelectAnswer}
      />
    )

    // S1's own correct tile ("5") tapped, then placed into L1's whole-line
    // slot (the first "Tap to place" target — L1 renders before L2) instead
    // of its own blank.
    await user.click(screen.getByText('5'))
    rerender(
      <CodeArrangeTask
        task={mixedTask}
        moduleType="python"
        selectedAnswer={answer}
        onSelectAnswer={onSelectAnswer}
      />
    )
    await user.click(screen.getAllByText('Tap to place')[0])

    expect(onSelectAnswer).toHaveBeenLastCalledWith({ L1: 'S1' })
  })
})

describe('CodeArrangeTask — Run gating', () => {
  it('keeps Run disabled with the Reload prompt when Python failed to load or is stuck', () => {
    const onPythonReload = vi.fn()
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1', L2: 'L2' }}
        pyodideStatus="error"
        onRun={vi.fn()}
        onPythonReload={onPythonReload}
      />
    )
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent(
      // Tiles are not restored by the reload in a live lesson: no safety promise (R3).
      '😴 Python fell asleep. Tap Reload to start Python again'
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reload 🔄' }))
    expect(onPythonReload).toHaveBeenCalledTimes(1)
  })

  it('treats a blank holding an unknown tile as empty', () => {
    render(
      <CodeArrangeTask
        task={PYTHON_TASK}
        moduleType="python"
        selectedAnswer={{ L1: 'L1', L2: 'ghost' }}
        onRun={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled()
    expect(screen.getByText('Fill in every blank to run (1 left).')).toBeInTheDocument()
  })
})

describe('CodeArrangeTask — tile feedback', () => {
  const FEEDBACK_TASK = {
    taskType: 'code_arrange',
    moduleType: 'python',
    lines: [
      {
        id: 'l1',
        parts: [
          { type: 'text', text: 'print(f"Hi ' },
          { type: 'slot', id: 's1', code: '{pet}' },
          { type: 'text', text: ' and ' },
          {
            type: 'slot',
            id: 's2',
            code: '{name}',
            wrongTiles: [{ tileId: 's1', hint: 'That one is the pet.' }],
          },
          { type: 'text', text: '")' },
        ],
      },
      { id: 'l2', parts: [{ type: 'slot', id: 's3', code: 'x = 1' }] },
    ],
    distractors: [{ id: 'd1', code: '{"pet"}', hint: 'Quotes mean exactly this text.' }],
    check: { type: 'output', operator: 'contains', value: 'Hi' },
  }

  it('turns a blank holding a known-wrong tile red with its hint, without hover', () => {
    const { container } = render(
      <CodeArrangeTask
        task={FEEDBACK_TASK}
        moduleType="python"
        selectedAnswer={{ s1: 'd1', s2: 's1', s3: 's3' }}
        onRun={vi.fn()}
      />
    )
    const hints = screen.getAllByTestId('code-arrange-tile-hint')
    expect(hints).toHaveLength(2)
    expect(hints[0]).toHaveTextContent('Quotes mean exactly this text.')
    expect(hints[1]).toHaveTextContent('That one is the pet.')
    expect(container.querySelectorAll('[data-tile-flagged="true"]')).toHaveLength(2)
    // Run stays available whatever is flagged.
    expect(screen.getByRole('button', { name: 'Run' })).toBeEnabled()
  })

  it('never marks a right tile, or a tile the author did not list', () => {
    const { container, rerender } = render(
      <CodeArrangeTask
        task={FEEDBACK_TASK}
        moduleType="python"
        selectedAnswer={{ s1: 's1', s2: 's2', s3: 's3' }}
      />
    )
    expect(screen.queryByTestId('code-arrange-tile-hint')).not.toBeInTheDocument()
    rerender(
      <CodeArrangeTask
        task={FEEDBACK_TASK}
        moduleType="python"
        selectedAnswer={{ s1: 's2', s2: 's3', s3: 's1' }}
      />
    )
    expect(screen.queryByTestId('code-arrange-tile-hint')).not.toBeInTheDocument()
    expect(container.querySelectorAll('[data-tile-flagged="true"]')).toHaveLength(0)
  })

  it('flags nothing on a task without tile-feedback fields', () => {
    render(<CodeArrangeTask task={PYTHON_TASK} moduleType="python" selectedAnswer={{ L2: 'D1' }} />)
    expect(screen.queryByTestId('code-arrange-tile-hint')).not.toBeInTheDocument()
  })
})
