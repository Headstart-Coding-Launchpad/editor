// Saved work follows a child when their anonymous id changes (useIdentity).
// It sits in localStorage under `headstart_…_{anonymousId}` keys, and the id is a Firebase uid,
// which can change on the same device. Nothing here overwrites work that is already there.

export const IDENTITY_KEY = 'headstart_identity'
const PREFIX = 'headstart_'

const rekey = (key, fromId, toId) =>
  key !== IDENTITY_KEY &&
  !key.startsWith(`${PREFIX}timingrun_`) && // a tutor's run stays with that tutor
  key.startsWith(PREFIX) &&
  key.endsWith(`_${fromId}`)
    ? `${key.slice(0, -fromId.length)}${toId}`
    : key

/** Files this device's saved work under a new id. Returns how many items moved. */
export function rekeySavedWork(storage, fromId, toId) {
  if (!fromId || !toId || fromId === toId) return 0
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i))
  let moved = 0
  for (const key of keys) {
    const target = rekey(key, fromId, toId)
    if (target === key || storage.getItem(target) !== null) continue
    const value = storage.getItem(key)
    // Remove first: a nearly full device has no room for two copies. Put it back if that fails.
    storage.removeItem(key)
    try {
      storage.setItem(target, value)
      moved += 1
    } catch {
      storage.setItem(key, value)
    }
  }
  return moved
}

/** The stored identity's ids other than `id`, newest first: work may still be filed under them. */
export const otherIds = (stored, id) =>
  [stored?.anonymousId, ...(stored?.oldIds ?? [])].filter((old) => old && old !== id)

/** Moves the stored identity to `id`. Old ids stay listed until all their work has moved. */
export function adoptIdentity(storage, stored, id) {
  const from = otherIds(stored, id)
  if (!from.length && stored.anonymousId === id) return stored
  const { oldIds: _, ...rest } = stored
  let result = stored
  const record = (ids) => {
    const value = { ...rest, anonymousId: id, ...(ids.length && { oldIds: ids }) }
    storage.setItem(IDENTITY_KEY, JSON.stringify(value))
    result = value
  }
  try {
    record(from) // before anything moves
    from.forEach((old) => rekeySavedWork(storage, old, id))
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i))
    record(from.filter((old) => keys.some((key) => rekey(key, old, id) !== key)))
  } catch {
    // storage refused: keep what was last written, so the old id is not forgotten
  }
  return result
}
