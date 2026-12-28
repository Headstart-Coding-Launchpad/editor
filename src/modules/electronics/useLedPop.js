// Which LEDs are shown popped on this screen. Worked out from the board (ledPop.js), so the
// tutor's copy shows the same and nothing is saved. A popped LED stays cracked when its switch or
// button is let go, until its loop has a resistor or is taken apart: then it mends by itself.
import { useMemo, useState } from 'react'
import { getComponentState } from './circuit'
import { bareLeds } from './ledPop'

const NO_LEDS = new Map()

/**
 * { ids, wires, puffs, safe, endPuff, clearSafe }: `ids` the popped LEDs, `wires` the ids of the
 * wires on their loops, `puffs` those to draw the smoke for (once), `safe` a popped LED now lit
 * through a resistor. `canPuff` false: the board is only being opened, not worked on.
 */
export function useLedPop(circuit, { enabled, boardKey, canPuff }) {
  const bare = useMemo(() => (enabled ? bareLeds(circuit) : NO_LEDS), [enabled, circuit])
  const live = [...bare.keys()].filter((id) => bare.get(id).live)
  const opened = { boardKey, ids: live, puffs: [], mending: [], safe: null }
  const [last, setLast] = useState(opened)

  let now = opened
  if (last.boardKey === boardKey) {
    const ids = [...bare.keys()].filter((id) => live.includes(id) || last.ids.includes(id))
    const isLit = (id) => !ids.includes(id) && getComponentState(circuit, id).on === true
    const mending = [...new Set([...last.mending, ...last.ids])].filter((id) => !ids.includes(id))
    const safe = mending.find(isLit) ?? (last.safe && isLit(last.safe) ? last.safe : null)
    const fresh = canPuff ? ids.filter((id) => !last.ids.includes(id)) : []
    now = {
      boardKey,
      ids,
      puffs: [...last.puffs.filter((id) => ids.includes(id)), ...fresh],
      mending: enabled ? mending.filter((id) => id !== safe) : [],
      safe: enabled ? safe : null,
    }
  }
  if (JSON.stringify(now) !== JSON.stringify(last)) setLast(now)

  return {
    ...now,
    wires: new Set(now.ids.flatMap((id) => [...(bare.get(id)?.wires ?? [])])),
    endPuff: (id) => setLast((was) => ({ ...was, puffs: was.puffs.filter((p) => p !== id) })),
    clearSafe: () => setLast((was) => (was.safe ? { ...was, safe: null } : was)),
  }
}
