import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isOldPanel } from '../roblox/classCode.js'
import { buildPanelLesson } from '../roblox/lesson.js'
import { richLine } from '../roblox/plainLine.js'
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

describe('the plugin’s screens', () => {
  const keys = (body) => [...body.matchAll(/(\w+) = /g)].map(([, name]) => name).sort()

  it('are every kind of task the website sends it', () => {
    const slide = (id, more) => ({ id, title: 'S', taskType: 'information', ...more })
    const quiz = (id, more) => ({ id, title: 'Q', taskType: 'quiz', explainer: 'Why?', ...more })
    const tasks = [
      { id: 1, title: 'Build', steps: [{ text: 'Open' }] },
      quiz(2, { options: [{ id: 'a', text: 'A' }], answer: 'a' }),
      quiz(3, { quizType: 'short_answer' }),
      slide(4, { explainer: 'Words' }),
      slide(5, { informationType: 'introduction' }),
      slide(6, { informationType: 'badges' }),
    ]
    const sent = buildPanelLesson({ id: 'x', type: 'roblox', title: 'X', tasks }).tasks
    const screens = sent.map((task) => task.screen).sort()
    expect(screens).not.toContain('watch')
    expect(keys(lua.match(/\nlocal TASK_VIEWS = \{([^}]*)\}/)[1])).toEqual(screens)
    const shown = keys(lua.match(/\ncore\.SHOWN = \{([^}]*)\}/)[1])
    expect([...shown, 'studio'].sort()).toEqual(screens)
  })

  it('reads the two marks the website writes in its words', () => {
    expect(richLine('**a** `b`')).toBe('<b>a</b> <c>b</c>')
    expect(lua.match(/\nlocal MARKS = \{\n\tb = [^\n]*\n\tc = /)).not.toBeNull()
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
