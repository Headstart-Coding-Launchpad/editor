import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

vi.mock('firebase/auth', () => ({ signOut: vi.fn() }))
vi.mock('../../shared/firebase', () => ({ auth: {} }))
vi.mock('../../auth/useAuth', () => ({ useAuth: () => ({ user: { email: 'a@example.test' } }) }))
vi.mock('../adminSnapshots', () => ({ watchAdminSnapshotsAuth: vi.fn() }))
vi.mock('../LessonPanel', () => ({ default: () => <p>lessons panel</p> }))

import AdminPortal from '../AdminPortal'

describe("Fun moment: the tutor reads what's new", () => {
  it('opens the page from the footer and narrows it to the things to do', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/lessons']}>
        <Routes>
          <Route path="/admin/:tab?/:subtab?" element={<AdminPortal />} />
        </Routes>
      </MemoryRouter>
    )
    fireEvent.click(screen.getByRole('link', { name: "What's new" }))

    expect(await screen.findByRole('heading', { name: 'Latest versions' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /whole story, back to May/ })).toBeInTheDocument()
    const noAction = 'Long Scratch hints are no longer cut off.'
    const action = 'Children need to download the new Studio panel (1.4).'
    expect(screen.getByText(noAction)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'The beginning' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Only show things I need to do' }))
    expect(screen.queryByText(noAction)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'The beginning' })).not.toBeInTheDocument()
    expect(screen.getByText(action)).toBeInTheDocument()
  })
})
