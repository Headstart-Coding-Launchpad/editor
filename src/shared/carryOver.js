// Moving a device's saved work between ids and between web addresses (launchpadcoding.com).
// Saved work sits in localStorage under `headstart_…_{anonymousId}` keys. localStorage belongs to
// one address and the anonymous id is a Firebase uid, so a new address means a new id as well.
// Nothing here overwrites work that is already there.

export const IDENTITY_KEY = 'headstart_identity'
const PREFIX = 'headstart_'

const readId = (raw) => {
  try {
    const id = JSON.parse(raw)?.anonymousId
    return typeof id === 'string' && id ? id : null
  } catch {
    return null
  }
}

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

/**
 * Saves items handed over by the old address. With no identity here yet, the old one comes too
 * and useIdentity files the work under the new id; otherwise it goes under the id already here.
 */
export function importSavedWork(storage, items) {
  const result = { saved: 0, kept: 0, failed: 0 }
  if (!items || typeof items !== 'object' || Array.isArray(items)) return result
  const oldId = readId(items[IDENTITY_KEY])
  const hereId = readId(storage.getItem(IDENTITY_KEY))
  // Identity first, so a device that fills up part-way can still find what did arrive.
  const entries = Object.entries(items).sort(
    ([a], [b]) => Number(b === IDENTITY_KEY) - Number(a === IDENTITY_KEY)
  )
  for (const [key, value] of entries) {
    if (!key.startsWith(PREFIX) || typeof value !== 'string') continue
    const target = oldId && hereId ? rekey(key, oldId, hereId) : key
    if (storage.getItem(target) !== null) {
      result.kept += 1
      continue
    }
    try {
      storage.setItem(target, value)
      result.saved += 1
    } catch {
      result.failed += 1
    }
  }
  return result
}
