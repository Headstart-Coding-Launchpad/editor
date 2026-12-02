// Pure sprite data for the Scratch workspace: starting sprite states, which sprites a student may
// remove, and student-added costumes, sounds and variables (saved under `__meta__`). No Blockly,
// no DOM: the export model (export/projectModel.js) uses it too. ScratchWorkspace re-exports it.
import { resolveSpriteSounds, uniqueItemName } from './scratchSounds.js'

// A sprite is removable when the task explicitly allows it (`allowRemoveSprite`) and the
// sprite itself is either student-added, or the task additionally opts every sprite in via
// `allowRemoveStarterSprites` — used by the freeform Playground, which has no author-placed
// "starter code" sprites to protect. Kept as a pure export, exercised without mounting the
// full Blockly-backed workspace, like isSpriteCheckable in ScratchWorkspace.jsx.
export function isSpriteRemovable(sprite, task) {
  if (!task?.allowRemoveSprite) return false
  if (task?.allowRemoveStarterSprites) return true
  return sprite?.studentAdded === true
}

// Student-added costumes/sounds on any sprite (task flags allowAddCostume / allowAddSound) are
// tagged `studentAdded: true` inside the sprite's own list. A student-added *sprite* already
// carries its whole lists in `__meta__.addedSprites`; for authored sprites only the added
// entries are saved, under `__meta__.addedCostumes` / `addedSounds` keyed by sprite id.
export function collectAddedSpriteAssets(sprites) {
  const addedCostumes = {}
  const addedSounds = {}
  for (const sp of sprites ?? []) {
    if (sp.studentAdded) continue
    const costumes = (sp.costumes ?? []).filter((c) => c.studentAdded)
    const sounds = (sp.sounds ?? []).filter((snd) => snd.studentAdded)
    if (costumes.length) addedCostumes[sp.id] = costumes
    if (sounds.length) addedSounds[sp.id] = sounds
  }
  return { addedCostumes, addedSounds }
}

// Re-applies saved costume/sound additions to authored sprites. Idempotent: entries already
// marked studentAdded are replaced, not duplicated, and the same array is returned when
// nothing changes (so a live mirror re-applying every push doesn't churn `sprites`).
export function mergeAddedSpriteAssets(sprites, addedCostumes, addedSounds) {
  let changed = false
  const next = (sprites ?? []).map((sp) => {
    const costumes = addedCostumes?.[sp.id]
    const sounds = addedSounds?.[sp.id]
    if (sp.studentAdded || (!costumes?.length && !sounds?.length)) return sp
    const updated = { ...sp }
    if (costumes?.length) {
      updated.costumes = [...(sp.costumes ?? []).filter((c) => !c.studentAdded), ...costumes]
    }
    if (sounds?.length) {
      updated.sounds = [
        ...resolveSpriteSounds({ sounds: (sp.sounds ?? []).filter((x) => !x.studentAdded) }),
        ...sounds,
      ]
    }
    if (
      JSON.stringify(updated.costumes) === JSON.stringify(sp.costumes) &&
      JSON.stringify(updated.sounds) === JSON.stringify(sp.sounds)
    )
      return sp
    changed = true
    return updated
  })
  return changed ? next : sprites
}

// Adds one costume to a sprite's list. A sprite drawn from its emoji or shape with no
// costumes first gets a plain "costume1" standing for that look (a costume with neither
// image nor emoji draws the sprite's own emoji/shape), so the original stays selectable.
export function addCostumeToSprite(sprite, costume) {
  const base = sprite.costumes?.length
    ? sprite.costumes
    : [{ name: 'costume1', studentAdded: true }]
  const added = { ...costume, name: uniqueItemName(costume.name, base), studentAdded: true }
  return { sprite: { ...sprite, costumes: [...base, added] }, costume: added }
}

export function addSoundToSprite(sprite, sound) {
  const base = resolveSpriteSounds(sprite)
  const added = { ...sound, name: uniqueItemName(sound.name, base), studentAdded: true }
  return { ...sprite, sounds: [...base, added] }
}

// Every costume in the admin sprite library, flattened for the Costumes tab's "Add" view.
// A library sprite with no costumes contributes its emoji (shape-only sprites have nothing
// a costume can carry, so they are skipped).
export function libraryCostumeOptions(spritePresets) {
  const options = []
  for (const preset of spritePresets ?? []) {
    if (preset.costumes?.length) {
      preset.costumes.forEach((c, i) => {
        if (!c?.image && !c?.emoji) return
        options.push({
          key: `${preset.id}:${i}`,
          name: c.name || preset.name,
          ...(c.image ? { image: c.image } : { emoji: c.emoji }),
        })
      })
    } else if (preset.emoji) {
      options.push({ key: preset.id, name: preset.name, emoji: preset.emoji })
    }
  }
  return options
}

// A student-typed variable name must be non-empty and must not collide (case-insensitively)
// with an existing author-defined or already-created variable — collisions would let a
// student variable accidentally satisfy a `variable_equals`/`variable_compare` check that
// targets an author-known name.
export function isValidNewVariableName(name, existingVariables = []) {
  const trimmed = String(name ?? '').trim()
  if (!trimmed) return false
  return !(existingVariables ?? []).some((v) => v.name.toLowerCase() === trimmed.toLowerCase())
}

export function defaultSpriteState(sp) {
  return {
    x: sp.x ?? 0,
    y: sp.y ?? 0,
    size: sp.size ?? 100,
    direction: sp.direction ?? 90,
    visible: sp.visible ?? true,
    bubble: '',
    bubbleType: 'say',
    rotationStyle: sp.rotationStyle ?? 'all around',
    costume: sp.costume ?? sp.costumes?.[0]?.name ?? null,
  }
}

export function initSpriteStates(sprites) {
  const out = {}
  for (const sp of sprites) out[sp.id] = defaultSpriteState(sp)
  return out
}

// A snapshot for sprite_property_delta/sprite_property_changed checks must survive the run
// that follows it unchanged. Run-block handlers (see scratch.js's motion/looks cases) mutate
// each sprite's state object in place (e.g. `state.x += steps`) before eventually replacing it
// via onUpdate — so a shallow `{ ...spriteStatesRef.current }` copy still shares every sprite's
// state object with the live run and gets mutated right along with it, making every delta/changed
// check compare a state against itself. Clone one level deeper so the snapshot is untouched.
export function cloneSpriteStates(states) {
  const out = {}
  for (const [id, state] of Object.entries(states)) out[id] = { ...state }
  return out
}
