import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CheckEditor from '../CheckEditor.jsx'

describe('the Roblox CheckEditor', () => {
  it('skips an empty entry in the list', () => {
    render(<CheckEditor task={{ check: [null, { type: 'script_no_error', script: 'Pad' }] }} />)
    expect(screen.getByRole('listitem').textContent).toBe('script_no_error: script: Pad')
  })
})
