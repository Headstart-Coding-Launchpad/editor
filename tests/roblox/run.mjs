// Runs the Studio plugin's own Lua outside Studio, by hand, before a new panel version goes out:
//   node tests/roblox/run.mjs path/to/luau.exe
// luau is Roblox's own command-line Luau (github.com/luau-lang/luau, Releases). It is not a
// dependency of this repo, so CI does not run this.
//   core.lua    core.hasLine and core.findLine on the cases the website is held to, core.typo, core.check
//   class.lua   the whole plugin through a class, in a pretend Studio and class server (studio.lua)
// It says nothing about how the panel looks or what real Studio allows: docs/roblox/studio-checklist.md.
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { URL } from 'node:url'

const luau = process.argv[2]
if (!luau) throw new Error('Say where luau is: node tests/roblox/run.mjs path/to/luau.exe')
const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
const here = (name) => read(new URL(name, import.meta.url))
const plugin = read('public/roblox/LaunchPad.lua')
const core = plugin.slice(plugin.indexOf('local core = {}'), plugin.indexOf('-- net: anonymous'))
const cases = JSON.parse(read('src/shared/__tests__/robloxLuaLines.cases.json'))
const pointers = JSON.parse(read('src/shared/__tests__/robloxPointer.cases.json')).cases

// A JSON value written as Lua, every byte safe.
function lua(value) {
  if (typeof value === 'string') {
    return `"${[...Buffer.from(value)].map((byte) => `\\${String(byte).padStart(3, '0')}`).join('')}"`
  }
  if (Array.isArray(value)) return `{${value.map(lua).join(',')}}`
  if (value && typeof value === 'object') {
    const rows = Object.entries(value).map(([key, item]) => `[${lua(key)}]=${lua(item)}`)
    return `{${rows.join(',')}}`
  }
  return String(value ?? 'nil')
}

const folder = mkdtempSync(join(tmpdir(), 'launchpad-panel-'))
const scripts = {
  core: `${core}\nlocal DATA = ${lua(cases)}\nlocal POINTERS = ${lua(pointers)}\nlocal PLUGIN = ${lua(plugin)}\n${here('core.lua')}`,
  class: `do\n${here('studio.lua')}\nend\nfunction LOAD_PLUGIN(game, plugin, workspace)\n${plugin}\nend\n${plugin}\ndo\n${here('class.lua')}\nend\n`,
}
for (const [name, script] of Object.entries(scripts)) {
  const file = join(folder, `${name}.lua`)
  writeFileSync(file, script)
  const { stdout, stderr } = spawnSync(luau, [file], { encoding: 'utf8' })
  process.stdout.write(`${name}: ${stdout}${stderr}\n`)
  if (stderr || !/ 0 bad/.test(stdout) || /[1-9]\d* errors/.test(stdout)) process.exitCode = 1
}
