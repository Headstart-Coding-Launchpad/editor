import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import StudentModal from '../StudentModal'
import { editToolLabel } from '../student-modal/constants'

// The Student View's Tools menu (sketch OK'd 17 Dec 2026): six plain actions first, then More
// with every other tool in plain words. The highlight bar's marks say what they mean.

vi.mock('../../../shared/CodeEditor', () => ({
  CodeEditor: ({ value }) => <textarea data-testid="code-editor" value={value ?? ''} readOnly />,
}))
vi.mock('../IframePreview', () => ({ default: () => <div data-testid="iframe-preview" /> }))
vi.mock('../OutputPanel', () => ({ default: () => <div data-testid="output-panel" /> }))
vi.mock('../ExplainerPanel', () => ({ default: () => <div data-testid="explainer-panel" /> }))
vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../../shared/TopicLibraryView', () => ({ TopicLibraryDialog: () => null }))
vi.mock('../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
}))

const LESSON = {
  type: 'python',
  tasks: [
    {
      id: 1,
      title: 'Make a score',
      check: { type: 'output_contains', value: 'Score' },
      codeStages: [
        { role: 'support', label: 'Hint', code: 'score = 0' },
        { role: 'complete', label: 'Complete', code: 'print("Score")' },
      ],
    },
  ],
}

function props() {
  return {
    student: {
      anonymousId: 'ben',
      displayName: 'Ben',
      online: true,
      currentCode: 'score = 0',
      lastRunStatus: 'success',
    },
    lesson: LESSON,
    session: { state: 'active', currentTaskId: 1 },
    isLive: true,
    onStopLive: vi.fn(),
    onClose: vi.fn(),
    onRemoteReset: vi.fn(),
    onRequestTeacherEdit: vi.fn(),
    onOverrideCheck: vi.fn(),
    onRevealSupportStage: vi.fn(),
    onRemoteRun: vi.fn(),
    onSendMessage: vi.fn(),
    onPushTeacherPaneCommand: vi.fn(),
    onRequestShareSnapshot: vi.fn(),
    onRequestFullscreen: vi.fn(),
    onAddHighlight: vi.fn(),
  }
}

describe('Student View Tools: six plain actions, the rest behind More', () => {
  it('lists the six actions in plain words, each doing its old job', () => {
    const p = props()
    render(<StudentModal {...p} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    const quick = screen.getByTestId('student-modal-quick-tools')
    const buttons = within(quick).getAllByRole('button')
    const names = [
      'Edit their code',
      'Mark passed',
      'Reveal solution',
      'Run their code',
      'Send a message…',
      'Move their screen here',
      'More tools',
    ]
    expect(buttons).toHaveLength(names.length)
    names.forEach((name, i) => expect(buttons[i]).toHaveAccessibleName(name))
    // The long grid waits behind More.
    expect(screen.queryByTestId('student-modal-tools')).toBeNull()

    fireEvent.click(within(quick).getByRole('button', { name: 'Mark passed' }))
    expect(p.onOverrideCheck).toHaveBeenCalledWith('ben', true, null, 1)
  })

  it('moves their screen, runs their code and reveals the solution', () => {
    const p = props()
    render(<StudentModal {...p} />)
    const tools = () => fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    tools()
    fireEvent.click(screen.getByRole('button', { name: 'Move their screen here' }))
    expect(p.onPushTeacherPaneCommand).toHaveBeenCalledWith('ben', {
      mode: 'force',
      panes: ['instructions'],
    })
    tools()
    fireEvent.click(screen.getByRole('button', { name: 'Run their code' }))
    expect(p.onRemoteRun).toHaveBeenCalledWith('ben')
    tools()
    fireEvent.click(screen.getByRole('button', { name: 'Reveal solution' }))
    expect(p.onRevealSupportStage).toHaveBeenCalledWith('ben', 1, 1, {
      source: 'teacher',
      stageLabel: 'Complete',
    })
    expect(p.onRemoteReset).toHaveBeenCalledWith('ben', 'reveal_stage_1')
    tools()
    fireEvent.click(screen.getByRole('button', { name: 'Send a message…' }))
    expect(screen.getByText(/A friendly pop-up will appear on Ben/)).toBeInTheDocument()
  })

  it('keeps every other tool under More, in plain words', () => {
    render(<StudentModal {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    fireEvent.click(screen.getByRole('button', { name: 'More tools' }))
    const more = screen.getByTestId('student-modal-tools')
    for (const name of [
      /Share a copy with the class/,
      /Mark task failed, with a hint/,
      /Export work/,
      /Ask to go fullscreen/,
    ])
      expect(within(more).getByRole('button', { name })).toBeInTheDocument()
    expect(within(more).getByText('Choose what they see first')).toBeInTheDocument()
    expect(within(more).getByText('Highlight a part of their screen')).toBeInTheDocument()
    expect(within(more).queryByText('Set stage')).toBeNull()
    // Not said twice: the six live above.
    expect(within(more).queryByRole('button', { name: /Run their code|Run on student/ })).toBeNull()
    expect(within(more).queryByRole('button', { name: /Mark task passed/ })).toBeNull()
    expect(within(more).queryByRole('button', { name: /Edit Code|Edit their code/ })).toBeNull()
  })

  it('shows no empty Reveal heading when the solution (now above) is the only reveal', () => {
    const task = { ...LESSON.tasks[0], codeStages: [LESSON.tasks[0].codeStages[1]] }
    render(
      <StudentModal {...props()} lesson={{ ...LESSON, tasks: [task] }} onSetAutoReveal={vi.fn()} />
    )
    fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
    expect(screen.getByRole('button', { name: 'Reveal solution' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'More tools' }))
    const more = screen.getByTestId('student-modal-tools')
    expect(within(more).getByText('Show hints on every task')).toBeInTheDocument()
    expect(within(more).queryByText('Reveal')).toBeNull()
  })

  it('words the edit action from the module copy only when it starts with Edit', () => {
    expect(editToolLabel('Edit Blocks')).toBe('Edit their blocks')
    expect(editToolLabel('Edit Code')).toBe('Edit their code')
    expect(editToolLabel('Change the breadboard')).toBe('Edit their work')
    expect(editToolLabel(undefined)).toBe('Edit their work')
  })
})

describe('the highlight bar’s marks say what they mean', () => {
  it('labels each mark in words, and shows the chosen one’s word on the bar', () => {
    render(<StudentModal {...props()} />)
    const marks = screen.getByRole('group', { name: 'Mark' })
    const words = within(marks)
      .getAllByRole('button')
      .map((button) => button.getAttribute('data-tip'))
    expect(words).toEqual([
      'Right: puts a ✅ on their code',
      'Mistake: puts a ❌ on their code',
      'Question: puts a ❓ on their code',
      'Idea: puts a 💡 on their code',
      'Great work: puts a ⭐ on their code',
    ])
    expect(within(marks).getByRole('button', { pressed: true })).toHaveTextContent('Right')
  })
})
