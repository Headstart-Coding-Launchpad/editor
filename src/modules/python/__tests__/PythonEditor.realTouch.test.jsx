import React from 'react'
import { act, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import PythonEditor from '../PythonEditor'

// A real touch is remembered at module level for the whole page, so this stays one test in its own
// file: it can't leak into another.
const keyRow = () => screen.queryByRole('toolbar', { name: 'Python keys' })
const send = (type, props) =>
  act(async () => {
    window.dispatchEvent(Object.assign(new Event(type), props))
    await vi.advanceTimersByTimeAsync(150)
  })

it('shows the key row once a finger gesture has ended on a mouse-first screen, and keeps it', async () => {
  vi.useFakeTimers()
  const editor = <PythonEditor calm code="" onChange={vi.fn()} />
  const { unmount } = render(editor)

  await send('pointerdown', { pointerType: 'mouse' })
  await send('pointerup', { pointerType: 'mouse' })
  await send('pointerdown', { pointerType: 'pen' })
  await send('touchend', { touches: [] })
  expect(keyRow()).not.toBeInTheDocument()

  // A pan or pinch: pointercancel arrives as it starts, with the fingers still on the screen.
  await send('pointerdown', { pointerType: 'touch' })
  await send('pointercancel', { pointerType: 'touch' })
  expect(keyRow()).not.toBeInTheDocument()
  await send('touchend', { touches: [{}] }) // one finger of two lifted
  expect(keyRow()).not.toBeInTheDocument()

  await send('touchcancel', { touches: [] })
  expect(keyRow()).toBeInTheDocument()
  // The next editor (another task) has it from the start.
  unmount()
  render(editor)
  expect(keyRow()).toBeInTheDocument()
  vi.useRealTimers()
})
