// The tutor's copies of a board show the LED pop only where the student's own screen does: not in
// a session sandbox, not while the student is in their own sandbox.
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StudentModal from '../../../app/components/StudentModal.jsx'
import { serializeCircuit } from '../circuit.js'
import { LOOP, launchPad, wire } from './helpers/launchPad.jsx'

vi.mock('../../../shared/firebase', () => ({ db: {}, auth: {}, firestore: {} }))

const [, , toSwitch, home] = LOOP
const STRAIGHT = launchPad([wire('d', 'bat.positive', 'led.anode'), toSwitch, home])
const lesson = {
  type: 'electronics',
  tasks: [{ id: 1, title: 'Pop', ledBurnout: true, starterCircuit: STRAIGHT }],
}
const student = {
  anonymousId: 's',
  displayName: 'Sam',
  online: true,
  currentCode: serializeCircuit(STRAIGHT),
}

const popped = () => document.querySelectorAll('[data-led-popped]').length
const modal = ({ state = 'active', ...extra } = {}) => (
  <StudentModal
    student={{ ...student, ...extra }}
    lesson={lesson}
    session={{ state, currentTaskId: 1 }}
    isLive
    onClose={vi.fn()}
    onRequestTeacherEdit={vi.fn()}
    onPushTeacherLiveCode={vi.fn()}
    onCommitTeacherEdit={vi.fn()}
    onCancelTeacherEdit={vi.fn()}
  />
)

function startEdit(props) {
  const { rerender } = render(modal(props))
  fireEvent.click(screen.getByRole('button', { name: /^Tools/ }))
  fireEvent.click(screen.getByRole('button', { name: /Edit/ }))
  rerender(modal({ ...props, teacherEditRequestedAt: 1 }))
  rerender(modal({ ...props, teacherEditRequestedAt: 1, teacherEditAcceptedAt: 2 }))
  expect(screen.getByRole('button', { name: /Finish|Done|Save/ })).toBeInTheDocument()
}

describe('Electronics: the pop on the tutor’s copies follows the student’s sandbox', () => {
  it.each([
    ['watching the lesson board', {}, 1],
    ['watching in a session sandbox', { state: 'sandbox' }, 0],
    ['watching a student in their own sandbox', { inPersonalSandbox: true }, 0],
  ])('%s', (_, props, count) => {
    render(modal(props))
    expect(popped()).toBe(count)
  })

  it.each([
    ['editing the lesson board', {}, 1],
    ['editing in a session sandbox', { state: 'sandbox' }, 0],
    ['editing a student in their own sandbox', { inPersonalSandbox: true }, 0],
  ])('%s', (_, props, count) => {
    startEdit(props)
    expect(popped()).toBe(count)
  })
})
