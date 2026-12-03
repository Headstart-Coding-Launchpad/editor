// Fun moment (sketch "Open a .py file in the playground", Ryan "Grand yes build" 3 Dec 2026): a
// child saves their dragon program as a .py file, changes the page, opens the file again and
// their dragon is back. The Python playground's code row has Open file and Save file before
// Blocks; opening over code on the page asks first (Cancel / Save mine first / Open the file).
import React, { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StudentWorkspace from '../StudentWorkspace'
import PlaygroundFileButtons from '../PlaygroundFileButtons'

const playground = { id: '__playground__python', isPlayground: true, type: 'python' }
const blankTask = { id: 1, title: 'Python playground', starterCode: '' }

function Harness({ initialCode, lesson = playground, task = blankTask }) {
  const [code, setCode] = useState(initialCode)
  const cs = {
    code,
    output: '',
    runStatus: null,
    checkPassed: false,
    running: false,
    runningTests: false,
    testResults: null,
    pyodideStatus: 'ready',
    inPersonalSandbox: false,
    handleRun: vi.fn(),
    handleStop: vi.fn(),
    handleRunTests: vi.fn(),
    handleResetCode: () => setCode(task.starterCode),
    resetForTaskChange,
    handleCodeChange: (next) => setCode(next),
    handleEditorSelection: vi.fn(),
    handleEditorActivity: vi.fn(),
    handleInputSubmit: vi.fn(),
    handleInputChange: vi.fn(),
    publishOutputCollapsed: vi.fn(),
    dismissHighlight: vi.fn(),
    readSavedTaskCode: vi.fn(),
  }
  return (
    <>
      <output data-testid="code">{code}</output>
      <button onClick={() => setCode(code + 'y')}>Type y</button>
      <StudentWorkspace
        lesson={lesson}
        task={task}
        cs={cs}
        lessonId={lesson.id}
        identityId="student-1"
        viewingTaskId={null}
        isSandbox={false}
        isViewingPrev={false}
        isForcedTeacherLive={false}
        isMobile={false}
        isTeacherEditing={false}
        teacherLiveCode=""
        whatToChange={{ folded: false, onToggle: () => {} }}
      />
    </>
  )
}

const pageCode = () => screen.getByTestId('code').textContent
const fileInput = () => screen.getByTestId('playground-open-file-input')

let downloads
let resetForTaskChange
beforeEach(() => {
  downloads = []
  resetForTaskChange = vi.fn()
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

describe('Fun moment: save my dragon, change the page, open it again', () => {
  it('Open file and Save file sit before Blocks, with Run still last', () => {
    render(<Harness initialCode="" />)
    const row = screen.getByRole('group', { name: 'Code' })
    const names = within(row)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') || b.textContent)
    const at = (name) => names.findIndex((n) => n.includes(name))
    expect(at('Open file')).toBeGreaterThan(-1)
    expect(at('Open file')).toBeLessThan(at('Save file'))
    expect(at('Save file')).toBeLessThan(at('Blocks'))
    expect(names.at(-1)).toBe('Run')
  })

  it('saves the code as a .py file, then opening that file brings the dragon back', async () => {
    const user = userEvent.setup()
    const dragon = 'dragon = "🐉"\nfor i in range(3):\n\tprint(dragon)\n'
    render(<Harness initialCode={dragon} />)

    await user.click(screen.getByRole('button', { name: 'Save file' }))
    expect(downloads).toHaveLength(1)
    expect(downloads[0].name).toBe('python_playground.py')
    expect(await downloads[0].blob.text()).toBe(dragon)

    fireEvent.change(fileInput(), {
      target: { files: [new File(['print("oops")'], 'oops.py')] },
    })
    // Code on the page: the child is asked first.
    const ask = await screen.findByRole('dialog', { name: 'Open oops.py?' })
    expect(ask).toHaveTextContent('It will replace the code on this page.')
    await user.click(within(ask).getByRole('button', { name: 'Open the file' }))
    await waitFor(() => expect(pageCode()).toBe('print("oops")'))

    fireEvent.change(fileInput(), {
      target: { files: [new File([downloads[0].blob], 'my_dragon.py')] },
    })
    const again = await screen.findByRole('dialog', { name: 'Open my_dragon.py?' })
    await user.click(within(again).getByRole('button', { name: 'Open the file' }))
    await waitFor(() => expect(pageCode()).toBe(dragon))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Saving again keeps the file's own name.
    await user.click(screen.getByRole('button', { name: 'Save file' }))
    expect(downloads.at(-1).name).toBe('my_dragon.py')
  })
})

describe('Playground Open file', () => {
  it('opens straight away on an empty or untouched starter page', async () => {
    const task = { ...blankTask, title: 'Stage playground', starterCode: 'from stage import *\n' }
    render(<Harness initialCode={task.starterCode} task={task} />)
    fireEvent.change(fileInput(), { target: { files: [new File(['print(1)'], 'a.py')] } })
    await waitFor(() => expect(pageCode()).toBe('print(1)'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Cancel keeps the code; Save mine first downloads it and then opens the file', async () => {
    const user = userEvent.setup()
    render(<Harness initialCode="mine = 1" />)
    const pick = () =>
      fireEvent.change(fileInput(), { target: { files: [new File(['theirs = 2'], 'b.py')] } })

    pick()
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(pageCode()).toBe('mine = 1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    pick()
    await user.click(await screen.findByRole('button', { name: 'Save mine first' }))
    expect(await downloads[0].blob.text()).toBe('mine = 1')
    await waitFor(() => expect(pageCode()).toBe('theirs = 2'))
  })

  it('clears the picker after each pick, so the same file can be picked twice', async () => {
    render(<Harness initialCode="" />)
    fireEvent.change(fileInput(), { target: { files: [new File(['x = 1'], 'x.py')] } })
    await waitFor(() => expect(pageCode()).toBe('x = 1'))
    expect(fileInput().value).toBe('')
  })

  it('says kindly when the file is not a .py file, and leaves the code alone', async () => {
    render(<Harness initialCode="keep = 1" />)
    fireEvent.change(fileInput(), { target: { files: [new File(['hi'], 'notes.txt')] } })
    const note = await screen.findByRole('dialog', { name: /can.t open notes\.txt/i })
    expect(note).toHaveTextContent('.py')
    fireEvent.click(within(note).getByRole('button', { name: 'OK' }))
    expect(pageCode()).toBe('keep = 1')
  })

  it('a tight row (a phone) has one File button whose dialog saves or opens', async () => {
    const user = userEvent.setup()
    const cs = { code: 'mine = 1', running: false, handleCodeChange: vi.fn() }
    render(<PlaygroundFileButtons cs={cs} task={blankTask} tight />)
    expect(screen.queryByRole('button', { name: 'Open file' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'File' }))
    const menu = screen.getByRole('dialog', { name: 'My Python file' })
    expect(within(menu).getByRole('button', { name: 'Open file' })).toBeInTheDocument()
    await user.click(within(menu).getByRole('button', { name: 'Save file' }))
    expect(await downloads[0].blob.text()).toBe('mine = 1')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opening a file clears the old run, and Reset Code forgets the file name', async () => {
    const user = userEvent.setup()
    render(<Harness initialCode="" />)
    fireEvent.change(fileInput(), { target: { files: [new File(['x = 1'], 'x.py')] } })
    await waitFor(() => expect(pageCode()).toBe('x = 1'))
    expect(resetForTaskChange).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: /Reset/ }))
    await user.click(screen.getByRole('button', { name: 'Type y' }))
    await user.click(screen.getByRole('button', { name: 'Save file' }))
    expect(downloads.at(-1).name).toBe('python_playground.py')
  })

  it('the phone File dialog: Cancel, a backdrop tap and Escape close it; focus stays and returns', async () => {
    const user = userEvent.setup()
    const cs = { code: 'mine = 1', running: false, handleCodeChange: vi.fn() }
    render(<PlaygroundFileButtons cs={cs} task={blankTask} tight />)
    const file = screen.getByRole('button', { name: 'File' })
    await user.click(file)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(file).toHaveFocus()

    await user.click(file)
    fireEvent.click(screen.getByRole('dialog'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(file)
    const buttons = within(screen.getByRole('dialog')).getAllByRole('button')
    buttons.at(-1).focus()
    await user.tab()
    expect(buttons[0]).toHaveFocus()
    document.body.focus()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(file).toHaveFocus()
  })

  it('while a program runs, File still opens and saves; only Open waits', async () => {
    const user = userEvent.setup()
    const cs = { code: 'mine = 1', running: true, handleCodeChange: vi.fn() }
    render(<PlaygroundFileButtons cs={cs} task={blankTask} tight />)
    await user.click(screen.getByRole('button', { name: 'File' }))
    const menu = screen.getByRole('dialog', { name: 'My Python file' })
    expect(within(menu).getByRole('button', { name: 'Open file' })).toBeDisabled()
    await user.click(within(menu).getByRole('button', { name: 'Save file' }))
    expect(await downloads[0].blob.text()).toBe('mine = 1')
  })

  it('is only in the playground, never in a lesson', () => {
    render(<Harness initialCode="" lesson={{ id: 'lesson-1', type: 'python' }} />)
    expect(screen.queryByRole('button', { name: 'Open file' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save file' })).not.toBeInTheDocument()
  })
})
