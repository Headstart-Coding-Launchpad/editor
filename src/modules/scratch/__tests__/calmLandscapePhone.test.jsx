import React from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// The workspace's own measured size: an 844x390 phone turned sideways leaves it about 812x322.
const size = { width: 812, height: 322 }
vi.mock('../../../shared/useElementSize', () => ({
  useElementSize: () => [() => {}, size],
}))

import ScratchWorkspace from '../ScratchWorkspace.jsx'
import { calmShortLayout, calmStackedLayout } from '../calm/calmPalette.js'

// jsdom has no canvas 2D context (as lazyInject.test.jsx).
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

const task = { id: 't7', sprites: [{ id: 'cat', name: 'Cat', type: 'cat', x: 0, y: 0 }] }
const strip = <div data-testid="result-strip">Correct!</div>

function renderCalm(layout, extra = {}) {
  return render(
    <ScratchWorkspace
      task={task}
      initialStates={{}}
      calm={{
        stacked: true,
        layout,
        aside: <div data-testid="card">Move the cat</div>,
        paletteStartsOpen: true,
        result: strip,
        ...extra,
      }}
    />
  )
}

const stageCanvas = () => screen.getByTestId('scratch-stage').querySelector('canvas')
const px = (v) => parseFloat(v || '0')

describe('calm Scratch on a landscape phone (sketch 2)', () => {
  it('Fun moment: a stage big enough to watch the cat, Run the biggest, Correct! under the stage', async () => {
    const user = userEvent.setup()
    const { container } = renderCalm(calmShortLayout(size.height))
    // The stage column runs the full height at the left; the card and the blocks share the right.
    expect(container.querySelector('.scratch-workspace').style.gridTemplateAreas).toBe(
      '"stage aside" "stage blocks"'
    )
    const stageH = px(stageCanvas().style.height)
    expect(stageH).toBeGreaterThanOrEqual(200)
    // The column has room for the Run row, the whole stage and the strip (none of it cut off).
    const cell = screen.getByTestId('scratch-stage')
    expect(px(cell.style.maxHeight)).toBeGreaterThanOrEqual(56 + stageH + 44)

    // One Run row: Run (the biggest), Stop and More; Enlarge and Reset Stage wait behind More.
    const run = screen.getByRole('button', { name: 'Run' })
    expect(run).toBeVisible()
    expect(screen.queryByTestId('scratch-enlarge')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reset Stage/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByTestId('scratch-enlarge')).toBeVisible()
    expect(screen.getByRole('button', { name: /Reset Stage/ })).toBeVisible()

    // The result strip sits straight under the stage, in the stage column.
    const result = within(cell).getByTestId('result-strip')
    expect(
      stageCanvas().compareDocumentPosition(result) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  }, 30000)

  it('Enlarge from More opens the full-screen stage', async () => {
    const user = userEvent.setup()
    renderCalm(calmShortLayout(size.height))
    await user.click(screen.getByRole('button', { name: 'More' }))
    await user.click(screen.getByTestId('scratch-enlarge'))
    expect(screen.getByTestId('scratch-fullscreen-stage')).toBeInTheDocument()
  }, 30000)

  it('a portrait tablet keeps its rows, Enlarge and Reset Stage in view, and no More', () => {
    const { container } = renderCalm(calmStackedLayout(960, { width: 736 }), { result: null })
    expect(container.querySelector('.scratch-workspace').style.gridTemplateAreas).toBe(
      '"stage aside" "blocks blocks"'
    )
    expect(screen.getByTestId('scratch-enlarge')).toBeVisible()
    expect(screen.getByRole('button', { name: /Reset Stage/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
  })
})
