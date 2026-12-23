import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ElectronicsWorkspace from '../ElectronicsWorkspace.jsx'
import TeacherLiveView from '../TeacherLiveView.jsx'
import { DEFAULT_CIRCUIT, makeComponent, serializeCircuit } from '../circuit.js'

// Fun moment (Ryan, 23 Dec 2026, "Yes tablet wiring"): Sam holds a tablet upright. Tapping a part
// used to squeeze the board out of sight. Now the parts are one row to swipe above the board, the
// part's controls rise from the bottom with a big Close, and the Output sits underneath.
//
// jsdom does no layout, so this reads the upright-tablet rules out of index.css and asks which of
// them match each element of the real screen. The size switch itself is checked in a browser.

const css = fs.readFileSync(path.resolve(__dirname, '../../../index.css'), 'utf8')
const block = (css.split('/* upright-electronics */')[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
const QUERY = '@container elec (max-width: 820px)'
const rules = [
  ...block.slice(block.indexOf('{', block.indexOf(QUERY)) + 1).matchAll(/([^{}]+)\{([^{}]*)\}/g),
].map(([, selector, body]) => ({
  selector: selector.trim(),
  style: Object.fromEntries(
    body
      .split(';')
      .filter((line) => line.includes(':'))
      .map((line) => line.split(':').map((x) => x.replace('!important', '').trim()))
  ),
}))
const upright = (el) =>
  Object.assign({}, ...rules.filter((r) => el.matches(r.selector)).map((r) => r.style))
const hidden = (el) => {
  for (let n = el; n; n = n.parentElement) if (upright(n).display === 'none') return true
  return false
}

function board() {
  const pico = makeComponent('microcontroller', 1, { row: 4, col: 2 })
  const resistor = { ...makeComponent('resistor', 1, { row: 1, col: 12 }), label: 'Res' }
  return { ...DEFAULT_CIRCUIT, components: [pico, resistor], wires: [] }
}
const open = () =>
  fireEvent.click(
    [...document.querySelectorAll('[data-component]')].find((el) => el.textContent.includes('Res'))
  )
const panel = () => screen.getByRole('complementary', { name: 'Part details' })
const palette = () => screen.getByRole('button', { name: 'Battery' }).parentElement
const shell = () => screen.getByText('Electronics').closest('.elec-shell')

describe('Electronics on an upright tablet', () => {
  it('makes the parts one sideways-scrolling row above the board', () => {
    render(<ElectronicsWorkspace circuit={board()} title="Electronics" onChange={vi.fn()} />)
    expect(upright(palette())).toMatchObject({ 'flex-direction': 'row', 'overflow-x': 'auto' })
    expect(upright(palette().parentElement)['grid-template-columns']).toBe('minmax(0, 1fr)')
  })

  it('shows the part panel as a sheet below the board: controls and a big Close, no readouts', () => {
    render(<ElectronicsWorkspace circuit={board()} title="Electronics" onChange={vi.fn()} />)
    open()
    // Below the board, never over it: the follow line, Tidy up and the parts stay in sight.
    expect(upright(panel()).position).toBeUndefined()
    expect(upright(panel().parentElement)['grid-template-rows']).toBe('auto minmax(120px, 1fr)')
    expect(upright(screen.getByRole('button', { name: 'Close' }))['min-height']).toBe('48px')
    for (const el of [
      screen.getByRole('button', { name: 'Rotate 90 deg' }),
      screen.getByRole('button', { name: 'Delete part' }),
      screen.getByRole('combobox', { name: 'Resistance' }),
    ])
      expect(hidden(el)).toBe(false)
    expect(hidden(panel().querySelector('dl'))).toBe(true)
    fireEvent.click(document.querySelector('[data-component]')) // the Micro Controller
    expect(hidden(panel().querySelector('p'))).toBe(true)
  })

  it('puts the Output under the board, and its folded rail lies flat', () => {
    render(<ElectronicsWorkspace circuit={board()} title="Electronics" onChange={vi.fn()} />)
    const split = shell().parentElement.parentElement
    const output = () => split.lastElementChild
    expect(shell().classList.contains('elec-frame')).toBe(false)
    expect(upright(split)['flex-direction']).toBe('column')
    // The Output gives way to the editor while an on-screen keyboard is up.
    expect(upright(output()).flex).toBe('0 0 max(110px, calc(220px - var(--elec-kb)))')
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(upright(output())['flex-basis']).toBe('44px')
    expect(upright(screen.getByRole('button', { name: 'Output' }))['writing-mode']).toBe(
      'horizontal-tb'
    )
  })

  // Layout itself is checked in a browser; these pin what broke there.
  it('never contains the height, and changes nothing on a landscape screen', () => {
    expect(block.trim().startsWith('@media (orientation: portrait)')).toBe(true)
    expect(block).not.toMatch(/container:\s*elec\s*\/\s*size/)
  })

  it('pads the split up above an on-screen keyboard, so the input() box stays in view', () => {
    const viewport = Object.assign(new EventTarget(), { height: 700, offsetTop: 0 })
    vi.stubGlobal('visualViewport', viewport)
    vi.stubGlobal('innerHeight', 1024)
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ bottom: 1024, height: 900, top: 124, left: 0, right: 768, width: 768 })
    render(<ElectronicsWorkspace circuit={board()} title="Electronics" onChange={vi.fn()} />)
    act(() => void viewport.dispatchEvent(new Event('resize')))
    const host = shell().closest('.elec-split')
    expect(host.style.getPropertyValue('--elec-kb')).toBe('324px')
    rect.mockRestore()
    vi.unstubAllGlobals()
  })

  it('works on the tutor’s mirror too, and leaves the Builder’s setup board alone', () => {
    const view = render(
      <TeacherLiveView
        task={{ availableComponents: ['battery'] }}
        student={{ anonymousId: 'a' }}
        displayState={serializeCircuit(board())}
        showOutput={false}
      />
    )
    expect(shell().classList.contains('elec-frame')).toBe(true)
    expect(upright(palette())['flex-direction']).toBe('row')
    view.unmount()
    render(<ElectronicsWorkspace circuit={board()} title="Electronics" setupMode />)
    expect(document.querySelector('.elec-shell')).toBeNull()
  })
})
