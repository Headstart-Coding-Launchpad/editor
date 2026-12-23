// "Tidy up" and "Undo tidy" for the breadboard: which one to offer, and what each does. Both hand
// the whole board to `onMove` once, just as dragging a part does, so it saves and syncs the same.
import { useState } from 'react'
import { canTidy, tidyBoard } from './tidyBoard'

// Where everything is and how it is wired. Undo is offered while this is as the tidy left it:
// working a switch keeps it; moving, adding or wiring a part means the child has carried on.
const layoutOf = ({ components, wires }) =>
  JSON.stringify([
    components.map(({ id, position, rotation }) => [id, position?.row, position?.col, rotation]),
    wires.map(({ from, to }) => [from, to]),
  ])

const withPositions = (circuit, positions) => ({
  ...circuit,
  components: circuit.components.map((part) =>
    positions.has(part.id) ? { ...part, position: positions.get(part.id) } : part
  ),
})

/** { state: 'tidy' | 'undo' | 'stuck', press } or null when there is nothing to offer. */
export function useTidyBoard(circuit, onMove, enabled) {
  const [last, setLast] = useState(null) // { layout, before }: `before` null when it found no way
  if (!enabled || !canTidy(circuit)) return null
  const done = last?.layout === layoutOf(circuit) ? last : null
  if (done && !done.before) return { state: 'stuck' }
  function undo() {
    onMove(withPositions(circuit, done.before))
    setLast(null)
  }
  function tidy() {
    const positions = tidyBoard(circuit)
    if (!positions) return setLast({ layout: layoutOf(circuit), before: null })
    const moved = circuit.components.filter(({ id }) => positions.has(id))
    const next = withPositions(circuit, positions)
    setLast({ layout: layoutOf(next), before: new Map(moved.map((p) => [p.id, p.position])) })
    onMove(next)
  }
  return done ? { state: 'undo', press: undo } : { state: 'tidy', press: tidy }
}
