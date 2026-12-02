import React, { useEffect, useLayoutEffect, useState, useRef } from 'react'
import { MOTION_MS } from '../../shared/motion'
import { takePicture } from './panelPicture'

// Matches the `--motion-slow` duration of the task-slide keyframes in index.css.
export const TASK_TRANSITION_MS = MOTION_MS.slow

// getSnapshotBeforeUpdate is React's one hook that runs while the old panel is still on screen.
class BeforeSwap extends React.Component {
  getSnapshotBeforeUpdate(previous) {
    if (previous.swapKey !== this.props.swapKey) this.props.onBeforeSwap()
    return null
  }

  componentDidUpdate() {} // React requires it beside getSnapshotBeforeUpdate

  render() {
    return null
  }
}

function isOrder(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

/**
 * 'backward' when moving to an earlier task (both orders known and the new one is lower),
 * otherwise 'forward' — including an unknown order (the personal sandbox) or the same one
 * (a phase change on the same task).
 */
export function getTaskSlideDirection(previousOrder, nextOrder) {
  return isOrder(previousOrder) && isOrder(nextOrder) && nextOrder < previousOrder
    ? 'backward'
    : 'forward'
}

/**
 * Slides the new task in when `transitionKey` changes, with the previous task sliding out as a
 * picture of itself (panelPicture.js). The old task's React tree is never mounted again: a second
 * live copy held stale callbacks that could save, check or complete onto the new task.
 * `order` is the task's position in the lesson (its flat index): moving forward, the new task
 * enters from the right and the old one leaves to the left; moving back, the reverse.
 */
export default function TaskSlideTransition({ transitionKey, order, children, style }) {
  const previousRenderRef = useRef({ key: transitionKey, order })
  const panelRef = useRef(null)
  const pictureRef = useRef(null)
  const [leavingRender, setLeavingRender] = useState(null)
  const [direction, setDirection] = useState('forward')
  // The entering panel travels in from off to one side, so the viewport clips while it's
  // sliding: on mount as well as on every task change.
  const [sliding, setSliding] = useState(true)

  // Decided during the render that changes the key, so the new panel never paints with the
  // previous move's direction. The class then stays fixed for the panel's life: changing it
  // after the animation ends would restart it.
  const keyChanged = previousRenderRef.current.key !== transitionKey
  const activeDirection = keyChanged
    ? getTaskSlideDirection(previousRenderRef.current.order, order)
    : direction

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setSliding(false), TASK_TRANSITION_MS)
    return () => window.clearTimeout(timeoutId)
  }, [])

  useLayoutEffect(() => {
    if (previousRenderRef.current.key === transitionKey) return undefined

    const nextDirection = getTaskSlideDirection(previousRenderRef.current.order, order)
    setDirection(nextDirection)
    setLeavingRender({
      key: previousRenderRef.current.key,
      direction: nextDirection,
      show: pictureRef.current,
    })
    setSliding(true)
    previousRenderRef.current = { key: transitionKey, order }

    const timeoutId = window.setTimeout(() => {
      setLeavingRender(null)
      setSliding(false)
    }, TASK_TRANSITION_MS)

    return () => window.clearTimeout(timeoutId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionKey])

  useEffect(() => {
    if (previousRenderRef.current.key === transitionKey) previousRenderRef.current.order = order
  }, [transitionKey, order])

  const clip = sliding || !!leavingRender || keyChanged

  return (
    <div
      className="task-slide-viewport"
      style={{ ...style, overflow: clip ? 'hidden' : style?.overflow }}
    >
      <BeforeSwap
        swapKey={transitionKey}
        onBeforeSwap={() => (pictureRef.current = takePicture(panelRef.current))}
      />
      {leavingRender && (
        <div
          key={`leaving-${leavingRender.key}`}
          ref={leavingRender.show}
          className={`task-slide-panel task-slide-panel--leaving task-slide-panel--${leavingRender.direction}`}
          aria-hidden="true"
        />
      )}
      <div
        key={`entering-${transitionKey}`}
        ref={panelRef}
        className={`task-slide-panel task-slide-panel--entering task-slide-panel--${activeDirection}`}
      >
        {children}
      </div>
    </div>
  )
}
