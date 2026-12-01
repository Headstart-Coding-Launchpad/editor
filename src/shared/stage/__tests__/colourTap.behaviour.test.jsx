// Fun moment (colour tap, Ryan's sketch OK 1 Dec 2026): in Image Lab a child hovers an orange
// square of load_image('pixel_fox') and reads "orange" and which item of their list it is, so
// they know what to write in `if fox[i] == "orange":`. The tutor's student modal reads the same
// square from the synced result (currentStageResult / teacherLive.stage).
import fs from 'node:fs'
import path from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import StagePane from '../StagePane.jsx'
import { createStageRecorder } from '../commands.js'
import { resizeImageBytes, rgbBytesToNamedPixels } from '../imageLibrary.js'
import { compactStageForSync, readStageResult } from '../sync.js'

const PIXEL_FOX = path.resolve(__dirname, '../../../../public/image-lab/pixel_fox.rgb')

// fox = load_image('pixel_fox'): 32 × 32 colour names, row by row, as the worker answers it.
function loadPixelFox() {
  const stored = new Uint8Array(fs.readFileSync(PIXEL_FOX))
  return rgbBytesToNamedPixels(resizeImageBytes(stored, 32, { crisp: true })).split(',')
}

// grid(fox, width=32) on a Stage shown 400 px wide at the page's top-left corner.
function drawFox() {
  const fox = loadPixelFox()
  const recorder = createStageRecorder()
  expect(recorder.call('grid', [fox], { width: 32 }, { label: 'fox' })).toBe('')
  return { fox, commands: recorder.commands }
}

function placeStage() {
  const square = screen.getByTestId('stage-canvas')
  square.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    right: 400,
    bottom: 400,
    width: 400,
    height: 400,
    x: 0,
    y: 0,
  })
  return square
}

function hoverItem(square, i) {
  const cell = 400 / 32
  fireEvent.pointerMove(square, {
    pointerType: 'mouse',
    pointerId: 1,
    clientX: (i % 32) * cell + cell / 2,
    clientY: Math.floor(i / 32) * cell + cell / 2,
  })
}

describe('colour tap: which colour is that?', () => {
  it('a child hovers an orange square of the pixel fox and reads "orange" and its fox[i]', () => {
    const { fox, commands } = drawFox()
    const i = fox.indexOf('orange', 300)
    expect(i).toBeGreaterThan(0)
    render(<StagePane commands={commands} colourTap saveTitle="fox" />)
    hoverItem(placeStage(), i)
    const pop = screen.getByRole('tooltip')
    expect(pop).toHaveTextContent('"orange"')
    expect(pop).toHaveTextContent(`fox[${i}]`)
    expect(pop).toHaveTextContent(`row ${Math.floor(i / 32)}, column ${i % 32}`)
    expect(pop).not.toHaveTextContent('NOT match')
    expect(screen.getByTestId('colour-tap-outline')).toBeInTheDocument()
  })

  it("the tutor's student modal reads the same square from the synced result", () => {
    const { fox, commands } = drawFox()
    const i = fox.indexOf('orange', 300)
    // Through Firebase: arrays may come back as objects keyed '0', '1', …
    const synced = JSON.parse(JSON.stringify(compactStageForSync({ commands })))
    const grid = synced.commands[0]
    grid.written = Object.fromEntries(grid.written.map((value, k) => [String(k), value]))
    const result = readStageResult(synced)
    render(<StagePane commands={result.commands} compact colourTap title="Student's stage" />)
    hoverItem(placeStage(), i)
    const pop = screen.getByRole('tooltip')
    expect(pop).toHaveTextContent('"orange"')
    expect(pop).toHaveTextContent(`fox[${i}]`)
  })
})

describe('colour tap: mouse and touch', () => {
  // Two 200 px squares side by side: orange on the left, '#e3b37f' on the right.
  const commands = () => {
    const recorder = createStageRecorder()
    recorder.call('grid', [['orange', '#e3b37f']], { width: 2 }, { label: 'fox' })
    return recorder.commands
  }
  const at = (x, y, pointerType, extra = {}) => ({
    pointerType,
    pointerId: 7,
    clientX: x,
    clientY: y,
    ...extra,
  })

  it('is off unless asked for (student cards, share view, Show it, Builder previews)', () => {
    render(<StagePane commands={commands()} compact />)
    fireEvent.pointerMove(placeStage(), at(100, 200, 'mouse'))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('follows the mouse and goes when it leaves the Stage', () => {
    render(<StagePane commands={commands()} colourTap />)
    const square = placeStage()
    fireEvent.pointerMove(square, at(300, 200, 'mouse'))
    const pop = screen.getByRole('tooltip')
    expect(pop).toHaveTextContent('"#e3b37f"')
    expect(pop).toHaveTextContent('looks close to burlywood')
    expect(pop).toHaveTextContent('== "burlywood" will NOT match')
    expect(pop).toHaveTextContent('fox[1]')
    fireEvent.pointerLeave(square, at(500, 200, 'mouse'))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('a tap stays up, a drag moves it, and Escape or a tap elsewhere closes it', () => {
    render(<StagePane commands={commands()} colourTap />)
    const square = placeStage()
    fireEvent.pointerDown(square, at(100, 200, 'touch'))
    fireEvent.pointerUp(square, at(100, 200, 'touch'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"orange"')
    // Without a finger down, a touch move changes nothing.
    fireEvent.pointerMove(square, at(300, 200, 'touch'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"orange"')
    fireEvent.pointerDown(square, at(100, 200, 'touch'))
    fireEvent.pointerMove(square, at(300, 200, 'touch'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"#e3b37f"')
    fireEvent.pointerUp(square, at(300, 200, 'touch'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.pointerDown(square, at(100, 200, 'touch'))
    fireEvent.pointerUp(square, at(100, 200, 'touch'))
    fireEvent.pointerDown(document.body, at(900, 700, 'touch'))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it("Escape closes the pop-up without reaching the tutor's modal; an empty spot closes it", () => {
    const onModalKey = vi.fn()
    document.addEventListener('keydown', onModalKey)
    const recorder = createStageRecorder()
    expect(recorder.call('grid', [[['orange']]], { cell: 100 })).toBe('')
    render(<StagePane commands={recorder.commands} compact colourTap />)
    const square = placeStage()
    fireEvent.pointerDown(square, at(200, 200, 'touch'))
    fireEvent.pointerUp(square, at(200, 200, 'touch'))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(onModalKey).not.toHaveBeenCalled()
    fireEvent.pointerDown(square, at(200, 200, 'touch'))
    fireEvent.pointerUp(square, at(200, 200, 'touch'))
    // The grid is one 100 px square in the middle: (20, 20) is empty Stage.
    fireEvent.pointerDown(square, at(20, 20, 'touch'))
    expect(screen.queryByRole('tooltip')).toBeNull()
    document.removeEventListener('keydown', onModalKey)
  })
})
