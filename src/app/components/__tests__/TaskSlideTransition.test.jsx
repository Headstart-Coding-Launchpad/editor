import { readFileSync } from 'node:fs'
import React, { useEffect } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import TaskSlideTransition, {
  TASK_TRANSITION_MS,
  getTaskSlideDirection,
} from '../TaskSlideTransition'
import { MOTION_MS } from '../../../shared/motion'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('TaskSlideTransition', () => {
  it('renders the entering panel on initial mount', () => {
    render(
      <TaskSlideTransition transitionKey="task-1">
        <span>Task one content</span>
      </TaskSlideTransition>
    )
    expect(screen.getByText('Task one content')).toBeInTheDocument()
  })

  it('renders the new content immediately on key change', () => {
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-1">
        <span>Task one content</span>
      </TaskSlideTransition>
    )

    rerender(
      <TaskSlideTransition transitionKey="task-2">
        <span>Task two content</span>
      </TaskSlideTransition>
    )

    expect(screen.getByText('Task two content')).toBeInTheDocument()
  })

  it('shows leaving panel until timeout clears it', () => {
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-1">
        <span>Task one content</span>
      </TaskSlideTransition>
    )

    rerender(
      <TaskSlideTransition transitionKey="task-2">
        <span>Task two content</span>
      </TaskSlideTransition>
    )

    expect(screen.getByText('Task one content')).toBeInTheDocument()
    expect(screen.getByText('Task two content')).toBeInTheDocument()

    act(() => {
      vi.runAllTimers()
    })

    expect(screen.queryByText('Task one content')).not.toBeInTheDocument()
    expect(screen.getByText('Task two content')).toBeInTheDocument()
  })

  it('hides leaving panel from accessibility with aria-hidden', () => {
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-1">
        <span>Task one content</span>
      </TaskSlideTransition>
    )
    rerender(
      <TaskSlideTransition transitionKey="task-2">
        <span>Task two content</span>
      </TaskSlideTransition>
    )
    const leavingPanel = screen.getByText('Task one content').closest('[aria-hidden="true"]')
    expect(leavingPanel).toBeInTheDocument()
  })

  it('applies task-slide-viewport class to the wrapper', () => {
    const { container } = render(
      <TaskSlideTransition transitionKey="task-1">
        <span>Content</span>
      </TaskSlideTransition>
    )
    expect(container.firstChild).toHaveClass('task-slide-viewport')
  })

  it('leaves the entering panel unstyled when panelStyle is omitted (default for every other caller)', () => {
    render(
      <TaskSlideTransition transitionKey="task-1">
        <span>Content</span>
      </TaskSlideTransition>
    )
    const enteringPanel = screen.getByText('Content').closest('.task-slide-panel--entering')
    expect(enteringPanel.style.minHeight).toBe('')
  })

  it('does not show a leaving panel when transitionKey is unchanged', () => {
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-1">
        <span>Content</span>
      </TaskSlideTransition>
    )
    rerender(
      <TaskSlideTransition transitionKey="task-1">
        <span>Updated content</span>
      </TaskSlideTransition>
    )
    const hiddenPanels = document.querySelectorAll('[aria-hidden="true"]')
    expect(hiddenPanels).toHaveLength(0)
  })

  it('never remounts the old task for the leaving panel: no effects, timers or callbacks', () => {
    const report = vi.fn()
    function Workspace({ label }) {
      useEffect(() => {
        report(`mount:${label}`)
        const id = window.setInterval(() => report(`tick:${label}`), 50)
        return () => {
          window.clearInterval(id)
          report(`unmount:${label}`)
        }
      }, [label])
      return <button onClick={() => report(`click:${label}`)}>{label}</button>
    }
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-1">
        <Workspace label="one" />
      </TaskSlideTransition>
    )
    report.mockClear()
    rerender(
      <TaskSlideTransition transitionKey="task-2">
        <Workspace label="two" />
      </TaskSlideTransition>
    )
    const leaving = document.querySelector('.task-slide-panel--leaving')
    expect(leaving).toHaveTextContent('one')
    expect(leaving).toHaveAttribute('inert')
    fireEvent.click(leaving.querySelector('button'))
    act(() => {
      vi.advanceTimersByTime(TASK_TRANSITION_MS)
    })
    const calls = report.mock.calls.map(([call]) => call)
    expect(calls.filter((call) => call.endsWith(':one'))).toEqual(['unmount:one'])
  })

  it('keeps what was on screen in the leaving picture: scroll, typed values and canvas pixels', () => {
    const drawImage = vi.fn()
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage })
    const task = (
      <div>
        <div data-testid="scroller">long</div>
        <canvas width="20" height="10" />
        <textarea defaultValue="start" />
        <select defaultValue="a">
          <option value="a">a</option>
          <option value="b">b</option>
        </select>
        <input type="radio" name="answer" defaultChecked />
        <iframe title="page" sandbox="allow-scripts allow-modals" />
      </div>
    )
    const { container, rerender } = render(
      <TaskSlideTransition transitionKey="task-1">{task}</TaskSlideTransition>
    )
    screen.getByTestId('scroller').scrollTop = 40
    container.querySelector('textarea').value = 'typed'
    container.querySelector('select').value = 'b'
    const original = container.querySelector('canvas')
    rerender(
      <TaskSlideTransition transitionKey="task-2">
        <span>next</span>
      </TaskSlideTransition>
    )
    const leaving = container.querySelector('.task-slide-panel--leaving')
    expect(leaving.querySelector('[data-testid="scroller"]').scrollTop).toBe(40)
    expect(leaving.querySelector('textarea').value).toBe('typed')
    expect(leaving.querySelector('select').value).toBe('b')
    expect(drawImage).toHaveBeenCalledWith(original, 0, 0)
    // A copied radio must not share a group with the new task's; a copied page must not alert.
    expect(leaving.querySelector('input').checked).toBe(true)
    expect(leaving.querySelector('input').hasAttribute('name')).toBe(false)
    expect(leaving.querySelector('iframe').getAttribute('sandbox')).toBe('allow-scripts')
    getContext.mockRestore()
  })

  it('holds the copy of an animation where it was instead of replaying it', () => {
    const replayed = { animationName: 'motion-pop-in', currentTime: 0, cancel: vi.fn() }
    const running = { animationName: 'pulse', currentTime: 0, cancel: vi.fn() }
    Element.prototype.getAnimations = function () {
      const [entered, pulsing] = this.querySelectorAll('span')
      if (this.classList.contains('task-slide-panel--entering'))
        return [{ animationName: 'pulse', currentTime: 700, effect: { target: pulsing } }]
      return [
        { ...replayed, effect: { target: entered }, cancel: replayed.cancel },
        Object.assign(running, { effect: { target: pulsing } }),
      ]
    }
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-1">
        <span>entered</span>
        <span>pulsing</span>
      </TaskSlideTransition>
    )
    rerender(
      <TaskSlideTransition transitionKey="task-2">
        <p>next</p>
      </TaskSlideTransition>
    )
    delete Element.prototype.getAnimations
    expect(replayed.cancel).toHaveBeenCalled()
    expect(running.cancel).not.toHaveBeenCalled()
    expect(running.currentTime).toBe(700)
  })

  // A copied game frame would boot the runtime and run the student's code again.
  it('empties a copied running game frame to a plain box, and keeps page frames', () => {
    const { container, rerender } = render(
      <TaskSlideTransition transitionKey="task-1">
        <iframe
          title="game"
          sandbox="allow-scripts"
          srcDoc="<script>run()</script>"
          style={{ background: 'rgb(15, 23, 42)' }}
        />
        <iframe title="page" sandbox="allow-scripts allow-modals" src="about:blank" />
        <iframe title="mirror" sandbox="allow-same-origin" srcDoc="<p>copy</p>" />
      </TaskSlideTransition>
    )
    rerender(
      <TaskSlideTransition transitionKey="task-2">
        <span>next</span>
      </TaskSlideTransition>
    )
    const leaving = container.querySelector('.task-slide-panel--leaving')
    const [game, page, mirror] = leaving.querySelectorAll('iframe')
    expect(game.hasAttribute('srcdoc')).toBe(false)
    expect(game.hasAttribute('src')).toBe(false)
    expect(game.style.background).toBe('rgb(15, 23, 42)') // same element and style: same box
    expect(page.getAttribute('src')).toBe('about:blank')
    expect(mirror.getAttribute('srcdoc')).toBe('<p>copy</p>')
  })

  // The copy's entrances must keep the delay they had, or their noted times land further on.
  it('gives the leaving panel the entrance delay of the entering one (none with reduced motion)', () => {
    const css = readFileSync('src/index.css', 'utf8')
    const delaysFor = (panel) =>
      [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selector]) => selector.includes(`.task-slide-panel--${panel}`))
        .flatMap(([, , body]) => body.match(/--motion-entrance-delay: [^;]+/g) ?? [])
    expect(delaysFor('leaving')).toEqual(delaysFor('entering'))
    expect(delaysFor('leaving')).toEqual([
      '--motion-entrance-delay: var(--motion-slow)',
      '--motion-entrance-delay: 0ms',
    ])
  })

  function panelOf(text) {
    return screen.getByText(text).closest('.task-slide-panel')
  }

  it('slides forward when moving to a later task', () => {
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-1" order={0}>
        <span>Task one</span>
      </TaskSlideTransition>
    )
    rerender(
      <TaskSlideTransition transitionKey="task-2" order={1}>
        <span>Task two</span>
      </TaskSlideTransition>
    )
    expect(panelOf('Task two')).toHaveClass(
      'task-slide-panel--entering',
      'task-slide-panel--forward'
    )
    expect(panelOf('Task one')).toHaveClass(
      'task-slide-panel--leaving',
      'task-slide-panel--forward'
    )
  })

  it('slides backward when moving to an earlier task', () => {
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-3" order={2}>
        <span>Task three</span>
      </TaskSlideTransition>
    )
    rerender(
      <TaskSlideTransition transitionKey="task-1" order={0}>
        <span>Task one</span>
      </TaskSlideTransition>
    )
    expect(panelOf('Task one')).toHaveClass(
      'task-slide-panel--entering',
      'task-slide-panel--backward'
    )
    expect(panelOf('Task three')).toHaveClass(
      'task-slide-panel--leaving',
      'task-slide-panel--backward'
    )
  })

  it('keeps the entering direction after the leaving panel is removed', () => {
    const { rerender } = render(
      <TaskSlideTransition transitionKey="task-2" order={1}>
        <span>Task two</span>
      </TaskSlideTransition>
    )
    rerender(
      <TaskSlideTransition transitionKey="task-1" order={0}>
        <span>Task one</span>
      </TaskSlideTransition>
    )
    act(() => {
      vi.advanceTimersByTime(TASK_TRANSITION_MS)
    })
    expect(screen.queryByText('Task two')).not.toBeInTheDocument()
    // Swapping the class after the animation ends would restart it.
    expect(panelOf('Task one')).toHaveClass('task-slide-panel--backward')
  })

  it('clips the viewport while sliding and restores the caller overflow after', () => {
    const { container, rerender } = render(
      <TaskSlideTransition transitionKey="task-1" order={0} style={{ overflow: 'auto' }}>
        <span>Task one</span>
      </TaskSlideTransition>
    )
    expect(container.firstChild.style.overflow).toBe('hidden')
    act(() => {
      vi.advanceTimersByTime(TASK_TRANSITION_MS)
    })
    expect(container.firstChild.style.overflow).toBe('auto')

    rerender(
      <TaskSlideTransition transitionKey="task-2" order={1} style={{ overflow: 'auto' }}>
        <span>Task two</span>
      </TaskSlideTransition>
    )
    expect(container.firstChild.style.overflow).toBe('hidden')
    act(() => {
      vi.advanceTimersByTime(TASK_TRANSITION_MS)
    })
    expect(container.firstChild.style.overflow).toBe('auto')
  })

  it('times the leaving panel to the slow motion token', () => {
    expect(TASK_TRANSITION_MS).toBe(MOTION_MS.slow)
  })

  it('treats an unknown or equal order as forward', () => {
    expect(getTaskSlideDirection(2, 1)).toBe('backward')
    expect(getTaskSlideDirection(1, 2)).toBe('forward')
    expect(getTaskSlideDirection(1, 1)).toBe('forward')
    expect(getTaskSlideDirection(null, 0)).toBe('forward')
    expect(getTaskSlideDirection(3, undefined)).toBe('forward')
    expect(getTaskSlideDirection(3, null)).toBe('forward')
  })
})

describe('takePicture copies', () => {
  it('renames ids and their references, and drops autoplay, so the copy never clashes', async () => {
    const { takePicture } = await import('../panelPicture')
    const panel = document.createElement('div')
    panel.innerHTML =
      '<svg><defs><pattern id="p"></pattern></defs><rect fill="url(#p)"/></svg>' +
      '<label for="a">x</label><input id="a"><audio autoplay></audio>'
    const node = document.createElement('div')
    takePicture(panel)(node)
    expect(node.querySelector('#p, #a')).toBeNull()
    expect(node.querySelector('rect').getAttribute('fill')).toBe('url(#p~was)')
    expect(node.querySelector('label').getAttribute('for')).toBe('a~was')
    expect(node.querySelector('input').id).toBe('a~was')
    expect(node.querySelector('audio').hasAttribute('autoplay')).toBe(false)
  })

  it('returns nothing for a missing panel instead of throwing', async () => {
    const { takePicture } = await import('../panelPicture')
    expect(takePicture(null)).toBeUndefined()
  })
})
