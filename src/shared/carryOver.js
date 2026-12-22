// Saved work follows a child when their anonymous id changes (useIdentity).
// It sits in localStorage under `headstart_…_{anonymousId}` keys, and the id is a Firebase uid,
// which can change on the same device. Nothing here overwrites work that is already there.

export const IDENTITY_KEY = 'headstart_identity'
const PREFIX = 'headstart_'

const rekey = (key, fromId, toId) =>
  key !== IDENTITY_KEY && key.startsWith(PREFIX) && key.endsWith(`_${fromId}`)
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
