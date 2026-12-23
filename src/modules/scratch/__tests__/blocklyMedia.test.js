import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { INJECT_BASE } from '../scratch.js'

// Blockly's default media host lost sprites.png, which drew the bin as a broken picture.
describe('Blockly media is served by the app', () => {
  it('points workspaces at our own copy of the bin picture, sounds and cursors', () => {
    expect(INJECT_BASE.media).toBe(`${import.meta.env.BASE_URL}blockly-media/`)
    for (const file of [
      'sprites.png',
      'click.mp3',
      'delete.mp3',
      'disconnect.mp3',
      'handopen.cur',
      'handclosed.cur',
      'handdelete.cur',
    ])
      expect(fs.existsSync(path.resolve(__dirname, '../../../../public/blockly-media', file))).toBe(
        true
      )
  })
})
