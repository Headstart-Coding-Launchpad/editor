// The calm screen's blue hint before anything is judged: it names what finishes the task. Pure.
import { normalizeChecks } from '../checks.js'
import { childDidAction, isChildActionCheck } from './childActions.js'
import { isScratchAfterRunCheck } from './checkDispatch.js'
import { getScratchVerificationStages } from './checkVerification.js'
import {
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
}

// "click Cat on the stage" when what is checked, or else the whole program, starts that way.
function clickToStart(task, checks) {
  if (checks.some((c) => c.type === 'run_attempted')) return null
  const sprites = getScratchTaskSprites(task)
  let states = {}
  try {
    const blocks = getScratchVerificationStages(task).find((stage) => stage.blocks)?.blocks
    states = keyScratchSpriteStates(parseScratchBlocksState(blocks), sprites)
  } catch {}
  const has = (value, opcode) => JSON.stringify(value ?? '').includes(`"${opcode}"`)
  const uses = (opcode) => (sp) => has(states[sp.id], opcode)
  const named = sprites.filter((sp) => checks.some((c) => c.spriteName === sp.name))
  let clicked = sprites.filter(uses(CLICKED))
  if (named.length) {
    clicked = named.filter((sp) => {
      const asked = checks.filter((c) => c.spriteName === sp.name).map((c) => c.sequence)
      // A checked green flag script is run with Run, whatever else the sprite does.
      return !has(asked, FLAG) && (has(asked, CLICKED) || uses(CLICKED)(sp))
    })
  } else if ([...sprites, { id: '__stage__' }].some(uses(FLAG))) return null
  if (!clicked.length) return null
  return DO.sprite_clicked({ spriteName: clicked.length === 1 ? clicked[0].name : null })
}

// `selected`: the name of the sprite picked now; before the workspace says, the first one.
export function scratchHintNudge(task, selected) {
  const checks = normalizeChecks(task?.check)
  const start = clickToStart(task, checks) ?? 'tap Run'
  const opens = getScratchTaskSprites(task).find((sp) => sp.studentEditable !== false)?.name
  const isOn = (c, spriteName) => childDidAction(c, [{ type: c.type, spriteName }])
  const first = []
  const steps = []
  const actions = checks.filter(isChildActionCheck)
  for (const c of actions) {
    const step = DO[c.type](c)
    if (c.type !== 'sprite_selected') steps.push(step)
    // Blocks go on whichever sprite is picked, so picking the right one comes before them.
    else if (!isOn(c, selected ?? opens)) first.push(step)
    // Picked, so it was tapped, unless it is the one the task opens on.
    else if (isOn(c, opens)) steps.push(step)
  }
  if (actions.length && checks.some((c) => c.evaluation === 'after_block_placed'))
    steps.unshift('place your blocks')
  steps.unshift(...first)
  if (actions.length && checks.some(isScratchAfterRunCheck)) steps.push(start)
  if (!steps.length) return `Have a go, then ${start} to see what happens.`
  const once = new Map(steps.map((step) => [step.toLowerCase(), step])) // never said twice
  const text = `${[...once.values()].join('. Then ')}.`
  return text[0].toUpperCase() + text.slice(1)
}
