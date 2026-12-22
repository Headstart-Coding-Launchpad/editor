import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HtmlEditor from '../HtmlEditor'
import ElectronicsWorkspace from '../../electronics/ElectronicsWorkspace.jsx'
import { DEFAULT_CIRCUIT } from '../../electronics/circuit.js'

// Fun moment (phone, sketch 5, Ryan OK 11 Dec): on a phone the MicroPython tab opens with the
// same calm key row Python has (a few keys and More keys), so the code starts near the top of the
// screen, not under a 24-key grid; and an HTML page gets a row of < > / = keys to tap.
// Touch only: a mouse screen keeps its toolbar as before.

let coarse = true
beforeEach(() => {
  coarse = true
  window.matchMedia = (query) => ({
    matches: coarse && query === '(pointer: coarse)',
    addListener: () => {},
    removeListener: () => {},
  })
})
afterEach(() => {
  delete window.matchMedia
})

describe('MicroPython tab on a phone', () => {
  const open = () => {
    render(<ElectronicsWorkspace circuit={DEFAULT_CIRCUIT} onChange={vi.fn()} showCodeTab />)
    fireEvent.click(screen.getByRole('button', { name: 'MicroPython' }))
  }

  it('shows one calm row of keys with More keys, not the whole grid, and keeps Emoji', () => {
    open()
    const row = screen.getByRole('toolbar', { name: 'Python keys' })
    expect(within(row).getByRole('button', { name: /More keys/ })).toBeInTheDocument()
    expect(within(row).getAllByRole('button').length).toBeLessThan(12)
    expect(screen.queryByRole('button', { name: '\\' })).not.toBeInTheDocument()
    fireEvent.click(within(row).getByRole('button', { name: /More keys/ }))
    expect(
      within(screen.getByRole('group', { name: 'More keys' })).getByRole('button', { name: '\\' })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /emoji/i })).toBeInTheDocument()
  })
})

describe('HTML editor key row', () => {
  const files = [{ name: 'index.html', type: 'html', content: '<p>Hi</p>\n' }]

  it('on touch: < > / = keys in one row, the rest behind More keys', () => {
    render(<HtmlEditor files={files} activeFile="index.html" onFileChange={vi.fn()} />)
    const row = screen.getByRole('toolbar', { name: 'HTML keys' })
    for (const key of ['<', '>', '/', '=']) {
      expect(within(row).getByRole('button', { name: key })).toBeInTheDocument()
    }
    expect(within(row).getByRole('button', { name: /More keys/ })).toBeInTheDocument()
  })

  it('with a mouse: no key row', () => {
    coarse = false
    render(<HtmlEditor files={files} activeFile="index.html" onFileChange={vi.fn()} />)
    expect(screen.queryByRole('toolbar', { name: 'HTML keys' })).not.toBeInTheDocument()
  })

  it('read-only (a tutor or a broadcast): no key row', () => {
    render(<HtmlEditor files={files} activeFile="index.html" readOnly />)
    expect(screen.queryByRole('toolbar', { name: 'HTML keys' })).not.toBeInTheDocument()
  })
})
