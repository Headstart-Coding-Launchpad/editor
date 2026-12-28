// The calm screen's blue hint before anything is judged: it names what finishes the task. Pure.
import { normalizeChecks } from '../checks.js'
import { childDidAction, isChildActionCheck, readChildDone } from './childActions.js'
import {
  isScratchAfterRunCheck,
  isScratchStaticCheck,
  partialEvaluateScratchCheckForSprites,
} from './checkDispatch.js'
import { getScratchVerificationStages } from './checkVerification.js'
import {
  buildJsonSpriteWorkspaces,
  getScratchTaskSprites,
  keyScratchSpriteStates,
  parseScratchBlocksState,
} from './jsonWorkspace.js'

// A check's name as a child would read it; a pattern ("D*") or no name reads as `any`.
const called = (name, any) => (name && !/[*"]/.test(name) ? name : any)

const CLICKED = 'event_whenthisspriteclicked'
const FLAG = 'event_whenflagclicked'

const DO = {
  sprite_selected: (c) => `tap ${called(c.spriteName, 'a sprite')} under the stage`,
  sprite_clicked: (c) => `click ${called(c.spriteName, 'a sprite')} on the stage`,
  sprite_added: (c) => `tap + Add and pick ${called(c.spriteName, 'a sprite')}`,
  costume_added: (c) =>
    `open the Costumes tab and add ${called(c.value, 'a costume')} to ${called(c.spriteName, 'a sprite')}`,
  sound_added: (c) =>
    `open the Sounds tab and add ${called(c.value, 'a sound')} to ${called(c.spriteName, 'a sprite')}`,
  backdrop_added: (c) =>
    `open Sprite settings, tap + Backdrop and pick ${called(c.value, 'a backdrop')}`,
  variable_made: (c) => `in Variables, tap Make a Variable and call it ${c.variableName}`,
}

// "click Cat on the stage" when what is checked, or else the whole program, starts that way.
function clickToStart(task, checks) {
  if (checks.some((c) => c.type === 'run_attempted')) return null
  const sprites = getScratchTaskSprites(task)
  let states = {}
  try {
    const stages = getScratchVerificationStages(task).filter((stage) => stage.blocks)
    const { blocks } = stages.find((stage) => stage.kind === 'complete') ?? stages[0]
    states = keyScratchSpriteStates(parseScratchBlocksState(blocks), sprites)
  } catch {}
  const has = (value, opcode) => JSON.stringify(value ?? '').includes(`"${opcode}"`)
  const uses = (opcode) => (sp) => has(states[sp.id], opcode)
  const named = sprites.filter((sp) => checks.some((c) => c.spriteName === sp.name))
  const asked = (sp) =>
    checks.filter((c) => c.spriteName === sp.name).map((c) => [c.sequence, c.opcode])
  // A checked green flag script is run with Run, whatever else the sprite does.
  const flagAsked = named.some((sp) => has(asked(sp), FLAG))
  const under = (sp, hat) => states[sp.id]?.blocks?.blocks?.filter((b) => b.type === hat) ?? []
  let clicked = named.filter((sp) => {
    if (has(asked(sp), FLAG)) return false
    if (has(asked(sp), CLICKED)) return true
    if (!uses(FLAG)(sp)) return uses(CLICKED)(sp)
    // Both scripts: only a checked block that sits under the click, and not the flag, says so.
    const opcodes = JSON.stringify(asked(sp)).match(/[a-z]+_\w+/g) ?? []
    return opcodes.some((op) => has(under(sp, CLICKED), op) && !has(under(sp, FLAG), op))
  })
  // No named sprite is started by a click of its own: what starts the whole program does.
  if (!clicked.length) {
    if (flagAsked || [...sprites, { id: '__stage__' }].some(uses(FLAG))) return null
    clicked = sprites.filter(uses(CLICKED))
  }
  if (!clicked.length) return null
  return DO.sprite_clicked({ spriteName: clicked.length === 1 ? clicked[0].name : null })
}

// `selected`: the sprite picked now (or `__stage__`); before the workspace says, the first one.
// `work`: the blocks and action log the workspace last reported, so steps done drop off.
export function scratchHintNudge(task, selected, work) {
  const checks = normalizeChecks(task?.check)
  const start = clickToStart(task, checks) ?? 'tap Run'
  const opens = getScratchTaskSprites(task).find((sp) => sp.studentEditable !== false)?.name
  const isOn = (c, spriteName) => childDidAction(c, [{ type: c.type, spriteName }])
  const first = []
  let naming = false
  const steps = []
  const actions = checks.filter(isChildActionCheck)
  const placing = checks.filter(
    (c) => c.evaluation === 'after_block_placed' && !isChildActionCheck(c)
  )
  const did = readChildDone(work?.__meta__, task?.id)
  for (const c of actions) {
    if (c.type !== 'sprite_selected' && childDidAction(c, did)) continue
    const step = DO[c.type](c)
    // Made before the blocks that use it, and one variable at a time.
    if (c.type === 'variable_made') {
      if (!naming) first.push(step)
      naming = true
      continue
    }
    if (c.type !== 'sprite_selected') steps.push(step)
    else if (!isOn(c, selected ?? opens)) {
      // Blocks go on whichever sprite is picked, so picking theirs comes before them.
      const theirs = placing.some((b) => !b.spriteName || isOn(c, b.spriteName))
      ;(theirs ? first : steps).push(step)
    }
    // Picked, so it was tapped, unless it is the one the task opens on.
    else if (isOn(c, opens)) steps.push(step)
  }
  if (actions.length && checks.some((c) => c.evaluation === 'after_block_placed')) {
    const stages = getScratchVerificationStages(task)
    const starter = stages.find((stage) => stage.kind === 'starter').blocks
    // Every check on the blocks, however it is judged: `block_run` needs its block there.
    const need = checks
      .filter((c) => !isChildActionCheck(c))
      .filter((c) => placing.includes(c) || isScratchStaticCheck(c) || c.type === 'block_run')
      .map((c) => (c.type === 'block_run' ? { ...c, type: 'block_used' } : c))
    const anySound = (c) =>
      JSON.parse(JSON.stringify(c, (key, value) => (key === 'SOUND_MENU' ? undefined : value)))
    let done = false
    let pick = false
    try {
      const sws = buildJsonSpriteWorkspaces(task, work ?? starter)
      const met = (c) => partialEvaluateScratchCheckForSprites(c, sws, did) === 'pass'
      const missing = need.filter((c) => !met(c))
      done = placing.length > 0 && !missing.length
      // A sound block that is there already only wants the new sound, once that is added.
      // The blocks are all there and only the sound picked on one is wrong.
      pick = missing.length > 0 && missing.every((c) => met(anySound(c)))
    } catch {}
    if (pick) {
      // Picked before the click that plays it.
      const isClick = (step) => step.startsWith('click ')
      const sound = checks.some((c) => c.type === 'sound_added') ? 'new sound' : 'sound'
      const clicks = steps.filter(isClick)
      steps.splice(0, steps.length, ...steps.filter((step) => !isClick(step)))
      steps.push(`pick your ${sound} on the sound block`, ...clicks)
    } else if (!done) steps.unshift('place your blocks')
  }
  steps.unshift(...first)
  if (actions.length && checks.some(isScratchAfterRunCheck)) steps.push(start)
  // Three steps overflow the card's small box, so a new sound goes one step at a time.
  if (steps.length > 2 && checks.some((c) => c.type === 'sound_added')) steps.length = 1
  if (!steps.length) return `Have a go, then ${start} to see what happens.`
  const once = new Map(steps.map((step) => [step.toLowerCase(), step])) // never said twice
  const text = `${[...once.values()].join('. Then ')}.`
  return text[0].toUpperCase() + text.slice(1)
}
