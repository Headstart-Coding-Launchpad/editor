import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import MatchStudentsDialog from '../MatchStudentsDialog'

const STOCK = { source: 'unset', classId: null }

describe('MatchStudentsDialog class picker', () => {
  it('tells a tutor with no classes to ask an admin for one', () => {
    render(<MatchStudentsDialog onClose={() => {}} classInfo={STOCK} classes={[]} />)
    expect(screen.getByText(/No class lists are open to you yet/)).toBeInTheDocument()
  })

  it('says nothing extra when the tutor has a class', () => {
    render(
      <MatchStudentsDialog
        onClose={() => {}}
        classInfo={STOCK}
        classes={[{ id: 'maple', name: 'Maple' }]}
      />
    )
    expect(screen.queryByText(/No class lists are open to you yet/)).not.toBeInTheDocument()
  })

  it('tells a tutor on a class fork they were not given that an admin must give it', () => {
    render(
      <MatchStudentsDialog
        onClose={() => {}}
        classInfo={{ source: 'fork', classId: 'maple' }}
        className="Maple"
        rosterError={{ code: 'permission-denied' }}
        students={[{ anonymousId: 's1', displayName: 'Jo' }]}
      />
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/an admin must give you this class/i)
    expect(screen.queryByText('Jo')).not.toBeInTheDocument()
  })
})
