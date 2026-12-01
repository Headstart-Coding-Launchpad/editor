// Fun moment (sketch "Noises in the Beat Maker", 1 Dec 2026): a child adds moo="..x....." to
// play(), presses Run, and a cow joins the beat: its own round-squared row under the drums with
// 🐮 moo beside it. The "🐮 Noises" button by Save my beat lists all 12 noises; tapping one plays
// it and shows how to type it. The tutor's small card shows the cow, not a letter.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import BeatSequencer from '../BeatSequencer.jsx'
import { BEAT_NOISES, readBeatSong, validateBeatCall } from '../patterns.js'
import { stopBeat } from '../player.js'

const kick = 'x...x...x...x...'
const snare = '....x.......x...'
const hat = 'x.x.x.x.x.x.x.x.'

afterEach(() => stopBeat())

describe('Fun moment: cartoon noises join the beat', () => {
  it('moo= and boing= in play() give their own rows under the drums, emoji and name', () => {
    const { command, error } = validateBeatCall('play', [kick, snare, hat], {
      tempo: 100,
      moo: '..x.......x.....',
      boing: '......x.......x.',
    })
    expect(error).toBeUndefined()
    render(<BeatSequencer song={readBeatSong([command])} />)
    const grid = screen.getByRole('img')
    expect(grid.getAttribute('aria-label')).toContain('moo on steps 2, 10')
    expect(screen.getByText('🐮 moo')).toBeTruthy()
    expect(screen.getByText('🌀 boing')).toBeTruthy()
    const rows = [...grid.querySelectorAll('[data-row]')].map((el) => el.dataset.row)
    expect(rows).toEqual(['kick', 'snare', 'hat', 'moo', 'boing'])
    const mooHit = grid.querySelector('[data-row-cell="moo"][data-hit="1"]')
    expect(mooHit.style.borderRadius).toBe('50%')
  })

  it('the Noises button lists all 12; tapping one shows how to type it', () => {
    const { command } = validateBeatCall('play', [kick])
    render(<BeatSequencer song={readBeatSong([command])} />)
    fireEvent.click(screen.getByRole('button', { name: /Noises/ }))
    const list = screen.getByRole('dialog', { name: 'Tap a noise to hear it' })
    expect(within(list).getAllByRole('button', { name: /^\S+ \w+$/u })).toHaveLength(12)
    expect(BEAT_NOISES).toHaveLength(12)
    fireEvent.click(within(list).getByRole('button', { name: '🔔 bell' }))
    expect(within(list).getByText('bell="x......."')).toBeTruthy()
  })

  it('a wrong noise name says the real names', () => {
    const { error } = validateBeatCall('play', [kick], { mooo: 'x...' })
    expect(error.kind).toBe('TypeError')
    expect(error.message).toContain('"mooo"')
    expect(error.message).toContain('moo, meow, woof, quack, ribbit, boing')
    expect(error.message).toContain('honk, bell')
  })

  it("the tutor's small card shows the noise's emoji, not a letter", () => {
    const { command } = validateBeatCall('play', [kick], { quack: 'x...' })
    render(<BeatSequencer song={readBeatSong([command])} controls="none" compact />)
    expect(screen.getByText('🦆')).toBeTruthy()
    expect(screen.getByText('K')).toBeTruthy()
  })
})
