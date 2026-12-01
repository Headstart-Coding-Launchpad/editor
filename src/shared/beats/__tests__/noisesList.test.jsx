// The Noises list: stays on screen, closes the ways a child or tutor expects, says when the
// sound is off, and the emoji in a lit circle is sized to the circle.
import { fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import BeatSequencer from '../BeatSequencer.jsx'
import { BEATS_MUTED_KEY, BEATS_VOLUME_KEY } from '../beatSoundSettings.js'
import { readBeatSong, validateBeatCall } from '../patterns.js'

const song = readBeatSong([validateBeatCall('play', ['x...'], { moo: 'x...' }).command])
const { innerWidth, innerHeight } = window

afterEach(() => {
  localStorage.removeItem(BEATS_MUTED_KEY)
  localStorage.removeItem(BEATS_VOLUME_KEY)
  window.innerWidth = innerWidth
  window.innerHeight = innerHeight
})

const button = () => screen.getByTestId('beat-noises')
const list = () => screen.queryByRole('dialog')

function openAt(width, height, box) {
  window.innerWidth = width
  window.innerHeight = height
  render(<BeatSequencer song={song} />)
  button().getBoundingClientRect = () => box
  fireEvent.click(button())
  return list().style
}

describe('the Noises list stays on screen', () => {
  it('on a phone with the button on the left, starts inside the screen', () => {
    const style = openAt(390, 844, { top: 400, bottom: 444, left: 12, right: 100 })
    expect(style.left).toBe('8px')
    expect(style.width).toBe('374px')
    expect(style.top).toBe('450px')
  })

  it('lines up with the right of the button when there is room', () => {
    const style = openAt(1366, 768, { top: 100, bottom: 144, left: 800, right: 900 })
    expect(style.left).toBe('480px')
    expect(style.maxHeight).toBe('610px')
  })

  it('above the button, is no taller than the room above, and scrolls', () => {
    const style = openAt(800, 600, { top: 400, bottom: 444, left: 300, right: 400 })
    expect(style.bottom).toBe('206px')
    expect(style.maxHeight).toBe('386px')
    expect(style.overflowY).toBe('auto')
  })

  it('in a very short window, takes the whole height instead', () => {
    const style = openAt(800, 300, { top: 130, bottom: 174, left: 300, right: 400 })
    expect(style.top).toBe('8px')
    expect(style.maxHeight).toBe('284px')
  })
})

describe('closing the Noises list', () => {
  const open = () => {
    render(<BeatSequencer song={song} />)
    fireEvent.click(button())
  }

  it('takes focus, and Escape closes it and gives focus back', () => {
    open()
    expect(list().contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document.activeElement, { key: 'Escape' })
    expect(list()).toBeNull()
    expect(document.activeElement).toBe(button())
  })

  it('closes on Escape when focus is elsewhere, and says it used the key', () => {
    open()
    document.activeElement.blur()
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false)
    expect(list()).toBeNull()
  })

  it('closes on a press outside, not inside', () => {
    open()
    fireEvent.pointerDown(list())
    expect(list()).not.toBeNull()
    fireEvent.pointerDown(document.body)
    expect(list()).toBeNull()
  })

  it('the button still toggles it', () => {
    open()
    fireEvent.pointerDown(button())
    fireEvent.click(button())
    expect(list()).toBeNull()
  })

  it('closes on a page scroll or a resize, not on its own scroll', () => {
    open()
    fireEvent.scroll(list())
    expect(list()).not.toBeNull()
    fireEvent.scroll(document)
    expect(list()).toBeNull()
    expect(document.activeElement).toBe(button())
    fireEvent.click(button())
    fireEvent(window, new Event('resize'))
    expect(list()).toBeNull()
  })
})

describe('the Noises list with the sound off', () => {
  it.each([
    ['muted', BEATS_MUTED_KEY, '1'],
    ['volume 0', BEATS_VOLUME_KEY, '0'],
  ])('says so when %s, and can turn it on', (_, key, value) => {
    localStorage.setItem(key, value)
    render(<BeatSequencer song={song} />)
    fireEvent.click(button())
    expect(list().textContent).toContain('Sound is off')
    fireEvent.click(screen.getByRole('button', { name: 'Turn it on' }))
    expect(list().textContent).not.toContain('Sound is off')
    expect(localStorage.getItem(BEATS_MUTED_KEY)).toBeNull()
    expect(localStorage.getItem(BEATS_VOLUME_KEY)).not.toBe('0')
    expect(list().contains(document.activeElement)).toBe(true)
  })
})

describe('the emoji in a lit noise circle', () => {
  it('is sized to the circle, never wider', () => {
    const html = renderToStaticMarkup(<BeatSequencer song={song} />)
    expect(html).toContain('container-type:inline-size')
    expect(html).toContain('font-size:min(15px, 60cqw)')
  })
})
