import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TeacherSessionControls from '../TeacherSessionControls'
import TeacherPeerHelpMenu from '../peerHelp/TeacherPeerHelpMenu'
import DropdownMenu from '../student-modal/DropdownMenu'
import PaneFocusDropdown from '../student-modal/PaneFocusDropdown'
import ControlHighlightDropdown from '../student-modal/ControlHighlightMenu'

// .btn-ghost is white text for the purple bar. Peer help, Focus Class and Highlight Class are
// .btn-ghost menu buttons that also sit in white popovers (the top bar's More, the student list's
// Class menu), where they must take the light-surface colours. jsdom cannot paint, so this reads
// which index.css rule wins the colour for each button where it sits.

const CSS = fs
  .readFileSync(path.resolve(__dirname, '../../../index.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')

const GHOST_RULES = [...CSS.matchAll(/([^{}]*\.btn-ghost(?![-\w])[^{}]*)\{([^{}]*)\}/g)].flatMap(
  ([, selectors, body], order) =>
    selectors.split(',').map((selector) => ({ selector: selector.trim(), body, order }))
)

function winningColour(el) {
  const weight = (selector) => (selector.match(/\.|\[|:(?!not)/g) ?? []).length
  return GHOST_RULES.filter(
    (r) => !r.selector.includes(':hover') && el.matches(r.selector) && /(^|;)\s*color:/.test(r.body)
  )
    .sort((a, b) => weight(a.selector) - weight(b.selector) || a.order - b.order)
    .at(-1)
    ?.body.match(/(?:^|;)\s*color:\s*([^;]+)/)[1]
    .trim()
}

const classItems = (
  <>
    <PaneFocusDropdown label="Focus Class" lessonType="python" />
    <ControlHighlightDropdown label="Highlight Class" lessonType="python" />
  </>
)

const NAMES = [/Focus Class/, /Highlight Class/]

describe('ghost menu buttons inside white popovers', () => {
  it('Peer help, Focus Class and Highlight Class are dark text in the top bar More menu', () => {
    render(
      <TeacherSessionControls
        session={{ state: 'active' }}
        peerHelpMenu={
          <TeacherPeerHelpMenu session={{}} lesson={{ tasks: [] }} peerHelp={{ allPeerHelp: {} }} />
        }
        classMenuItems={classItems}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /^More/ }))
    for (const name of [/Peer help ▾/, ...NAMES]) {
      const button = screen.getByRole('button', { name })
      expect(winningColour(button)).toBe('var(--colour-primary-dark)')
    }
  })

  it('Focus Class and Highlight Class are dark text in the student list Class menu', () => {
    render(<DropdownMenu label="Class">{classItems}</DropdownMenu>)
    fireEvent.click(screen.getByRole('button', { name: /^Class/ }))
    for (const name of NAMES) {
      const button = screen.getByRole('button', { name })
      expect(winningColour(button)).toBe('var(--colour-primary-dark)')
    }
  })

  // The bar itself is not a popover.
  it('a ghost button on the purple bar stays white', () => {
    render(<TeacherSessionControls session={{ state: 'active' }} />)
    const more = screen.getByRole('button', { name: /^More/ })
    expect(winningColour(more)).toBe('var(--colour-text-on-primary)')
  })

  // The phone bar's menu is a popover too, with flat rows of its own.
  it('leaves the buttons in the phone bar menu to its own rules', () => {
    render(
      <div className="ui-popover phone-more">
        <button className="btn-ghost">Share</button>
      </div>
    )
    const share = screen.getByRole('button', { name: 'Share' })
    const popoverRules = GHOST_RULES.filter(
      (r) => r.selector.startsWith('.ui-popover') && !r.selector.includes(':hover')
    )
    expect(popoverRules.length).toBeGreaterThan(0)
    expect(popoverRules.filter((r) => share.matches(r.selector))).toEqual([])
  })
})
