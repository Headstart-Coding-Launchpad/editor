// The calm screen's blue hint before anything is judged: it names what finishes the task. Pure.
import { normalizeChecks } from '../checks.js'
import { isChildActionCheck } from './childActions.js'
import { isScratchAfterRunCheck } from './checkDispatch.js'
import { getScratchVerificationStages } from './checkVerification.js'
import {
  getScratchTaskSprites,
  keyScratchSpriteStates,
  parseScratchBlocksState,
} from './jsonWorkspace.js'

// A check's name as a child would read it; a pattern ("D*") or no name reads as `any`.
const called = (name, any) => (name && !/[*"]/.test(name) ? name : any)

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

// "click Cat on the stage" when the task's program starts that way and has no green flag script.
function clickToStart(task, checks) {
  if (checks.some((c) => c.type === 'run_attempted')) return null
  const sprites = getScratchTaskSprites(task)
  let states = {}
  try {
    const blocks = getScratchVerificationStages(task).find((stage) => stage.blocks)?.blocks
    states = keyScratchSpriteStates(parseScratchBlocksState(blocks), sprites)
  } catch {}
  const uses = (opcode) => (sp) => JSON.stringify(states[sp.id] ?? '').includes(`"${opcode}"`)
  const clicked = sprites.filter(uses('event_whenthisspriteclicked'))
  if (!clicked.length || [...sprites, { id: '__stage__' }].some(uses('event_whenflagclicked')))
    return null
  return DO.sprite_clicked({ spriteName: clicked.length === 1 ? clicked[0].name : null })
}

export function scratchHintNudge(task) {
  const checks = normalizeChecks(task?.check)
  const start = clickToStart(task, checks) ?? 'tap Run'
  const actions = checks.filter(isChildActionCheck)
  if (!actions.length) return `Have a go, then ${start} to see what happens.`
  const steps = actions.map((c) => DO[c.type](c))
  if (checks.some((c) => c.evaluation === 'after_block_placed')) steps.unshift('place your blocks')
  if (checks.some(isScratchAfterRunCheck)) steps.push(start)
  const once = new Map(steps.map((step) => [step.toLowerCase(), step])) // never said twice
  const text = `${[...once.values()].join('. Then ')}.`
  return text[0].toUpperCase() + text.slice(1)
}
