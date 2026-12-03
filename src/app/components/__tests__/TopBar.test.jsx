import React from 'react'
import { act, render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import TopBar from '../TopBar'

vi.mock('../../../shared/useIsMobile', () => ({
  useIsMobile: () => false,
}))

describe('TopBar', () => {
  it('renders the lesson title', () => {
    render(<TopBar lessonTitle="Intro to Python" />)
    expect(screen.getByText('Intro to Python')).toBeInTheDocument()
  })

  it('renders the lesson level when provided', () => {
    render(<TopBar lessonTitle="Lesson" lessonLevel="Level 2" />)
    expect(screen.getByText('Level 2')).toBeInTheDocument()
  })

  it('does not render level element when lessonLevel is absent', () => {
    render(<TopBar lessonTitle="Lesson" />)
    expect(screen.queryByText('Level 2')).not.toBeInTheDocument()
  })

  it('shows "Lesson N" when the lesson has a lessonNumber', () => {
    render(<TopBar lessonTitle="Boolean Flags" lessonLevel="Level 1" lessonNumber={9} />)
    expect(screen.getByTestId('top-bar-lesson-number')).toHaveTextContent('Lesson 9')
    expect(screen.getByText('Boolean Flags')).toBeInTheDocument()
  })

  it.each([undefined, null, 0, -2, 1.5, '9'])(
    'shows no lesson number for lessonNumber %s',
    (lessonNumber) => {
      render(<TopBar lessonTitle="Lesson" lessonNumber={lessonNumber} />)
      expect(screen.queryByTestId('top-bar-lesson-number')).not.toBeInTheDocument()
    }
  )

  it('shows the SOLO badge when isSolo is true', () => {
    render(<TopBar lessonTitle="Lesson" isSolo={true} />)
    expect(screen.getByText('SOLO')).toBeInTheDocument()
  })

  it('shows the LIVE badge when isSolo is false', () => {
    render(<TopBar lessonTitle="Lesson" isSolo={false} />)
    expect(screen.getByText('LIVE')).toBeInTheDocument()
  })

  it('shows neither SOLO nor LIVE badge when isSolo is undefined', () => {
    render(<TopBar lessonTitle="Lesson" />)
    expect(screen.queryByText('SOLO')).not.toBeInTheDocument()
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument()
  })

  it('shows the SANDBOX badge when isSandbox is true', () => {
    render(<TopBar lessonTitle="Lesson" isSandbox={true} />)
    expect(screen.getByText('SANDBOX')).toBeInTheDocument()
  })

  it('does not show SOLO or LIVE badge when isSandbox is true', () => {
    render(<TopBar lessonTitle="Lesson" isSandbox={true} isSolo={true} />)
    expect(screen.queryByText('SOLO')).not.toBeInTheDocument()
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument()
  })

  it('renders displayName in live mode', () => {
    render(<TopBar lessonTitle="Lesson" displayName="Jamie" isSolo={false} />)
    expect(screen.getByText('Jamie')).toBeInTheDocument()
  })

  it('does not render displayName in solo mode', () => {
    render(<TopBar lessonTitle="Lesson" displayName="Jamie" isSolo={true} />)
    expect(screen.queryByText('Jamie')).not.toBeInTheDocument()
  })

  it('renders right-slot content', () => {
    render(<TopBar lessonTitle="Lesson" right={<span>Extra</span>} />)
    expect(screen.getByText('Extra')).toBeInTheDocument()
  })

  it('shows the full Head Start Coding logo on a PC', () => {
    render(<TopBar lessonTitle="Lesson" />)
    const logo = screen.getByRole('img', { name: 'Head Start Coding - LaunchPad' })
    expect(logo).toHaveAttribute('data-logo', 'full')
  })

  it('keeps the full lesson title on hover', () => {
    render(<TopBar lessonTitle="A long lesson title" singleRow />)
    expect(screen.getByText('A long lesson title')).toHaveAttribute('title', 'A long lesson title')
  })

  it('swaps the one-row bar to the compact logo when the title would be cut, and back with room', () => {
    let observed
    const real = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor(cb) {
        observed = cb
      }
      observe() {}
      disconnect() {}
    }
    const size = (el, sizes) =>
      Object.entries(sizes).forEach(([k, v]) =>
        Object.defineProperty(el, k, { configurable: true, value: v })
      )
    try {
      render(<TopBar lessonTitle="A long lesson title" singleRow />)
      const title = screen.getByText('A long lesson title')
      const logo = () => screen.getByRole('img', { name: 'Head Start Coding - LaunchPad' })
      size(title, { scrollWidth: 300, clientWidth: 200 })
      act(() => observed())
      expect(logo()).toHaveAttribute('data-logo', 'compact')
      // Title fits again but there is no room yet for the full logo: stays compact.
      size(title, { scrollWidth: 200, clientWidth: 200 })
      act(() => observed())
      expect(logo()).toHaveAttribute('data-logo', 'compact')
      const left = title.parentElement
      left.getBoundingClientRect = () => ({ right: 1000 })
      act(() => observed())
      expect(logo()).toHaveAttribute('data-logo', 'full')
    } finally {
      globalThis.ResizeObserver = real
    }
  })

  it('singleRow keeps one fixed-height row and shows the name as a chip', () => {
    render(
      <TopBar
        lessonTitle="Lesson"
        displayName="Jamie"
        isSolo={false}
        right={<button type="button">Help</button>}
        singleRow
      />
    )
    const bar = screen.getByRole('banner')
    expect(bar.style.flexWrap).toBe('nowrap')
    expect(bar.style.height).toBe('52px')
    const chip = screen.getByTestId('top-bar-name')
    expect(chip).toHaveTextContent('Jamie')
    expect(chip).toHaveAttribute('title', 'Jamie')
    expect(chip.parentElement.style.flexWrap).toBe('nowrap')
  })
})
