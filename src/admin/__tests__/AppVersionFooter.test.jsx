import React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import AppVersionFooter from '../AppVersionFooter.jsx'
import { RELEASE_NOTES } from '../releaseNotes'
import pkg from '../../../package.json'

const INFO = {
  version: '1.0',
  build: 985,
  commit: '7a69ce2',
  builtAt: '2026-09-29T14:30:00.000Z',
}

describe('AppVersionFooter', () => {
  it("shows the version label and links to the What's new page", () => {
    render(<AppVersionFooter buildInfo={INFO} />, { wrapper: MemoryRouter })
    expect(screen.getByText('LaunchPad v1.0.985 · 7a69ce2 · built 29 Sep 2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "What's new" })).toHaveAttribute(
      'href',
      '/admin/whats-new'
    )
  })
})

describe('RELEASE_NOTES', () => {
  it('has a newest entry matching MAJOR.MINOR in package.json', () => {
    const [major, minor] = pkg.version.split('.')
    expect(RELEASE_NOTES[0].version).toBe(`${major}.${minor}`)
  })

  it('lists each version once, newest first', () => {
    const versions = RELEASE_NOTES.map((r) => r.version)
    expect(new Set(versions).size).toBe(versions.length)
    const sorted = [...versions].sort((a, b) => {
      const [aMaj, aMin] = a.split('.').map(Number)
      const [bMaj, bMin] = b.split('.').map(Number)
      return bMaj - aMaj || bMin - aMin
    })
    expect(versions).toEqual(sorted)
  })
})
