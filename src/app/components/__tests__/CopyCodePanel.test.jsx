import React from 'react'
import { createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CopyCodePanel from '../CopyCodePanel'

describe('CopyCodePanel', () => {
  it('renders formatted code without clipboard controls', () => {
    const code = 'for i in range(3):\n    print(i)'

    render(<CopyCodePanel code={code} language="python" />)

    expect(screen.getByText('⌨️ Type this out')).toBeInTheDocument()
    expect(screen.getByLabelText('Python reference code')).toBeInTheDocument()
    expect(screen.getByLabelText('Python reference code').querySelector('code')?.textContent).toBe(
      code
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('blocks copy and selection-adjacent browser actions', () => {
    render(<CopyCodePanel code="print('hello')" language="python" />)

    const panel = screen.getByLabelText('Python reference code')
    const copyEvent = createEvent.copy(panel)
    const cutEvent = createEvent.cut(panel)
    const dragEvent = createEvent.dragStart(panel)
    const contextEvent = createEvent.contextMenu(panel)

    fireEvent(panel, copyEvent)
    fireEvent(panel, cutEvent)
    fireEvent(panel, dragEvent)
    fireEvent(panel, contextEvent)

    expect(copyEvent.defaultPrevented).toBe(true)
    expect(cutEvent.defaultPrevented).toBe(true)
    expect(dragEvent.defaultPrevented).toBe(true)
    expect(contextEvent.defaultPrevented).toBe(true)
  })

  it('renders nothing for blank snippets', () => {
    const { container } = render(<CopyCodePanel code="   " language="html" />)

    expect(container).toBeEmptyDOMElement()
  })

  // Fun moment (Ryan, 3 Dec 2026): the child sees the new line slot BETWEEN two lines they
  // already have, the one above and the one below, at their real indent, so nothing is replaced.
  it('shows the starter line above and the line below, with the new lines between', () => {
    const starter = [
      'pic = load_image("robot")',
      'for colour in pic:',
      '    if colour == "black":',
      '        colour = "orange"',
      '',
      '    new_pic.append(colour)',
    ].join('\n')
    render(
      <CopyCodePanel
        code={'    elif colour == "blue":\n        colour = "pink"\n'}
        after='colour = "orange"'
        starter={starter}
        calm
      />
    )
    const box = screen.getByRole('region', { name: 'What to change' })
    const rows = within(box).getAllByRole('listitem')
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'unchanged anchor: colour = "orange"',
      'added: elif colour == "blue":',
      'added: colour = "pink"',
      'unchanged anchor: new_pic.append(colour)',
    ])
    expect(within(rows[0]).getByText('after this line')).toBeInTheDocument()
    expect(within(rows[3]).getByText('before this line')).toBeInTheDocument()
    // Real indentation: the blank line is skipped, the line below keeps its 4 spaces.
    expect(rows[3].textContent.startsWith('    new_pic.append(colour)')).toBe(true)
    expect(within(rows[1]).getByText('Add')).toBeInTheDocument()
    expect(within(box).queryByText('+')).toBeNull()
  })
})
