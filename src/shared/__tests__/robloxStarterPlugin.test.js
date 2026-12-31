import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isOldPanel } from '../roblox/classCode.js'
import { STARTER_CLASSES, buildPanelStarter, validateStudio } from '../roblox/starter.js'

// The LaunchPad plugin keeps its own allow-list (it trusts nothing from the network). No Lua runs
// here, so its tables are read from the file and held to the website's.
const lua = readFileSync('public/roblox/LaunchPad.lua', 'utf8').replace(/\r\n/g, '\n')
const table = (body) =>
  Object.fromEntries(
    [...body.matchAll(/(\w+) = "([\w:]+)"/g)].map(([, name, kind]) => [name, kind])
  )
const local = (name) => table(lua.match(new RegExp(`\\nlocal ${name} = \\{([^}]*)\\}`))[1])

function pluginAllowed() {
  const PART = local('PART')
  const shared = { PART, SPAWN: { ...PART, ...local('SPAWN') } }
  const body = lua.match(/\ncore\.ALLOWED = \{\n([\s\S]*?)\n\}\n/)[1]
  const entries = body.matchAll(/^\t(\w+) = (\{[^}]*\}|\w+),/gm)
  return Object.fromEntries(
    [...entries].map(([, name, value]) => [name, shared[value] ?? table(value)])
  )
}

describe('the plugin’s version', () => {
  it('is one the website still takes', () => {
    const version = lua.match(/\nlocal PANEL_VERSION = "([\d.]{1,20})"/)[1]
    expect(isOldPanel({ client: 'studio', panelVersion: version })).toBe(false)
  })
})

describe('the starter’s allow-list', () => {
  it('is the same on the website and in the plugin', () => {
    const website = Object.fromEntries(
      Object.entries(STARTER_CLASSES).map(([name, props]) => [
        name,
        Object.fromEntries(
          Object.values(props).map(([prop, kind]) => [
            prop,
            kind.type === 'EnumItem' ? `Enum:${kind.enum}` : kind.type,
          ])
        ),
      ])
    )
    expect(pluginAllowed()).toEqual(website)
  })

  it('takes a sign’s canvas, a spawn’s force field and smooth surfaces', () => {
    const starter = [
      {
        class: 'SpawnLocation',
        name: 'Spawn',
        duration: 0,
        topSurface: 'Smooth',
        bottomSurface: 'Smooth',
        children: [
          {
            class: 'SurfaceGui',
            name: 'Gui',
            sizingMode: 'FixedSize',
            canvasSize: [800, 400],
            pixelsPerStud: 50,
          },
        ],
      },
    ]
    const errors = []
    validateStudio({ folder: 'Start', starter }, errors)
    expect(errors).toEqual([])
    const [spawn] = buildPanelStarter(starter)
    expect(spawn.props.map((prop) => prop.name)).toEqual([
      'TopSurface',
      'BottomSurface',
      'Duration',
    ])
    expect(spawn.children[0].props).toContainEqual({
      name: 'CanvasSize',
      type: 'Vector2',
      value: [800, 400],
    })
  })
})
