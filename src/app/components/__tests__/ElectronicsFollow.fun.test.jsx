import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentModal from '../StudentModal'
import {
  DEFAULT_CIRCUIT,
  makeComponent,
  serializeCircuit,
} from '../../../modules/electronics/circuit'

// The tutor lights a path on Sam's board, then moves to Mia, whose board has parts of the same
// names: Mia's opens plain, and Escape clears a lit path before it closes the card.
vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))
vi.mock('../../../shared/markdown', () => ({
  MarkdownRenderer: ({ content }) => <div>{content}</div>,
}))
vi.mock('../../../shared/TopicLibraryView', () => ({ TopicLibraryDialog: () => null }))

const board = serializeCircuit({
  ...DEFAULT_CIRCUIT,
  components: [
    makeComponent('battery', 1, { row: 2, col: 6 }),
    makeComponent('buzzer', 1, { row: 2, col: 12 }),
  ],
  wires: [
    { id: 'w1', from: 'battery1.positive', to: 'buzzer1.positive' },
    { id: 'w2', from: 'buzzer1.negative', to: 'battery1.negative' },
  ],
})
const student = (id, name) => ({
  anonymousId: id,
  displayName: name,
  online: true,
  currentCode: board,
})
const card = (who, taskId, onClose = vi.fn()) => (
  <StudentModal
    student={who}
    lesson={{ id: 'l', type: 'electronics', tasks: [1, 2].map((id) => ({ id, title: `T${id}` })) }}
    session={{ state: 'active', currentTaskId: taskId }}
    isLive
    onClose={onClose}
  />
)
const line = () => document.querySelector('[data-follow-line]')
const tapBuzzer = () =>
  fireEvent.click(
    [...document.querySelectorAll('[data-component]')].find((el) => /Buzzer/.test(el.textContent)),
    { detail: 0 }
  )

describe('a lit path stays with the board it was lit on', () => {
  it('goes when the tutor moves to another student or the class to another task', () => {
    const { rerender } = render(card(student('sam', 'Sam'), 1))
    tapBuzzer()
    expect(line()).not.toBeNull()
    rerender(card(student('mia', 'Mia'), 1))
    expect(line()).toBeNull()
    tapBuzzer()
    expect(line()).not.toBeNull()
    rerender(card(student('mia', 'Mia'), 2))
    expect(line()).toBeNull()
  })

  it('a tutor on the MicroPython tab stays there when moving to another student', () => {
    const task = { id: 1, title: 'T1', microcontroller: { enabled: true } }
    const view = (who) => (
      <StudentModal
        student={who}
        lesson={{ id: 'l', type: 'electronics', tasks: [task] }}
        session={{ state: 'active', currentTaskId: 1 }}
        isLive
        onClose={vi.fn()}
      />
    )
    const { rerender } = render(view(student('sam', 'Sam')))
    fireEvent.click(screen.getByRole('button', { name: /MicroPython/ }))
    expect(document.querySelector('[data-component]')).toBeNull()
    rerender(view(student('mia', 'Mia')))
    expect(document.querySelector('[data-component]')).toBeNull()
  })

  it('Escape clears the path first, then closes the card', () => {
    const onClose = vi.fn()
    render(card(student('sam', 'Sam'), 1, onClose))
    tapBuzzer()
    const panel = screen.getByRole('complementary', { name: 'Part details' })
    const close = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Close')
    close.focus()
    fireEvent.click(close)
    expect(line()).not.toBeNull()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(line()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})
