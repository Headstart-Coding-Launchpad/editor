// `studio.starter` of a Roblox lesson: the parts and scripts the LaunchPad panel builds in the
// child's place, as data. Only the classes and properties listed here are allowed. Authors write
// short names (`size`, `canCollide`); the panel gets Roblox's names and typed values, so the
// plugin needs no list of its own. Authoring rules: docs/authoring/roblox.md. Pure, Node-safe.
import { isPlainObject } from '../textUtils.js'

const MATERIALS =
  'Plastic SmoothPlastic Neon Glass ForceField Wood WoodPlanks Metal DiamondPlate CorrodedMetal Foil Brick Cobblestone Concrete Granite Marble Slate Pebble Grass Sand Fabric Ice'
const FACES = 'Top Bottom Front Back Left Right'
const SURFACES = 'Smooth Studs Inlet Weld Glue Universal SmoothNoOutlines'
const SIZING_MODES = 'FixedSize PixelsPerStud'
const FONTS =
  'SourceSans SourceSansBold Gotham GothamBold GothamBlack FredokaOne LuckiestGuy Bangers Arcade Cartoon Code'

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const isInRange = (value, max) => isNumber(value) && value >= 0 && value <= max
const numbers = (type, count) => ({
  type,
  says: `${count} numbers`,
  ok: (value) => Array.isArray(value) && value.length === count && value.every(isNumber),
})
const VECTOR = numbers('Vector3', 3)
const VECTOR2 = numbers('Vector2', 2)
const UDIM2 = numbers('UDim2', 4)
const CFRAME = numbers('CFrame', 12)
const COLOUR = {
  type: 'Color3',
  says: '3 numbers from 0 to 255',
  ok: (value) =>
    Array.isArray(value) && value.length === 3 && value.every((part) => isInRange(part, 255)),
}
const YES_NO = { type: 'boolean', says: 'true or false', ok: (v) => typeof v === 'boolean' }
const TEXT = { type: 'string', says: 'text', ok: (v) => typeof v === 'string' }
const AT_LEAST_0 = {
  type: 'number',
  says: 'a number, 0 or more',
  ok: (v) => isNumber(v) && v >= 0,
}
const FRACTION = { type: 'number', says: 'a number from 0 to 1', ok: (v) => isInRange(v, 1) }
const FONT_SIZE = { type: 'number', says: 'a number from 0 to 100', ok: (v) => isInRange(v, 100) }
const oneOf = (name, list) => ({
  type: 'EnumItem',
  enum: name,
  says: `one of: ${list.split(' ').join(', ')}`,
  ok: (value) => list.split(' ').includes(value),
})

const PART = {
  size: ['Size', VECTOR],
  position: ['Position', VECTOR],
  rotation: ['Orientation', VECTOR],
  cframe: ['CFrame', CFRAME],
  color: ['Color', COLOUR],
  material: ['Material', oneOf('Material', MATERIALS)],
  transparency: ['Transparency', FRACTION],
  anchored: ['Anchored', YES_NO],
  canCollide: ['CanCollide', YES_NO],
  topSurface: ['TopSurface', oneOf('SurfaceType', SURFACES)],
  bottomSurface: ['BottomSurface', oneOf('SurfaceType', SURFACES)],
}

// Class -> author's property name -> [Roblox property, kind].
export const STARTER_CLASSES = Object.freeze({
  Folder: {},
  Part: PART,
  SpawnLocation: { ...PART, neutral: ['Neutral', YES_NO], duration: ['Duration', AT_LEAST_0] },
  Script: {},
  SurfaceGui: {
    face: ['Face', oneOf('NormalId', FACES)],
    sizingMode: ['SizingMode', oneOf('SurfaceGuiSizingMode', SIZING_MODES)],
    canvasSize: ['CanvasSize', VECTOR2],
    pixelsPerStud: ['PixelsPerStud', AT_LEAST_0],
  },
  TextLabel: {
    text: ['Text', TEXT],
    font: ['Font', oneOf('Font', FONTS)],
    size: ['Size', UDIM2],
    position: ['Position', UDIM2],
    textColor: ['TextColor3', COLOUR],
    textSize: ['TextSize', FONT_SIZE],
    textScaled: ['TextScaled', YES_NO],
    color: ['BackgroundColor3', COLOUR],
    transparency: ['BackgroundTransparency', FRACTION],
  },
  Sparkles: { color: ['SparkleColor', COLOUR], enabled: ['Enabled', YES_NO] },
})

