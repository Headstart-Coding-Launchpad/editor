import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import ShortSoloRoute from '../ShortSoloRoute'

function Where() {
  const location = useLocation()
  return <div data-testid="where">{location.pathname + location.search}</div>
}

describe('ShortSoloRoute (/go/<lessonId>)', () => {
  it('opens the lesson in solo mode', () => {
    render(
      <MemoryRouter initialEntries={['/go/clicker-game']}>
        <Routes>
          <Route path="/go/:lessonId" element={<ShortSoloRoute />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    )
    expect(screen.getByTestId('where').textContent).toBe('/lesson/clicker-game?solo=true')
  })
})
