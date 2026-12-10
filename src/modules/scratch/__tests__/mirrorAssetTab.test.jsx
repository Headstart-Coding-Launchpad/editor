import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import ScratchWorkspace from '../ScratchWorkspace.jsx'

// The tutor's mirror follows the child onto the Costumes/Sounds tab (Ryan, class 8 Dec).
const originalGetContext = HTMLCanvasElement.prototype.getContext
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function getContext(kind) {
    return kind === '2d'
      ? new Proxy(
          { canvas: this },
          {
            get: (t, p) => (p in t ? t[p] : p === 'measureText' ? () => ({ width: 0 }) : () => {}),
            set: (t, p, v) => ((t[p] = v), true),
          }
        )
      : null
  }
})
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext
})

const task = {
  id: 't1',
  showCostumesTab: true,
  showSoundsTab: true,
  allowAddCostume: true,
  sprites: [{ id: 'a', name: 'a', type: 'cat', x: 0, y: 0, costumes: [{ name: 'one' }] }],
}
const ready = (c) =>
  waitFor(() => expect(c.textContent).not.toContain('Getting Scratch ready'), { timeout: 30000 })
const tab = (name) => screen.getByRole('tab', { name })

describe('Scratch Costumes/Sounds tab in the tutor mirror', () => {
  it('the child sends the open tab at once, with no dot position off the Code tab', async () => {
    const onCursorMove = vi.fn()
    const r = render(
      <ScratchWorkspace task={task} initialStates={{}} onCursorMove={onCursorMove} />
    )
    await ready(r.container)
    fireEvent.click(tab('Costumes'))
    await waitFor(() =>
      expect(onCursorMove).toHaveBeenLastCalledWith(
        expect.objectContaining({ tab: 'costumes', spriteId: 'a', x: null, y: null })
      )
    )
    fireEvent.click(tab('Sounds'))
    expect(onCursorMove).toHaveBeenLastCalledWith(expect.objectContaining({ tab: 'sounds' }))
    fireEvent.click(tab('Code'))
    expect(onCursorMove).toHaveBeenLastCalledWith(expect.objectContaining({ tab: 'code' }))
  }, 60000)

  it('a read-only mirror shows the tab the child is on, even once the cursor is stale', async () => {
    const props = { task, readOnly: true }
    const r = render(<ScratchWorkspace {...props} />)
    await ready(r.container)
    const cursor = (t) => ({ target: 'workspace', spriteId: 'a', tab: t, x: null, y: null, at: 1 })
    r.rerender(<ScratchWorkspace {...props} externalCursor={cursor('costumes')} />)
    await waitFor(() => expect(tab('Costumes')).toHaveAttribute('aria-selected', 'true'))
    // Read-only: the costume can't be changed and nothing can be added.
    expect(screen.getByRole('option', { name: /one/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /add costume/i })).toBeNull()
    expect(r.container.querySelector('circle[fill="#7c3aed"]')).toBeNull()
    r.rerender(<ScratchWorkspace {...props} externalCursor={cursor('sounds')} />)
    await waitFor(() => expect(tab('Sounds')).toHaveAttribute('aria-selected', 'true'))
    expect(screen.queryByRole('button', { name: /add sound/i })).toBeNull()
    r.rerender(<ScratchWorkspace {...props} externalCursor={cursor('code')} />)
    await waitFor(() => expect(tab('Code')).toHaveAttribute('aria-selected', 'true'))
  }, 60000)
})
