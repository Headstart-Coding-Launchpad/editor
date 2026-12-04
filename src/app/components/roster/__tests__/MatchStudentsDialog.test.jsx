import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import MatchStudentsDialog from '../MatchStudentsDialog'

const STOCK = { source: 'unset', classId: null }
const NONE = /No classes to pick yet/

describe('MatchStudentsDialog class picker', () => {
  it('says where classes come from when none are open (a tutor not given one, or an admin with none)', () => {
    render(<MatchStudentsDialog onClose={() => {}} classInfo={STOCK} classes={[]} />)
    expect(screen.getByText(NONE)).toBeInTheDocument()
  })

  it('says nothing while the class list is loading or could not load (null)', () => {
    render(<MatchStudentsDialog onClose={() => {}} classInfo={STOCK} classes={null} />)
    expect(screen.queryByText(NONE)).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: /No class/ })).toBeInTheDocument()
  })

  it('says nothing extra when the tutor has a class', () => {
    render(
      <MatchStudentsDialog
        onClose={() => {}}
        classInfo={STOCK}
        classes={[{ id: 'maple', name: 'Maple' }]}
      />
    )
    expect(screen.queryByText(NONE)).not.toBeInTheDocument()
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
