// Three faults a real browser found: the tutor's small card clipped noise rows, the Noises button
// added a toolbar line on a tablet, and the picked noise didn't look picked.
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import BeatSequencer from '../BeatSequencer.jsx'
import { readBeatSong, validateBeatCall } from '../patterns.js'

const song = (kwargs) =>
  readBeatSong([validateBeatCall('play', ['x...', 'x...', 'x...'], kwargs).command])

describe("the tutor's small card", () => {
  it.each([
    [3, {}],
    [5, { moo: 'x...', boing: 'x...' }],
    [8, { moo: 'x', meow: 'x', woof: 'x', quack: 'x', bell: 'x' }],
  ])('fits %i rows in its 64px', (rows, noises) => {
    const { container } = render(<BeatSequencer song={song(noises)} controls="none" compact />)
    const labels = [...container.querySelectorAll('[data-row]')]
    const heights = labels.map((label) => parseFloat(label.style.lineHeight))
    expect(labels).toHaveLength(rows)
    // 4px padding top and bottom, 1px between rows.
    expect(heights.reduce((a, b) => a + b, 8 + rows - 1)).toBeLessThanOrEqual(64)
    const cell = container.querySelector('[data-row-cell]')
    expect(parseFloat(cell.style.maxWidth)).toBeLessThanOrEqual(heights[0])
  })
})

describe('the Noises button and list', () => {
  it('keeps its name when a narrow toolbar shows only the cow', () => {
    render(<BeatSequencer song={song({})} />)
    const button = screen.getByRole('button', { name: 'Noises' })
    expect(button.querySelector('.beat-noises-word').textContent).toContain('Noises')
    expect(button.parentElement.style.containerType).toBe('inline-size')
  })

  it('marks the picked noise as pressed, which the button style shows', () => {
    render(<BeatSequencer song={song({})} />)
    fireEvent.click(screen.getByTestId('beat-noises'))
    const pressed = () => screen.getByRole('dialog').querySelectorAll('[aria-pressed="true"]')
    expect([...pressed()].map((b) => b.textContent)).toEqual(['🐮 moo'])
    fireEvent.click(screen.getByRole('button', { name: /bell/ }))
    expect([...pressed()].map((b) => b.textContent)).toEqual(['🔔 bell'])
  })
})
