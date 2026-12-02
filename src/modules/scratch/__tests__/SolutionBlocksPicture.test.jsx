import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let impl
let calls = 0
const draw = (...a) => {
  calls += 1
  return impl(...a)
}
vi.mock('../export/scriptPictures.js', () => ({ renderScriptPictures: (...a) => draw(...a) }))
vi.mock('../export/projectModel.js', () => ({ resolveScratchProject: () => ({}) }))
vi.mock('../../../shared/markdown/blocklyStack.js', () => ({ canDrawRealBlocks: () => true }))

import SolutionBlocksPicture from '../SolutionBlocksPicture.jsx'

const blocks = { blocks: { blocks: [{ type: 'event_whenflagclicked' }] } }
const pic = (id, label) => ({ id, label, scripts: 2, svg: '<svg/>', width: 100, height: 50 })

beforeEach(() => (calls = 0))

describe('SolutionBlocksPicture', () => {
  it('shows nothing when there is nothing to draw (not a failure note)', async () => {
    impl = async () => []
    const { container } = render(<SolutionBlocksPicture task={{ id: 1 }} blocks={blocks} />)
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('says so only when the drawing failed', async () => {
    impl = async () => {
      throw new Error('boom')
    }
    render(<SolutionBlocksPicture task={{ id: 1 }} blocks={blocks} />)
    expect(await screen.findByText('The solution blocks cannot be shown here.')).toBeVisible()
  })

  it('keys by sprite, so two sprites with the same name both show, each described', async () => {
    impl = async () => [pic('a', 'Cat'), pic('b', 'Cat')]
    render(<SolutionBlocksPicture task={{ id: 1 }} blocks={blocks} />)
    expect(await screen.findAllByAltText('Cat: 2 scripts of solution blocks')).toHaveLength(2)
  })

  it('redraws only when the content changes, keeping the old pictures meanwhile', async () => {
    impl = async () => [pic('a', 'Cat')]
    const task = { id: 1 }
    const { rerender } = render(<SolutionBlocksPicture task={task} blocks={blocks} />)
    await screen.findByTestId('solution-blocks')
    rerender(<SolutionBlocksPicture task={task} blocks={JSON.parse(JSON.stringify(blocks))} />)
    expect(calls).toBe(1)
    impl = () => new Promise(() => {})
    rerender(<SolutionBlocksPicture task={task} blocks={{ blocks: { blocks: [{}, {}] } }} />)
    await vi.waitFor(() => expect(calls).toBe(2))
    expect(screen.getByTestId('solution-blocks')).toBeInTheDocument()
  })
})
