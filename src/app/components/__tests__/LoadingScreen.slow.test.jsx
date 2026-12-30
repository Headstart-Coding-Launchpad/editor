import React from 'react'
import { render, screen, act, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import LoadingScreen from '../LoadingScreen'

describe('LoadingScreen after a long wait', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('says it is taking a while after 10s, with a Reload button', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    render(<LoadingScreen message="Loading…" />)

    act(() => vi.advanceTimersByTime(9000))
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByText('This is taking a while.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(reload).toHaveBeenCalled()
  })
})
