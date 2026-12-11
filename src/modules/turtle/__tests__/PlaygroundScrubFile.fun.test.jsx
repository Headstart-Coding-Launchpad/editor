// Fun moment (Ryan "yes build playground scrub and files", 11 Dec 2026): in the Turtle playground
// a child grabs the 100 in `turtle.forward(100)`, drags it, and the square grows while they drag;
// then they save the drawing as a .py file from More, and opening that file later brings it back.
import React, { useState } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorView } from '@codemirror/view'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace'
import { getModuleDefinition } from '../../definitions.js'

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({}))
})

vi.mock('../draw.js', async (importOriginal) => ({
  ...(await importOriginal()),
  drawTurtleCommands: () => {},
  sizeCanvasToDisplay: () => false,
}))

vi.mock('../../../shared/resultPane/useWorkspaceLayout.js', () => ({
  useWorkspaceLayout: () => ({ ref: () => {}, layout: 'side', inset: 0 }),
}))

const playground = { id: '__playground__turtle', isPlayground: true, type: 'turtle', tasks: [] }
const playgroundTask = getModuleDefinition('turtle').lifecycle.playgroundTask()

let scrubPreview
let resetForTaskChange
function Harness({ lesson = playground, task = playgroundTask, initialCode = task.starterCode }) {
  const [code, setCode] = useState(initialCode)
  const cs = {
    code,
    running: false,
    pyodideStatus: 'ready',
    output: '',
    runStatus: null,
    checkPassed: false,
    checkAttempted: false,
    errorLine: null,
    inPersonalSandbox: false,
    turtleResult: null,
    handleRun: vi.fn(),
    handleStop: vi.fn(),
    handleCodeChange: (next) => setCode(next),
    handleResetCode: () => setCode(task.starterCode),
    resetForTaskChange,
    scrubPreview,
    handleScrubCommit: vi.fn(),
    readSavedTaskCode: vi.fn(),
  }
  return (
    <>
      <output data-testid="code">{code}</output>
      <StudentWorkspace lesson={lesson} task={task} cs={cs} isMobile={false} />
    </>
  )
}

const pageCode = () => screen.getByTestId('code').textContent
const editorView = () => EditorView.findFromDOM(document.querySelector('.cm-editor'))

let downloads
beforeEach(() => {
  scrubPreview = vi.fn(() => 'preview')
  resetForTaskChange = vi.fn()
  downloads = []
  URL.createObjectURL = vi.fn((blob) => {
    downloads.push({ blob })
    return `blob:${downloads.length}`
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    downloads[downloads.length - 1].name = this.download
  })
})
afterEach(() => vi.restoreAllMocks())

// Puts the caret on the `turtle.forward(100)` line, so its number shows the drag handle.
function caretOnForward() {
  const view = editorView()
  const at = view.state.doc.toString().indexOf('forward(100)') + 'forward('.length
  act(() => {
    view.focus()
    view.dispatch({ selection: { anchor: at } })
  })
}

function openMore() {
  fireEvent.click(screen.getByRole('button', { name: /More/ }))
  return screen.getByRole('menu', { name: 'More' })
}

describe('Fun moment: drag the square bigger, save it, open it again', () => {
  it('dragging the 100 redraws the square while dragging, and the new size stays', async () => {
    render(<Harness />)
    caretOnForward()
    const handle = await waitFor(() => {
      const found = document.querySelector('.cm-scrubHandle')
      expect(found).not.toBeNull()
      return found
    })
    fireEvent.pointerDown(handle, { button: 0, pointerType: 'mouse', clientX: 100, clientY: 10 })
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 160, clientY: 10 })
    // The drawing re-runs as a preview while the value moves.
    expect(scrubPreview).toHaveBeenCalled()
    const previewed = scrubPreview.mock.lastCall[0]
    expect(previewed).toMatch(/turtle\.forward\((\d+)\)/)
    expect(previewed).not.toContain('turtle.forward(100)')
    fireEvent.pointerUp(window, { pointerType: 'mouse', clientX: 160, clientY: 10 })
    await waitFor(() => expect(pageCode()).toBe(previewed))
  })

  it('More has Open file and Save file; a saved file opens again over other code', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const menu = openMore()
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent)
    ).toEqual(['📂 Open file', '💾 Save file', '↺ Reset code'])
    await user.click(within(menu).getByRole('menuitem', { name: /Save file/ }))
    expect(downloads).toHaveLength(1)
    expect(downloads[0].name).toBe('turtle_playground.py')
    expect(await downloads[0].blob.text()).toBe(playgroundTask.starterCode)

    act(() => editorView().dispatch({ changes: { from: 0, insert: '# mine\n' } }))
    await waitFor(() => expect(pageCode()).toMatch(/^# mine/))
    fireEvent.change(screen.getByTestId('playground-open-file-input'), {
      target: { files: [new File([downloads[0].blob], 'square.py')] },
    })
    const ask = await screen.findByRole('dialog', { name: 'Open square.py?' })
    await user.click(within(ask).getByRole('button', { name: 'Open the file' }))
    await waitFor(() => expect(pageCode()).toBe(playgroundTask.starterCode))
    expect(resetForTaskChange).toHaveBeenCalledTimes(1)
  })
})

describe('Turtle Open file and Save file', () => {
  it('Open file in More opens the device file picker', () => {
    render(<Harness />)
    const input = screen.getByTestId('playground-open-file-input')
    const click = vi.spyOn(input, 'click').mockImplementation(() => {})
    fireEvent.click(within(openMore()).getByRole('menuitem', { name: /Open file/ }))
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('is only in the playground, never in a lesson', () => {
    render(<Harness lesson={{ id: 'lesson-1', type: 'turtle', tasks: [] }} />)
    expect(screen.queryByTestId('playground-open-file-input')).toBeNull()
    const names = within(openMore())
      .getAllByRole('menuitem')
      .map((item) => item.textContent)
    expect(names).toEqual(['↺ Reset code'])
  })
})
