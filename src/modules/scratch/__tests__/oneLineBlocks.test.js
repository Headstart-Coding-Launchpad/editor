import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { loadBlocklyModules, SCRATCH_BLOCK_DEFINITIONS } from '../scratch.js'

// Real Scratch draws every block on one line ("go to x: _ y: _"), with C-block mouths below.
describe('Scratch blocks are one line', () => {
  let Blockly
  let ws

  beforeAll(async () => {
    ;({ Blockly } = await loadBlocklyModules())
    ws = new Blockly.Workspace()
  })
  afterAll(() => ws.dispose())

  it('lays every block out with its inputs inline', () => {
    const stacked = Object.keys(SCRATCH_BLOCK_DEFINITIONS).filter(
      (type) => ws.newBlock(type).getInputsInline() !== true
    )
    expect(stacked).toEqual([])
  })

  it('saves blocks exactly as before: no inline flag in JSON or XML', () => {
    ws.clear()
    Object.keys(SCRATCH_BLOCK_DEFINITIONS).forEach((type) => ws.newBlock(type))
    expect(JSON.stringify(Blockly.serialization.workspaces.save(ws))).not.toContain('"inline"')
    expect(Blockly.Xml.domToText(Blockly.Xml.workspaceToDom(ws))).not.toContain('inline=')
  })
})
