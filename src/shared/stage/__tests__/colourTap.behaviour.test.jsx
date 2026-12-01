// Fun moment (colour tap, Ryan's sketch OK 1 Dec 2026): in Image Lab a child hovers an orange
// square of load_image('pixel_fox') and reads "orange" and which item of their list it is, so
// they know what to write in `if fox[i] == "orange":`. The tutor's student modal reads the same
// square from the synced result (currentStageResult / teacherLive.stage).
import fs from 'node:fs'
import path from 'node:path'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

const rectOf = (left, size) => () => ({
  left,
  top: left,
  right: left + size,
  bottom: left + size,
  width: size,
  height: size,
  x: left,
  y: left,
})

// The canvas is 400 px at (left, left); the box round it has a border that wide.
function placeStage(left = 0) {
  const square = screen.getByTestId('stage-canvas')
  square.getBoundingClientRect = rectOf(0, 400 + 2 * left)
  square.querySelector('canvas').getBoundingClientRect = rectOf(left, 400)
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

  it('a tap stays up, a hold and drag moves it, and Escape or a tap elsewhere closes it', () => {
    vi.useFakeTimers()
    render(<StagePane commands={commands()} colourTap />)
    const square = placeStage()
    fireEvent.pointerDown(square, at(100, 200, 'touch'))
    fireEvent.pointerUp(square, at(100, 200, 'touch'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"orange"')
    // Without a finger down, a touch move changes nothing.
    fireEvent.pointerMove(square, at(300, 200, 'touch'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"orange"')
    fireEvent.pointerDown(square, at(100, 200, 'touch'))
    act(() => vi.advanceTimersByTime(400))
    fireEvent.pointerMove(square, at(300, 200, 'touch'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"#e3b37f"')
    fireEvent.pointerUp(square, at(300, 200, 'touch'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.pointerDown(square, at(100, 200, 'touch'))
    fireEvent.pointerUp(square, at(100, 200, 'touch'))
    fireEvent.pointerDown(document.body, at(900, 700, 'touch'))
    expect(screen.queryByRole('tooltip')).toBeNull()
    vi.useRealTimers()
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
    fireEvent.pointerUp(square, at(20, 20, 'touch'))
    expect(screen.queryByRole('tooltip')).toBeNull()
    document.removeEventListener('keydown', onModalKey)
  })
})

describe('colour tap: staying right and out of the way', () => {
  const draw = (cells) => {
    const recorder = createStageRecorder()
    recorder.call('grid', [cells], { width: cells.length }, { label: 'fox' })
    return recorder.commands
  }
  const two = () => draw(['orange', 'navy'])
  const mouse = (x, y) => ({ pointerType: 'mouse', pointerId: 1, clientX: x, clientY: y })
  const finger = (x, y) => ({ pointerType: 'touch', pointerId: 2, clientX: x, clientY: y })

  afterEach(() => vi.useRealTimers())

  it('stays up when the same drawing arrives as a new array, and closes when it changes', () => {
    const commands = two()
    const { rerender } = render(<StagePane commands={commands} colourTap />)
    fireEvent.pointerMove(placeStage(), mouse(100, 200))
    rerender(<StagePane commands={JSON.parse(JSON.stringify(commands))} colourTap />)
    expect(screen.getByRole('tooltip')).toHaveTextContent('"orange"')
    rerender(<StagePane commands={draw(['red', 'navy'])} colourTap />)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('maps the pointer from the canvas, not the bordered box', () => {
    const cells = Array.from({ length: 16 }, (_, i) => (i ? 'navy' : 'red'))
    render(<StagePane commands={draw(cells)} colourTap />)
    // 25 px squares from x = 1: 25.9 is still the first one.
    fireEvent.pointerMove(placeStage(1), mouse(25.9, 200))
    expect(screen.getByRole('tooltip')).toHaveTextContent('fox[0]')
  })

  it('lets a swipe scroll the page: no pop-up and nothing blocked', () => {
    vi.useFakeTimers()
    render(<StagePane commands={two()} colourTap />)
    const square = placeStage()
    expect(square.style.touchAction).not.toBe('none')
    fireEvent.pointerDown(square, finger(100, 200))
    fireEvent.pointerMove(square, finger(100, 150))
    expect(fireEvent.touchMove(square)).toBe(true)
    act(() => vi.advanceTimersByTime(1000))
    fireEvent.pointerCancel(square, finger(100, 150))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('after a short hold, a drag moves the pop-up and does not scroll', () => {
    vi.useFakeTimers()
    render(<StagePane commands={two()} colourTap />)
    const square = placeStage()
    fireEvent.pointerDown(square, finger(100, 200))
    act(() => vi.advanceTimersByTime(400))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"orange"')
    expect(fireEvent.touchMove(square)).toBe(false)
    fireEvent.pointerMove(square, finger(300, 200))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"navy"')
    fireEvent.pointerUp(square, finger(300, 200))
    expect(screen.getByRole('tooltip')).toHaveTextContent('"navy"')
  })

  it('keeps the last square when the finger is dragged off the Stage', () => {
    vi.useFakeTimers()
    const recorder = createStageRecorder()
    // Three 200 px squares: the outer two are half off the Stage.
    expect(recorder.call('grid', [[['orange', 'navy', 'red']]], { cell: 200 })).toBe('')
    render(<StagePane commands={recorder.commands} colourTap />)
    const square = placeStage()
    fireEvent.pointerDown(square, finger(200, 200))
    act(() => vi.advanceTimersByTime(400))
    for (const x of [450, -50]) {
      fireEvent.pointerMove(square, finger(x, 200))
      expect(screen.getByRole('tooltip')).toHaveTextContent('"navy"')
    }
  })

  it("lets Escape through to the tutor's modal when the mouse only rests on a square", () => {
    const onModalKey = vi.fn()
    document.addEventListener('keydown', onModalKey)
    render(<StagePane commands={two()} compact colourTap />)
    fireEvent.pointerMove(placeStage(), mouse(100, 200))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(onModalKey).toHaveBeenCalledTimes(1)
    document.removeEventListener('keydown', onModalKey)
  })

  it('stays up while the Output scrolls, and closes when the scroll moves the Stage', () => {
    render(
      <>
        <div data-testid="page">
          <StagePane commands={two()} colourTap />
        </div>
        <div data-testid="output" />
      </>
    )
    fireEvent.pointerMove(placeStage(), mouse(100, 200))
    fireEvent.scroll(screen.getByTestId('output'))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    fireEvent.scroll(screen.getByTestId('page'))
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.pointerMove(placeStage(), mouse(100, 200))
    fireEvent.scroll(document)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('closes when the window is resized, so it is never left at the old spot', () => {
    render(<StagePane commands={two()} compact colourTap />)
    fireEvent.pointerMove(placeStage(), mouse(100, 200))
    fireEvent(window, new Event('resize'))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('never puts the pop-up under the finger on a top row: it goes to the side', () => {
    const recorder = createStageRecorder()
    // 8 x 8 squares of 50 px: item 3 is on the top row, finger at (175, 25).
    recorder.call('grid', [Array(64).fill('navy')], { width: 8 }, { label: 'fox' })
    render(<StagePane commands={recorder.commands} colourTap />)
    const square = placeStage()
    fireEvent.pointerDown(square, finger(175, 25))
    fireEvent.pointerUp(square, finger(175, 25))
    const { left, top, transform } = screen.getByRole('tooltip').style
    // Hung from the top of the screen, wholly to one side of the finger.
    expect(top).toBe('8px')
    if (transform.startsWith('translate(-100%')) expect(parseFloat(left)).toBeLessThanOrEqual(135)
    else expect(parseFloat(left)).toBeGreaterThanOrEqual(215)
  })

  it('keeps the pop-up on a narrow screen, mouse or finger', () => {
    const width = window.innerWidth
    window.innerWidth = 420
    render(<StagePane commands={two()} colourTap />)
    const square = placeStage()
    // The widest the pop-up gets (280 px, less beside a finger): its edges, from its style.
    const onScreen = () => {
      const { left, transform, maxWidth } = screen.getByRole('tooltip').style
      const wide = parseFloat(maxWidth)
      let share = 0
      if (transform.startsWith('translate(-100%')) share = 1
      else if (transform.startsWith('translate(-50%')) share = 0.5
      const start = parseFloat(left) - wide * share
      expect(start).toBeGreaterThanOrEqual(0)
      expect(start + wide).toBeLessThanOrEqual(420)
    }
    for (const x of [100, 300]) {
      fireEvent.pointerMove(square, mouse(x, 200))
      onScreen()
      fireEvent.pointerDown(square, finger(x, 200))
      fireEvent.pointerUp(square, finger(x, 200))
      onScreen()
    }
    window.innerWidth = width
  })
})