const OWN_FIELDS = ['class', 'name', 'source', 'properties', 'children', 'parent']
const allowed = (node) => STARTER_CLASSES[node.class]
const hasSource = (node) => node.class === 'Script'
const propsOnNode = (node) =>
  Object.fromEntries(Object.entries(node).filter(([key]) => !OWN_FIELDS.includes(key)))

function validateNode(node, path, errors) {
  if (!isPlainObject(node)) {
    errors.push(`${path} must be an object with class and name`)
    return
  }
  if (typeof node.name !== 'string' || !node.name.trim()) errors.push(`${path} has no name`)
  if (!Object.hasOwn(STARTER_CLASSES, node.class ?? '')) {
    const classes = Object.keys(STARTER_CLASSES).join(', ')
    errors.push(`${path} has class "${node.class}", which is not one of: ${classes}`)
    return
  }
  if (node.parent != null) {
    errors.push(`${path} uses parent — put it inside the parent's children list instead`)
  }
  if (node.properties != null && !isPlainObject(node.properties)) {
    errors.push(`${path} properties must be a map such as { size: [4, 1, 4] }`)
    return
  }
  const shorthand = propsOnNode(node)
  const props = { ...shorthand, ...node.properties }
  if (hasSource(node)) {
    if (typeof node.source !== 'string') errors.push(`${path} has no source (the script's text)`)
  } else if (node.source !== undefined) props.source = node.source
  for (const [key, value] of Object.entries(props)) {
    const kind = Object.hasOwn(allowed(node), key) ? allowed(node)[key][1] : null
    if (!kind) {
      const names = Object.keys(allowed(node)).join(', ') || 'none'
      errors.push(
        `${path} has "${key}", which a ${node.class} cannot have here (its properties: ${names})`
      )
    } else if (!kind.ok(value)) errors.push(`${path} ${key} must be ${kind.says}`)
    if (key in shorthand && key in (node.properties ?? {})) {
      errors.push(`${path} sets ${key} twice (beside the name and in properties)`)
    }
  }
  if (props.cframe != null && (props.position != null || props.rotation != null)) {
    errors.push(`${path} has cframe with position or rotation — use one or the other`)
  }
  if (node.children != null) validateNodes(node.children, path, errors, true)
}

function validateNodes(nodes, path, errors, nested = false) {
  if (!Array.isArray(nodes)) {
    errors.push(`${path}${nested ? ' children' : ''} must be a list`)
    return
  }
  const seen = new Set()
  nodes.forEach((node, index) => {
    const name = typeof node?.name === 'string' && node.name.trim() ? node.name : `#${index + 1}`
    if (seen.has(name)) {
      errors.push(`${path} has two things called "${name}" in the same place`)
    }
    seen.add(name)
    validateNode(node, `${path}${nested ? '/' : ' '}${name}`, errors)
  })
}

export function validateStudio(studio, errors) {
  if (!isPlainObject(studio)) {
    errors.push('studio must be an object with folder and starter')
    return
  }
  if (typeof studio.folder !== 'string' || !studio.folder.trim()) {
    errors.push('studio.folder is required (the folder the panel builds, e.g. Speed Pads)')
  }
  if (studio.starter != null) validateNodes(studio.starter, 'studio.starter', errors)
}

// A valid starter as the panel gets it. Anything not allowed is left out, never passed on.
export function buildPanelStarter(nodes) {
  if (!Array.isArray(nodes)) return []
  return nodes
    .filter((node) => isPlainObject(node) && Object.hasOwn(STARTER_CLASSES, node.class ?? ''))
    .map((node) => {
      const written = { ...propsOnNode(node), ...node.properties }
      const props = Object.entries(allowed(node))
        .filter(([key, [, kind]]) => kind.ok(written[key]))
        .map(([key, [name, kind]]) => ({
          name,
          type: kind.type,
          ...(kind.enum ? { enum: kind.enum } : {}),
          value: written[key],
        }))
      const children = buildPanelStarter(node.children)
      return {
        class: node.class,
        name: String(node.name ?? node.class),
        ...(props.length ? { props } : {}),
        ...(hasSource(node) ? { source: String(node.source ?? '') } : {}),
        ...(children.length ? { children } : {}),
      }
    })
}
