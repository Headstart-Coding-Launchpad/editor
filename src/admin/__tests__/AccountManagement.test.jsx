import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import AccountManagement from '../AccountManagement.jsx'

const accounts = [
  {
    id: 'a1',
    displayName: 'Alice',
    email: 'alice@example.com',
    role: 'teacher',
    handle: 'alice',
    disabled: false,
  },
  { id: 'a2', displayName: '', email: 'bob@example.com', role: 'admin', disabled: true },
]

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  onSnapshot: (col, next) => {
    next({ docs: accounts.map((a) => ({ id: a.id, data: () => a })) })
    return () => {}
  },
}))
const callables = vi.hoisted(() => ({}))
vi.mock('firebase/functions', () => ({
  httpsCallable: vi.fn((_functions, name) => {
    callables[name] ??= vi.fn(() => Promise.resolve({}))
    return callables[name]
  }),
}))
vi.mock('../../shared/firebase', () => ({
  firestore: {},
  functions: {},
}))
vi.mock('../../auth/useAuth', () => ({
  useAuth: () => ({ user: { uid: 'current-admin' } }),
}))

describe('AccountManagement — table migration to shared AdminUi primitives', () => {
  it('renders every account with its email, role, and status', () => {
    render(<AccountManagement />)

    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('alice@example.com')).toBeInTheDocument()
    expect(screen.getByText('bob@example.com')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Disabled')).toBeInTheDocument()
  })

  it('shows each tutor handle and saves an edited one through setUserHandle', async () => {
    render(<AccountManagement />)
    const input = screen.getByLabelText('Handle for Alice')
    expect(input).toHaveValue('alice')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    fireEvent.change(input, { target: { value: 'ally' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(callables.setUserHandle).toHaveBeenCalledWith({ uid: 'a1', handle: 'ally' })
    )
  })

  it('needs a link name to create a tutor, and not an admin', async () => {
    render(<AccountManagement />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Account' }))
    const linkName = screen.getByLabelText(/Link name/)
    expect(linkName).toBeRequired()
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'admin' } })
    expect(screen.getByLabelText(/Link name/)).not.toBeRequired()
  })

  it('will not create a tutor whose link name is not a plain word', async () => {
    render(<AccountManagement />)
    fireEvent.click(screen.getByRole('button', { name: 'Add Account' }))
    fireEvent.change(screen.getByPlaceholderText('teacher@school.co.uk'), {
      target: { value: 'kim@example.com' },
    })
    fireEvent.change(document.querySelector('input[type="password"]'), {
      target: { value: 'longenough1' },
    })
    fireEvent.change(screen.getByLabelText(/Link name/), { target: { value: 'k i' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Create Account' }).closest('form'))
    expect(await screen.findByText(/needs a link name/)).toBeInTheDocument()
    expect(callables.createAccount ?? vi.fn()).not.toHaveBeenCalled()
  })
})
