// Which LEDs are shown popped on this screen. Worked out from the board (ledPop.js), so the
// tutor's copy shows the same and nothing is saved: a bare LED is cracked while power goes through
// it, and whole again as soon as it does not. It puffs once for each faulty wiring.
import { useMemo, useState } from 'react'
import { getComponentState } from './circuit'
import { bareLeds } from './ledPop'

const NO_LEDS = new Map()

/**
 * { ids, popped, wires, puffs, safe, endPuff, clearSafe }: `ids` the LEDs popped now, `popped`
 * those that have popped and are still wired the faulty way (power on or off), `wires` the ids of
 * the wires on their loops, `puffs` those to draw the smoke for, `safe` a popped LED now lit
 * through a resistor. `canPuff` false: the board is only being opened, not worked on.
 */
export function useLedPop(circuit, { enabled, boardKey, canPuff }) {
  const bare = useMemo(() => (enabled ? bareLeds(circuit) : NO_LEDS), [enabled, circuit])
  const ids = [...bare.keys()].filter((id) => bare.get(id).live)
  const opened = { boardKey, ids, popped: ids, puffs: [], mending: [], safe: null }
  const [last, setLast] = useState(opened)

  let now = opened
  if (last.boardKey === boardKey) {
    const isLit = (id) => !ids.includes(id) && getComponentState(circuit, id).on === true
    const mending = [...new Set([...last.mending, ...last.ids])].filter((id) => !ids.includes(id))
    const safe = mending.find(isLit) ?? (last.safe && isLit(last.safe) ? last.safe : null)
    const fresh = canPuff ? ids.filter((id) => !last.popped.includes(id)) : []
    const wired = last.popped.filter((id) => bare.has(id)) // until the fault is taken out
    now = {
      boardKey,
      ids,
      popped: [...new Set([...wired, ...ids])],
      puffs: [...last.puffs.filter((id) => ids.includes(id)), ...fresh],
      mending: enabled ? mending.filter((id) => id !== safe) : [],
      safe: enabled ? safe : null,
    }
  }
  if (JSON.stringify(now) !== JSON.stringify(last)) setLast(now)

  return {
    ...now,
    wires: new Set(now.popped.flatMap((id) => [...(bare.get(id)?.wires ?? [])])),
    endPuff: (id) => setLast((was) => ({ ...was, puffs: was.puffs.filter((p) => p !== id) })),
    clearSafe: () => setLast((was) => (was.safe ? { ...was, safe: null } : was)),
  }
}
