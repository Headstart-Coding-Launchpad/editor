// Reusable Scratch sprite/backdrop preset helpers. Pure, no React/Firebase dependency —
// shared between the lesson builder (author-side "Add sprite"/"Add backdrop" pickers) and
// the student-facing Scratch workspace (author-gated "Add sprite"/"Add backdrop" pickers
// backed by the same admin-curated `lessonTypeAssets/scratch` library).
const BLANK_SPRITE = {
  type: 'cat',
  x: 0,
  y: 0,
  size: 100,
  direction: 90,
}

function cloneDefinition(def) {
  return JSON.parse(JSON.stringify(def))
}

function nextId(items, prefix) {
  const usedIds = new Set(items.map((item) => item.id))
  let number = 1
  while (usedIds.has(`${prefix}${number}`)) number += 1
  return `${prefix}${number}`
}

function uniqueName(name, items) {
  const usedNames = new Set(items.map((item) => item.name))
  if (!usedNames.has(name)) return name
  let number = 2
  while (usedNames.has(`${name} ${number}`)) number += 1
  return `${name} ${number}`
}

export function normalizeSpritePresets(data) {
  if (!Array.isArray(data)) return []
  return data.filter(
    (preset) =>
      preset &&
      typeof preset.id === 'string' &&
      typeof preset.name === 'string' &&
      preset.name.trim() !== ''
  )
}

export function createSpriteFromPreset(sprites, preset = null) {
  const id = nextId(sprites, 'sprite')
  const source = preset
    ? cloneDefinition(preset)
    : { ...BLANK_SPRITE, name: `Sprite ${id.replace('sprite', '')}` }
  delete source.id
  return {
    ...source,
    id,
    name: uniqueName(source.name, sprites),
  }
}

// A student's new sprite keeps the preset's spot if that is free, else takes the first free one.
// The stage draws a sprite about 24 x size% each way from its middle, and emoji spill past that.
const SPOTS = [80, -20, -120].flatMap((y) => [0, -120, 120, -200, 200].map((x) => ({ x, y })))

export function createStudentSprite(sprites, preset, states) {
  const sprite = { ...createSpriteFromPreset(sprites, preset), studentAdded: true }
  const gap = (other) => (((other.size ?? 100) + (sprite.size ?? 100)) / 100) * 24 * 1.4
  const shown = sprites.map((sp) => states[sp.id] ?? sp).filter((s) => s.visible !== false)
  const free = (at) => shown.every((s) => Math.hypot(at.x - s.x, at.y - s.y) >= gap(s))
  const { x, y } = [sprite, ...SPOTS].find(free) ?? sprite
  return { ...sprite, x, y }
}

export const normalizeBackdropPresets = normalizeSpritePresets

export function createBackdropFromPreset(backdrops, preset = null) {
  const id = nextId(backdrops, 'backdrop')
  const source = preset
    ? cloneDefinition(preset)
    : { name: `Backdrop ${id.replace('backdrop', '')}`, colour: '#ffffff' }
  delete source.id
  return {
    ...source,
    id,
    name: uniqueName(source.name, backdrops),
  }
}

// Two-tier library resolution: the global admin-curated library, optionally narrowed to
// an author-picked subset (by preset id) for a single task. An empty/omitted restriction
// list means "offer the whole library" rather than "offer nothing".
export function resolvePresetLibrary(libraryPresets, restrictToIds) {
  const presets = Array.isArray(libraryPresets) ? libraryPresets : []
  if (!Array.isArray(restrictToIds) || restrictToIds.length === 0) return presets
  const allowed = new Set(restrictToIds)
  return presets.filter((preset) => allowed.has(preset.id))
}
