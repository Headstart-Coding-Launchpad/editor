// Each sprite's scripts as a picture: the blocks loaded into an off-screen, read-only Blockly
// workspace with the app's own block definitions (zelos renderer), exported as a standalone SVG
// (../scriptSvg.js, shared with `hsc scratch render`) and drawn to a PNG.
import { svgToPngBytes } from '../../../shared/exportWork/pictures.js'
import { loadBlocklyModules, setWorkspaceBlocklyContext } from '../scratch.js'
import { loadWorkspace } from '../scratchPersistence.js'
import { resolveSpriteSounds } from '../scratchSounds.js'
import { createRenderHost, injectRenderWorkspace, workspaceToSvg } from '../scriptSvg.js'
import { hasBlocks } from './projectModel.js'

// Dropdown lists for one sprite's workspace, as ScratchWorkspace gives it (names only: no
// thumbnails, so the picture needs no extra images).
function contextFor(model, sprite) {
  return {
    sprites: model.sprites.map((sp) => ({ id: sp.id, name: sp.name })),
    costumes: (sprite?.costumes ?? []).map((c) => ({ name: c.name, emoji: c.emoji })),
    backdrops: model.backdrops.map((b) => ({ name: b.name })),
    variables: model.variables.map((v) => ({ name: v.name })),
    sounds: sprite ? resolveSpriteSounds(sprite) : [],
  }
}

/**
 * [{ id, label, scripts, svg, png, width, height }] for every sprite (and the Stage) with blocks,
 * `label` being its name and `scripts` its number of top-level scripts. A drawing that fails is
 * noted in `notes` and skipped. `png: false` skips the PNG (`png` is then null), for a picture
 * shown on screen.
 */
export async function renderScriptPictures(model, { notes = [], png: wantPng = true } = {}) {
  const { Blockly } = await loadBlocklyModules()
  try {
    await document.fonts?.load("600 12px 'Quicksand'")
  } catch {
    // Falls back to the default font.
  }
  const host = createRenderHost(2400)

  const jobs = model.sprites.map((sprite) => ({
    label: sprite.name,
    sprite,
    state: model.blocksBySprite[sprite.id],
  }))
  if (hasBlocks(model.stageBlocks))
    jobs.push({ label: 'Stage', sprite: null, state: model.stageBlocks })

  const pictures = []
  try {
    for (const job of jobs) {
      if (!hasBlocks(job.state)) continue
      const div = document.createElement('div')
      Object.assign(div.style, { width: '2400px', height: '2400px' })
      host.appendChild(div)
      const ws = injectRenderWorkspace(Blockly, div)
      try {
        const context = contextFor(model, job.sprite)
        setWorkspaceBlocklyContext(ws, () => context)
        loadWorkspace(Blockly, ws, job.state)
        ws.render()
        const warnings = []
        const { svg, width, height } = await workspaceToSvg(ws, { warnings })
        if (width > 0 && height > 0) {
          const png = wantPng
            ? await svgToPngBytes(svg, width, height, { scale: 2, background: '#ffffff' })
            : null
          pictures.push({
            id: job.sprite?.id ?? 'stage',
            label: job.label,
            scripts: job.state.blocks.blocks.length,
            svg,
            png,
            width,
            height,
          })
        }
      } catch (error) {
        notes.push(`Couldn't draw ${job.label}'s scripts (${error.message}).`)
      } finally {
        ws.dispose()
        div.remove()
      }
    }
  } finally {
    host.remove()
  }
  return pictures
}
