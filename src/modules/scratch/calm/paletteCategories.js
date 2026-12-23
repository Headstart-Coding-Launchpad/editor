// The category buttons of the calm Scratch screen (CategoryButtons.jsx): pure, Blockly-free rules.
import { SCRATCH_CATEGORY_COLOURS } from '../../../shared/scratchBlockCatalog.js'
import {
  DEFAULT_TOOLBOX,
  STAGE_TOOLBOX,
  addCreateVariableButtonToToolbox,
  addPrebuiltStacksToToolbox,
} from '../scratch.js'
import { topFlyoutCategory } from './calmPalette.js'

// The toolbox a sprite (or the Stage) gets, still in categories, before it becomes one long list.
export function spriteToolbox({
  isStage,
  unrestricted,
  toolbox,
  prebuiltStacks,
  predefinedBlocks,
  canCreateVariable,
}) {
  const base = isStage ? STAGE_TOOLBOX : (!unrestricted && toolbox) || DEFAULT_TOOLBOX
  const withStacks =
    prebuiltStacks?.length || predefinedBlocks?.length
      ? addPrebuiltStacksToToolbox(base, prebuiltStacks, predefinedBlocks)
      : base
  return canCreateVariable ? addCreateVariableButtonToToolbox(withStacks) : withStacks
}

// Events and Control blocks share one orange; the Events dot is yellow so the two buttons differ.
const DOT_COLOURS = { ...SCRATCH_CATEGORY_COLOURS, Events: '#FFBF00' }

// The categories with something in them, in palette order: [{ name, colour }]. None for a toolbox
// without categories, and none when there is only one (nothing to jump between).
export function paletteCategories(toolbox) {
  const found = new Map()
  const add = (name, colour, filled) => {
    if (name && filled && !found.has(name)) {
      // A numeric Blockly hue is no CSS colour: grey, not a black dot.
      const css = /^#([\da-f]{3}){1,2}$/i.test(colour) ? colour : '#6b7280'
      found.set(name, { name, colour: DOT_COLOURS[name] ?? css })
    }
  }
  if (typeof toolbox === 'string') {
    const root = new DOMParser().parseFromString(toolbox, 'text/xml').documentElement
    for (const el of root?.children ?? []) {
      if (el.tagName.toLowerCase() !== 'category') continue
      const colour = el.getAttribute('colour')
      add(el.getAttribute('name')?.trim(), colour, !!el.querySelector('block, button'))
    }
  } else if (toolbox?.kind === 'categoryToolbox') {
    for (const item of toolbox.contents ?? []) {
      if (item.kind === 'category') add(item.name?.trim(), item.colour, !!item.contents?.length)
    }
  }
  return found.size > 1 ? [...found.values()] : []
}

// Where the buttons go: 'beside' the palette when the blocks pane has the width for them, the
// palette and some script; else a row 'above' it (a tablet). Null on a phone, either way up: no
// room to spare there (Ryan, 23 Dec).
const PHONE_MAX_W = 560
const BESIDE_MIN_PANE_W = 640
export function categoryButtonsPlace({ short, stacked, width, stageWidth }) {
  if (short || !(width >= PHONE_MAX_W)) return null
  return !stacked && width - stageWidth >= BESIDE_MIN_PANE_W ? 'beside' : 'above'
}

// The room the script area leaves for them (CSS `inset`; sizes as .scratch-categories, index.css).
export function categoryButtonsInset(place) {
  if (!place) return 0
  return place === 'beside' ? '0 0 0 96px' : '52px 0 0 0'
}

// The category on show: the heading at the top of the palette. The last few cannot reach the top,
// so at the end of the list the one just tapped counts while its heading is in view.
export function shownCategory(workspace, tapped) {
  const top = topFlyoutCategory(workspace)
  if (!top || !tapped || top === tapped) return top
  try {
    const flyout = workspace.getFlyout()
    const flyoutWorkspace = flyout.getWorkspace()
    const metrics = flyoutWorkspace.getMetricsManager()
    const view = metrics.getViewMetrics()
    const scroll = metrics.getScrollMetrics()
    if (view.top + view.height < scroll.top + scroll.height - 2) return top
    const label = flyout
      .getContents()
      .map((item) => item?.getElement?.() ?? item)
      .find((el) => el?.isLabel?.() && el.getButtonText().trim() === tapped)
    return label && label.getPosition().y * (flyoutWorkspace.scale ?? 1) >= view.top ? tapped : top
  } catch {
    return top
  }
}
