import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChangeHunk } from '../ChangeLines'
import { copyAnchorRows } from '../../../shared/stageChange'

describe('indent note pills', () => {
  const note = (direction) =>
    render(<ChangeHunk indent={{ direction, spaces: 4, lines: ['forward(100)'] }} />)

  it('says Indent only when the lines move in', () => {
    note('in')
    expect(screen.getByText('Indent')).toBeInTheDocument()
  })

  it('never says Indent on lines that move back', () => {
    note('out')
    expect(screen.queryByText('Indent')).toBeNull()
    expect(screen.getByText('Move back')).toBeInTheDocument()
  })

  it('says Fix when the lines move both ways', () => {
    note('mixed')
    expect(screen.queryByText('Indent')).toBeNull()
    expect(screen.getByText('Fix')).toBeInTheDocument()
  })
})

describe('copyAnchorRows second line', () => {
  it('is left out when a typed line is a re-indented, longer version of it', () => {
    const out = copyAnchorRows({
      code: 'for i in range(3):\n    print(a, i)',
      after: 'a = 1',
      starter: 'a = 1\nprint(a)',
    })
    expect(out.beside).toBeUndefined()
  })
})
