// The stage as the child left it, saved with their blocks under `__meta__.stage` so a reload (or
// any remount from the saved work: a classmate's work and back, tutor Edit Blocks, Go Live) puts
// it back:
//
//   { taskId, sprites?: { [spriteId]: { x, y, direction, size, visible, costume, rotationStyle } },
//     backdropName?, removedSprites?: [authored sprite id] }
//
// Only what differs from the task's start is written, and nothing at all for an untouched stage,
// so saves of untouched work stay as they were. Saves from before this have no `stage` and load
// as before. `taskId` keeps a stage on its own task: work carried into another task brings its
// blocks, not where its sprites stood. Speech bubbles are never kept. Pure: no Blockly, no DOM.

export const SAVED_SPRITE_FIELDS = [
  'x',
  'y',
  'direction',
  'size',
  'visible',
  'costume',
  'rotationStyle',
]

const VALID = {
  x: Number.isFinite,
  y: Number.isFinite,
  direction: Number.isFinite,
  size: Number.isFinite,
  visible: (v) => typeof v === 'boolean',
  costume: (v) => v === null || typeof v === 'string',
  rotationStyle: (v) => typeof v === 'string',
}

function pickSprite(state) {
  const out = {}
  for (const field of SAVED_SPRITE_FIELDS) {
    if (state && VALID[field](state[field])) out[field] = state[field]
  }
  return out
}

/**
 * The `stage` entry for `__meta__`, or null when the stage is as the task starts it.
 * `defaults`: each current sprite's starting state (initSpriteStates of the workspace's sprites).
 */
export function collectSavedStage({
  taskId,
  authoredSpriteIds = [],
  spriteStates = {},
  defaults = {},
  backdropName = null,
  startingBackdropName = null,
}) {
  const sprites = {}
  for (const [id, start] of Object.entries(defaults)) {
    const now = pickSprite(spriteStates[id])
    if (SAVED_SPRITE_FIELDS.some((field) => field in now && now[field] !== start?.[field]))
      sprites[id] = now
  }
  const removedSprites = authoredSpriteIds.filter((id) => !(id in defaults))
  const backdropMoved = typeof backdropName === 'string' && backdropName !== startingBackdropName
  if (!Object.keys(sprites).length && !removedSprites.length && !backdropMoved) return null
  return {
    taskId: taskId ?? null,
    ...(Object.keys(sprites).length ? { sprites } : {}),
    ...(backdropMoved ? { backdropName } : {}),
    ...(removedSprites.length ? { removedSprites } : {}),
  }
}

/** A tutor's edit keeps the stage it opened with; sprites the tutor removed join it. */
export function editedStage(stage, { taskId, authoredSpriteIds, spriteIds }) {
  const own = stage && (stage.taskId ?? null) === (taskId ?? null) ? stage : null
  const removedSprites = authoredSpriteIds.filter((id) => !spriteIds.includes(id))
  if (!own && !removedSprites.length) return stage ?? null
  const sprites = Object.entries(own?.sprites ?? {}).filter(([id]) => spriteIds.includes(id))
  return {
    ...own,
    taskId: taskId ?? null,
    ...(own?.sprites ? { sprites: Object.fromEntries(sprites) } : {}),
    ...(removedSprites.length ? { removedSprites } : {}),
  }
}

/** The saved stage for this task, cleaned, or null (none, another task's, or not a stage). */
export function readSavedStage(meta, taskId) {
  const stage = meta?.stage
  if (!stage || typeof stage !== 'object') return null
  if ((stage.taskId ?? null) !== (taskId ?? null)) return null
  const sprites = {}
  if (stage.sprites && typeof stage.sprites === 'object') {
    for (const [id, state] of Object.entries(stage.sprites)) {
      const picked = pickSprite(state)
      if (Object.keys(picked).length) sprites[id] = picked
    }
  }
  return {
    sprites,
    backdropName: typeof stage.backdropName === 'string' ? stage.backdropName : null,
    removedSprites: Array.isArray(stage.removedSprites)
      ? stage.removedSprites.filter((id) => typeof id === 'string')
      : [],
  }
}

/** `states` with each sprite's saved fields laid over it (only sprites `states` already has). */
export function applySavedSprites(states, savedSprites) {
  if (!savedSprites) return states
  const out = { ...states }
  for (const [id, saved] of Object.entries(savedSprites)) {
    if (out[id]) out[id] = { ...out[id], ...saved }
  }
  return out
}
