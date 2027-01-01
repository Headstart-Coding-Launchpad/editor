import React, { useEffect, useRef, useState, useCallback, useMemo, useContext } from 'react'
import { createPortal, flushSync } from 'react-dom'
import {
  CollapsedPanelRail,
  CollapseTabButton,
} from '../../app/components/CollapsiblePanelControls'
import { useElementSize } from '../../shared/useElementSize.js'
import { rememberRuntime, recallRuntime } from './runtimeMemory.js'
import { useFlushPendingSave } from './useFlushPendingSave.js'
import { applySavedSprites, collectSavedStage, editedStage, readSavedStage } from './savedStage.js'
import {
  addCostumeToSprite,
  addSoundToSprite,
  cloneSpriteStates,
  collectAddedSpriteAssets,
  initSpriteStates,
  isSpriteRemovable,
  isValidNewVariableName,
  libraryCostumeOptions,
  mergeAddedSpriteAssets,
  defaultSpriteState,
} from './spriteData.js'
import { BadgeSignalsContext } from '../../shared/badgeSignalsContext.js'
import { isBlocklyFieldIntermediateChange, isBlocklyUserEdit } from '../../badges/signals.js'
import {
  loadBlocklyModules,
  INJECT_BASE,
  DEFAULT_SPRITES,
  buildAlwaysOpenToolbox,
  createRunSignal,
  runAllSprites,
  runAllSpritesEvent,
  runBlockInContext,
  normalizeKey,
  saveWorkspace,
  loadWorkspace,
  setSpriteContext,
  setBackdropContext,
  setCostumeContext,
  setSoundContext,
  setVariableContext,
  setWorkspaceBlocklyContext,
  CREATE_VARIABLE_CALLBACK_KEY,
} from './scratch'
import { resolveAssetFileUrl } from '../../shared/assetPaths'
import { spriteRotation } from './motionTargets.js'
import { normalizeSlowMo } from './slowMo/config.js'
import { useScratchSlowMo } from './slowMo/useScratchSlowMo.js'
import { slowMoStatusText } from './slowMo/live.js'
import SlowMoControls, { SlowMoMirrorStatus } from './slowMo/SlowMoControls.jsx'
import SlowMoTimeline, { SlowMoPreviewBanner } from './slowMo/SlowMoTimeline.jsx'
import {
  drawSpriteWithGraphicEffects,
  hasGraphicEffects,
  readGraphicEffects,
} from './graphicEffects.js'
import { FEEDBACK_TIMING, evaluateCheckWithCustomFeedback } from '../checks'
import {
  forgetAddedTo,
  isChildActionCheck,
  logChildAction,
  readChildActions,
} from './childActions.js'
import {
  allVariables,
  mergeMadeVariables,
  showMadeVariables,
  starterBlocksOf,
  variablesAfterReset,
  variablesMade,
  sentVariables,
  savedVariables,
  shownValues,
} from './madeVariables.js'
import {
  evaluateScratchCheckForSprites,
  isScratchAfterRunCheck,
  isScratchAsYouGoCheck,
  isScratchRunAttemptedOnly,
  isScratchRunJudgedCheck,
  partialEvaluateScratchCheckForSprites,
} from './checkDispatch.js'
import { useTypeAssets } from '../../shared/useTypeAssets'
import PanelTabs from '../../app/components/PanelTabs'
import { loadLayoutTab, saveLayoutTab } from '../../app/studentStorage'
import { useRemoteRunTrigger } from '../../shared/useRemoteRunTrigger'
import { createAskQueue } from './askQueue'
import {
  createThreads,
  drawClones,
  joinRun,
  liveState,
  replaceVariables,
  shareStage,
} from './sharedRun'
import {
  createStudentSprite,
  normalizeSpritePresets,
  createBackdropFromPreset,
  normalizeBackdropPresets,
  resolvePresetLibrary,
} from '../../shared/spritePresets'
import {
  DEFAULT_SPRITE_SOUNDS,
  normalizeSoundPresets,
  playScratchSound,
  preloadSoundUrl,
  resolveSpriteSounds,
} from './scratchSounds.js'
import { CostumesTab, SoundsTab } from './CostumesSoundsPanel.jsx'
import AddPickerPopover from './AddPickerPopover.jsx'
import { getStartingBackdrop, getStartingBackdropName } from './startingBackdrop.js'
import { firstSpriteWithBlocks, keyScratchSpriteStates } from './jsonWorkspace.js'
import { isScratchStillBuilding } from './stillBuilding.js'
import { scrollFlyoutToCategory, useScratchCategoryReveal } from './scratchHighlight.js'
import {
  applyBlockScale,
  blockScaleRange,
  blocklyZoomOptions,
  calmOpensSpriteSettings,
  calmPaletteFollowUp,
  calmStackedGridStyle,
  calmStackedLayout,
  createCalmArrival,
  createCalmDragEndStep,
  installPaletteSwipeScroll,
  landedFromPalette,
  VARIABLE_MONITORS,
  calmStackedStageScale,
  calmStackedStageCell,
  calmShortStageScale,
  calmStageScale,
  calmFullscreenStageScale,
  calmStageResolution,
  scratchCheckPrompt,
  trackBlockDrags,
  createPaletteCategoryMemory,
  openPaletteReveal,
  placeScriptOnArrival,
  syncCanvasScroll,
  restorePaletteCategory,
  revealBlocksBesideFlyout,
  topFlyoutCategory,
  withClosedPaletteScrollArea,
} from './calm/calmPalette.js'
import { CalmPaletteToggle } from './calm/CalmControls.jsx'
import CategoryButtons from './calm/CategoryButtons.jsx'
import {
  categoryButtonsInset,
  categoryButtonsPlace,
  paletteCategories,
  spriteToolbox,
} from './calm/paletteCategories.js'
import {
  CalmEnlargeButton,
  CalmRunButton,
  CalmSpriteSettings,
  CalmStageControls,
  CalmStageShell,
  CalmStopButton,
} from './calm/CalmStage.jsx'

export const STAGE_W = 480
export const STAGE_H = 360
const SYNC_DEBOUNCE = 1000
const CURSOR_THROTTLE_MS = 50
const CURSOR_STALE_MS = 2000
// A live cursor's click/drag "halo": a bigger, translucent yellow ring shown around
// (not instead of) the small pointer dot while the source's mouse button is held,
// for the whole drag — not just the initial click.
const CURSOR_HALO_RADIUS = 16
const CURSOR_HALO_FILL = 'rgba(234, 179, 8, 0.35)'
const CURSOR_HALO_STROKE = 'rgba(202, 138, 4, 0.6)'
const BLOCK_PLACED_CHECK_DEBOUNCE = 500
const IDLE_FEEDBACK_DEBOUNCE = 900
const MIN_STAGE_SCALE = 0.35
// Vertical space the stage toolbar (Run/Stop/Reset/+Backdrop) plus stagePane's own gap take
// above the canvas — height-scaling must leave room for this instead of scaling the canvas
// into the toolbar's space.
const STAGE_TOOLBAR_HEIGHT_RESERVE = 52
const MIN_EDITOR_WIDTH = 420
const MIN_EDITOR_WIDTH_COMPACT = 320
const MIN_EDITOR_WIDTH_COLLAPSED = 280
const MIN_EDITOR_WIDTH_COLLAPSED_COMPACT = 180
// Below this width the workspace is "narrow": the stage shrinks beside the blocks, and below
// SCRATCH_COMPACT_BREAKPOINT it moves to a Blocks/Stage tab switcher (`compact`). Exported:
// LessonTaskContent.jsx tabs Instructions away at the same width, before the code area would be
// squeezed under it (EXPLAINER_FIXED_WIDTH there), so the two must stay in lockstep. Height has no
// compact threshold; NARROW_BREAKPOINT_HEIGHT is computeBlockScale's "wide" reference point.
export const NARROW_BREAKPOINT = 1000
export const NARROW_BREAKPOINT_HEIGHT = 600
// Margin for leaving compact mode (entry keeps the threshold). Switching changes which panes
// have a natural height, so the re-measured width can land back across NARROW_BREAKPOINT and flip
// `compact` forever (rapid flicker with the container parked just above the breakpoint).
const COMPACT_EXIT_HYSTERESIS = 48
// Blocks/Stage tabs only below this narrower width: on a 1024px tablet (a ~990px workspace) a
// student clicked a block, switched tabs and missed the speech bubble (HSC Audit 08). Up to
// NARROW_BREAKPOINT the stage sits beside the blocks, smaller (NARROW_STAGE_SCALE_MAX).
export const SCRATCH_COMPACT_BREAKPOINT = 860
const NARROW_STAGE_SCALE_MAX = 0.65
const SCRATCH_PANEL_TABS_SURFACE = 'scratch_panel'
// Its own saved tab for the "watch one student" view (forceCompact): sharing scratch_panel
// would open every watch on the Stage tab, with no blocks, after a tutor left an editor there.
const SCRATCH_WATCH_PANEL_TABS_SURFACE = 'scratch_watch_panel'
// Block auto-zoom range (no manual zoom): scale follows the available space (computeBlockScale),
// with a readability floor. 75% to 60%; the calm screen's 65% to 60% (blockScaleRange).

// Continuous, not tiered: full size whenever the container is at/above the same 1000×600
// "wide" reference point `compact` uses, interpolating down to the floor as it shrinks
// within compact territory. Exported (and pure) so it's unit-testable without Blockly.
export function computeBlockScale(width, height, { calm = false } = {}) {
  const { min, max } = blockScaleRange(calm)
  const wFactor = Math.min(1, width / NARROW_BREAKPOINT)
  const hFactor = Math.min(1, height / NARROW_BREAKPOINT_HEIGHT)
  const factor = Math.min(wFactor, hFactor)
  return min + (max - min) * factor
}

// Shrinks the stage to fit on both axes, so a short container scales it down like a narrow one
// rather than clipping it or switching modes. `height` is optional: the flyout-collapse and
// drag-end recalculations only have a width (the resize effect's height stays in force).
// Exported and pure for unit tests.
export function computeStageScale(width, height, { compact, flyoutCollapsed }) {
  const editorReserve = flyoutCollapsed
    ? width < 760
      ? MIN_EDITOR_WIDTH_COLLAPSED_COMPACT
      : MIN_EDITOR_WIDTH_COLLAPSED
    : width < 760
      ? MIN_EDITOR_WIDTH_COMPACT
      : MIN_EDITOR_WIDTH
  const widthScale = compact
    ? (width - 8) / (STAGE_W + 2)
    : (width - editorReserve - 8) / (STAGE_W + 2)
  const heightScale =
    height > 0 ? (height - STAGE_TOOLBAR_HEIGHT_RESERVE) / (STAGE_H + 2) : Infinity
  // Side by side on a narrow (tablet-width) workspace: a smaller stage leaves the blocks room.
  const maxScale = !compact && width > 0 && width < NARROW_BREAKPOINT ? NARROW_STAGE_SCALE_MAX : 1
  const nextScale = Math.min(maxScale, Math.max(MIN_STAGE_SCALE, Math.min(widthScale, heightScale)))
  return Number.isFinite(nextScale) ? nextScale : 1
}
// Calm screen: how long the layout must stay still before the script is placed on arrival.
const ARRIVAL_SETTLE_MS = 250
// revealBlocksBesideFlyout (scroll blocks clear of the palette) lives with the calm palette rules.
export { revealBlocksBesideFlyout }

const PAGE_NAVIGATION_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '])
const STAGE_RUNTIME_STATE = {
  x: 0,
  y: 0,
  direction: 90,
  size: 100,
  visible: true,
  bubble: '',
  bubbleType: 'say',
  rotationStyle: 'all around',
  costume: null,
}

const toCanvasX = (x) => STAGE_W / 2 + x
const toCanvasY = (y) => STAGE_H / 2 - y

export const SPRITE_TYPES = ['cat', 'ball', 'star', 'arrow', 'bat', 'parrot']

export function isSpriteStudentEditable(sprite) {
  return sprite?.studentEditable !== false
}

export function getSelectableScratchSprites(sprites, respectStudentEditable = false) {
  return respectStudentEditable ? sprites.filter(isSpriteStudentEditable) : sprites
}

// Student-added (decorative) and blockless stand-in sprites are never checked: checks assume
// the author-known, built sprites (no explicit `spriteName`, `spriteWorkspaces[0]` fallbacks).
export function isSpriteCheckable(sprite) {
  return sprite?.studentAdded !== true && sprite?.workspace !== NO_BLOCKS
}

export function filterCheckableSpriteWorkspaces(spriteWorkspaces) {
  return (spriteWorkspaces ?? []).filter(isSpriteCheckable)
}

// Stands in for a sprite with no Blockly workspace: it runs nothing but can still be targeted.
const NO_BLOCKS = { getBlocksByType: () => [] }

/**
 * Routes a non-UI Blockly workspace change to the work it should trigger. Every change syncs
 * the workspace (so a watching teacher sees typing as it happens); a brand-new block syncs
 * at once. A keystroke inside an open text field (an intermediate field change) stops there:
 * it must not clear check feedback or run after_block_placed / idle-feedback checks, or each
 * character typed would be scored, and logged, as a separate attempt. The committed 'change'
 * event Blockly fires when the field editor closes runs the checks once, on the final text.
 */
export function routeWorkspaceEdit(
  event,
  { hasCheckFeedback, clearCheckFeedback, syncNow, scheduleSync, scheduleChecks }
) {
  const typingInField = isBlocklyFieldIntermediateChange(event)
  if (!typingInField && hasCheckFeedback()) clearCheckFeedback()
  if (event.type === 'create') syncNow()
  else scheduleSync()
  if (!typingInField) scheduleChecks()
}

const ROT_STYLES = [
  { val: 'all around', icon: '↺', title: 'Rotate all around' },
  { val: 'left-right', icon: '↔', title: 'Flip left-right only' },
  { val: "don't rotate", icon: '↑', title: "Don't rotate" },
]

// ── Canvas drawing ────────────────────────────────────────────────────────────

// The built-in bat's body and wings. A literal colour: a canvas can't read CSS variables, so
// 'var(--colour-ink-strong)' was ignored and the bat took the last fill colour used.
export const BAT_COLOUR = '#374151'

export function drawScratchSpriteAtOrigin(ctx, type, r) {
  switch (type) {
    case 'ball':
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fillStyle = '#4C97FF'
      ctx.fill()
      ctx.strokeStyle = '#2244aa'
      ctx.lineWidth = 1.5
      ctx.stroke()
      break
    case 'star': {
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2
        const rad = i % 2 === 0 ? r : r * 0.42
        i === 0
          ? ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad)
          : ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad)
      }
      ctx.closePath()
      ctx.fillStyle = '#FFD700'
      ctx.fill()
      ctx.strokeStyle = '#CC9900'
      ctx.lineWidth = 1.5
      ctx.stroke()
      break
    }
    case 'arrow':
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.65, r * 0.5)
      ctx.lineTo(0, r * 0.1)
      ctx.lineTo(-r * 0.65, r * 0.5)
      ctx.closePath()
      ctx.fillStyle = '#9966FF'
      ctx.fill()
      ctx.strokeStyle = '#6633cc'
      ctx.lineWidth = 1.5
      ctx.stroke()
      break
    case 'bat':
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2)
      ctx.fillStyle = BAT_COLOUR
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(-r * 0.9, -r * 0.1, r * 0.55, r * 0.3, -0.3, 0, Math.PI * 2)
      ctx.fillStyle = BAT_COLOUR
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(r * 0.9, -r * 0.1, r * 0.55, r * 0.3, 0.3, 0, Math.PI * 2)
      ctx.fillStyle = BAT_COLOUR
      ctx.fill()
      break
    case 'parrot':
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fillStyle = '#22c55e'
      ctx.fill()
      ctx.strokeStyle = '#166534'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(r * 0.3, -r * 0.1)
      ctx.lineTo(r * 0.8, r * 0.1)
      ctx.lineTo(r * 0.3, r * 0.25)
      ctx.closePath()
      ctx.fillStyle = '#FBA504'
      ctx.fill()
      break
    default: {
      // cat
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fillStyle = '#FFA500'
      ctx.fill()
      ctx.strokeStyle = '#cc6600'
      ctx.lineWidth = 1.5
      ctx.stroke()
      const er = Math.max(2, r * 0.18)
      ctx.beginPath()
      ctx.arc(-r * 0.3, -r * 0.2, er, 0, Math.PI * 2)
      ctx.arc(r * 0.3, -r * 0.2, er, 0, Math.PI * 2)
      ctx.fillStyle = '#222'
      ctx.fill()
      ctx.beginPath()
      ctx.arc(0, r * 0.15, r * 0.35, 0, Math.PI)
      ctx.strokeStyle = '#222'
      ctx.lineWidth = 1.5
      ctx.stroke()
      break
    }
  }
}

export function drawEmojiAtOrigin(ctx, emoji, r) {
  ctx.font = `${r * 2}px 'Noto Color Emoji', serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.scale(-1, 1)
  ctx.fillText(emoji, 0, 0)
}

// Stage position, radius and rotation for one sprite, honouring its rotation style.
function spriteTransform(s) {
  return {
    cx: toCanvasX(s.x),
    cy: toCanvasY(s.y),
    r: Math.max(4, (s.size / 100) * 24),
    ...spriteRotation(s.direction, s.rotationStyle),
  }
}

function drawSpriteShape(ctx, s, type, emoji) {
  const { cx, cy, r, rot, flipH } = spriteTransform(s)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  if (flipH) ctx.scale(-1, 1)
  if (emoji) drawEmojiAtOrigin(ctx, emoji, r)
  else drawScratchSpriteAtOrigin(ctx, type, r)
  ctx.restore()
}

export function wrapScratchBubbleText(ctx, message, maxWidth) {
  const lines = []
  let line = ''

  for (const word of String(message).split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)

  // A long unbroken value (for example a URL) still needs to stay inside the bubble.
  return lines.flatMap((currentLine) => {
    if (ctx.measureText(currentLine).width <= maxWidth) return currentLine
    const characters = []
    let segment = ''
    for (const character of currentLine) {
      if (segment && ctx.measureText(segment + character).width > maxWidth) {
        characters.push(segment)
        segment = character
      } else {
        segment += character
      }
    }
    if (segment) characters.push(segment)
    return characters
  })
}

export function drawBubble(ctx, s) {
  if (!s.bubble) return
  const cx = toCanvasX(s.x)
  const cy = toCanvasY(s.y)
  const r = Math.max(4, (s.size / 100) * 24)
  const fontSize = Math.max(11, r * 0.6)
  ctx.font = `${fontSize}px Quicksand, sans-serif`
  const maxTextWidth = 180
  const lines = wrapScratchBubbleText(ctx, s.bubble, maxTextWidth)
  if (!lines.length) return
  const lineHeight = Math.ceil(fontSize * 1.25)
  const bw = Math.min(
    Math.max(...lines.map((line) => ctx.measureText(line).width)) + 20,
    maxTextWidth + 20
  )
  const bh = Math.max(lines.length * lineHeight + 16, 30)
  const bx = Math.min(STAGE_W - bw - 4, cx + r + 6)
  const by = Math.max(4, cy - bh - r - 6)
  const isThink = s.bubbleType === 'think'
  ctx.beginPath()
  ctx.roundRect(bx, by, bw, bh, 10)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.strokeStyle = '#bbb'
  ctx.lineWidth = 1.5
  ctx.stroke()
  if (isThink) {
    const dotEndX = bx + bw * 0.25
    const dotEndY = by + bh
    const dotStartX = cx + r * 0.5
    const dotStartY = cy - r * 0.6
    for (let i = 0; i < 3; i++) {
      const t = i / 2
      const dx = dotStartX + (dotEndX - dotStartX) * t
      const dy = dotStartY + (dotEndY - dotStartY) * t
      ctx.beginPath()
      ctx.arc(dx, dy, 2 + i * 1.2, 0, Math.PI * 2)
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.strokeStyle = '#bbb'
      ctx.lineWidth = 1.5
      ctx.stroke()
    }
  } else {
    const tailX = bx + Math.min(18, bw * 0.2)
    const tailY = by + bh
    const tipX = cx + r * 0.4
    const tipY = cy - r * 0.2
    ctx.beginPath()
    ctx.moveTo(tailX - 6, tailY)
    ctx.lineTo(tailX + 6, tailY)
    ctx.lineTo(tipX, tipY)
    ctx.closePath()
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(tailX - 6, tailY)
    ctx.lineTo(tipX, tipY)
    ctx.lineTo(tailX + 6, tailY)
    ctx.strokeStyle = '#bbb'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(tailX - 5, tailY)
    ctx.lineTo(tailX + 5, tailY)
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2.5
    ctx.stroke()
  }
  ctx.fillStyle = '#222'
  ctx.font = `${fontSize}px Quicksand, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const textY = by + 8 + fontSize
  lines.forEach((line, index) => ctx.fillText(line, bx + 10, textY + index * lineHeight))
}

function drawSpriteImage(ctx, s, img) {
  const { cx, cy, r, rot, flipH } = spriteTransform(s)
  const drawSize = r * 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  if (flipH) ctx.scale(-1, 1)
  ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize)
  ctx.restore()
}

// Shared by real sprites and clones: picks the current costume image (falling back to the
// vector shape) and draws one instance. `state` may belong to a sprite or a clone of one.
function drawSpriteVisual(
  ctx,
  state,
  costumes,
  fallbackType,
  fallbackEmoji,
  assetsPath,
  imageCache
) {
  if (!state?.visible) return
  const costumeEntry =
    costumes?.length > 0 ? (costumes.find((c) => c.name === state.costume) ?? costumes[0]) : null
  const imageUrl = costumeEntry?.image ? resolveAssetFileUrl(assetsPath, costumeEntry.image) : ''
  const img = imageUrl ? imageCache[imageUrl] : null
  const emoji = costumeEntry?.emoji || fallbackEmoji

  const effects = readGraphicEffects(state)
  if (hasGraphicEffects(effects)) {
    const transform = spriteTransform(state)
    const drawn = drawSpriteWithGraphicEffects(ctx, effects, transform, (off) => {
      if (img) off.drawImage(img, -transform.r, -transform.r, transform.r * 2, transform.r * 2)
      else if (emoji) drawEmojiAtOrigin(off, emoji, transform.r)
      else drawScratchSpriteAtOrigin(off, fallbackType ?? 'cat', transform.r)
    })
    if (drawn) return
  }

  if (img) {
    drawSpriteImage(ctx, state, img)
    return
  }
  drawSpriteShape(ctx, state, fallbackType ?? 'cat', emoji)
}

// Paints one stage frame: the backdrop, every sprite and clone, then the speech bubbles on
// top. Exported for the tutor's "Export work" stage picture (./export/stagePicture.js), which
// passes its own CORS-loaded `imageCache` ({ resolvedUrl: HTMLImageElement }).
export function paintStage(
  ctx,
  { sprites, backdrops, backdropName, states, clones = {}, assetsPath, imageCache }
) {
  ctx.clearRect(0, 0, STAGE_W, STAGE_H)

  const backdrop =
    (backdropName ? backdrops.find((b) => b.name === backdropName) : null) ??
    getStartingBackdrop(backdrops)

  if (backdrop?.image) {
    const url = resolveAssetFileUrl(assetsPath, backdrop.image)
    const img = imageCache[url]
    if (img) {
      ctx.drawImage(img, 0, 0, STAGE_W, STAGE_H)
    } else {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, STAGE_W, STAGE_H)
    }
  } else {
    ctx.fillStyle = backdrop?.colour ?? '#ffffff'
    ctx.fillRect(0, 0, STAGE_W, STAGE_H)
  }

  for (const sp of sprites) {
    drawSpriteVisual(
      ctx,
      states[sp.id],
      sp.costumes,
      sp.type ?? 'cat',
      sp.emoji,
      assetsPath,
      imageCache
    )
  }
  for (const clone of Object.values(clones)) {
    const base = sprites.find((sp) => sp.id === clone.baseId)
    drawSpriteVisual(
      ctx,
      clone.state,
      clone.costumes,
      base?.type ?? 'cat',
      base?.emoji,
      assetsPath,
      imageCache
    )
  }
  for (const sp of sprites) {
    const state = states[sp.id]
    if (state?.bubble) drawBubble(ctx, state)
  }
  for (const clone of Object.values(clones)) {
    if (clone.state?.bubble) drawBubble(ctx, clone.state)
  }
}

function spriteRadius(s) {
  return Math.max(4, (s.size / 100) * 24)
}

function hitTest(s, canvasX, canvasY) {
  const cx = toCanvasX(s.x)
  const cy = toCanvasY(s.y)
  return Math.hypot(canvasX - cx, canvasY - cy) <= spriteRadius(s) + 8
}

// ── Sprite thumbnail ──────────────────────────────────────────────────────────

function drawSpriteThumb(ctx, sprite, state, imageCache, assetsPath, size) {
  const cx = size / 2
  const cy = size / 2
  const r = Math.max(4, size * 0.35)
  const { rot, flipH } = spriteRotation(state?.direction, state?.rotationStyle)

  const costumeEntry =
    sprite.costumes?.length > 0
      ? (sprite.costumes.find((c) => c.name === state?.costume) ?? sprite.costumes[0])
      : null
  if (costumeEntry?.image && imageCache) {
    const url = resolveAssetFileUrl(assetsPath, costumeEntry.image)
    const img = imageCache[url]
    if (img) {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rot)
      if (flipH) ctx.scale(-1, 1)
      ctx.drawImage(img, -r, -r, r * 2, r * 2)
      ctx.restore()
      return
    }
  }

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  if (flipH) ctx.scale(-1, 1)
  const thumbEmoji = costumeEntry?.emoji || sprite.emoji
  if (thumbEmoji) drawEmojiAtOrigin(ctx, thumbEmoji, r)
  else drawScratchSpriteAtOrigin(ctx, sprite.type ?? 'cat', r)
  ctx.restore()
}

// Picture for a sprite in block dropdowns (go to, glide, touching, …). Costume images
// are used directly; emoji and vector-preset sprites are drawn once to a small canvas
// and cached as a data URL, keyed by what the drawing depends on.
const DROPDOWN_THUMB_RENDER_SIZE = 40
const dropdownThumbCache = new Map()
function spriteDropdownThumbUrl(sprite, assetsPath) {
  const costumeEntry =
    sprite.costumes?.find((c) => c.name === sprite.costume) ?? sprite.costumes?.[0] ?? null
  if (costumeEntry?.image) return resolveAssetFileUrl(assetsPath, costumeEntry.image)
  const key = `${costumeEntry?.emoji || sprite.emoji || ''}|${sprite.type ?? 'cat'}`
  if (dropdownThumbCache.has(key)) return dropdownThumbCache.get(key)
  let url
  try {
    const canvas = document.createElement('canvas')
    canvas.width = DROPDOWN_THUMB_RENDER_SIZE
    canvas.height = DROPDOWN_THUMB_RENDER_SIZE
    const ctx = canvas.getContext('2d')
    if (ctx) {
      const state = { costume: costumeEntry?.name }
      drawSpriteThumb(ctx, sprite, state, null, assetsPath, DROPDOWN_THUMB_RENDER_SIZE)
      url = canvas.toDataURL()
    }
  } catch {
    url = undefined
  }
  dropdownThumbCache.set(key, url)
  return url
}

function SpriteThumb({ sprite, state, imageCache, assetsPath, size = 52, imageVersion }) {
  const canvasRef = useRef(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, size, size)
    if (state) drawSpriteThumb(ctx, sprite, state, imageCache, assetsPath, size)
  }, [sprite, state, imageCache, assetsPath, size, imageVersion])
  return <canvas ref={canvasRef} width={size} height={size} style={{ display: 'block' }} />
}

function PropField({ label, value, onChange, readOnly, min, max }) {
  return (
    <div style={s.spritePropField}>
      <span style={s.spritePropLabel}>{label}</span>
      <input
        type="number"
        step="1"
        min={min}
        max={max}
        style={s.spritePropInput}
        value={value}
        readOnly={readOnly}
        onChange={
          readOnly
            ? undefined
            : (e) => {
                const v = e.target.valueAsNumber
                if (!isNaN(v)) onChange(v)
              }
        }
      />
    </div>
  )
}

// ── Check helpers ─────────────────────────────────────────────────────────────

// Returns 'pass', 'pending', or 'fail' — used for after_block_placed evaluation (see
// checkDispatch.js for the any-sprite aggregation rule).
export function evalSingleCheckPartial(check, spriteWorkspaces, childActions) {
  return partialEvaluateScratchCheckForSprites(check, spriteWorkspaces, childActions)
}

function normalizeScratchChecks(check) {
  if (!check) return []
  if (Array.isArray(check)) return check.filter((c) => c?.type)
  if (check.type) return [check]
  return []
}

// Hint eligibility during after_block_placed evaluation (before any Run): only a
// block-placement check that has definitively failed may supply the hint. Run-time checks
// (block_run, sprite_property*) can't be judged yet, and a merely 'pending' check hasn't
// failed — either would otherwise win the hint over the check that actually failed.
export function blockPlacedCheckHasFailed(check, spriteWorkspaces) {
  return (
    check?.evaluation === 'after_block_placed' &&
    evalSingleCheckPartial(check, spriteWorkspaces) === 'fail'
  )
}

// A live cursor's on-screen marker: a small solid dot for the exact pointer position,
// plus a bigger translucent yellow halo layered on top while the source's mouse
// button is held — for the whole click/drag, not just the initial press. Rendered
// inside a zero-size absolutely-positioned wrapper (see call sites) so both circles
// can center on the same point via `translate(-50%, -50%)` without recomputing
// per-circle offsets for two different diameters.
function LiveCursorDot({ down }) {
  return (
    <>
      {down && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: CURSOR_HALO_RADIUS * 2,
            height: CURSOR_HALO_RADIUS * 2,
            borderRadius: '50%',
            background: CURSOR_HALO_FILL,
            border: `2px solid ${CURSOR_HALO_STROKE}`,
            pointerEvents: 'none',
            zIndex: 6,
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 12,
          height: 12,
          borderRadius: '50%',
          background: '#7c3aed',
          border: '2px solid #fff',
          boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
          pointerEvents: 'none',
          zIndex: 6,
        }}
      />
    </>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function ScratchWorkspace({
  task,
  readOnly = false,
  unrestricted = false,
  assetsPath = '',
  initialStates = null,
  initialState = null, // legacy single-sprite alias
  onStateChange,
  onSpriteStatesChange,
  onActivity,
  onCursorMove,
  onBlockDragMove,
  onCheckResult,
  externalStates = null,
  externalState = null, // legacy alias
  externalSpriteState = null,
  externalCursor = null,
  externalBlockDrag = null,
  syncNowKey = null,
  waitingNote = null, // an empty watch mirror says why
  hideStage = false,
  selectedSpriteId: controlledSpriteId = null,
  onSpriteSelect = null,
  remoteSelectedSpriteId = null, // seeds/highlights the source student's own selection, read-only mirrors only
  spritePanelTarget = null,
  onAddSprite = null,
  spritePanelEditor = null,
  hideSpriteProps = false,
  onRemoveSprite = null,
  spritePanelFooter = null,
  predefinedBlocks = null, // Legacy PredefinedBlock[] merged for current tab
  prebuiltStacks = null, // Visual stack snippets merged for current tab
  respectStudentEditable = false,
  forceCompact = false,
  // The tutor's "watch one student" view when it is allowed to lay out wide (StudentModal on a
  // PC screen): keeps its own remembered Blocks/Stage tab, like forceCompact does.
  watchView = false,
  inPersonalSandbox = false, // a tutor watching the child's own sandbox
  onVisiblePanesChange = null,
  highlightedPanes = null,
  forcedPane = null,
  forcedPaneToken = null,
  // Teacher remote Run request (cs.remoteRunToken): presses the green flag.
  runToken = null,
  onRunTokenHandled = null,
  // Slow-mo use for the session report ({ kind: 'run' | 'step' }); see slowMo/useScratchSlowMo.js.
  onSlowMoUse = null,
  // The calm screen (capabilities.calmScratch; StudentWorkspace from LessonTaskContent), or null:
  // { stacked, aside, goal, paletteStartsOpen, onResetBlocks, bigStage, fullscreenHint }. The
  // palette sits behind a Blocks button (open at the start unless the lesson sets
  // scratchPaletteClosed), tucks away once a block from it lands and is scrolled clear on every
  // open; the stage is never behind a tab (stacked: pinned above the blocks with `aside`, the
  // explainer column, beside it). Side by side the stage starts small
  // (calmStageScale) under a big Run, with Enlarge for a full-screen stage (`fullscreenHint` on its
  // bar); `bigStage` (Go Live, the presentation) shows it large instead, never changing the
  // student's own state. The sprite property row and + Backdrop fold behind Sprite settings.
  // Blockly's own layout and drag-and-drop are untouched.
  calm = null,
  runtimeKey = null,
  runtimeAwayRef = null,
  onExternalStateApplied = null, // pushed blocks are in the workspace: use them once
  keepStage = false, // a tutor's edit of a child's work: save the stage it opened with
}) {
  // Go Live: save the student's own sprites before the broadcast's replace them, then never again.
  const runtimeKeyRef = useRef(null)
  if (runtimeKey) runtimeKeyRef.current = runtimeKey
  const mirroredRef = useRef(false)
  const saveRuntimeRef = useRef(null)
  React.useLayoutEffect(() => {
    const live = externalSpriteState || (readOnly && runtimeAwayRef?.current)
    if (!live || mirroredRef.current) return
    saveRuntimeRef.current?.()
    // The save flushed as mirroring starts must have the stage as it is now.
    if (statusRef.current === 'ready') ownStageRef.current = currentSavedStage()
    mirroredRef.current = true
  }, [externalSpriteState, readOnly, runtimeAwayRef])
  const calmOn = !!calm
  const calmStacked = !!calm?.stacked
  // Go Live and the presentation show the large stage: a view-only override, never stored.
  const calmBigStage = !!calm?.bigStage
  const calmRef = useRef(calm)
  calmRef.current = calm
  // Sprites/backdrops start from the task's authored lists but become mutable local state so
  // an author-gated student "Add sprite"/"Add backdrop" picker (see below) can grow them during
  // a session without disturbing already-injected Blockly workspaces. ScratchWorkspace remounts
  // per task (callers key it by task id), so these re-seed correctly on every task change.
  const [sprites, setSprites] = useState(() =>
    task?.sprites?.length > 0 ? task.sprites : DEFAULT_SPRITES
  )
  const [backdrops, setBackdrops] = useState(() =>
    task?.backdrops?.length > 0 ? task.backdrops : []
  )
  // Variables shown/selectable at runtime = author-authored + any the student created this
  // session (restored from persisted `__meta__.createdVariables` on mount — see the init effect).
  const [createdVariables, setCreatedVariables] = useState([])
  const variables = useMemo(
    () => allVariables(task?.variables, createdVariables),
    [task?.variables, createdVariables]
  )
  const selectableSprites = getSelectableScratchSprites(sprites, respectStudentEditable)

  const canAddSprite = !readOnly && !!task?.allowAddSprite
  const canAddBackdrop = !readOnly && !!task?.allowAddBackdrop
  const canCreateVariable = !readOnly && !!task?.allowCreateVariable
  const canRemoveSprite = !readOnly && !!task?.allowRemoveSprite
  const showCostumesTab = !!task?.showCostumesTab
  const showSoundsTab = !!task?.showSoundsTab
  const canAddCostume = !readOnly && showCostumesTab && !!task?.allowAddCostume
  const canAddSound = !readOnly && showSoundsTab && !!task?.allowAddSound
  const {
    defaultSprites: libSprites,
    defaultBackdrops: libBackdrops,
    defaultSounds: libSounds,
  } = useTypeAssets(
    canAddSprite || canAddBackdrop || canAddCostume || canAddSound ? 'scratch' : null
  )
  const spriteLibraryOptions = resolvePresetLibrary(
    normalizeSpritePresets(libSprites),
    task?.addSpritePresetIds
  )
  const backdropLibraryOptions = resolvePresetLibrary(
    normalizeBackdropPresets(libBackdrops),
    task?.addBackdropPresetIds
  )
  const costumeLibraryOptions = useMemo(
    () =>
      libraryCostumeOptions(normalizeSpritePresets(libSprites)).map((c) => ({
        ...c,
        imageUrl: c.image ? resolveAssetFileUrl(assetsPath, c.image) : undefined,
      })),
    [libSprites, assetsPath]
  )
  const soundLibraryOptions = useMemo(
    () =>
      normalizeSoundPresets(libSounds).map((preset) => ({
        ...preset,
        url: resolveAssetFileUrl(assetsPath, preset.audio),
      })),
    [libSounds, assetsPath]
  )
  // Code / Costumes / Sounds tab beside the block editor (only when a tab flag is on).
  const [assetTab, setAssetTab] = useState('code')
  const [spritePickerOpen, setSpritePickerOpen] = useState(false)
  const [backdropPickerOpen, setBackdropPickerOpen] = useState(false)
  const [variablePrompt, setVariablePrompt] = useState(null) // { value, error } | null
  const [removeSpritePrompt, setRemoveSpritePrompt] = useState(null) // { id, name } | null
  const normInitStatesRef = useRef(null)

  // initialStates/initialState may be a function: it is resolved lazily inside the
  // init effect, AFTER the previous task's workspace has unmounted and flushed its
  // pending save — resolving during render would read storage before that flush.
  const resolveInitStates = () => {
    const raw = initialStates ?? initialState
    return keyScratchSpriteStates(typeof raw === 'function' ? raw() : raw, sprites)
  }
  // Memoised, on the authored sprites: a re-wrapped bare state would load again over edits.
  const authoredSprites = task?.sprites?.length > 0 ? task.sprites : DEFAULT_SPRITES
  const normExtStates = useMemo(
    () =>
      externalStates ??
      (externalState ? keyScratchSpriteStates(externalState, authoredSprites) : null),
    [externalStates, externalState, authoredSprites]
  )
  const blocksDivRefs = useRef({})
  const workspaceRefs = useRef({})
  // Sprite ids whose canvas the student has pressed: from then on the view is theirs, so
  // revealBlocksBesideFlyout no longer scrolls it.
  const workspaceTouchedRef = useRef(new Set())
  const spriteStatesRef = useRef(initSpriteStates(sprites))
  const clonesRef = useRef({})
  const preRunSpriteStatesRef = useRef({})
  const BlocklyRef = useRef(null)
  const signalRef = useRef(null)
  // Whether the green flag has been pressed on this task (run_attempted checks). Stamped onto
  // every run signal; reset when the task changes.
  const greenFlagPressedRef = useRef(false)
  // What the child has done on this task (childActions.js), when a check asks.
  const childActionsRef = useRef([])
  const evalSingleCheck = (check, sws, signal, preRun) =>
    evaluateScratchCheckForSprites(check, sws, signal, preRun, childDone())
  const childDone = () => [
    ...childActionsRef.current,
    ...variablesMade(createdVariablesRef.current),
  ]
  const syncTimerRef = useRef(null)
  const pendingSyncRef = useRef(false)
  const suppressChangeRef = useRef(false)
  const lastCheckRef = useRef(null)
  const lastCheckSuggestionRef = useRef('')
  const blockPlacedTimerRef = useRef(null)
  const idleFeedbackTimerRef = useRef(null)
  const evaluateBlockPlacedChecksRef = useRef(null)
  const evaluateIdleFeedbackRef = useRef(null)
  // The checkable workspaces as the task opened (starter or carried blocks), for the "still
  // building" rule (stillBuilding.js). Captured once the workspaces load; the component
  // remounts per task.
  const openedStatesRef = useRef(null)
  const lastEmittedStateRef = useRef(null)
  const statusRef = useRef('loading')
  const runningRef = useRef(false)
  const onStateChangeRef = useRef(onStateChange)
  const onSpriteStatesChangeRef = useRef(onSpriteStatesChange)
  const onActivityRef = useRef(onActivity)
  const onCursorMoveRef = useRef(onCursorMove)
  const onBlockDragMoveRef = useRef(onBlockDragMove)
  const onCheckResultRef = useRef(onCheckResult)
  const onVisiblePanesChangeRef = useRef(onVisiblePanesChange)
  const draggingBlockRef = useRef(null)
  const inputStateRef = useRef({ keysPressed: new Set(), mouseDown: false, mouseX: 0, mouseY: 0 })
  const keySignalsRef = useRef(new Map()) // normalizedKey → active signal (at most one per key)
  const liveStatesRef = useRef(new Map()) // sprite id → the state object every script moves
  const isDraggingRef = useRef(false)
  const dragStartRef = useRef(null)
  const dragMovedRef = useRef(false)
  const draggingSpriteIdRef = useRef(null)
  const backdropNameRef = useRef(getStartingBackdropName(backdrops))
  const lastCursorSentRef = useRef(0)
  const cursorDotElRef = useRef(null)
  const cursorHaloElRef = useRef(null)
  const cursorRafRef = useRef(null)
  const pendingCursorRef = useRef(null)
  const imageCacheRef = useRef({})
  const variableRuntimeRef = useRef({})
  // Kept in sync every render (see below) so the `useCallback([])`-memoized emitWorkspaceState
  // — bound once per sprite workspace at injection time via addChangeListener — always reads
  // the latest sprites/backdrops/createdVariables instead of a stale closure from whichever
  // render was active when that workspace was injected.
  const spritesRef = useRef(sprites)
  const backdropsRef = useRef(backdrops)
  const createdVariablesRef = useRef(createdVariables)
  const taskRef = useRef(task)
  const readOnlyRef = useRef(readOnly)
  // The child's own stage as last saved: a save while mirroring a broadcast keeps it.
  const ownStageRef = useRef(null)
  const spriteAddWrapRef = useRef(null)
  const backdropAddWrapRef = useRef(null)

  const [internalSelectedSpriteId, setInternalSelectedSpriteId] = useState(
    remoteSelectedSpriteId ??
      selectableSprites[0]?.id ??
      (task?.enableStageCode ? '__stage__' : null)
  )
  const selectedSpriteId = controlledSpriteId ?? internalSelectedSpriteId
  const selectedRef = useRef(null) // for reports from memoised callbacks
  selectedRef.current = selectedSpriteId
  const variablesAtRef = useRef(0) // when the run's variable values last changed
  const spritePickedRef = useRef(false)
  // A highlighted block category scrolls into view in the palette (src/shared/controlHighlight.js).
  useScratchCategoryReveal(workspaceRefs, selectedSpriteId)

  function canSelectSpriteId(id) {
    return (
      id === '__stage__' || !respectStudentEditable || selectableSprites.some((sp) => sp.id === id)
    )
  }

  function setSelectedSpriteId(id) {
    if (!canSelectSpriteId(id)) return
    spritePickedRef.current = true
    if (controlledSpriteId !== null) {
      onSpriteSelect?.(id)
      return
    }
    setInternalSelectedSpriteId(id)
    // Covers switching tabs without moving anything, so a watching tutor still sees it.
    reportSpriteStates(id)
  }

  // What a mirror draws beyond the blocks: sprites, clones, backdrop, selection and slow-mo.
  function reportSpriteStates(selected = selectedRef.current) {
    onSpriteStatesChangeRef.current?.(
      spriteStatesRef.current,
      clonesRef.current,
      backdropNameRef.current,
      selected,
      slowMoLiveRef.current,
      sentVariables(task, createdVariablesRef.current, variableRuntimeRef.current)
    )
  }

  // Changed by a script, or by loaded work: stamped for the saved work, and reported.
  function variablesChanged() {
    variablesAtRef.current = Date.now()
    if (!readOnlyRef.current) reportSpriteStates()
  }

  const activePaneSurface =
    forceCompact || watchView ? SCRATCH_WATCH_PANEL_TABS_SURFACE : SCRATCH_PANEL_TABS_SURFACE

  function handleActivePaneChange(id) {
    setActivePane(id)
    saveLayoutTab(activePaneSurface, id)
  }

  const [status, setStatus] = useState('loading')
  const [running, setRunning] = useState(false)
  const [checkPassed, setCheckPassed] = useState(false)
  const [checkAttempted, setCheckAttempted] = useState(false)
  const [spriteStates, setSpriteStates] = useState(() => initSpriteStates(sprites))
  const [cloneStates, setCloneStates] = useState({})
  const [variableValues, setVariableValues] = useState({})
  const [askPrompt, setAskPrompt] = useState(null)
  const [askValue, setAskValue] = useState('')
  const [asks] = useState(() => createAskQueue((q) => (setAskValue(''), setAskPrompt(q))))
  const [threads] = useState(() => createThreads(asks.prune))
  const [broadcastToasts, setBroadcastToasts] = useState([])
  function pushToast(message, kind = 'broadcast', duration = 2000) {
    const id = Date.now() + Math.random()
    setBroadcastToasts((prev) => [...prev, { id, message, kind }])
    setTimeout(() => setBroadcastToasts((prev) => prev.filter((t) => t.id !== id)), duration)
  }
  const [stageCursor, setStageCursor] = useState('default')
  const [stageScale, setStageScale] = useState(1)
  // Enlarge (calm screen, and the tutor's watch view): the same stage element fixed over the whole
  // window (CalmStageShell), in memory only. The blocks stay mounted, hidden behind it, so Back
  // finds the code, the sprites and a running project exactly as they were.
  const [stageFullscreen, setStageFullscreen] = useState(false)
  const closeStageFullscreen = useCallback(() => setStageFullscreen(false), [])
  // Sprite settings starts open when a check reads sprite properties (worked out once per task).
  const calmSettingsStartOpen = useMemo(() => calmOpensSpriteSettings(task), [task])
  const showFullscreen = stageFullscreen && !hideStage
  const enlargeAvailable = calmOn || forceCompact
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === 'undefined' ? 0 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight,
  }))
  useEffect(() => {
    if (!showFullscreen) return undefined
    const measure = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [showFullscreen])
  const shownStageScale = showFullscreen
    ? calmFullscreenStageScale(viewport.width, viewport.height)
    : stageScale
  const stageResolution = showFullscreen
    ? calmStageResolution(
        shownStageScale,
        typeof window === 'undefined' ? 1 : window.devicePixelRatio
      )
    : 1
  // Into full screen: focus the stage, so arrow keys drive the sprites (not the page) at once.
  useEffect(() => {
    if (showFullscreen) canvasRef.current?.focus?.({ preventScroll: true })
  }, [showFullscreen])
  // Calm screen: the palette starts open unless the lesson opts into closed (scratchPaletteClosed;
  // a read-only workspace has no palette at all). Only the Blocks and category buttons change it.
  const [flyoutCollapsed, setFlyoutCollapsed] = useState(
    () => !!calm && !calm.paletteStartsOpen && !readOnly
  )
  // The calm palette step owed when a block drag ends: toggles mid-drag are noted, and drag end
  // runs the step for the palette's final state (createCalmDragEndStep).
  const [pendingCalmStep] = useState(createCalmDragEndStep)
  // The last palette category: the student view's own memory (calm.categoryMemory), else one
  // for this workspace.
  const ownPaletteMemoryRef = useRef(null)
  // Set by a category button that opens the palette: that reveal puts its heading at the top.
  const jumpToTopRef = useRef(false)
  function paletteMemory() {
    if (calmRef.current?.categoryMemory) return calmRef.current.categoryMemory
    if (!ownPaletteMemoryRef.current) ownPaletteMemoryRef.current = createPaletteCategoryMemory()
    return ownPaletteMemoryRef.current
  }
  // Manual-only rail collapse for the stage panel in the wide (non-compact) layout — the
  // student clicks to reclaim editor space; nothing auto-toggles it. See `compact` below
  // for the separate, measurement-driven Blocks/Stage tab switcher used at narrow sizes.
  const [stagePanelCollapsed, setStagePanelCollapsed] = useState(false)
  const [compact, setCompact] = useState(forceCompact)
  const [activePane, setActivePane] = useState(() => loadLayoutTab(activePaneSurface) || 'blocks')
  const [backdropName, setBackdropName] = useState(() => getStartingBackdropName(backdrops))
  const [imageVersion, setImageVersion] = useState(0)
  const [cursorStale, setCursorStale] = useState(false)
  const canvasRef = useRef(null)

  // ── Slow-mo (task.slowMo; ./slowMo/) ─────────────────────────────────────────
  // The gate holds each block until its turn, the running blocks glow, and a timeline records
  // one snapshot per step. Its live state rides with the sprite-state payload (5th argument of
  // onSpriteStatesChange), so Go Live viewers and a watching tutor see the same glow and step.
  const slowMoConfig = useMemo(() => normalizeSlowMo(task?.slowMo), [task?.slowMo])
  const slowMo = useScratchSlowMo({
    config: slowMoConfig,
    readOnly,
    externalLive: externalSpriteState?.slowMo ?? null,
    status,
    workspaceRefs,
    spritesRef,
    spriteStatesRef,
    clonesRef,
    backdropNameRef,
    onUse: readOnly ? null : onSlowMoUse,
  })
  const slowMoRef = useRef(slowMo)
  slowMoRef.current = slowMo
  const slowMoLiveRef = useRef(null)
  const slowMoLiveKey = JSON.stringify(slowMo.live)
  const lastSlowMoLiveKeyRef = useRef(slowMoLiveKey)
  useEffect(() => {
    slowMoLiveRef.current = slowMo.live
    if (readOnly || !slowMoConfig || lastSlowMoLiveKeyRef.current === slowMoLiveKey) return
    lastSlowMoLiveKeyRef.current = slowMoLiveKey
    reportSpriteStates()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slowMoLiveKey])
  const stageToolbarRef = useRef(null)
  const rootRef = useRef(null)
  const [rootSizeRef, rootSize] = useElementSize()
  // The stacked layout's rows (calm, portrait): worked out once by LessonTaskContent
  // (`calm.layout`), so the explainer column has one cap (35% of the height, 48% on a sideways
  // phone). Only a caller without it falls back to this workspace's own size.
  const calmStackedLayoutNow =
    calm?.layout ?? calmStackedLayout(rootSize.height, { width: rootSize.width })
  // A landscape phone (sketch 2): the stage a full-height column, `calm.result` under it.
  const calmShort = calmStacked && !!calmStackedLayoutNow?.short
  const setRootNode = useCallback(
    (node) => {
      rootRef.current = node
      rootSizeRef(node)
    },
    [rootSizeRef]
  )
  const rootResizeFrameRef = useRef(0)
  const flyoutCollapsedRef = useRef(flyoutCollapsed)
  const compactRef = useRef(forceCompact)
  const blockScaleRef = useRef(blockScaleRange(calmOn).max)
  const blockDragActiveRef = useRef(false)
  const pressedFlyoutRef = useRef(null) // the flyout the last block drag began in, or null
  const tuckPaletteRef = useRef(null)
  const pendingScaleRecalcRef = useRef(false)
  const hideStageRef = useRef(hideStage)
  const isWindowResizeRef = useRef(false)

  flyoutCollapsedRef.current = flyoutCollapsed
  compactRef.current = compact
  hideStageRef.current = hideStage
  spritesRef.current = sprites
  backdropsRef.current = backdrops
  createdVariablesRef.current = createdVariables
  taskRef.current = task
  readOnlyRef.current = readOnly

  statusRef.current = status
  runningRef.current = running
  onStateChangeRef.current = onStateChange
  onSpriteStatesChangeRef.current = onSpriteStatesChange
  onActivityRef.current = onActivity
  // Live badges: a real block edit is the student's first edit on the task (Ready to Code).
  const badgeSignals = useContext(BadgeSignalsContext)
  const reportUserEditRef = useRef(null)
  reportUserEditRef.current = badgeSignals?.reportUserEdit ?? null
  onCursorMoveRef.current = onCursorMove
  onBlockDragMoveRef.current = onBlockDragMove
  onCheckResultRef.current = onCheckResult
  onVisiblePanesChangeRef.current = onVisiblePanesChange

  // ── Blockly dropdown context (lazy — only read when dropdowns open) ──────────
  // Each injected workspace reads this instance's context through
  // setWorkspaceBlocklyContext, so a second mounted editor can't swap in its own costumes
  // or sprites. The globals are the fallback for fields not on a registered workspace.
  const dropdownSprites = useMemo(
    () => sprites.map((sp) => ({ ...sp, thumbUrl: spriteDropdownThumbUrl(sp, assetsPath) })),
    [sprites, assetsPath]
  )
  const costumesBySpriteId = useMemo(
    () =>
      Object.fromEntries(
        sprites.map((sp) => [
          sp.id,
          (sp.costumes ?? []).map((c) => ({
            ...c,
            imageUrl: c.image ? resolveAssetFileUrl(assetsPath, c.image) : undefined,
          })),
        ])
      ),
    [sprites, assetsPath]
  )
  // Each sprite's sounds with any `audio` path resolved to a URL: read by the sound
  // dropdowns and handed to the interpreter (see buildSpriteWorkspaces).
  const soundsBySpriteId = useMemo(
    () =>
      Object.fromEntries(
        sprites.map((sp) => [
          sp.id,
          resolveSpriteSounds(sp).map((snd) =>
            snd.audio ? { ...snd, url: resolveAssetFileUrl(assetsPath, snd.audio) } : snd
          ),
        ])
      ),
    [sprites, assetsPath]
  )
  const blocklyContextRef = useRef(null)
  blocklyContextRef.current = {
    sprites: dropdownSprites,
    backdrops,
    variables,
    costumesBySpriteId,
    soundsBySpriteId,
    firstSpriteId: sprites[0]?.id,
  }
  function blocklyContextForWorkspace(spriteId) {
    const ctx = blocklyContextRef.current
    return {
      sprites: ctx.sprites,
      backdrops: ctx.backdrops,
      variables: ctx.variables,
      costumes: ctx.costumesBySpriteId[spriteId] ?? ctx.costumesBySpriteId[ctx.firstSpriteId] ?? [],
      sounds: ctx.soundsBySpriteId[spriteId] ?? DEFAULT_SPRITE_SOUNDS,
    }
  }

  useEffect(() => {
    greenFlagPressedRef.current = false
  }, [task?.id])

  useEffect(() => {
    setSpriteContext(dropdownSprites)
    setBackdropContext(backdrops)
    setVariableContext(variables)
  }, [dropdownSprites, backdrops, variables])

  // ── Report which of Blocks/Stage are actually on screen ──────────────────────
  // Mirrors the rendering conditions above (compact tab switcher, hideStage, and the
  // student's manual stage-collapse rail) so callers — e.g. the teacher's student list —
  // can show what a student is currently looking at without duplicating this logic.
  // The full-screen stage (Enlarge) shows the stage only: the tutor's card says so.
  useEffect(() => {
    const panes = hideStage
      ? ['blocks']
      : showFullscreen
        ? ['stage']
        : compact
          ? [activePane]
          : stagePanelCollapsed
            ? ['blocks']
            : ['blocks', 'stage']
    onVisiblePanesChangeRef.current?.(panes)
  }, [hideStage, showFullscreen, compact, activePane, stagePanelCollapsed])
  // The calm screen's explainer card is hidden behind the full-screen stage too (LessonTaskContent
  // leaves 'instructions' out of the report while this is true).
  useEffect(() => {
    calmRef.current?.onFullscreenChange?.(showFullscreen)
  }, [showFullscreen])

  // Teacher "force switch tab" — a one-time jump to Blocks or Stage, applied through the
  // same path as a manual click (so it's remembered like one) rather than a persistent
  // controlled prop: the student stays free to switch away again immediately afterward.
  // Guarded by forcedPaneToken (the command's pushedAt) so the same token never re-applies
  // on an unrelated re-render.
  const lastForcedPaneTokenRef = useRef(null)
  useEffect(() => {
    if (
      !forcedPane ||
      forcedPaneToken == null ||
      lastForcedPaneTokenRef.current === forcedPaneToken
    )
      return
    lastForcedPaneTokenRef.current = forcedPaneToken
    handleActivePaneChange(forcedPane)
  }, [forcedPane, forcedPaneToken])
  // A tutor's force command for anything but the stage (Blocks, Instructions) leaves the
  // full-screen stage, so the child sees what the tutor sent them to.
  const lastFullscreenForceRef = useRef(forcedPaneToken)
  useEffect(() => {
    if (forcedPaneToken == null || lastFullscreenForceRef.current === forcedPaneToken) return
    lastFullscreenForceRef.current = forcedPaneToken
    if (forcedPane !== 'stage') setStageFullscreen(false)
  }, [forcedPane, forcedPaneToken])

  useEffect(() => {
    setCostumeContext(
      costumesBySpriteId[selectedSpriteId] ?? costumesBySpriteId[sprites[0]?.id] ?? []
    )
  }, [costumesBySpriteId, selectedSpriteId, sprites])

  useEffect(() => {
    setSoundContext(soundsBySpriteId[selectedSpriteId] ?? DEFAULT_SPRITE_SOUNDS)
  }, [soundsBySpriteId, selectedSpriteId])

  // Fetch and decode sprites' audio-file sounds up front so the first play isn't delayed.
  // A read-only mirror never runs them; its Sounds tab loads one when pressed.
  useEffect(() => {
    if (readOnly) return
    for (const sounds of Object.values(soundsBySpriteId)) {
      for (const snd of sounds) if (snd.url) preloadSoundUrl(snd.url)
    }
  }, [soundsBySpriteId, readOnly])

  // The stage has no costumes or sounds of its own here, so it always shows Code.
  useEffect(() => {
    if (selectedSpriteId === '__stage__' && assetTab !== 'code') setAssetTab('code')
    if (assetTab === 'costumes' && !showCostumesTab) setAssetTab('code')
    if (assetTab === 'sounds' && !showSoundsTab) setAssetTab('code')
  }, [selectedSpriteId, assetTab, showCostumesTab, showSoundsTab])

  useEffect(() => {
    if (controlledSpriteId !== null) return
    if (selectedSpriteId && canSelectSpriteId(selectedSpriteId)) return
    setInternalSelectedSpriteId(
      selectableSprites[0]?.id ?? (task?.enableStageCode ? '__stage__' : null)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [respectStudentEditable, sprites, task?.enableStageCode])

  // The calm hint puts "tap Cat" first while another sprite is picked (hintNudge.js).
  useEffect(() => {
    const picked = sprites.find((sp) => sp.id === selectedSpriteId)?.name
    calmRef.current?.onPicked?.(selectedSpriteId === '__stage__' ? selectedSpriteId : picked)
  }, [selectedSpriteId, sprites])

  // ── Draw stage ──────────────────────────────────────────────────────────────
  const drawStage = useCallback(
    (states, clones = {}, backdropOverride = null) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      // The full-screen stage has a bigger backing store (calmStageResolution): draw in stage units.
      const k = canvas.width / STAGE_W
      ctx.setTransform?.(k, 0, 0, k, 0, 0)
      paintStage(ctx, {
        sprites,
        backdrops,
        backdropName: backdropOverride ?? backdropNameRef.current,
        states,
        clones,
        assetsPath,
        imageCache: imageCacheRef.current,
      })
    },
    [sprites, backdrops, assetsPath]
  )

  // A slow-mo timeline preview draws that step's stage over the live one; the run is untouched.
  const slowMoPreview = slowMo.preview
  useEffect(() => {
    if (slowMoPreview) {
      drawStage(
        slowMoPreview.spriteStates,
        slowMoPreview.cloneStates,
        slowMoPreview.backdropName || null
      )
      return
    }
    drawStage(spriteStates, cloneStates)
    // stageResolution: a new canvas size clears it, so redraw.
  }, [
    spriteStates,
    cloneStates,
    backdropName,
    imageVersion,
    drawStage,
    slowMoPreview,
    stageResolution,
  ])

  useEffect(() => {
    if (!stagePanelCollapsed) drawStage(spriteStatesRef.current, clonesRef.current)
  }, [stagePanelCollapsed, drawStage])

  // ── Preload backdrop images ──────────────────────────────────────────────────
  useEffect(() => {
    for (const backdrop of backdrops) {
      if (!backdrop.image) continue
      const url = resolveAssetFileUrl(assetsPath, backdrop.image)
      if (!url) continue
      if (imageCacheRef.current[url] !== undefined) continue
      imageCacheRef.current[url] = null
      const img = new Image()
      img.onload = () => {
        imageCacheRef.current[url] = img
        setImageVersion((v) => v + 1)
      }
      img.src = url
    }
  }, [assetsPath, backdrops])

  // ── Preload sprite costume images ────────────────────────────────────────────
  useEffect(() => {
    for (const sp of sprites) {
      for (const costume of sp.costumes ?? []) {
        if (!costume.image) continue
        const url = resolveAssetFileUrl(assetsPath, costume.image)
        if (!url) continue
        if (imageCacheRef.current[url] !== undefined) continue
        imageCacheRef.current[url] = null
        const img = new Image()
        img.onload = () => {
          imageCacheRef.current[url] = img
          setImageVersion((v) => v + 1)
        }
        img.src = url
      }
    }
  }, [assetsPath, sprites])

  // ── Wait for the emoji web font ───────────────────────────────────────────────
  // Canvas text uses whatever font is loaded when fillText() runs and never repaints itself, so an
  // emoji sprite drawn before Noto Color Emoji arrives keeps the fallback glyphs. Wait for the
  // font once, then force one redraw (the same imageVersion bump the preloads above use).
  useEffect(() => {
    let cancelled = false
    // Promise.resolve(...) wraps the possibly-undefined result (older browsers with no
    // Font Loading API) so .catch()/.finally() are always safe to chain.
    Promise.resolve(document.fonts?.load("16px 'Noto Color Emoji'"))
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setImageVersion((v) => v + 1)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // ── Emit workspace states ────────────────────────────────────────────────────
  const emitWorkspaceState = useCallback(() => {
    if (!BlocklyRef.current || suppressChangeRef.current) return
    try {
      const states = {}
      for (const [id, ws] of Object.entries(workspaceRefs.current)) {
        states[id] = saveWorkspace(BlocklyRef.current, ws)
      }
      // Student-added sprites/backdrops/variables carry through the same save/carry/remote-reset
      // path as authored blocks: stashed under a `__meta__` key alongside the per-sprite Blockly
      // states so callers that store this blob opaquely (carry-through, teacher live view) need
      // no changes. Restored on mount — see the init effect's `restoreAddedSprites` call.
      const addedSprites = spritesRef.current.filter((sp) => sp.studentAdded)
      const addedBackdrops = backdropsRef.current.filter((b) => b.studentAdded)
      const createdVars = createdVariablesRef.current
      const { addedCostumes, addedSounds } = collectAddedSpriteAssets(spritesRef.current)
      const hasAddedAssets =
        Object.keys(addedCostumes).length > 0 || Object.keys(addedSounds).length > 0
      // Where the sprites stand, their looks, the backdrop and removed starter sprites
      // (savedStage.js). A mirror of a broadcast shows someone else's stage: keep the child's own.
      if (!mirroredRef.current) ownStageRef.current = currentSavedStage()
      const stage = ownStageRef.current
      // A stage alone writes no variable values: they carry to the next task unchecked.
      if (addedSprites.length || addedBackdrops.length || createdVars.length || hasAddedAssets) {
        states.__meta__ = {
          addedSprites,
          addedBackdrops,
          createdVariables: createdVars,
          variableValues: { ...variableRuntimeRef.current },
          ...(hasAddedAssets ? { addedCostumes, addedSounds } : {}),
        }
      }
      if (stage) states.__meta__ = { ...states.__meta__, stage }
      // The child's own log; a tutor's edit keeps theirs, less removed sprites; the Builder none.
      const did = runtimeKeyRef.current
        ? { taskId: taskRef.current?.id ?? null, actions: childActionsRef.current }
        : normInitStatesRef.current?.__meta__?.did && {
            ...normInitStatesRef.current.__meta__.did,
            actions: childActionsRef.current,
          }
      if (did?.actions?.length) states.__meta__ = { ...states.__meta__, did }
      addShownVariables(states)
      pendingSyncRef.current = false
      lastEmittedStateRef.current = states
      onStateChangeRef.current?.(states)
    } catch {}
  }, [])

  // For a tutor's view only (madeVariables.js): a child's run never reads these back.
  function addShownVariables(states) {
    if (!runtimeKeyRef.current || !variablesAtRef.current) return
    const at = variablesAtRef.current
    const shownVariables = savedVariables(taskRef.current, at, variableRuntimeRef.current)
    states.__meta__ = { ...states.__meta__, shownVariables }
  }

  // A child's own work (it has a runtimeKey) or a tutor's edit of it: never the Builder's blocks.
  function currentSavedStage() {
    const t = taskRef.current
    const authored = t?.sprites?.length > 0 ? t.sprites : DEFAULT_SPRITES
    const authoredSpriteIds = authored.map((sp) => sp.id)
    if (keepStage)
      return editedStage(normInitStatesRef.current?.__meta__?.stage, {
        taskId: t?.id,
        authoredSpriteIds,
        spriteIds: spritesRef.current.map((sp) => sp.id),
      })
    if (!runtimeKeyRef.current) return null
    return collectSavedStage({
      taskId: t?.id,
      authoredSpriteIds,
      spriteStates: spriteStatesRef.current,
      defaults: initSpriteStates(spritesRef.current),
      backdropName: backdropNameRef.current,
      startingBackdropName: getStartingBackdropName(t?.backdrops ?? []),
    })
  }

  // A stage change (sprite dragged or edited, a run ended or stopped, a key script moved one)
  // is saved on the same debounce as a block edit, and flushed with it on leaving. Never during
  // a green-flag run (its end saves once), and a save already waiting is never pushed back.
  function scheduleStageSave() {
    if (readOnlyRef.current || mirroredRef.current || runningRef.current) return
    if (statusRef.current !== 'ready' || pendingSyncRef.current) return
    pendingSyncRef.current = true
    syncTimerRef.current = setTimeout(emitWorkspaceState, SYNC_DEBOUNCE)
  }

  // Notes something the child did (childActions.js): saved on the usual debounce, or at once by
  // the add that made it, then judged. Each different action once, so never a write per click.
  function noteChildAction(type, id, value, spriteName = sprites.find((sp) => sp.id === id)?.name) {
    if (readOnly || !onCheckResultRef.current || !scratchChecks.some(isChildActionCheck)) return
    const next = logChildAction(childActionsRef.current, { type, id, spriteName, value })
    if (next === childActionsRef.current || statusRef.current !== 'ready') return
    childActionsRef.current = next
    pendingSyncRef.current = true
    clearTimeout(syncTimerRef.current)
    syncTimerRef.current = setTimeout(emitWorkspaceState, SYNC_DEBOUNCE)
    scheduleAsYouGoChecks()
  }

  function scheduleAsYouGoChecks() {
    clearTimeout(blockPlacedTimerRef.current)
    blockPlacedTimerRef.current = setTimeout(
      () => evaluateBlockPlacedChecksRef.current?.(),
      BLOCK_PLACED_CHECK_DEBOUNCE
    )
  }

  function pickSprite(id) {
    setSelectedSpriteId(id)
    noteChildAction('sprite_selected', id)
  }

  // Persists a student sprite/backdrop addition or variable creation immediately, rather than
  // waiting for the next Blockly block-change event (a freshly-added sprite/backdrop/variable
  // may have no blocks of its own yet, so nothing would otherwise trigger a save).
  function persistMetaNow() {
    clearTimeout(syncTimerRef.current)
    emitWorkspaceState()
  }

  // ── Build sprite workspace array for run calls ───────────────────────────────
  const resizeBlocklyWorkspaces = useCallback(() => {
    const Blockly = BlocklyRef.current
    if (!Blockly) return
    try {
      Blockly.WidgetDiv?.hide?.()
    } catch {}
    try {
      if (Blockly.DropDownDiv?.hideWithoutAnimation) Blockly.DropDownDiv.hideWithoutAnimation()
      else Blockly.DropDownDiv?.hide?.()
    } catch {}
    // Only preserve the scroll position for genuine window-resize events.
    // Flyout toggles and post-drag recalcs must let Blockly reposition the canvas
    // naturally so it accounts for the flyout appearing/disappearing.
    const isWindowResize = isWindowResizeRef.current
    isWindowResizeRef.current = false
    for (const [spriteId, ws] of Object.entries(workspaceRefs.current)) {
      try {
        try {
          // Calm screen: only a real size change re-scales (setScale scrolls the canvas even
          // when the size is unchanged, which moved the script on every palette toggle).
          applyBlockScale(ws, blockScaleRef.current, { calm: !!calmRef.current })
        } catch {}
        const scrollX = ws.scrollX
        const scrollY = ws.scrollY
        Blockly.svgResize(ws)
        if (
          isWindowResize &&
          flyoutCollapsedRef.current &&
          Number.isFinite(scrollX) &&
          Number.isFinite(scrollY)
        ) {
          if (calmRef.current) {
            // Through Blockly's scroll, which keeps the hidden palette's offset (a bare translate
            // drops it and the script jumps left until the next pan).
            ws.scroll(scrollX, scrollY)
          } else {
            ws.scrollX = scrollX
            ws.scrollY = scrollY
            ws.translate?.(scrollX, scrollY)
          }
        }
        // Until the student first touches this canvas, keep its blocks clear of the palette
        // (the layout settles over several resizes after load). A hidden sprite's canvas
        // measures zero and is left alone.
        // The calm screen instead places the script once the layout settles (arrival, palette
        // closed) and reveals on every palette open (flyout effect).
        if (!workspaceTouchedRef.current.has(spriteId)) {
          if (!calmRef.current) revealBlocksBesideFlyout(ws, blocksDivRefs.current[spriteId])
          else scheduleArrivalPlacementRef.current?.()
        }
      } catch {}
    }
  }, [])

  useEffect(() => {
    requestAnimationFrame(resizeBlocklyWorkspaces)
  }, [stagePanelCollapsed, resizeBlocklyWorkspaces])

  // Landscape phone: Correct! leaving the card (and back) resizes the Blocks pane; Blockly follows.
  const calmResultShown = calmShort && !!calm?.result
  useEffect(() => {
    if (!calmShort) return undefined
    const frame = requestAnimationFrame(resizeBlocklyWorkspaces)
    return () => cancelAnimationFrame(frame)
  }, [calmShort, calmResultShown, resizeBlocklyWorkspaces])

  const buildSpriteWorkspaces = useCallback(() => {
    const result = sprites
      .map((sp) => ({
        id: sp.id,
        name: sp.name,
        studentAdded: !!sp.studentAdded,
        workspace: workspaceRefs.current[sp.id] ?? NO_BLOCKS,
        state: liveSpriteState(sp.id),
        costumes: sp.costumes ?? [],
        sounds: soundsBySpriteId[sp.id] ?? DEFAULT_SPRITE_SOUNDS,
        onUpdate: (s) => {
          commitSpriteStates({ ...spriteStatesRef.current, [sp.id]: s })
        },
      }))
      .filter((sp) => sp.state)
    // Include stage workspace when enabled
    if (task?.enableStageCode && workspaceRefs.current['__stage__']) {
      result.push({
        id: '__stage__',
        name: '__stage__',
        workspace: workspaceRefs.current['__stage__'],
        state: { ...STAGE_RUNTIME_STATE },
        costumes: [],
        sounds: DEFAULT_SPRITE_SOUNDS,
        onUpdate: () => {},
      })
    }
    return result
  }, [sprites, soundsBySpriteId, task?.enableStageCode])

  function liveSpriteState(id) {
    return liveState(liveStatesRef.current, id, spriteStatesRef.current[id])
  }

  function commitSpriteStates(nextStates) {
    spriteStatesRef.current = nextStates
    setSpriteStates(nextStates)
    reportSpriteStates()
    scheduleStageSave()
  }

  function updateSpriteStateOverride(id, updates) {
    const newState = { ...spriteStatesRef.current[id], ...updates }
    commitSpriteStates({ ...spriteStatesRef.current, [id]: newState })
    if ('x' in updates || 'y' in updates) refreshSpriteToolbox(id)
  }

  const toolbox = task?.toolbox
  const toolboxParts = useMemo(
    () => ({ unrestricted, toolbox, prebuiltStacks, predefinedBlocks, canCreateVariable }),
    [unrestricted, toolbox, prebuiltStacks, predefinedBlocks, canCreateVariable]
  )
  function buildToolboxForSprite(spriteId) {
    const state = spriteStatesRef.current[spriteId] ?? { x: 0, y: 0 }
    const base = spriteToolbox({ ...toolboxParts, isStage: spriteId === '__stage__' })
    return buildAlwaysOpenToolbox(base, { position: { x: state.x, y: state.y } })
  }

  function refreshSpriteToolbox(spriteId, rebuild = true) {
    const ws = workspaceRefs.current[spriteId]
    if (!ws || readOnly) return
    try {
      if (rebuild) ws.updateToolbox(buildToolboxForSprite(spriteId))
      requestAnimationFrame(() => {
        try {
          ws.getFlyout?.()?.setVisible(!flyoutCollapsedRef.current)
          BlocklyRef.current?.svgResize?.(ws)
        } catch {}
      })
    } catch {}
  }

  function handleWorkspaceClickEvent(event, ws, spriteId, Blockly) {
    if (
      (event?.type === Blockly.Events.CLICK || event?.type === 'click') &&
      event.targetType === 'block' &&
      event.blockId
    ) {
      const clicked =
        ws.getBlockById(event.blockId) ??
        ws.getFlyout?.()?.getWorkspace?.()?.getBlockById?.(event.blockId)
      if (clicked) runClickedBlock(clicked, spriteId)
      return true
    }
    return false
  }

  function handleWorkspaceDomClick(event, ws, spriteId, Blockly) {
    if (event.button !== 0) return
    if (!event.target?.closest?.('.blocklyDraggable')) return
    // A click that lands on an editable field (text/number/dropdown) opens that field's editor —
    // Blockly's own click-event path (handleWorkspaceClickEvent) already excludes this case, but
    // this raw DOM listener doesn't, so it would run the block just from clicking in to edit it.
    if (event.target?.closest?.('.blocklyEditableField')) return
    setTimeout(() => {
      const selected = Blockly.getSelected?.()
      const flyoutWs = ws.getFlyout?.()?.getWorkspace?.()
      if (selected?.type && (selected.workspace === ws || selected.workspace === flyoutWs)) {
        runClickedBlock(selected, spriteId)
      }
    }, 0)
  }

  // Adds sprites restored from persisted `__meta__.addedSprites`, or one newly created via the
  // "Add sprite" picker, to workspace state. Blockly workspace injection for these happens in
  // the "ensure workspaces" effect below, keyed off `sprites`.
  // `remembered`: positions from before a round trip. With added sprites the tutor is told (their
  // defaults would otherwise be the last the tutor heard); alone it is not a student change.
  // `saved`: the saved stage's sprites (savedStage.js), under any remembered ones.
  function restoreSprites(addedSprites = [], remembered, saved) {
    if (!addedSprites.length && !remembered && !saved) return
    if (addedSprites.length) setSprites((prev) => [...prev, ...addedSprites])
    let nextStates = { ...spriteStatesRef.current }
    for (const sp of addedSprites) nextStates[sp.id] = defaultSpriteState(sp)
    nextStates = applySavedSprites(nextStates, saved)
    for (const id of Object.keys(nextStates)) nextStates[id] = remembered?.[id] ?? nextStates[id]
    if (addedSprites.length) return commitSpriteStates(nextStates)
    spriteStatesRef.current = nextStates
    setSpriteStates(nextStates)
  }

  // Starter sprites the child removed stay removed after a reload. Before any workspace is
  // injected, so none is made for them.
  function dropRemovedSprites(ids) {
    const gone = new Set(ids)
    const remaining = spritesRef.current.filter((sp) => !gone.has(sp.id))
    if (remaining.length === spritesRef.current.length) return
    setSprites(remaining)
    const nextStates = { ...spriteStatesRef.current }
    for (const id of gone) delete nextStates[id]
    spriteStatesRef.current = nextStates
    setSpriteStates(nextStates)
    const fallback =
      getSelectableScratchSprites(remaining, respectStudentEditable)[0]?.id ??
      (task?.enableStageCode ? '__stage__' : null)
    if (controlledSpriteId !== null) {
      if (gone.has(controlledSpriteId)) onSpriteSelect?.(fallback)
    } else setInternalSelectedSpriteId((id) => (gone.has(id) ? fallback : id))
  }

  // A tutor's read-only view with no live positions shows the saved stage when newer work brings
  // a different one (never mid-run, so a tutor's own Run there is not snapped back).
  const shownStageRef = useRef(null)
  function showSavedStage(meta) {
    const key = JSON.stringify(meta?.stage ?? null)
    if (key === shownStageRef.current || runningRef.current) return
    shownStageRef.current = key
    const saved = readSavedStage(meta, task?.id)
    const next = applySavedSprites(initSpriteStates(spritesRef.current), saved?.sprites)
    for (const id of saved?.removedSprites ?? []) delete next[id]
    spriteStatesRef.current = next
    setSpriteStates(next)
    const name =
      saved?.backdropName && backdropsRef.current.some((b) => b?.name === saved.backdropName)
        ? saved.backdropName
        : getStartingBackdropName(backdropsRef.current)
    backdropNameRef.current = name
    setBackdropName(name)
  }

  // ── Student "Add sprite"/"Add backdrop" pickers, and "Make a Variable" ──────
  // Tagged `studentAdded: true` so checks (see filterCheckableSpriteWorkspaces) and the
  // author's own sprite/backdrop set never confuse these with authored ones. Persisted
  // immediately (see persistMetaNow) since a freshly-added sprite/backdrop/variable has no
  // Blockly block-change event of its own to trigger the usual debounced save.
  function handleAddSprite(preset) {
    const newSprite = createStudentSprite(sprites, preset, spriteStatesRef.current)
    setSprites((prev) => [...prev, newSprite])
    commitSpriteStates({
      ...spriteStatesRef.current,
      [newSprite.id]: defaultSpriteState(newSprite),
    })
    noteChildAction('sprite_added', newSprite.id, undefined, preset.name)
    setSpritePickerOpen(false)
    requestAnimationFrame(persistMetaNow)
  }

  function handleAddBackdrop(preset) {
    const newBackdrop = { ...createBackdropFromPreset(backdrops, preset), studentAdded: true }
    setBackdrops((prev) => [...prev, newBackdrop])
    backdropNameRef.current = newBackdrop.name
    setBackdropName(newBackdrop.name)
    noteChildAction('backdrop_added', undefined, preset.name)
    setBackdropPickerOpen(false)
    requestAnimationFrame(persistMetaNow)
  }

  // Costumes/Sounds tab additions (allowAddCostume / allowAddSound). Persisted immediately
  // like a sprite addition, since there's no Blockly change event to trigger the usual save.
  // A new costume is put on straight away, as in Scratch.
  function handleAddCostume(spriteId, costume) {
    const sprite = sprites.find((sp) => sp.id === spriteId)
    if (!sprite) return
    const { sprite: updated, costume: added } = addCostumeToSprite(sprite, costume)
    setSprites((prev) => prev.map((sp) => (sp.id === spriteId ? updated : sp)))
    updateSpriteStateOverride(spriteId, { costume: added.name })
    noteChildAction('costume_added', spriteId, costume.name)
    requestAnimationFrame(persistMetaNow)
  }

  function handleAddSound(spriteId, sound) {
    setSprites((prev) => prev.map((sp) => (sp.id === spriteId ? addSoundToSprite(sp, sound) : sp)))
    noteChildAction('sound_added', spriteId, sound.name)
    requestAnimationFrame(persistMetaNow)
  }

  // Disposes the sprite's Blockly workspace and drops it from every place a live sprite is
  // tracked, then persists immediately — like handleAddSprite, a removal produces no Blockly
  // block-change event of its own to trigger the usual debounced save. Gating on
  // isSpriteRemovable happens at the call site (the ✕ button is only rendered when allowed).
  function handleRemoveSprite(spriteId) {
    workspaceRefs.current[spriteId]?.dispose?.()
    delete workspaceRefs.current[spriteId]
    delete blocksDivRefs.current[spriteId]
    childActionsRef.current = forgetAddedTo(childActionsRef.current, spriteId)
    setSprites((prev) => prev.filter((sp) => sp.id !== spriteId))
    const nextStates = { ...spriteStatesRef.current }
    delete nextStates[spriteId]
    commitSpriteStates(nextStates)
    if (selectedSpriteId === spriteId) {
      const fallback = sprites.find((sp) => sp.id !== spriteId)?.id ?? '__stage__'
      setSelectedSpriteId(fallback)
    }
    setRemoveSpritePrompt(null)
    requestAnimationFrame(persistMetaNow)
  }

  function submitCreateVariable(rawName) {
    if (!isValidNewVariableName(rawName, variables)) {
      setVariablePrompt((prev) => ({
        value: prev?.value ?? rawName ?? '',
        error: String(rawName ?? '').trim() ? 'That name is already used.' : 'Enter a name.',
      }))
      return
    }
    const name = String(rawName).trim()
    setCreatedVariables((prev) => [...prev, { name }])
    setVariablePrompt(null)
    requestAnimationFrame(persistMetaNow)
    scheduleAsYouGoChecks()
  }

  function attachWorkspaceListeners(ws, div, spriteId, Blockly) {
    if (readOnly) return
    ws.addChangeListener((event) => {
      if (handleWorkspaceClickEvent(event, ws, spriteId, Blockly)) return
      if (suppressChangeRef.current) return
      if (event.type === Blockly.Events.BLOCK_DRAG) {
        if (event.isStart) {
          onActivityRef.current?.({ type: 'block_drag', at: Date.now() })
          draggingBlockRef.current = { ws, spriteId, blockId: event.blockId }
        } else if (draggingBlockRef.current?.blockId === event.blockId) {
          draggingBlockRef.current = null
          onBlockDragMoveRef.current?.(null)
          tuckPaletteRef.current(ws, event.blockId)
        }
      }
      // UI-only events (viewport, selection, toolbox) don't change the blocks —
      // saving on them would persist an empty/no-op state on mere task visits.
      if (event.isUiEvent) return
      if (isBlocklyUserEdit(event)) reportUserEditRef.current?.('blocks')
      routeWorkspaceEdit(event, {
        // Any committed edit invalidates a prior check attempt (e.g. clicking a block to edit
        // its field runs it via click-to-run, which can fail; the failure banner must not
        // linger once the learner starts fixing it). The debounced evaluators recompute a fresh
        // verdict for after_block_placed/idle-feedback checks; after_run-only checks stay
        // cleared until the learner runs again.
        hasCheckFeedback: () => lastCheckRef.current !== null,
        clearCheckFeedback,
        // A brand-new block (e.g. just dragged out of the flyout) doesn't exist in a watching
        // mirror's last-synced copy yet, so the live block-drag position stream has nothing to
        // move there until this lands — sync right away instead of waiting out the debounce,
        // so it appears (at wherever it currently sits) and live-following can pick it up for
        // the rest of the drag instead of only once the drag settles.
        syncNow: () => {
          pendingSyncRef.current = true
          clearTimeout(syncTimerRef.current)
          emitWorkspaceState()
        },
        scheduleSync: () => {
          pendingSyncRef.current = true
          clearTimeout(syncTimerRef.current)
          syncTimerRef.current = setTimeout(emitWorkspaceState, SYNC_DEBOUNCE)
        },
        scheduleChecks: () => {
          scheduleAsYouGoChecks()
          clearTimeout(idleFeedbackTimerRef.current)
          idleFeedbackTimerRef.current = setTimeout(
            () => evaluateIdleFeedbackRef.current?.(),
            IDLE_FEEDBACK_DEBOUNCE
          )
        },
      })
    })
    div.addEventListener('click', (event) => handleWorkspaceDomClick(event, ws, spriteId, Blockly))
    // Cursor position is read off the hot path: drags fire frequent pointermove events here, and
    // measuring layout inside the handler visibly delays Blockly's drag rendering. Stash the raw
    // point and convert it next animation frame, after Blockly's own writes. Still runs during
    // drags: that is when a watching tutor most wants the cursor.
    div.addEventListener('pointermove', (event) => {
      if (!onCursorMoveRef.current && !onBlockDragMoveRef.current) return
      // The palette (flyout) is a nested sub-workspace with its own pan/scroll, so a point over it
      // must use its transform. Checked here: `event.target` is only valid on the event itself.
      const overFlyout = !!event.target?.closest?.('.blocklyFlyout')
      pendingCursorRef.current = {
        ws,
        spriteId,
        clientX: event.clientX,
        clientY: event.clientY,
        down: (event.buttons & 1) === 1,
        overFlyout,
      }
      if (cursorRafRef.current) return
      cursorRafRef.current = requestAnimationFrame(() => {
        cursorRafRef.current = null
        const pending = pendingCursorRef.current
        if (!pending) return
        const now = Date.now()
        if (now - lastCursorSentRef.current < CURSOR_THROTTLE_MS) return
        lastCursorSentRef.current = now
        // A block being dragged here: stream its live position too (Blockly's own coordinate,
        // no layout) so the mirror follows it rather than jumping when the drag ends.
        const dragging = draggingBlockRef.current
        if (dragging && dragging.ws === pending.ws && onBlockDragMoveRef.current) {
          const block = pending.ws.getBlockById(dragging.blockId)
          if (block) {
            const xy = block.getRelativeToSurfaceXY()
            onBlockDragMoveRef.current({
              spriteId: dragging.spriteId,
              blockId: dragging.blockId,
              x: xy.x,
              y: xy.y,
              at: now,
            })
          }
        }
        if (!onCursorMoveRef.current) return
        const flyoutWs = pending.overFlyout ? pending.ws.getFlyout?.()?.getWorkspace?.() : null
        const coordWs = flyoutWs ?? pending.ws
        const wsCoord = Blockly.utils.svgMath.screenToWsCoordinates(coordWs, {
          x: pending.clientX,
          y: pending.clientY,
        })
        onCursorMoveRef.current({
          target: flyoutWs ? 'flyout' : 'workspace',
          spriteId: pending.spriteId,
          tab: 'code',
          x: wsCoord.x,
          y: wsCoord.y,
          down: pending.down,
          at: now,
        })
      })
    })
    div.addEventListener('pointerleave', () => {
      pendingCursorRef.current = null
      onCursorMoveRef.current?.(null)
    })
  }

  // Injects a Blockly workspace for one sprite/stage id, unless one already exists. Used both
  // by the initial mount effect and by the "ensure workspaces" effect that reacts to sprites
  // added later (student picker, or restored from persisted `__meta__.addedSprites`).
  function injectWorkspaceFor(Blockly, spriteId, initState) {
    const div = blocksDivRefs.current[spriteId]
    if (!div || workspaceRefs.current[spriteId]) return null
    // Non-editable prop sprites are never shown or run: skip the Blockly mount cost.
    if (!initState && respectStudentEditable && spriteId !== '__stage__') {
      const sp = sprites.find((s) => s.id === spriteId)
      if (sp && !isSpriteStudentEditable(sp)) return null
    }
    installPaletteSwipeScroll(Blockly.Gesture)
    const ws = Blockly.inject(div, {
      toolbox: buildToolboxForSprite(spriteId),
      ...INJECT_BASE,
      // Calm screen only: its closed palette leaves a dead strip (see withClosedPaletteScrollArea).
      ...(calmRef.current && {
        plugins: { metricsManager: withClosedPaletteScrollArea(Blockly.MetricsManager) },
      }),
      grid: { spacing: 24, length: 2, colour: '#eee', snap: true },
      // Zoom is fully automatic (see computeBlockScale/blockScaleRef) — no manual wheel-zoom
      // or on-canvas zoom controls, since a student fighting an auto-zoom that keeps
      // recalculating from container size is exactly the "auto behavior fights a manual
      // choice" problem the compact-tab rework above was built to avoid. The wheel now
      // pans instead, since it no longer has a zoom job to do.
      // Start, floor and ceiling from the same range as blockScaleRef (blockScaleRange).
      zoom: blocklyZoomOptions(!!calmRef.current, blockScaleRef.current),
      move: { scrollbars: true, drag: true, wheel: true },
      readOnly,
    })
    workspaceRefs.current[spriteId] = ws
    div.addEventListener('pointerdown', () => workspaceTouchedRef.current.add(spriteId), {
      capture: true,
    })
    setWorkspaceBlocklyContext(ws, () => blocklyContextForWorkspace(spriteId))
    // Calm screen: a palette that starts closed is never shown first (no flash, and the load-time
    // reveal below has nothing to scroll clear of).
    if (flyoutCollapsedRef.current) {
      try {
        ws.getFlyout?.()?.setVisible(false)
      } catch {}
    }
    Blockly.svgResize(ws)
    if (canCreateVariable && !readOnly) {
      try {
        ws.registerButtonCallback(CREATE_VARIABLE_CALLBACK_KEY, () =>
          setVariablePrompt({ value: '', error: '' })
        )
      } catch {}
    }
    if (initState) {
      try {
        suppressChangeRef.current = true
        loadWorkspace(Blockly, ws, initState)
        requestAnimationFrame(() => {
          suppressChangeRef.current = false
        })
      } catch {
        suppressChangeRef.current = false
      }
    }
    attachWorkspaceListeners(ws, div, spriteId, Blockly)
    return ws
  }

  // ── Initialise Blockly (one workspace per sprite) ────────────────────────────
  useEffect(() => {
    let cancelled = false

    async function init() {
      try {
        const { Blockly } = await loadBlocklyModules()
        if (cancelled) return
        BlocklyRef.current = Blockly

        await new Promise((r) => requestAnimationFrame(r))
        if (cancelled) return

        const normInitStates = resolveInitStates()
        normInitStatesRef.current = normInitStates
        // A tutor view is handed the same blocks as externalState: don't load them twice.
        if (readOnly || watchView) lastEmittedStateRef.current = normInitStates

        // Restore the student's added sprites, backdrops, variables and costumes (`__meta__`)
        // BEFORE loading blocks: a dropdown swaps a value it cannot find for its first option.
        const meta = normInitStates?.__meta__ ?? null
        childActionsRef.current = readChildActions(meta, task?.id)
        const own = !mirroredRef.current && runtimeKeyRef.current
        const seen = own ? recallRuntime(own, task) : null
        // The stage as saved with this task's work (a round trip's memory, fresher, wins).
        const savedStage = readSavedStage(meta, task?.id)
        ownStageRef.current = savedStage ? meta.stage : null // kept if it opens mirroring
        shownStageRef.current = JSON.stringify(meta?.stage ?? null)
        const savedBackdrop =
          savedStage?.backdropName &&
          [...backdrops, ...(meta?.addedBackdrops ?? [])].some(
            (b) => b?.name === savedStage.backdropName
          )
            ? savedStage.backdropName
            : null
        if (seen) backdropNameRef.current = seen.backdropName
        else if (savedBackdrop) backdropNameRef.current = savedBackdrop
        flushSync(() => {
          if (savedStage?.removedSprites.length) dropRemovedSprites(savedStage.removedSprites)
          restoreSprites(meta?.addedSprites, seen?.spriteStates, savedStage?.sprites)
          if (!seen && savedBackdrop) setBackdropName(savedBackdrop)
          if (!meta) return
          if (meta.addedCostumes || meta.addedSounds)
            setSprites((prev) => mergeAddedSpriteAssets(prev, meta.addedCostumes, meta.addedSounds))
          if (meta.addedBackdrops?.length) setBackdrops((prev) => [...prev, ...meta.addedBackdrops])
          if (meta.createdVariables?.length) setCreatedVariables(meta.createdVariables)
          if (meta.variableValues) {
            replaceVariables(variableRuntimeRef.current, meta.variableValues)
            setVariableValues({ ...meta.variableValues })
          }
        })

        for (const sp of spritesRef.current)
          injectWorkspaceFor(Blockly, sp.id, normInitStates[sp.id])

        // Create stage workspace if enabled
        if (task?.enableStageCode)
          injectWorkspaceFor(Blockly, '__stage__', normInitStates?.['__stage__'])

        // Loaded or remembered values: in place before the first save and report.
        if (seen) replaceVariables(variableRuntimeRef.current, seen.variableValues)
        if (meta?.shownVariables || Object.keys(variableRuntimeRef.current).length)
          variablesChanged()

        openedStatesRef.current = saveCheckableWorkspaceStates(
          filterCheckableSpriteWorkspaces(buildSpriteWorkspaces())
        )

        if (!cancelled) setStatus('ready')

        // Publish the freshly-loaded state right away, rather than waiting for the
        // learner's first edit: a live watcher (teacher broadcast or "watch one
        // student") otherwise has no blocks at all until that first edit's debounced
        // sync lands, so an in-progress drag of an already-existing block has nothing
        // to move — it only appears once the drag ends and the delayed sync catches up.
        // Never a tutor view: it would blank work that arrived while Blockly was loading.
        if (!cancelled && !readOnly && !watchView) emitWorkspaceState()

        if (seen) {
          preRunSpriteStatesRef.current = cloneSpriteStates(spriteStatesRef.current)
          // The palette's go to / glide blocks were built from the starting positions.
          for (const id of Object.keys(seen.spriteStates)) refreshSpriteToolbox(id)
          setBackdropName(seen.backdropName)
          setVariableValues({ ...seen.variableValues })
        } else if (savedStage) {
          preRunSpriteStatesRef.current = cloneSpriteStates(spriteStatesRef.current)
          for (const id of Object.keys(savedStage.sprites)) refreshSpriteToolbox(id)
        }
      } catch (err) {
        console.error('Scratch init error:', err)
        if (!cancelled) setStatus('error')
      }
    }

    init()

    // Only on leaving for a round trip, never from a broadcast's mirror; mid-run forgets.
    saveRuntimeRef.current = () => {
      const key = runtimeKeyRef.current
      const away = runtimeAwayRef?.current ?? true
      if (key && away && !mirroredRef.current && statusRef.current === 'ready')
        rememberRuntime(
          key,
          task,
          runningRef.current
            ? null
            : {
                spriteStates: cloneSpriteStates(spriteStatesRef.current),
                backdropName: backdropNameRef.current,
                variableValues: { ...variableRuntimeRef.current },
              }
        )
    }

    return () => {
      saveRuntimeRef.current()
      cancelled = true
      clearTimeout(syncTimerRef.current)
      clearTimeout(blockPlacedTimerRef.current)
      clearTimeout(idleFeedbackTimerRef.current)
      // Flush any pending debounced save before disposing, otherwise edits made in
      // the last SYNC_DEBOUNCE ms before a task change are silently lost and carry
      // picks up a stale (possibly empty) earlier save.
      if (pendingSyncRef.current) emitWorkspaceState()
      stopAll()
      for (const ws of Object.values(workspaceRefs.current)) ws?.dispose?.()
      workspaceRefs.current = {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFlushPendingSave({
    readOnly,
    onStateChange,
    onStateChangeRef,
    pendingSyncRef,
    syncTimerRef,
    emit: emitWorkspaceState,
  })

  // ── Ensure a Blockly workspace exists for every current sprite ───────────────
  // Fires whenever `sprites` grows after the initial mount (a student added one via the
  // picker, or one was just restored from persisted `__meta__.addedSprites` above). Sprites
  // already injected are skipped, so this never disturbs an in-progress edit.
  useEffect(() => {
    if (status !== 'ready' || !BlocklyRef.current) return
    let injectedAny = false
    for (const sp of sprites) {
      if (workspaceRefs.current[sp.id]) continue
      injectWorkspaceFor(BlocklyRef.current, sp.id, normInitStatesRef.current?.[sp.id])
      injectedAny = true
    }
    if (injectedAny) requestAnimationFrame(resizeBlocklyWorkspaces)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprites, status])

  // ── Resize active workspace when sprite selection changes ────────────────────
  useEffect(() => {
    if (status !== 'ready' || !BlocklyRef.current) return
    requestAnimationFrame(resizeBlocklyWorkspaces)
  }, [selectedSpriteId, status, stageScale, resizeBlocklyWorkspaces])

  // ── Apply flyout collapsed state whenever it or selected sprite changes ──────
  useEffect(() => {
    if (status !== 'ready' || !BlocklyRef.current) return
    const ws = workspaceRefs.current[selectedSpriteId]
    if (!ws) return
    try {
      ws.getFlyout?.()?.setVisible(!flyoutCollapsed)
      requestAnimationFrame(() => {
        // Skip svgResize while a block is being dragged — svgResize shifts ws.scrollX
        // by the flyout width, which would make the dragged block jump away from the cursor.
        // The deferred recalc triggered on pointerup will run svgResize afterwards.
        const followUp = calmRef.current
          ? calmPaletteFollowUp({
              open: !flyoutCollapsed,
              dragging: blockDragActiveRef.current,
            })
          : null
        if (blockDragActiveRef.current) {
          pendingScaleRecalcRef.current = true
          // The open reveal or the close fixups run on drag end instead (pointerup below).
          if (followUp?.onDragEnd) pendingCalmStep.note()
          return
        }
        try {
          BlocklyRef.current.svgResize(ws)
        } catch {}
        // Calm screen: on EVERY open (not only until the first press), go back to the last
        // category and scroll any block hidden under the palette clear of it. One frame later, so
        // the toolbox refresh and resize queued by this same toggle have laid the palette out.
        if (followUp?.now === 'reveal') {
          requestAnimationFrame(() => revealCalmPalette(selectedSpriteId))
        } else if (followUp?.now === 'sync') {
          syncCalmClosedCanvas(selectedSpriteId)
        }
      })
    } catch {}
    // The calm helpers read refs and the current sprite; they need no re-run of their own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyoutCollapsed, selectedSpriteId, status])

  function revealCalmPalette(spriteId) {
    const ws = workspaceRefs.current[spriteId]
    if (!ws) return
    try {
      restorePaletteCategory(ws, paletteMemory(), { toTop: jumpToTopRef.current })
      jumpToTopRef.current = false
    } catch {}
    const result = openPaletteReveal(ws, blocksDivRefs.current[spriteId], {
      dragging: blockDragActiveRef.current,
    })
    if (result === 'deferred') pendingCalmStep.note()
    else calmArrival.shown(spriteId)
  }
  // Blockly redraws the canvas without the palette's offset when it hides, but scrolls with it:
  // re-applying its own scroll keeps the two in step, so after closing, the script sits where
  // Blockly keeps it and a later pan cannot make it jump.
  function syncCalmClosedCanvas(spriteId) {
    const ws = workspaceRefs.current[spriteId]
    if (!ws) return
    syncCanvasScroll(ws)
    scheduleArrivalPlacementRef.current?.()
  }
  // Calm screen, palette closed, canvas not touched yet: one placement of the script at the left
  // of the canvas once the resizes of arrival (or a sprite switch) have settled.
  const arrivalTimerRef = useRef(0)
  const [calmArrival] = useState(createCalmArrival)
  const scheduleArrivalPlacementRef = useRef(null)
  scheduleArrivalPlacementRef.current = () => {
    clearTimeout(arrivalTimerRef.current)
    arrivalTimerRef.current = setTimeout(() => {
      const id = selectedSpriteId
      const ws = workspaceRefs.current[id]
      if (!ws || !calmRef.current || !flyoutCollapsedRef.current) return
      if (!calmArrival.wanted(id) || workspaceTouchedRef.current.has(id)) return
      // Mid-drag: tried again when the drag ends (the drag tracker's onEnd).
      if (blockDragActiveRef.current) return
      try {
        placeScriptOnArrival(ws, blocksDivRefs.current[id])
        calmArrival.placed(id)
      } catch {}
    }, ARRIVAL_SETTLE_MS)
  }
  useEffect(() => () => clearTimeout(arrivalTimerRef.current), [])
  // The step a palette change made during a drag left for drag end (only if the palette is still
  // as that change left it).
  const runPendingCalmStepRef = useRef(null)
  runPendingCalmStepRef.current = (step) => {
    if (!calmRef.current) return
    if (step === 'reveal' && !flyoutCollapsedRef.current) revealCalmPalette(selectedSpriteId)
    else if (step === 'sync' && flyoutCollapsedRef.current) syncCalmClosedCanvas(selectedSpriteId)
  }

  // Calm screen: the Blocks button opens or closes the palette (a category button also opens
  // it, jumpToCategory). Closing
  // remembers the category on screen (this page session only). The script does not move on
  // screen (applyBlockScale) unless the open palette would hide it.
  function toggleCalmPalette() {
    if (!flyoutCollapsed) {
      paletteMemory().remember(topFlyoutCategory(workspaceRefs.current[selectedSpriteId]))
    }
    // Once the script has had its arrival placement, the child's toggle keeps it where it is on
    // screen: no placement after a close (it moved the script back left), only the open's reveal
    // of blocks that would be hidden under the palette. A toggle before that placement (the
    // palette opened at once) leaves it owed, so the close still places the script.
    calmArrival.toggled(selectedSpriteId)
    setFlyoutCollapsed((collapsed) => !collapsed)
  }

  // Calm screen: a block out of the list has landed, so the list tucks away as if Blocks was tapped.
  // Blockly reports a drop after it is done; if the next drag has begun, that drop decides.
  tuckPaletteRef.current = (ws, blockId) => {
    if (!calmOn || readOnly || flyoutCollapsed || blockDragActiveRef.current) return
    if (!landedFromPalette(ws, blockId, pressedFlyoutRef.current)) return
    calmArrival.tucked()
    toggleCalmPalette()
  }

  // Category buttons (calm screen, laptop and tablet): a tap jumps the palette to that category,
  // opening it first if it is closed.
  const categoryPlace =
    calmOn && !readOnly
      ? categoryButtonsPlace({
          short: calmShort,
          stacked: calmStacked,
          width: rootSize.width,
          stageWidth: hideStage ? 0 : STAGE_W * stageScale,
        })
      : null
  const isStageSelected = selectedSpriteId === '__stage__'
  const categories = useMemo(
    () => paletteCategories(spriteToolbox({ ...toolboxParts, isStage: isStageSelected })),
    [toolboxParts, isStageSelected]
  )
  const blocksInset = categoryButtonsInset(categories.length ? categoryPlace : null)
  useEffect(() => {
    if (!blocksInset) return undefined
    const frame = requestAnimationFrame(resizeBlocklyWorkspaces)
    return () => cancelAnimationFrame(frame)
  }, [blocksInset, resizeBlocklyWorkspaces])
  function jumpToCategory(name) {
    paletteMemory().remember(name)
    if (!flyoutCollapsed) {
      scrollFlyoutToCategory(workspaceRefs.current[selectedSpriteId], name, { toTop: true })
      return
    }
    jumpToTopRef.current = true
    toggleCalmPalette()
  }

  const toolboxBuiltRef = useRef(false)
  // ── Update toolbox when task.toolbox or predefined blocks change ─────────────
  useEffect(() => {
    if (status !== 'ready' || !BlocklyRef.current) return
    // First run keeps the just-injected toolbox (a rebuild doubled mount cost).
    const rebuild = toolboxBuiltRef.current
    toolboxBuiltRef.current = true
    try {
      for (const sp of sprites) refreshSpriteToolbox(sp.id, rebuild)
      if (task?.enableStageCode) refreshSpriteToolbox('__stage__', rebuild)
    } catch {}
  }, [
    task?.toolbox,
    task?.enableStageCode,
    unrestricted,
    status,
    sprites,
    predefinedBlocks,
    prebuiltStacks,
    flyoutCollapsed,
    createdVariables.length, // the palette's blocks name the variable just made
  ])

  // Sprites, backdrops, variables and costumes that loaded work brings and the workspace lacks.
  // True when any were added: its blocks then load on the next pass, once the dropdowns know them.
  const [metaPass, setMetaPass] = useState(0)
  function addLoadedMeta(states) {
    const meta = states.__meta__
    const before = createdVariablesRef.current
    const made = mergeMadeVariables(before, meta?.createdVariables, readOnly)
    if (made !== before) setCreatedVariables((createdVariablesRef.current = made))
    if (!meta) return made !== before
    const missing = (list = [], have, key) =>
      list.filter((x) => !have.some((h) => h[key] === x[key]))
    const newSprites = missing(meta.addedSprites, spritesRef.current, 'id')
    const newBackdrops = missing(meta.addedBackdrops, backdropsRef.current, 'name')
    const withAssets = (list) => mergeAddedSpriteAssets(list, meta.addedCostumes, meta.addedSounds)
    const newAssets = withAssets(spritesRef.current) !== spritesRef.current
    if (newAssets) setSprites(withAssets)
    if (newSprites.length) {
      normInitStatesRef.current = states // a new sprite's workspace loads these blocks
      restoreSprites(newSprites, externalSpriteState?.spriteStates)
    }
    if (newBackdrops.length) setBackdrops((prev) => [...prev, ...newBackdrops])
    if (meta.variableValues) {
      replaceVariables(variableRuntimeRef.current, meta.variableValues)
      setVariableValues({ ...meta.variableValues })
      variablesChanged()
    }
    return newAssets || made !== before || newSprites.length + newBackdrops.length > 0
  }

  // Reset Blocks, or a tutor's reset to the starter: the variables the child made go too.
  function dropMadeVariables() {
    const made = createdVariablesRef.current
    const leftAlone = Object.entries(workspaceRefs.current)
      .filter(([id]) => !normExtStates[id]) // no starter entry: their blocks stayed
      .map(([, ws]) => saveWorkspace(BlocklyRef.current, ws))
    const kept = variablesAfterReset(task, normExtStates, made, leftAlone)
    if (kept.length === made.length) return
    for (const v of made) if (!kept.includes(v)) delete variableRuntimeRef.current[v.name]
    setVariableValues({ ...variableRuntimeRef.current })
    setCreatedVariables((createdVariablesRef.current = kept))
    variablesChanged()
    scheduleAsYouGoChecks()
  }

  // ── Load external state (teacher push) ───────────────────────────────────────
  useEffect(() => {
    if (!normExtStates || status !== 'ready' || !BlocklyRef.current) return
    // A tutor view nobody has picked a sprite in opens on one that has blocks.
    if (watchView && !spritePickedRef.current) {
      const ids = [...selectableSprites.map((sp) => sp.id), '__stage__']
      const id = remoteSelectedSpriteId ?? firstSpriteWithBlocks(normExtStates, ids)
      spritePickedRef.current = id != null
      if (id != null) setInternalSelectedSpriteId(id)
    }
    if (normExtStates === lastEmittedStateRef.current) return
    if (addLoadedMeta(normExtStates)) return setMetaPass((pass) => pass + 1)
    // A tutor watching with no live positions yet (never a child's own mirror: it keeps theirs).
    if (readOnly && watchView && !externalSpriteState?.spriteStates)
      showSavedStage(normExtStates.__meta__)
    try {
      suppressChangeRef.current = true
      for (const [id, state] of Object.entries(normExtStates)) {
        const ws = workspaceRefs.current[id]
        if (ws && state) loadWorkspace(BlocklyRef.current, ws, state)
      }
      requestAnimationFrame(() => {
        suppressChangeRef.current = false
      })
      if (onExternalStateApplied) {
        if (externalState === starterBlocksOf(task)) dropMadeVariables()
        pendingSyncRef.current = true // saved like an edit (the unmount flush covers it too)
        clearTimeout(syncTimerRef.current)
        syncTimerRef.current = setTimeout(emitWorkspaceState, SYNC_DEBOUNCE)
        onExternalStateApplied()
      }
    } catch {
      suppressChangeRef.current = false
    }
  }, [normExtStates, status, metaPass])

  // ── Load external sprite/stage state (mirror) ────────────────────────────────
  // Live sprite/clone/backdrop state from Go-Live or broadcast, drawn without running anything; a
  // plain setState, never commitSpriteStates (that would echo the mirror's state back).
  useEffect(() => {
    if (!readOnly || !externalSpriteState || status !== 'ready') return
    if (externalSpriteState.spriteStates) {
      spriteStatesRef.current = externalSpriteState.spriteStates
      setSpriteStates(externalSpriteState.spriteStates)
    }
    setCloneStates(externalSpriteState.cloneStates ?? {})
    if (externalSpriteState.backdropName) {
      backdropNameRef.current = externalSpriteState.backdropName
      setBackdropName(externalSpriteState.backdropName)
    }
  }, [externalSpriteState, status, readOnly])

  // Declared after the loaders above, so it has the last word on a mirror's values.
  useEffect(() => {
    if (!readOnly || status !== 'ready') return
    const meta = (normExtStates ?? normInitStatesRef.current)?.__meta__
    // A tutor's edit carries no values: the child's read-only boxes keep what they show.
    if (meta?.shownVariables || meta?.variableValues || externalSpriteState?.variables)
      setVariableValues(shownValues(meta, externalSpriteState, task?.id, inPersonalSandbox))
  }, [normExtStates, externalSpriteState, status, metaPass, readOnly, task?.id, inPersonalSandbox])

  // ── Live cursor (mirror) ──────────────────────────────────────────────────────
  // A stale (no longer updating) cursor fades out rather than freezing in place.
  useEffect(() => {
    setCursorStale(false)
    if (!externalCursor?.at) return undefined
    const remaining = CURSOR_STALE_MS - (Date.now() - externalCursor.at)
    if (remaining <= 0) {
      setCursorStale(true)
      return undefined
    }
    const t = setTimeout(() => setCursorStale(true), remaining)
    return () => clearTimeout(t)
  }, [externalCursor?.at])

  const effectiveCursor = !readOnly || !externalCursor || cursorStale ? null : externalCursor
  const isWorkspaceCursor =
    (effectiveCursor?.target === 'workspace' || effectiveCursor?.target === 'flyout') &&
    effectiveCursor.x != null // a tab-only payload (child on Costumes/Sounds) draws no dot
  // Mirror: show the Code/Costumes/Sounds tab the child is on, even once the cursor is stale.
  const followTab = readOnly ? externalCursor?.tab : null
  useEffect(() => {
    if (followTab) setAssetTab(followTab)
  }, [followTab])
  // Child: send the open tab (and sprite) at once, and again when a tutor starts watching.
  useEffect(() => {
    if (readOnly || status !== 'ready') return
    const where = { target: 'workspace', spriteId: selectedSpriteId, tab: assetTab }
    onCursorMoveRef.current?.({ ...where, x: null, y: null, down: false, at: Date.now() })
  }, [readOnly, status, assetTab, selectedSpriteId, syncNowKey])

  // Follow the source's sprite while its workspace/flyout cursor is live, so the dot is on show.
  useEffect(() => {
    if (!isWorkspaceCursor) return
    if (effectiveCursor.spriteId && effectiveCursor.spriteId !== selectedSpriteId) {
      setSelectedSpriteId(effectiveCursor.spriteId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveCursor?.target, effectiveCursor?.spriteId])

  // The cursor is an SVG dot (plus a yellow halo while held) inside the sprite's block canvas, or
  // the flyout's own canvas, so it inherits that surface's pan/zoom with no coordinate maths.
  useEffect(() => {
    if (cursorHaloElRef.current) {
      cursorHaloElRef.current.remove()
      cursorHaloElRef.current = null
    }
    if (cursorDotElRef.current) {
      cursorDotElRef.current.remove()
      cursorDotElRef.current = null
    }
    if (!isWorkspaceCursor || status !== 'ready') return undefined
    const ws = workspaceRefs.current[effectiveCursor.spriteId]
    const canvas =
      effectiveCursor.target === 'flyout'
        ? ws?.getFlyout?.()?.getWorkspace?.()?.getCanvas?.()
        : ws?.getCanvas?.()
    if (!canvas) return undefined
    const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    halo.setAttribute('r', String(CURSOR_HALO_RADIUS))
    halo.setAttribute('fill', CURSOR_HALO_FILL)
    halo.setAttribute('stroke', CURSOR_HALO_STROKE)
    halo.setAttribute('stroke-width', '2')
    halo.style.pointerEvents = 'none'
    halo.style.display = 'none'
    canvas.appendChild(halo)
    cursorHaloElRef.current = halo
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    dot.setAttribute('r', '6')
    dot.setAttribute('fill', '#7c3aed')
    dot.setAttribute('stroke', '#fff')
    dot.setAttribute('stroke-width', '2')
    dot.style.pointerEvents = 'none'
    canvas.appendChild(dot)
    cursorDotElRef.current = dot
    return () => {
      halo.remove()
      dot.remove()
    }
  }, [effectiveCursor?.target, effectiveCursor?.spriteId, status])

  useEffect(() => {
    if (!cursorDotElRef.current || !isWorkspaceCursor) return
    cursorDotElRef.current.setAttribute('cx', effectiveCursor.x)
    cursorDotElRef.current.setAttribute('cy', effectiveCursor.y)
    if (cursorHaloElRef.current) {
      cursorHaloElRef.current.setAttribute('cx', effectiveCursor.x)
      cursorHaloElRef.current.setAttribute('cy', effectiveCursor.y)
      cursorHaloElRef.current.style.display = effectiveCursor.down ? '' : 'none'
    }
  }, [effectiveCursor?.x, effectiveCursor?.y, effectiveCursor?.target, effectiveCursor?.down])

  // ── Live block drag (mirror) ──────────────────────────────────────────────────
  // Moves a block the mirror already has to follow the source's drag, not just on drop. moveTo()
  // is a plain reposition (no connections, no change listener), so it can't loop back into sync.
  // A block not in the mirror yet (just out of the flyout) appears once the drag ends.
  useEffect(() => {
    if (!readOnly || !externalBlockDrag || status !== 'ready' || !BlocklyRef.current) return
    const ws = workspaceRefs.current[externalBlockDrag.spriteId]
    const block = ws?.getBlockById(externalBlockDrag.blockId)
    if (!block || typeof block.moveTo !== 'function') return
    try {
      block.moveTo(
        new BlocklyRef.current.utils.Coordinate(externalBlockDrag.x, externalBlockDrag.y)
      )
    } catch {}
  }, [externalBlockDrag, status, readOnly])

  useEffect(() => {
    if (!syncNowKey || status !== 'ready' || readOnly) return
    clearTimeout(syncTimerRef.current)
    emitWorkspaceState()
    reportSpriteStates() // positions too, or the watcher waits for a sprite to move
  }, [syncNowKey, status, readOnly, emitWorkspaceState])

  // Evaluate after_block_placed checks once the workspace is ready (handles pre-loaded blocks).
  useEffect(() => {
    if (status !== 'ready') return
    evaluateBlockPlacedChecksRef.current?.()
  }, [status])

  // Responsive stage scaling, plus the compact (Blocks/Stage tabs) decision. Compact is
  // width-only (each pane needs the full width in turn); a short container scales the stage down
  // instead (computeStageScale).
  useEffect(() => {
    const w = rootSize.width
    const h = rootSize.height
    // Not measured yet (ref not attached / first paint hasn't happened) — wait for a real size.
    if (!w && !h) return
    // See COMPACT_EXIT_HYSTERESIS: once compact, require clearing the breakpoint by that
    // margin before switching back, so the layout change compact causes can't immediately
    // re-measure back across the same line and flip straight back.
    const wasCompact = compactRef.current
    // The calm screen never puts the stage behind a Blocks/Stage tab.
    const isCompact =
      forceCompact ||
      (!calmOn &&
        (wasCompact
          ? w < SCRATCH_COMPACT_BREAKPOINT + COMPACT_EXIT_HYSTERESIS
          : w < SCRATCH_COMPACT_BREAKPOINT))
    setCompact(isCompact)
    compactRef.current = isCompact
    blockScaleRef.current = computeBlockScale(w, h, { calm: calmOn })

    const scale = stageScaleFor(w, h, isCompact)
    setStageScale(scale)
    cancelAnimationFrame(rootResizeFrameRef.current)
    isWindowResizeRef.current = true
    rootResizeFrameRef.current = requestAnimationFrame(resizeBlocklyWorkspaces)
    return () => cancelAnimationFrame(rootResizeFrameRef.current)
  }, [
    rootSize.width,
    rootSize.height,
    hideStage,
    forceCompact,
    calmOn,
    calmStacked,
    calmShort,
    calmBigStage,
    resizeBlocklyWorkspaces,
  ])

  // The stage size for the room the workspace has. On the calm screen the stage never changes size
  // when the palette opens or closes (the palette overlays the script area), and in the stacked
  // (portrait) layout it is pinned at about 300px wide above the blocks.
  function stageScaleFor(w, h, isCompact) {
    if (calmRef.current?.stacked) {
      return calmRef.current.layout?.short ? calmShortStageScale(h, w) : calmStackedStageScale(w)
    }
    if (calmRef.current && !calmRef.current.bigStage) {
      return calmStageScale(w, h, typeof window === 'undefined' ? Infinity : window.innerWidth)
    }
    return computeStageScale(w, h, {
      compact: isCompact,
      flyoutCollapsed: calmRef.current ? false : flyoutCollapsedRef.current,
    })
  }
  const stageScaleForRef = useRef(stageScaleFor)
  stageScaleForRef.current = stageScaleFor

  // Re-calculate stage scale when flyout collapses/expands (ResizeObserver won't re-fire).
  // If a pointer drag is active (block being dragged from the palette), defer until pointerup
  // so the editor pane doesn't resize mid-drag and break Blockly's coordinate conversion.
  useEffect(() => {
    if (hideStage) return
    if (blockDragActiveRef.current) {
      pendingScaleRecalcRef.current = true
      return
    }
    const el = rootRef.current
    if (!el) return
    const { width: w, height: h } = el.getBoundingClientRect()
    if (!w) return
    setStageScale(stageScaleFor(w, h, compact))
    requestAnimationFrame(resizeBlocklyWorkspaces)
  }, [flyoutCollapsed, hideStage, compact, resizeBlocklyWorkspaces])

  // Track pointer drags on the root so scale recalc is deferred until the drag ends.
  useEffect(() => {
    const el = rootRef.current
    if (!el) return

    const runPendingRecalc = () => {
      if (!pendingScaleRecalcRef.current) return
      pendingScaleRecalcRef.current = false
      if (hideStageRef.current) return
      const rootEl = rootRef.current
      if (!rootEl) return
      const { width: w, height: h } = rootEl.getBoundingClientRect()
      if (!w) return
      setStageScale(stageScaleForRef.current(w, h, compactRef.current))
      requestAnimationFrame(resizeBlocklyWorkspaces)
    }

    const onDown = (event) => {
      blockDragActiveRef.current = true
      pressedFlyoutRef.current = event.target?.closest?.('.blocklyFlyout') ?? null
    }
    const onUp = () => {
      blockDragActiveRef.current = false
      runPendingRecalc()
    }

    if (!calmOn) {
      // Outside the calm screen, exactly as before: any press in the root, released anywhere.
      el.addEventListener('pointerdown', onDown)
      document.addEventListener('pointerup', onUp)
      document.addEventListener('pointercancel', onUp)
      return () => {
        el.removeEventListener('pointerdown', onDown)
        document.removeEventListener('pointerup', onUp)
        document.removeEventListener('pointercancel', onUp)
      }
    }
    // Calm screen: only a press on THIS workspace's palette or canvas (capture phase, so a block
    // dragged out of the palette counts though Blockly stops that press bubbling), ended by that
    // pointer's release or by the fail-safes in trackBlockDrags, so it can never stick.
    return trackBlockDrags(el, {
      onStart: onDown,
      onEnd: () => {
        onUp()
        // A palette opened or closed mid-drag (any number of times) gets the reveal or the close
        // fixups for the state it ends in, once the block is let go; an arrival placement that
        // waited for the drop runs too.
        const step = pendingCalmStep.take({ open: !flyoutCollapsedRef.current })
        if (step) requestAnimationFrame(() => runPendingCalmStepRef.current?.(step))
        else scheduleArrivalPlacementRef.current?.()
      },
    })
  }, [resizeBlocklyWorkspaces, pendingCalmStep, calmOn])

  // ── Signal factory ───────────────────────────────────────────────────────────
  const createSignal = useCallback(() => {
    const signal = createRunSignal()
    signal.greenFlagPressed = greenFlagPressedRef.current
    shareStage(signal, threads, inputStateRef.current, backdropNameRef)
    signal.backdrops = backdrops
    signal.onBackdropChange = (name) => {
      backdropNameRef.current = name
      setBackdropName(name)
      scheduleStageSave() // a key script's change; a green-flag run's is saved as it ends
    }
    signal.ask = asks.ask
    signal.variables = variableRuntimeRef.current // shared by every script, live
    signal.onVariablesChange = (vars) => {
      setVariableValues({ ...vars })
      variablesChanged()
      const shown = signal.variableVisibility // set by a show or hide variable block
      if (!shown) return
      signal.variableVisibility = null
      const made = showMadeVariables(createdVariablesRef.current, shown)
      if (made === createdVariablesRef.current) return
      createdVariablesRef.current = made
      setCreatedVariables(made)
      scheduleStageSave() // a key script can outlast the run whose end would have saved it
    }
    // The "stop all" block ends every script, not only the ones on this signal.
    signal.onStopAll = () => {
      stopAll()
      slowMoRef.current?.finish()
      runningRef.current = false
      setRunning(false)
    }
    signal.onBroadcast = (msg) => pushToast(msg, 'broadcast')
    // A script that threw (a bad block combination, a missing sprite or variable) once did nothing
    // at all. Say so in a toast, in plain words: a raw error means little to a young learner.
    signal.onError = () => pushToast('This script ran into a problem and stopped.', 'error', 4000)
    drawClones(signal, clonesRef, setCloneStates)
    // While a slow-mo run is going, every run (key presses, sprite clicks) goes slowly too.
    if (slowMoRef.current?.isRunning()) slowMoRef.current.attach(signal)
    return signal
  }, [backdrops])

  function clearClones() {
    threads.clones.clear()
    threads.deletedClones.clear()
    clonesRef.current = {}
    setCloneStates({})
  }

  // ── Check helpers ────────────────────────────────────────────────────────────
  const check = task?.check
  const scratchChecks = normalizeScratchChecks(check)
  // after_block_placed is handled via workspace change listener, not the run cycle.
  const hasAfterRunCheck = scratchChecks.some(isScratchAfterRunCheck)
  const hasAfterBlockPlacedCheck = scratchChecks.some((c) => c.evaluation === 'after_block_placed')
  // Every run-judged check is a run_attempted: the task is decided the moment the green flag is
  // pressed, so it is judged then rather than when the scripts finish (a forever loop never
  // does, and Stop skips the end-of-run check).
  const runAttemptedOnly = isScratchRunAttemptedOnly(scratchChecks)

  const notifyCheck = useCallback((passed, force = false, meta = {}) => {
    const suggestion = meta.suggestion ?? ''
    setCheckPassed(passed)
    setCheckAttempted(true)
    if (!force && lastCheckRef.current === passed && lastCheckSuggestionRef.current === suggestion)
      return
    lastCheckRef.current = passed
    lastCheckSuggestionRef.current = suggestion
    let workspaceStates = null
    try {
      if (BlocklyRef.current) {
        workspaceStates = {}
        // What the child added is work too: the tutor's copy (and later lessons) keep it.
        if (pendingSyncRef.current) emitWorkspaceState()
        const meta = lastEmittedStateRef.current?.__meta__
        if (meta) workspaceStates.__meta__ = meta
        addShownVariables(workspaceStates) // this run's, not the last save's
        for (const [id, ws] of Object.entries(workspaceRefs.current)) {
          workspaceStates[id] = saveWorkspace(BlocklyRef.current, ws)
        }
      }
    } catch {}
    onCheckResultRef.current?.(passed, {
      workspaceStates,
      spriteStates: { ...spriteStatesRef.current },
      suggestion,
    })
  }, [])

  // Clears any displayed check feedback — used when workspace returns to a pending state.
  function clearCheckFeedback() {
    setCheckPassed(false)
    setCheckAttempted(false)
    lastCheckRef.current = null
    lastCheckSuggestionRef.current = ''
  }

  // Each checkable workspace saved as JSON, keyed by sprite id (stillBuilding.js's input).
  function saveCheckableWorkspaceStates(sws) {
    if (!BlocklyRef.current) return null
    try {
      return Object.fromEntries(
        sws.map((sp) => [sp.id, saveWorkspace(BlocklyRef.current, sp.workspace)])
      )
    } catch {
      return null
    }
  }

  function isStillBuilding(sws) {
    const current = saveCheckableWorkspaceStates(sws)
    return !!current && isScratchStillBuilding(current, openedStatesRef.current)
  }

  // Evaluates all after_block_placed checks and updates feedback.
  // Called on every debounced workspace change when after_block_placed checks are present.
  function evaluateBlockPlacedChecks() {
    if (!BlocklyRef.current) return
    const afterBlockChecks = scratchChecks.filter(isScratchAsYouGoCheck)
    if (afterBlockChecks.length === 0) return
    const sws = filterCheckableSpriteWorkspaces(buildSpriteWorkspaces())
    const done = childDone()
    const results = afterBlockChecks.map((c) => evalSingleCheckPartial(c, sws, done))
    const completionPassed = results.every((r) => r === 'pass')
    if (completionPassed && hasAfterRunCheck) {
      // All block-placement checks pass, but there are also after_run checks (e.g. block_run)
      // that only a real Run can verify — don't declare the check attempted/passed yet.
      clearCheckFeedback()
    } else if (results.every((r) => r === 'pass')) {
      const evaluation = evaluateCheckWithCustomFeedback(
        task,
        completionPassed,
        (feedbackCheck) =>
          evalSingleCheck(feedbackCheck, sws, signalRef.current, preRunSpriteStatesRef.current),
        '',
        {},
        { feedbackTiming: FEEDBACK_TIMING.AFTER_ATTEMPT }
      )
      notifyCheck(evaluation.passed, false, { suggestion: evaluation.suggestion })
    } else if (results.some((r) => r === 'fail')) {
      // Still building (unchanged since the task opened, or a loose block): no fail, no hint,
      // no attempt logged. Passes above are never held back.
      if (isStillBuilding(sws)) {
        clearCheckFeedback()
        return
      }
      const evaluation = evaluateCheckWithCustomFeedback(
        task,
        false,
        (feedbackCheck) =>
          evalSingleCheck(feedbackCheck, sws, signalRef.current, preRunSpriteStatesRef.current),
        '',
        {},
        {
          feedbackTiming: FEEDBACK_TIMING.AFTER_ATTEMPT,
          isCompletionCheckFailed: (c) => blockPlacedCheckHasFailed(c, sws),
        }
      )
      notifyCheck(false, false, { suggestion: evaluation.suggestion })
    } else {
      clearCheckFeedback()
    }
  }
  evaluateBlockPlacedChecksRef.current = evaluateBlockPlacedChecks

  function evaluateIdleFeedback() {
    if (!BlocklyRef.current || (!task?.feedbackChecks && !task?.incorrectChecks)) return
    const sws = filterCheckableSpriteWorkspaces(buildSpriteWorkspaces())
    // Idle evaluation happens purely from editing, without a run — only after_block_placed
    // checks can be assessed here. after_run checks (e.g. block_run) need a real run and must
    // not be judged against a stale signalRef from a previous run.
    const idleChecks = scratchChecks.filter(isScratchAsYouGoCheck)
    const completionPassed =
      idleChecks.length > 0 &&
      !hasAfterRunCheck &&
      idleChecks.every((c) =>
        evalSingleCheck(c, sws, signalRef.current, preRunSpriteStatesRef.current)
      )
    if (!completionPassed && isStillBuilding(sws)) return
    const evaluation = evaluateCheckWithCustomFeedback(
      task,
      completionPassed,
      (feedbackCheck) =>
        evalSingleCheck(feedbackCheck, sws, signalRef.current, preRunSpriteStatesRef.current),
      '',
      {},
      { feedbackTiming: FEEDBACK_TIMING.ON_IDLE }
    )
    if (evaluation.feedbackResults.some((result) => result.passed)) {
      notifyCheck(evaluation.passed, true, { suggestion: evaluation.suggestion })
    }
  }
  evaluateIdleFeedbackRef.current = evaluateIdleFeedback

  // The end-of-run check: every non-manual check against the finished run's signal. Block checks
  // (after_block_placed ones too) are judged against the current blocks, so a missing block
  // can't pass just because the run-time checks did.
  function evaluateAfterRunChecks(signal) {
    const sws = filterCheckableSpriteWorkspaces(buildSpriteWorkspaces())
    const runJudgedChecks = scratchChecks.filter(isScratchRunJudgedCheck)
    const completionPassed = runJudgedChecks.every((c) =>
      evalSingleCheck(c, sws, signal, preRunSpriteStatesRef.current)
    )
    const evaluation = evaluateCheckWithCustomFeedback(
      task,
      completionPassed,
      (feedbackCheck) => evalSingleCheck(feedbackCheck, sws, signal, preRunSpriteStatesRef.current),
      '',
      {},
      { feedbackTiming: FEEDBACK_TIMING.AFTER_ATTEMPT }
    )
    notifyCheck(evaluation.passed, false, { suggestion: evaluation.suggestion })
  }

  function finishRun(signal) {
    if (!signal.stopped) {
      runningRef.current = false
      setRunning(false)
      slowMoRef.current?.finish()
      if (scratchChecks.length > 0 && hasAfterRunCheck) evaluateAfterRunChecks(signal)
    }
    scheduleStageSave()
  }

  // A run lasts until the scripts that started it and every clicked script have ended.
  async function trackRun(signal, scripts) {
    signal.pending = (signal.pending ?? 0) + 1
    try {
      await scripts
    } catch (err) {
      signal.onError?.(err)
    }
    if (--signal.pending === 0) finishRun(signal)
  }

  // ── Stop all active runs (green flag + key events) ────────────────────────────
  function stopAll() {
    if (signalRef.current) signalRef.current.stopped = true
    for (const s of keySignalsRef.current.values()) s.stopped = true
    keySignalsRef.current.clear()
    threads.stopAll()
    asks.clear()
    liveStatesRef.current.clear()
  }

  useRemoteRunTrigger(runToken, () => handleRun(), {
    enabled: !readOnly,
    onHandled: onRunTokenHandled,
  })

  // ── Run / Stop ────────────────────────────────────────────────────────────────
  // `slowMo`: 'play' (the Slow-mo button) or 'step' (Step before a run) starts a slow-mo run; it
  // is a green-flag run in every other way (checks, run_attempted, the end-of-run check).
  async function handleRun({ slowMo: slowMoStart = null } = {}) {
    if (status !== 'ready') return
    onActivityRef.current?.({
      type: 'green_flag',
      at: Date.now(),
      ...(slowMoStart ? { mode: 'slow_mo' } : {}),
    })
    stopAll()
    clearClones()
    if (slowMoStart && slowMoConfig) {
      slowMo.begin({ paused: slowMoStart === 'step' })
      if (slowMoStart === 'step') slowMo.step()
    } else {
      slowMo.cancel({ clear: true })
    }
    lastCheckRef.current = null
    lastCheckSuggestionRef.current = ''
    preRunSpriteStatesRef.current = cloneSpriteStates(spriteStatesRef.current)
    runningRef.current = true
    setRunning(true)
    setCheckAttempted(false)
    // Only the green flag counts for run_attempted (runClickedBlock and key presses don't set it).
    greenFlagPressedRef.current = true
    const signal = createSignal()
    signalRef.current = signal
    if (runAttemptedOnly) evaluateAfterRunChecks(signal)
    await trackRun(signal, runAllSprites(buildSpriteWorkspaces(), signal))
  }

  // The slow-mo buttons (only shown when task.slowMo.enabled).
  function handleSlowMoPlay() {
    if (slowMo.isRunning()) {
      slowMo.resume()
      return
    }
    handleRun({ slowMo: 'play' })
  }

  function handleSlowMoStep() {
    if (slowMo.isRunning()) {
      slowMo.step()
      return
    }
    handleRun({ slowMo: 'step' })
  }

  // A timeline card's costume picture: the sprite (or clone) whose block ran, as it was then.
  function renderSlowMoCostume(snapshot) {
    const sprite = sprites.find((sp) => sp.id === snapshot.baseSpriteId)
    const state =
      snapshot.spriteStates?.[snapshot.spriteId] ?? snapshot.cloneStates?.[snapshot.spriteId]?.state
    if (!sprite || !state) return null
    return (
      <SpriteThumb
        sprite={sprite}
        state={state}
        imageCache={imageCacheRef.current}
        assetsPath={assetsPath}
        size={28}
        imageVersion={imageVersion}
      />
    )
  }

  async function runClickedBlock(block, spriteId) {
    if (runningRef.current || statusRef.current !== 'ready') return
    onActivityRef.current?.({ type: 'block_click', at: Date.now() })
    stopAll()
    slowMoRef.current?.cancel()
    lastCheckRef.current = null
    lastCheckSuggestionRef.current = ''
    preRunSpriteStatesRef.current = cloneSpriteStates(spriteStatesRef.current)
    runningRef.current = true
    setRunning(true)
    setCheckAttempted(false)
    const signal = createSignal()
    signalRef.current = signal
    const startBlock = block.type === 'event_whenflagclicked' ? block.getNextBlock() : block
    await trackRun(signal, runBlockInContext(startBlock, buildSpriteWorkspaces(), spriteId, signal))
  }

  // Fires key-press hats concurrently with any running green-flag script. Pressing the key again
  // restarts them (see createThreads).
  async function fireKeyEvent(key) {
    if (statusRef.current !== 'ready') return
    const prev = keySignalsRef.current.get(key)
    if (prev) prev.startedRun = false // judged with the new one
    const shouldFinishRun = !runningRef.current
    if (shouldFinishRun) preRunSpriteStatesRef.current = cloneSpriteStates(spriteStatesRef.current)
    const signal = createSignal()
    signal.startedRun = shouldFinishRun
    const sws = buildSpriteWorkspaces()
    signal.done = runAllSpritesEvent(sws, 'event_whenkeypressed', signal, key).catch((err) =>
      signal.onError?.(err)
    )
    keySignalsRef.current.set(key, signal)
    // Restarted while part of a run: the run now waits for the new one.
    if (prev?.run === signalRef.current && runningRef.current) {
      trackRun(signalRef.current, joinRun(signalRef.current, signal))
    }
    await signal.done
    if (keySignalsRef.current.get(key) === signal) keySignalsRef.current.delete(key)
    if (signal.startedRun && !runningRef.current) finishRun(signal)
  }

  function handleStop() {
    onActivityRef.current?.({ type: 'stop', at: Date.now() })
    stopAll()
    // Stop keeps the timeline to look back at; Restart (Reset Stage) clears it.
    slowMo.cancel()
    clearClones()
    runningRef.current = false
    setRunning(false)
    scheduleStageSave()
  }

  function handleResetStage() {
    stopAll()
    slowMo.cancel({ clear: true })
    clearClones()
    runningRef.current = false
    setRunning(false)
    replaceVariables(variableRuntimeRef.current, {}) // before the report below
    variablesAtRef.current = Date.now()
    const reset = initSpriteStates(sprites)
    commitSpriteStates(reset)
    const defaultBackdrop = getStartingBackdropName(backdrops)
    backdropNameRef.current = defaultBackdrop
    setBackdropName(defaultBackdrop)
    setVariableValues({})
    lastCheckRef.current = null
    lastCheckSuggestionRef.current = ''
    setCheckPassed(false)
    setCheckAttempted(false)
  }

  function handleCheck() {
    const sws = filterCheckableSpriteWorkspaces(buildSpriteWorkspaces())
    const completionPassed = scratchChecks.every((c) =>
      evalSingleCheck(c, sws, signalRef.current, preRunSpriteStatesRef.current)
    )
    const evaluation = evaluateCheckWithCustomFeedback(
      task,
      completionPassed,
      (feedbackCheck) =>
        evalSingleCheck(feedbackCheck, sws, signalRef.current, preRunSpriteStatesRef.current),
      '',
      {},
      { feedbackTiming: FEEDBACK_TIMING.AFTER_ATTEMPT }
    )
    notifyCheck(evaluation.passed, true, { suggestion: evaluation.suggestion })
  }

  // ── Pointer events on canvas ─────────────────────────────────────────────────
  function handleCanvasPointerDown(event) {
    inputStateRef.current.mouseDown = true

    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) * (STAGE_W / rect.width)
    const y = (event.clientY - rect.top) * (STAGE_H / rect.height)

    // Sent immediately (not throttled) so a watcher sees the press-down moment itself,
    // not just whatever the next throttled pointermove happens to catch.
    if (!readOnly && onCursorMoveRef.current) {
      lastCursorSentRef.current = Date.now()
      onCursorMoveRef.current({
        target: 'stage',
        x: x - STAGE_W / 2,
        y: STAGE_H / 2 - y,
        down: true,
        at: lastCursorSentRef.current,
      })
    }

    // Find top-most sprite under pointer (reverse order = drawn last = on top)
    for (let i = sprites.length - 1; i >= 0; i--) {
      const sp = sprites[i]
      const state = spriteStatesRef.current[sp.id]
      if (state && hitTest(state, x, y)) {
        isDraggingRef.current = true
        dragMovedRef.current = false
        draggingSpriteIdRef.current = sp.id
        dragStartRef.current = { canvasX: x, canvasY: y, spriteX: state.x, spriteY: state.y }
        event.currentTarget.setPointerCapture(event.pointerId)
        setStageCursor(
          isSpriteStudentEditable(sp) || !respectStudentEditable ? 'grabbing' : 'default'
        )
        return
      }
    }
  }

  function handleCanvasPointerMove(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) * (STAGE_W / rect.width)
    const y = (event.clientY - rect.top) * (STAGE_H / rect.height)
    const scratchX = x - STAGE_W / 2
    const scratchY = STAGE_H / 2 - y
    inputStateRef.current.mouseX = scratchX
    inputStateRef.current.mouseY = scratchY

    // Sent unconditionally, including for the whole duration of a sprite drag below
    // (this used to sit after that drag's early `return`, so a watcher's cursor
    // dot froze at wherever the drag started — and its "down" halo along with it —
    // instead of following the drag and fading out 2s after the last update).
    if (!readOnly && onCursorMoveRef.current) {
      const now = Date.now()
      if (now - lastCursorSentRef.current >= CURSOR_THROTTLE_MS) {
        lastCursorSentRef.current = now
        onCursorMoveRef.current({
          target: 'stage',
          x: scratchX,
          y: scratchY,
          down: inputStateRef.current.mouseDown,
          at: now,
        })
      }
    }

    if (isDraggingRef.current && dragStartRef.current && draggingSpriteIdRef.current) {
      const dx = x - dragStartRef.current.canvasX
      const dy = y - dragStartRef.current.canvasY
      if (!dragMovedRef.current && Math.hypot(dx, dy) > 3) {
        dragMovedRef.current = true
        onActivityRef.current?.({
          type: 'sprite_drag',
          at: Date.now(),
          spriteId: draggingSpriteIdRef.current,
        })
      }
      if (
        respectStudentEditable &&
        !isSpriteStudentEditable(sprites.find((sp) => sp.id === draggingSpriteIdRef.current))
      )
        return
      if (dragMovedRef.current) {
        const id = draggingSpriteIdRef.current
        const newX = Math.max(-240, Math.min(240, dragStartRef.current.spriteX + dx))
        const newY = Math.max(-180, Math.min(180, dragStartRef.current.spriteY - dy))
        const updated = { ...spriteStatesRef.current[id], x: newX, y: newY }
        commitSpriteStates({ ...spriteStatesRef.current, [id]: updated })
      }
      return
    }

    let overSprite = false
    for (let i = sprites.length - 1; i >= 0; i--) {
      if (respectStudentEditable && !isSpriteStudentEditable(sprites[i])) continue
      const state = spriteStatesRef.current[sprites[i].id]
      if (state && hitTest(state, x, y)) {
        overSprite = true
        break
      }
    }
    setStageCursor(overSprite ? 'grab' : 'default')
  }

  function handleCanvasPointerUp() {
    inputStateRef.current.mouseDown = false

    if (!readOnly && onCursorMoveRef.current) {
      lastCursorSentRef.current = Date.now()
      onCursorMoveRef.current({
        target: 'stage',
        x: inputStateRef.current.mouseX,
        y: inputStateRef.current.mouseY,
        down: false,
        at: lastCursorSentRef.current,
      })
    }

    const wasDragging = isDraggingRef.current
    const wasMoved = dragMovedRef.current
    const draggedId = draggingSpriteIdRef.current
    isDraggingRef.current = false
    dragStartRef.current = null
    dragMovedRef.current = false
    draggingSpriteIdRef.current = null
    setStageCursor('default')

    if (wasDragging && !wasMoved && draggedId) {
      noteChildAction('sprite_clicked', draggedId)
      runClickScripts(draggedId)
    } else if (
      wasDragging &&
      wasMoved &&
      draggedId &&
      (!respectStudentEditable ||
        isSpriteStudentEditable(sprites.find((sp) => sp.id === draggedId)))
    ) {
      refreshSpriteToolbox(draggedId)
    }
  }

  // As in Scratch: a clicked sprite's scripts start beside whatever is running, and clicking it
  // again restarts them. Only a click while nothing runs starts (and is judged as) a new run.
  function runClickScripts(spriteId) {
    if (statusRef.current !== 'ready') return
    if (!runningRef.current) {
      lastCheckRef.current = null
      lastCheckSuggestionRef.current = ''
      const keys = [...keySignalsRef.current.values()].filter((key) => key.startedRun)
      if (!keys.length) preRunSpriteStatesRef.current = cloneSpriteStates(spriteStatesRef.current)
      runningRef.current = true
      setRunning(true)
      setCheckAttempted(false)
      signalRef.current = createSignal()
      for (const key of keys) trackRun(signalRef.current, joinRun(signalRef.current, key))
    }
    const signal = signalRef.current
    const all = buildSpriteWorkspaces()
    const own = all.filter((s) => s.id === spriteId)
    trackRun(signal, runAllSpritesEvent(own, 'event_whenthisspriteclicked', signal, null, all))
  }

  function handleCanvasPointerLeave() {
    if (!isDraggingRef.current) setStageCursor('default')
    if (!readOnly) onCursorMoveRef.current?.(null)
  }

  // ── Pointer events over the stage toolbar (green flag / stop / reset) ────────
  // A pixel offset from the toolbar's top-left, not a fraction of its width: the container
  // stretches differently per viewer while the buttons stay a fixed size at the left (the
  // collapse button is reserved but hidden in compact mode), so pixels match on every screen.
  function toolbarOffset(event) {
    const rect = stageToolbarRef.current?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height) return null
    return {
      x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
    }
  }

  function handleToolbarPointerMove(event) {
    if (readOnly || !onCursorMoveRef.current) return
    const now = Date.now()
    if (now - lastCursorSentRef.current < CURSOR_THROTTLE_MS) return
    const offset = toolbarOffset(event)
    if (!offset) return
    lastCursorSentRef.current = now
    onCursorMoveRef.current({
      target: 'toolbar',
      x: offset.x,
      y: offset.y,
      down: (event.buttons & 1) === 1,
      at: now,
    })
  }

  function handleToolbarPointerDown(event) {
    if (readOnly || !onCursorMoveRef.current) return
    const offset = toolbarOffset(event)
    if (!offset) return
    lastCursorSentRef.current = Date.now()
    onCursorMoveRef.current({
      target: 'toolbar',
      x: offset.x,
      y: offset.y,
      down: true,
      at: lastCursorSentRef.current,
    })
  }

  function handleToolbarPointerUp(event) {
    if (readOnly || !onCursorMoveRef.current) return
    const offset = toolbarOffset(event)
    if (!offset) return
    lastCursorSentRef.current = Date.now()
    onCursorMoveRef.current({
      target: 'toolbar',
      x: offset.x,
      y: offset.y,
      down: false,
      at: lastCursorSentRef.current,
    })
  }

  function handleToolbarPointerLeave() {
    if (!readOnly) onCursorMoveRef.current?.(null)
  }

  function handleAskSubmit(event) {
    event.preventDefault()
    asks.answer(askValue)
  }

  // ── Key events ────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (readOnly) return
    function onKeyDown(event) {
      // Typing into a Blockly field editor (or any other text input) fires DOM keydown events
      // on that input — those keystrokes are text, not a stage "key pressed" event, and must
      // not run whenkeypressed hats or re-evaluate after_run checks against a no-op run.
      const tag = event.target?.tagName?.toLowerCase()
      if (
        tag === 'input' ||
        tag === 'select' ||
        tag === 'textarea' ||
        event.target?.isContentEditable
      )
        return
      const key = normalizeKey(event.key)
      if (!key) return
      // Ctrl+S, Ctrl+C and the like belong to the browser and the block editor.
      if ((event.ctrlKey || event.metaKey) && /^[a-z0-9]$/.test(key)) return
      if (document.activeElement === canvasRef.current && PAGE_NAVIGATION_KEYS.has(event.key)) {
        event.preventDefault()
      }
      inputStateRef.current.keysPressed.add(key)
      fireKeyEvent(key)
    }
    function onKeyUp(event) {
      const key = normalizeKey(event.key)
      if (key) inputStateRef.current.keysPressed.delete(key)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }) // every render: a key must see the sprites there are now

  // The sprite/backdrop add pickers close on an outside click or Escape inside
  // AddPickerPopover (they're portalled, so a containment check here would miss them).

  const showManualCheck = scratchChecks.some((c) => c.evaluation === 'manual')

  // ── Sprite panel (tiles + properties) ────────────────────────────────────────
  function renderSpriteProps(compact) {
    const sp = sprites.find((x) => x.id === selectedSpriteId)
    const st = spriteStates[selectedSpriteId]
    if (!sp || !st) return null
    return (
      <div style={compact ? s.spritePropBarCompact : s.spritePropBar}>
        <PropField
          label="x"
          value={Math.round(st.x ?? 0)}
          onChange={(v) =>
            updateSpriteStateOverride(selectedSpriteId, { x: Math.max(-240, Math.min(240, v)) })
          }
          readOnly={readOnly}
          min={-240}
          max={240}
        />
        <PropField
          label="y"
          value={Math.round(st.y ?? 0)}
          onChange={(v) =>
            updateSpriteStateOverride(selectedSpriteId, { y: Math.max(-180, Math.min(180, v)) })
          }
          readOnly={readOnly}
          min={-180}
          max={180}
        />
        <PropField
          label="Direction"
          value={Math.round(st.direction ?? 90)}
          onChange={(v) => updateSpriteStateOverride(selectedSpriteId, { direction: v })}
          readOnly={readOnly}
          min={-179}
          max={180}
        />
        <PropField
          label="Size"
          value={Math.round(st.size ?? 100)}
          onChange={(v) => updateSpriteStateOverride(selectedSpriteId, { size: Math.max(1, v) })}
          readOnly={readOnly}
          min={1}
          max={1000}
        />
        <div style={s.spritePropField}>
          <span style={s.spritePropLabel}>Show</span>
          <button
            type="button"
            style={{ ...s.showHideBtn, ...(st.visible ? s.showHideBtnOn : s.showHideBtnOff) }}
            onClick={
              readOnly
                ? undefined
                : () => updateSpriteStateOverride(selectedSpriteId, { visible: !st.visible })
            }
            disabled={readOnly}
            title={st.visible ? 'Click to hide' : 'Click to show'}
          >
            {st.visible ? '👁' : '🚫'}
          </button>
        </div>
        <div style={s.spritePropField}>
          <span style={s.spritePropLabel}>Rotation</span>
          <div style={s.rotStyleGroup}>
            {ROT_STYLES.map(({ val, icon, title }) => (
              <button
                key={val}
                type="button"
                style={{
                  ...s.rotStyleBtn,
                  ...((st.rotationStyle ?? 'all around') === val ? s.rotStyleBtnActive : {}),
                }}
                onClick={
                  readOnly
                    ? undefined
                    : () => updateSpriteStateOverride(selectedSpriteId, { rotationStyle: val })
                }
                disabled={readOnly}
                title={title}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>
        {sp.costumes?.length > 1 && (
          <div style={s.spritePropField}>
            <span style={s.spritePropLabel}>Costume</span>
            <select
              style={s.costumeSelect}
              value={st.costume ?? sp.costumes[0]?.name ?? ''}
              disabled={readOnly}
              onChange={
                readOnly
                  ? undefined
                  : (e) => updateSpriteStateOverride(selectedSpriteId, { costume: e.target.value })
              }
            >
              {sp.costumes.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    )
  }

  const stageTileFull = task?.enableStageCode ? (
    <button
      key="__stage__"
      type="button"
      style={{
        ...s.spriteTile,
        ...(calmOn ? s.spriteTileCalm : null),
        ...('__stage__' === selectedSpriteId ? s.spriteTileActive : {}),
      }}
      onClick={() => setSelectedSpriteId('__stage__')}
      title="Stage scripts"
    >
      <div
        style={{
          ...(calmOn ? s.spriteTileThumbCalm : s.spriteTileThumb),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#6b7280"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
      </div>
      <span style={s.spriteTileName}>Stage</span>
    </button>
  ) : null

  const stageTileCompact = task?.enableStageCode ? (
    <button
      key="__stage__"
      type="button"
      style={{
        ...s.spriteTileCompact,
        position: 'relative',
        ...('__stage__' === selectedSpriteId ? s.spriteTileCompactActive : {}),
      }}
      onClick={() => setSelectedSpriteId('__stage__')}
      title="Stage scripts"
    >
      <div style={s.spriteTileCompactThumb}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#6b7280"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <path d="M8 21h8M12 17v4" />
        </svg>
      </div>
      <span style={s.spriteTileCompactName}>Stage</span>
      {remoteSelectedSpriteId === '__stage__' && (
        <span style={s.spriteTileLiveDot} title="Student is viewing this" />
      )}
    </button>
  ) : null

  const selectedSprite =
    selectedSpriteId && selectedSpriteId !== '__stage__'
      ? (sprites.find((sp) => sp.id === selectedSpriteId) ?? null)
      : null
  const assetTabsVisible = (showCostumesTab || showSoundsTab) && !!selectedSprite

  // + Backdrop: in the stage toolbar, or behind Sprite settings on the calm screen.
  const backdropAddControl = canAddBackdrop ? (
    <div style={s.addPickerWrap} ref={backdropAddWrapRef}>
      <button
        type="button"
        className="btn-secondary"
        style={s.resetBtn}
        onClick={() => setBackdropPickerOpen((open) => !open)}
        aria-expanded={backdropPickerOpen}
        title="Add backdrop"
      >
        + Backdrop
      </button>
      {backdropPickerOpen && (
        <AddPickerPopover
          anchorRef={backdropAddWrapRef}
          onClose={() => setBackdropPickerOpen(false)}
          style={s.addPickerPanel}
          ariaLabel="Choose a backdrop to add"
        >
          {backdropLibraryOptions.length === 0 && (
            <p style={s.addPickerEmpty}>No backdrops available</p>
          )}
          {backdropLibraryOptions.map((preset) => (
            <button
              key={preset.id}
              type="button"
              style={s.addPickerItem}
              role="option"
              onClick={() => handleAddBackdrop(preset)}
            >
              {preset.image ? (
                <img
                  src={resolveAssetFileUrl(assetsPath, preset.image)}
                  alt=""
                  style={s.addPickerThumbImg}
                  onError={(e) => {
                    e.target.style.display = 'none'
                  }}
                />
              ) : (
                <span
                  style={{
                    ...s.addPickerThumbEmoji,
                    background: preset.colour ?? '#fff',
                    borderRadius: 4,
                  }}
                />
              )}
              <span style={s.addPickerName}>{preset.name}</span>
            </button>
          ))}
        </AddPickerPopover>
      )}
    </div>
  ) : null

  // Calm screen: the sprite property row and + Backdrop fold behind one Sprite settings button,
  // which starts open when a check reads sprite properties (so the child can watch them).
  const spritePropsRow =
    selectedSpriteId !== '__stage__' && !hideSpriteProps ? renderSpriteProps(false) : null
  const calmHasSettings = calmOn && (!!spritePropsRow || !!backdropAddControl)
  const spriteSettingsStartOpen = calmSettingsStartOpen
  const tileStyle = calmOn ? { ...s.spriteTile, ...s.spriteTileCalm } : s.spriteTile
  const tileThumbStyle = calmOn ? s.spriteTileThumbCalm : s.spriteTileThumb
  const addTileStyle = calmOn ? { ...s.spriteAddTile, ...s.spriteAddTileCalm } : s.spriteAddTile

  const spriteTiles = (
    <>
      {stageTileFull}
      {selectableSprites.map((sp) => (
        <div
          key={sp.id}
          role="button"
          tabIndex={0}
          style={{ ...tileStyle, ...(sp.id === selectedSpriteId ? s.spriteTileActive : {}) }}
          onClick={() => pickSprite(sp.id)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pickSprite(sp.id)}
        >
          <div style={tileThumbStyle}>
            <SpriteThumb
              sprite={sp}
              state={spriteStates[sp.id]}
              imageCache={imageCacheRef.current}
              assetsPath={assetsPath}
              size={calmOn ? 30 : 52}
              imageVersion={imageVersion}
            />
            {!spriteStates[sp.id]?.visible && (
              <span style={s.spriteTileHiddenBadge} title="Hidden">
                👁
              </span>
            )}
          </div>
          <span style={s.spriteTileName}>{sp.name}</span>
          {!readOnly && (onRemoveSprite || (canRemoveSprite && isSpriteRemovable(sp, task))) && (
            <button
              type="button"
              className="te-sprite-remove-circle"
              onClick={(e) => {
                e.stopPropagation()
                if (onRemoveSprite) onRemoveSprite(sp.id)
                else setRemoveSpritePrompt({ id: sp.id, name: sp.name })
              }}
              disabled={sprites.length <= 1}
              title="Remove sprite"
            >
              ✕
            </button>
          )}
        </div>
      ))}
      {!readOnly && onAddSprite && (
        <button
          type="button"
          style={addTileStyle}
          onClick={onAddSprite}
          aria-label="Add sprite"
          title="Add sprite"
        >
          <span style={s.spriteAddIcon}>+</span>
          <span style={s.spriteTileName}>Add</span>
        </button>
      )}
      {canAddSprite && (
        <div style={s.addPickerWrap} ref={spriteAddWrapRef}>
          <button
            type="button"
            style={addTileStyle}
            onClick={() => setSpritePickerOpen((open) => !open)}
            aria-expanded={spritePickerOpen}
            aria-label="Add sprite"
            title="Add sprite"
          >
            <span style={s.spriteAddIcon}>+</span>
            <span style={s.spriteTileName}>Add</span>
          </button>
          {spritePickerOpen && (
            <AddPickerPopover
              anchorRef={spriteAddWrapRef}
              onClose={() => setSpritePickerOpen(false)}
              style={s.addPickerPanel}
              ariaLabel="Choose a sprite to add"
            >
              {spriteLibraryOptions.length === 0 && (
                <p style={s.addPickerEmpty}>No sprites available</p>
              )}
              {spriteLibraryOptions.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  style={s.addPickerItem}
                  role="option"
                  onClick={() => handleAddSprite(preset)}
                >
                  {preset.costumes?.[0]?.image ? (
                    <img
                      src={resolveAssetFileUrl(assetsPath, preset.costumes[0].image)}
                      alt=""
                      style={s.addPickerThumbImg}
                      onError={(e) => {
                        e.target.style.display = 'none'
                      }}
                    />
                  ) : (
                    <span style={s.addPickerThumbEmoji}>
                      {preset.costumes?.[0]?.emoji || preset.emoji || '🟢'}
                    </span>
                  )}
                  <span style={s.addPickerName}>{preset.name}</span>
                </button>
              ))}
            </AddPickerPopover>
          )}
        </div>
      )}
    </>
  )

  const spritePanelFull = (
    <div style={s.spritePanel}>
      <div style={s.spriteTileRow}>{spriteTiles}</div>
      {/* Calm: always mounted (it only hides with nothing to fold), so selecting the Stage tile
          never forgets that Sprite settings was open. */}
      {calmOn ? (
        <CalmSpriteSettings available={calmHasSettings} defaultOpen={spriteSettingsStartOpen}>
          {spritePropsRow}
          {backdropAddControl}
        </CalmSpriteSettings>
      ) : (
        spritePropsRow
      )}
      {spritePanelEditor && <div style={s.spritePanelEditor}>{spritePanelEditor}</div>}
      {spritePanelFooter && <div style={s.spritePanelFooter}>{spritePanelFooter}</div>}
    </div>
  )

  const spritePanelCompact = (
    <div style={s.spritePanelCompact}>
      <div style={s.spriteTileRowCompact}>
        {stageTileCompact}
        {selectableSprites.map((sp) => (
          <button
            key={sp.id}
            type="button"
            style={{
              ...s.spriteTileCompact,
              position: 'relative',
              ...(sp.id === selectedSpriteId ? s.spriteTileCompactActive : {}),
            }}
            onClick={() => pickSprite(sp.id)}
          >
            <div style={s.spriteTileCompactThumb}>
              <SpriteThumb
                sprite={sp}
                state={spriteStates[sp.id]}
                imageCache={imageCacheRef.current}
                assetsPath={assetsPath}
                size={24}
                imageVersion={imageVersion}
              />
            </div>
            <span style={s.spriteTileCompactName}>{sp.name}</span>
            {sp.id === remoteSelectedSpriteId && (
              <span style={s.spriteTileLiveDot} title="Student is viewing this" />
            )}
          </button>
        ))}
      </div>
      {selectedSpriteId !== '__stage__' && renderSpriteProps(true)}
    </div>
  )

  // The grey line under the stage before a check runs (none on the calm screen but the manual one).
  const checkPrompt = scratchCheckPrompt({
    calm: calmOn,
    hasChecks: scratchChecks.length > 0,
    attempted: checkAttempted,
    running,
    manual: showManualCheck,
    afterRun: hasAfterRunCheck,
    afterPlaced: hasAfterBlockPlacedCheck,
  })
  const closeFullscreen = closeStageFullscreen
  // Calm: Reset Stage is a small secondary button (beside Enlarge, or in the full-screen bar).
  const calmResetStage = (
    <button
      type="button"
      className="btn-ghost-outline"
      style={calmOn ? s.calmResetStage : s.resetBtn}
      onClick={handleResetStage}
      title="Reset the stage: put sprites back where they started"
    >
      <span aria-hidden="true">↺</span> Reset Stage
    </button>
  )

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div
      className="scratch-workspace"
      style={
        hideStage
          ? s.rootColumn
          : calmStacked
            ? calmStackedGridStyle(calmStackedLayoutNow, { aside: !!calm.aside })
            : compact
              ? s.rootCompact
              : s.root
      }
      ref={setRootNode}
    >
      {status !== 'ready' && (
        <div style={s.overlay}>
          <div style={s.centre}>
            {status === 'loading' ? (
              <p style={s.loadingText}>Getting Scratch ready…</p>
            ) : (
              <p style={s.errorText}>Scratch failed to load. Please refresh the page.</p>
            )}
          </div>
        </div>
      )}

      {variablePrompt && (
        <div style={s.modalOverlay}>
          <form
            style={s.variableModal}
            onSubmit={(e) => {
              e.preventDefault()
              submitCreateVariable(variablePrompt.value)
            }}
          >
            <label style={s.askLabel} htmlFor="scratch-new-variable-name">
              New variable name
            </label>
            <input
              id="scratch-new-variable-name"
              style={s.askInput}
              autoFocus
              value={variablePrompt.value}
              onChange={(e) => setVariablePrompt({ value: e.target.value, error: '' })}
            />
            {variablePrompt.error && <span style={s.errorText}>{variablePrompt.error}</span>}
            <div style={s.variableModalRow}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setVariablePrompt(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary" style={s.askBtn}>
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {removeSpritePrompt && (
        <div style={s.modalOverlay}>
          <div style={s.variableModal}>
            <span style={s.askLabel}>Remove {removeSpritePrompt.name}?</span>
            <span style={s.removePromptHint}>Its code and costumes will be deleted.</span>
            <div style={s.variableModalRow}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setRemoveSpritePrompt(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                style={s.askBtn}
                onClick={() => handleRemoveSprite(removeSpritePrompt.id)}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sprite panel above editor when stage is hidden and no external selector — also
          shown in the always-compact "watch one student" view (forceCompact), which has
          nowhere else to put sprite selection: it doesn't set hideStage or pass its own
          spritePanelTarget/onSpriteSelect, so without this a multi-sprite task left the
          teacher with no way to see or change which sprite's blocks they were looking at. */}
      {(hideStage || (forceCompact && (selectableSprites.length > 1 || task?.enableStageCode))) &&
        !onSpriteSelect &&
        spritePanelCompact}
      {spritePanelTarget && createPortal(spritePanelFull, spritePanelTarget)}

      {/* Blocks/Stage tab switcher — compact layouts only. Both panes below stay mounted
          regardless of which tab is active (hidden via `display:none`, not unmounted): the
          Blocks pane holds live Blockly-injected DOM the workspaces are bound to, and the
          Stage pane must keep mirroring live sprite/backdrop state for teacher live-view. */}
      {!hideStage && compact && (
        <PanelTabs
          label="Scratch panel"
          tabs={[
            { id: 'blocks', label: 'Blocks' },
            { id: 'stage', label: 'Stage' },
          ]}
          activeId={activePane}
          onChange={handleActivePaneChange}
          highlightedIds={highlightedPanes}
        />
      )}

      {/* Block editor — all workspace divs stacked, only selected one visible */}
      <div
        data-testid="scratch-blocks"
        style={{
          ...(compact
            ? { ...s.editorPane, display: activePane === 'blocks' ? 'flex' : 'none' }
            : calmStacked
              ? { ...s.editorPane, gridArea: 'blocks' }
              : s.editorPane),
          // Behind the full-screen stage: kept mounted and the same size (Blockly never re-lays
          // out), only hidden, so a highlight on a palette control points at Back instead.
          ...(showFullscreen ? { visibility: 'hidden' } : null),
        }}
      >
        <div style={calmOn && !readOnly ? s.calmEditorHeader : s.editorPaneHeader}>
          {calmOn && !readOnly && assetTab === 'code' && (
            <CalmPaletteToggle open={!flyoutCollapsed} onToggle={toggleCalmPalette} />
          )}
          {calmOn && calm.onResetBlocks && (
            <button
              type="button"
              className="btn-ghost-outline"
              style={s.calmResetBlocks}
              onClick={calm.onResetBlocks}
              title="Reset blocks to the starter blocks for this task"
            >
              Reset Blocks
            </button>
          )}
          {calm?.goal && (
            <p data-testid="scratch-goal" style={s.calmGoal} title={calm.goal}>
              {calm.goal}
            </p>
          )}
          {assetTabsVisible && (
            <div
              style={calmOn ? { ...s.assetTabs, marginLeft: 'auto' } : s.assetTabs}
              role="tablist"
              aria-label="Sprite editor"
            >
              {[
                { id: 'code', label: 'Code' },
                ...(showCostumesTab ? [{ id: 'costumes', label: 'Costumes' }] : []),
                ...(showSoundsTab ? [{ id: 'sounds', label: 'Sounds' }] : []),
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={assetTab === tab.id}
                  data-highlight-target={tab.id === 'code' ? undefined : `${tab.id}_tab`}
                  style={{ ...s.assetTab, ...(assetTab === tab.id ? s.assetTabActive : {}) }}
                  onClick={() => setAssetTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          {!calmOn && assetTab === 'code' && (
            <button
              type="button"
              onClick={() => setFlyoutCollapsed((c) => !c)}
              data-highlight-reveal={flyoutCollapsed ? 'category' : undefined}
              style={flyoutCollapsed ? s.flyoutToggleBtnOpen : s.flyoutToggleBtnHide}
              title={flyoutCollapsed ? 'Show blocks palette' : 'Hide blocks palette'}
            >
              {flyoutCollapsed ? (
                <>
                  <svg
                    aria-hidden="true"
                    width="13"
                    height="13"
                    viewBox="0 0 14 14"
                    fill="currentColor"
                  >
                    <rect x="0" y="0" width="6" height="6" rx="1" />
                    <rect x="8" y="0" width="6" height="6" rx="1" />
                    <rect x="0" y="8" width="6" height="6" rx="1" />
                    <rect x="8" y="8" width="6" height="6" rx="1" />
                  </svg>
                  Blocks
                </>
              ) : (
                '◀ Hide'
              )}
            </button>
          )}
        </div>
        <div style={s.editorPaneBody}>
          {waitingNote && <p style={s.waitingNote}>{waitingNote}</p>}
          {!!blocksInset && assetTab === 'code' && (
            <CategoryButtons
              categories={categories}
              place={categoryPlace}
              paletteOpen={!flyoutCollapsed}
              getWorkspace={() => workspaceRefs.current[selectedSpriteId]}
              watchKey={`${selectedSpriteId}-${status}`}
              onPick={jumpToCategory}
            />
          )}
          {assetTabsVisible && assetTab === 'costumes' && selectedSprite && (
            <CostumesTab
              key={selectedSprite.id}
              sprite={selectedSprite}
              currentCostume={spriteStates[selectedSprite.id]?.costume}
              readOnly={readOnly}
              canAdd={canAddCostume}
              libraryCostumes={costumeLibraryOptions}
              renderCostumeThumb={(costume) => (
                <SpriteThumb
                  sprite={selectedSprite}
                  state={{ visible: true, direction: 90, costume: costume.name }}
                  imageCache={imageCacheRef.current}
                  assetsPath={assetsPath}
                  size={44}
                  imageVersion={imageVersion}
                />
              )}
              onSelectCostume={(name) =>
                updateSpriteStateOverride(selectedSprite.id, { costume: name })
              }
              onAddCostume={(costume) => handleAddCostume(selectedSprite.id, costume)}
            />
          )}
          {assetTabsVisible && assetTab === 'sounds' && selectedSprite && (
            <SoundsTab
              key={selectedSprite.id}
              sprite={selectedSprite}
              sounds={soundsBySpriteId[selectedSprite.id] ?? DEFAULT_SPRITE_SOUNDS}
              canAdd={canAddSound}
              audioLibrary={soundLibraryOptions}
              onPreviewSound={(sound) => playScratchSound(sound)}
              onAddSound={(sound) => handleAddSound(selectedSprite.id, sound)}
            />
          )}
          {task?.enableStageCode && (
            <div
              key="__stage__"
              ref={(el) => {
                if (el) blocksDivRefs.current['__stage__'] = el
              }}
              style={{
                position: 'absolute',
                inset: blocksInset,
                visibility: selectedSpriteId === '__stage__' ? 'visible' : 'hidden',
                pointerEvents: selectedSpriteId === '__stage__' ? 'auto' : 'none',
              }}
            />
          )}
          {sprites.map((sp) => (
            <div
              key={sp.id}
              ref={(el) => {
                if (el) blocksDivRefs.current[sp.id] = el
              }}
              style={{
                position: 'absolute',
                inset: blocksInset,
                visibility: sp.id === selectedSpriteId ? 'visible' : 'hidden',
                pointerEvents: sp.id === selectedSpriteId ? 'auto' : 'none',
              }}
            />
          ))}
        </div>
      </div>

      {/* Stage + controls */}
      {!hideStage && !compact && stagePanelCollapsed && (
        <div style={s.stageRailPane} data-highlight-reveal="green_flag stop">
          <CollapsedPanelRail
            onClick={() => setStagePanelCollapsed(false)}
            label="Stage"
            direction="left"
            title="Show Stage"
            ariaLabel="Show Stage"
          />
        </div>
      )}
      {!hideStage && (compact || !stagePanelCollapsed) && (
        <div
          data-testid="scratch-stage"
          data-calm-column={calmOn && !compact ? '' : undefined}
          style={
            compact
              ? {
                  ...s.stagePane,
                  display: activePane === 'stage' ? 'flex' : 'none',
                  flexGrow: 1,
                  flexShrink: 1,
                  flexBasis: 0,
                }
              : calmOn
                ? {
                    ...s.stagePane,
                    // As wide as the stage: the toolbar and the property row wrap under it rather
                    // than widening the pane and squeezing the blocks.
                    width: `calc(${STAGE_W * stageScale + 4}px + var(--scratch-gutter, 0px))`,
                    ...(calmStacked
                      ? calmStackedStageCell(rootSize.height, calmStackedLayoutNow)
                      : null),
                  }
                : s.stagePane
          }
        >
          {/* Not drawn under the full-screen stage: its bar has its own Run, Stop and Reset, and a
              highlight must find those, not these hidden ones. */}
          {!showFullscreen && (
            <div
              ref={stageToolbarRef}
              style={calmOn ? s.calmStageToolbar : s.stageToolbar}
              onPointerMove={readOnly ? undefined : handleToolbarPointerMove}
              onPointerDown={readOnly ? undefined : handleToolbarPointerDown}
              onPointerUp={readOnly ? undefined : handleToolbarPointerUp}
              onPointerLeave={readOnly ? undefined : handleToolbarPointerLeave}
            >
              {effectiveCursor?.target === 'toolbar' && (
                <div
                  style={{ position: 'absolute', left: effectiveCursor.x, top: effectiveCursor.y }}
                >
                  <LiveCursorDot down={effectiveCursor.down} />
                </div>
              )}
              {/* The calm screen keeps the stage (and its flag) always in view: no collapse. */}
              {!calmOn && (
                <CollapseTabButton
                  onClick={() => setStagePanelCollapsed(true)}
                  direction="right"
                  title="Collapse Stage"
                  ariaLabel="Collapse Stage"
                  // Reserved (not simply omitted) in compact mode: this button toggles the
                  // side-by-side collapsible stage pane, which doesn't exist in compact's
                  // Blocks/Stage tab layout — but removing it outright shifted the green
                  // flag and every button after it left by its width, so its position no
                  // longer matched between compact and non-compact layouts.
                  style={compact ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}
                />
              )}
              {calmOn ? (
                <CalmStageControls
                  short={calmShort}
                  onRun={handleRun}
                  onStop={handleStop}
                  onEnlarge={() => setStageFullscreen(true)}
                  resetStage={calmResetStage}
                  moreItems={calm.moreItems}
                />
              ) : (
                <>
                  <button
                    type="button"
                    className="btn-ghost-outline"
                    style={s.greenFlagBtn}
                    data-highlight-target="green_flag"
                    onClick={(e) => {
                      e.currentTarget.blur()
                      handleRun()
                    }}
                    aria-label="Run"
                    title="Run green flag scripts"
                  >
                    <svg
                      aria-hidden="true"
                      xmlns="http://www.w3.org/2000/svg"
                      width="20"
                      height="20"
                      viewBox="0 0 15 15"
                    >
                      <rect x="1" y="0" width="2" height="15" rx=".5" fill="#374151" />
                      <polygon points="3,1 14,6 3,11" fill="#22c55e" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    style={s.stopFlagBtn}
                    data-highlight-target="stop"
                    onClick={handleStop}
                    aria-label="Stop"
                    title="Stop all scripts"
                  >
                    <span style={s.stopIcon} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={s.resetBtn}
                    onClick={handleResetStage}
                    title="Reset the stage: put sprites back where they started"
                  >
                    Reset Stage
                  </button>
                  {backdropAddControl}
                  {enlargeAvailable && (
                    <CalmEnlargeButton onEnlarge={() => setStageFullscreen(true)} />
                  )}
                </>
              )}
            </div>
          )}

          <CalmStageShell
            fullscreen={showFullscreen}
            onBack={closeFullscreen}
            readOnly={readOnly}
            hint={calm?.fullscreenHint ?? ''}
            controls={
              <>
                <CalmRunButton
                  onRun={() => {
                    handleRun()
                    canvasRef.current?.focus?.({ preventScroll: true })
                  }}
                  big={false}
                />
                <CalmStopButton
                  onStop={() => {
                    handleStop()
                    canvasRef.current?.focus?.({ preventScroll: true })
                  }}
                  big={false}
                />
                {calmResetStage}
              </>
            }
          >
            <div
              style={{
                ...s.stageFrame,
                width: STAGE_W * shownStageScale,
                height: STAGE_H * shownStageScale,
              }}
            >
              {variables.some((v) => v.showOnStage) && (
                <div style={s.variableMonitors}>
                  {variables
                    .filter((v) => v.showOnStage)
                    .map((v) => (
                      <div key={v.name} style={s.variableMonitor}>
                        <span style={s.variableMonitorName}>{v.name}</span>
                        <span style={s.variableMonitorValue}>
                          {(slowMoPreview ? slowMoPreview.variables : variableValues)[v.name] ?? 0}
                        </span>
                      </div>
                    ))}
                </div>
              )}
              {broadcastToasts.length > 0 && (
                <div style={s.broadcastToastStack}>
                  {broadcastToasts.map((t) => (
                    <div key={t.id} style={t.kind === 'error' ? s.errorToast : s.broadcastToast}>
                      <span style={s.broadcastToastIcon}>{t.kind === 'error' ? '⚠️' : '📢'}</span>{' '}
                      {t.message}
                    </div>
                  ))}
                </div>
              )}
              <SlowMoPreviewBanner snapshot={slowMoPreview} onBackToNow={slowMo.backToNow} />
              <canvas
                ref={canvasRef}
                width={STAGE_W * stageResolution}
                height={STAGE_H * stageResolution}
                tabIndex={readOnly ? undefined : 0}
                style={{
                  ...s.canvas,
                  width: STAGE_W * shownStageScale,
                  height: STAGE_H * shownStageScale,
                  cursor: readOnly ? 'default' : stageCursor,
                }}
                onPointerDown={readOnly ? undefined : handleCanvasPointerDown}
                onPointerMove={readOnly ? undefined : handleCanvasPointerMove}
                onPointerUp={readOnly ? undefined : handleCanvasPointerUp}
                onPointerLeave={readOnly ? undefined : handleCanvasPointerLeave}
              />
              {askPrompt && (
                <form style={s.askBox} onSubmit={handleAskSubmit}>
                  <label style={s.askLabel}>{askPrompt}</label>
                  <div style={s.askRow}>
                    <input
                      style={s.askInput}
                      value={askValue}
                      onChange={(e) => setAskValue(e.target.value)}
                      autoFocus
                    />
                    <button className="btn-primary" style={s.askBtn} type="submit">
                      OK
                    </button>
                  </div>
                </form>
              )}
              {effectiveCursor?.target === 'stage' && (
                <div
                  style={{
                    position: 'absolute',
                    left: toCanvasX(effectiveCursor.x) * shownStageScale,
                    top: toCanvasY(effectiveCursor.y) * shownStageScale,
                  }}
                >
                  <LiveCursorDot down={effectiveCursor.down} />
                </div>
              )}
            </div>
          </CalmStageShell>

          {/* Landscape phone: Correct! and Next straight under the stage (LessonTaskContent). */}
          {calmShort && !showFullscreen && calm.result}

          {slowMoConfig && !readOnly && (
            <>
              <SlowMoControls
                mode={slowMo.view.mode}
                step={slowMo.view.step}
                speed={slowMo.speed}
                disabled={status !== 'ready'}
                onPlay={handleSlowMoPlay}
                onPause={slowMo.pause}
                onStep={handleSlowMoStep}
                onRestart={handleResetStage}
                onSpeedChange={slowMo.setSpeed}
              />
              <SlowMoTimeline
                snapshots={slowMo.snapshots}
                timeline={slowMoConfig.timeline}
                capped={slowMo.capped}
                selectedIndex={slowMo.previewIndex}
                onSelect={slowMo.selectSnapshot}
                onBackToNow={slowMo.backToNow}
                renderCostume={renderSlowMoCostume}
              />
            </>
          )}
          {readOnly && slowMo.receivedLive && (
            <SlowMoMirrorStatus text={slowMoStatusText(slowMo.receivedLive)} />
          )}

          {spritePanelFull}

          <div style={s.controls}>
            {!readOnly && showManualCheck && (
              <button className="btn-secondary" style={s.checkBtn} onClick={handleCheck}>
                Check
              </button>
            )}
            {checkPrompt && <span style={s.checkNone}>{checkPrompt}</span>}
          </div>
        </div>
      )}

      {/* Calm stacked (portrait) layout: the explainer column beside the pinned stage. Last, so
          the blocks and stage panes above keep their place in the tree when it comes and goes. */}
      {calmStacked && calm.aside && (
        <div
          data-testid="scratch-calm-stacked-aside"
          style={{
            ...s.calmStackedAside,
            // Capped (the card scrolls inside), so a long card never squeezes the blocks.
            maxHeight: calmStackedLayoutNow.asideMaxHeight ?? undefined,
          }}
        >
          {calm.aside}
        </div>
      )}
    </div>
  )
}

const s = {
  // flex '1 0 auto': the stage keeps its natural height and the editor pane stretches to match,
  // instead of sibling page content squeezing both.
  // Calm screen, portrait: the stage pinned top-left with the explainer column beside it, the
  // blocks below across the whole width (calm.stacked; the grid is calmStackedGridStyle).
  calmStackedAside: {
    gridArea: 'aside',
    minWidth: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    overflow: 'hidden',
  },
  calmEditorHeader: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    padding: '6px 8px',
    borderBottom: '1px solid var(--ui-border-neutral)',
    background: '#fafafa',
    flexShrink: 0,
  },
  // Calm stage column (side by side): Run and Stop, then Enlarge and a small Reset Stage.
  calmStageToolbar: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  calmResetStage: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    padding: '4px 10px',
    fontSize: 13,
    whiteSpace: 'nowrap',
  },
  // Calm sprite tiles: smaller than the classic 52px thumbnails, still at least 44px to tap.
  spriteTileCalm: { minWidth: 52, minHeight: 52, padding: '4px 6px', gap: 2 },
  spriteTileThumbCalm: {
    width: 30,
    height: 30,
    borderRadius: 6,
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  spriteAddTileCalm: { width: 52, minHeight: 52, padding: '4px 6px', gap: 2 },
  // The folded task's goal: whatever room the row has left, never a second line.
  calmGoal: {
    flex: '1 1 0',
    minWidth: 0,
    margin: '0 0 0 8px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: 'var(--colour-primary)',
    fontSize: 15,
    fontWeight: 700,
  },
  calmResetBlocks: {
    whiteSpace: 'nowrap',
    minHeight: 44,
    padding: '6px 14px',
    fontSize: 14,
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
  },
  root: {
    display: 'flex',
    flex: '1 1 auto',
    minWidth: 0,
    minHeight: 0,
    height: '100%',
    gap: 8,
    position: 'relative',
  },
  rootColumn: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 0,
    gap: 0,
    height: '100%',
    position: 'relative',
  },
  // Compact layout: Blocks/Stage tab bar on top, one full-width pane below (see `compact`).
  rootCompact: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 auto',
    minWidth: 0,
    minHeight: 0,
    height: '100%',
    gap: 8,
    position: 'relative',
  },
  overlay: { position: 'absolute', inset: 0, zIndex: 10, background: '#f5f5f5', borderRadius: 8 },
  editorPane: {
    flex: '1 1 420px',
    minWidth: 0,
    border: '1px solid var(--ui-border-neutral)',
    borderRadius: 8,
    overflow: 'hidden',
    background: '#F9F9F9',
    display: 'flex',
    flexDirection: 'column',
  },
  editorPaneHeader: {
    display: 'flex',
    alignItems: 'center',
    height: 30,
    padding: '0 6px',
    borderBottom: '1px solid var(--ui-border-neutral)',
    background: '#fafafa',
    flexShrink: 0,
  },
  // isolation keeps the Costumes/Sounds panel's raised z-index inside this pane.
  editorPaneBody: { flex: 1, minHeight: 0, position: 'relative', isolation: 'isolate' },
  waitingNote: { position: 'absolute', right: 12, top: 4, zIndex: 80, margin: 0, fontSize: 13 },
  assetTabs: { display: 'flex', gap: 2, marginRight: 8 },
  assetTab: {
    padding: '3px 10px',
    fontSize: '0.78rem',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    border: '1px solid transparent',
    borderRadius: 6,
    background: 'transparent',
    color: 'var(--colour-muted)',
    cursor: 'pointer',
  },
  assetTabActive: {
    background: '#fff',
    borderColor: 'var(--ui-border-neutral-strong)',
    color: 'var(--colour-text)',
  },
  flyoutToggleBtnOpen: {
    padding: '4px 10px',
    fontSize: '0.8rem',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    border: '2px solid var(--colour-primary)',
    borderRadius: 6,
    background: 'var(--colour-primary)',
    cursor: 'pointer',
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    boxShadow: '0 1px 4px rgba(0,0,0,0.15)',
  },
  flyoutToggleBtnHide: {
    padding: '4px 10px',
    fontSize: '0.8rem',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    border: '2px solid var(--colour-primary)',
    borderRadius: 6,
    background: 'transparent',
    cursor: 'pointer',
    color: 'var(--colour-primary)',
    display: 'flex',
    alignItems: 'center',
    gap: 5,
  },
  // The compact variant overrides these with flexGrow/flexShrink/flexBasis longhands
  // rather than `flex: 1`: mixing the shorthand onto a style that already sets flexShrink
  // made React warn about removing a style property during rerender on every transition.
  stagePane: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    flexShrink: 0,
    minWidth: STAGE_W * MIN_STAGE_SCALE,
    minHeight: 0,
    overflow: 'auto',
  },
  stageRailPane: {
    width: 44,
    minWidth: 44,
    display: 'flex',
    flexDirection: 'column',
    flexShrink: 0,
  },
  stageToolbar: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
    flexWrap: 'wrap',
  },
  canvas: {
    display: 'block',
    width: STAGE_W,
    height: STAGE_H,
    border: '1px solid var(--ui-border-neutral)',
    borderRadius: 8,
  },
  stageFrame: { position: 'relative', width: STAGE_W, height: STAGE_H },
  // ── Sprite panel (full, below stage) ─────────────────────────────────────────
  spritePanel: { display: 'flex', flexDirection: 'column', gap: 6, padding: '6px 0 2px' },
  spriteTileRow: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  spriteTile: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
    padding: '6px 8px',
    border: '2px solid var(--ui-border-neutral)',
    borderRadius: 8,
    background: '#fff',
    cursor: 'pointer',
    fontFamily: 'var(--font-body)',
    transition: 'border-color 0.12s, background 0.12s',
    position: 'relative',
  },
  spriteTileActive: { borderColor: 'var(--colour-primary)', background: '#f3eeff' },
  spriteTileThumb: {
    width: 52,
    height: 52,
    borderRadius: 6,
    overflow: 'hidden',
    background: '#f8f8f8',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  spriteTileHiddenBadge: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 18,
    background: 'rgba(0,0,0,0.35)',
    borderRadius: 6,
  },
  spriteTileName: {
    fontSize: '0.72rem',
    fontWeight: 600,
    color: 'var(--colour-text)',
    maxWidth: 64,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  spriteAddTile: {
    width: 70,
    minHeight: 82,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: '6px 8px',
    border: '2px dashed var(--colour-primary)',
    borderRadius: 8,
    background: '#fff',
    cursor: 'pointer',
    fontFamily: 'var(--font-body)',
    color: 'var(--colour-primary)',
  },
  spriteAddIcon: { fontSize: '1.5rem', lineHeight: 1, fontWeight: 500 },
  // ── Student "Add sprite"/"Add backdrop" pickers ──────────────────────────────
  addPickerWrap: { position: 'relative' },
  // Position, size and scrolling come from AddPickerPopover (portalled, viewport-clamped).
  addPickerPanel: {
    display: 'flex',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    gap: 6,
    padding: 8,
    background: '#fff',
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(0,0,0,0.16)',
  },
  addPickerEmpty: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    color: 'var(--colour-muted-soft)',
    margin: 0,
  },
  addPickerItem: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
    width: 64,
    padding: '4px 4px 6px',
    border: '1px solid var(--ui-border-neutral)',
    borderRadius: 6,
    background: '#fff',
    cursor: 'pointer',
    fontFamily: 'var(--font-body)',
  },
  addPickerThumbImg: { width: 32, height: 32, objectFit: 'contain' },
  addPickerThumbEmoji: {
    width: 32,
    height: 32,
    fontSize: 22,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPickerName: {
    fontSize: '0.68rem',
    fontWeight: 600,
    color: 'var(--colour-text)',
    maxWidth: 58,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  // ── "Make a Variable" modal ──────────────────────────────────────────────────
  modalOverlay: {
    position: 'absolute',
    inset: 0,
    zIndex: 30,
    background: 'rgba(15,23,42,0.35)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  variableModal: {
    display: 'grid',
    gap: 8,
    width: 260,
    padding: 16,
    background: '#fff',
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 10,
    boxShadow: '0 12px 32px rgba(0,0,0,0.22)',
  },
  variableModalRow: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  removePromptHint: {
    fontFamily: 'var(--font-body)',
    fontSize: 12,
    color: 'var(--colour-text-muted)',
  },
  spritePropBar: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
    alignItems: 'center',
    padding: '4px 2px',
    borderTop: '1px solid var(--ui-border-neutral)',
  },
  spritePanelEditor: { paddingTop: 10, borderTop: '1px solid var(--ui-border-neutral)' },
  spritePanelFooter: { paddingTop: 8 },
  spritePropField: { display: 'flex', flexDirection: 'column', gap: 2 },
  spritePropLabel: {
    fontSize: '0.65rem',
    fontWeight: 700,
    color: 'var(--colour-muted)',
    fontFamily: 'var(--font-body)',
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
  },
  spritePropInput: {
    width: 58,
    padding: '3px 5px',
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 5,
    fontFamily: 'var(--font-body)',
    fontSize: '0.8rem',
    color: 'var(--colour-text)',
    textAlign: 'center',
    background: '#fff',
  },
  showHideBtn: {
    width: 30,
    height: 26,
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 5,
    cursor: 'pointer',
    fontSize: 14,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#fff',
    transition: 'background 0.1s',
  },
  showHideBtnOn: { background: '#f0fdf4', borderColor: '#86efac' },
  showHideBtnOff: { background: '#fef2f2', borderColor: '#fca5a5', opacity: 0.7 },
  rotStyleGroup: { display: 'flex', gap: 2 },
  rotStyleBtn: {
    width: 26,
    height: 26,
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 13,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: '#fff',
    fontFamily: 'var(--font-body)',
    transition: 'background 0.1s, border-color 0.1s',
  },
  rotStyleBtnActive: {
    background: '#ede9fe',
    borderColor: 'var(--colour-primary)',
    color: 'var(--colour-primary)',
  },
  costumeSelect: {
    padding: '3px 5px',
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 5,
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    color: 'var(--colour-text)',
    background: '#fff',
    cursor: 'pointer',
  },
  // ── Sprite panel compact (hideStage mode) ─────────────────────────────────────
  spritePanelCompact: {
    display: 'flex',
    flexDirection: 'column',
    borderBottom: '1px solid var(--ui-border-neutral)',
    background: '#fafafa',
    flexShrink: 0,
  },
  spriteTileRowCompact: { display: 'flex', gap: 5, flexWrap: 'wrap', padding: '5px 8px' },
  spriteTileCompact: {
    display: 'flex',
    alignItems: 'center',
    gap: 5,
    padding: '3px 8px 3px 4px',
    border: '2px solid var(--ui-border-neutral)',
    borderRadius: 16,
    background: '#fff',
    cursor: 'pointer',
    fontFamily: 'var(--font-body)',
    transition: 'border-color 0.12s, background 0.12s',
  },
  spriteTileCompactActive: { borderColor: 'var(--colour-primary)', background: '#f3eeff' },
  spriteTileCompactThumb: {
    width: 24,
    height: 24,
    borderRadius: 4,
    overflow: 'hidden',
    background: '#f0f0f0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spriteTileCompactName: {
    fontSize: '0.78rem',
    fontWeight: 600,
    color: 'var(--colour-text)',
    maxWidth: 72,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  spriteTileLiveDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: '50%',
    background: '#22c55e',
    border: '2px solid #fff',
    boxShadow: '0 0 0 1px rgba(34,197,94,0.5)',
  },
  spritePropBarCompact: {
    display: 'flex',
    gap: 6,
    flexWrap: 'wrap',
    alignItems: 'center',
    padding: '4px 8px 6px',
    borderTop: '1px solid var(--ui-border-neutral)',
  },
  variableMonitors: VARIABLE_MONITORS,
  variableMonitor: {
    display: 'flex',
    alignItems: 'center',
    gap: 0,
    background: 'rgba(255,140,26,0.92)',
    borderRadius: 4,
    overflow: 'hidden',
    boxShadow: '0 1px 4px rgba(0,0,0,0.18)',
    fontFamily: 'var(--font-body)',
    fontSize: '0.7rem',
    fontWeight: 700,
  },
  variableMonitorName: { padding: '2px 6px', color: '#fff', background: 'rgba(0,0,0,0.18)' },
  variableMonitorValue: { padding: '2px 6px', color: '#fff', minWidth: 24, textAlign: 'right' },
  broadcastToastStack: {
    position: 'absolute',
    top: 8,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    alignItems: 'center',
    zIndex: 6,
    pointerEvents: 'none',
  },
  broadcastToast: {
    background: 'rgba(255, 171, 25, 0.96)',
    color: '#fff',
    padding: '4px 14px',
    borderRadius: 20,
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    fontWeight: 700,
    boxShadow: '0 2px 8px rgba(0,0,0,0.22)',
    whiteSpace: 'nowrap',
    animation: 'scratch-toast-in 0.18s ease',
  },
  errorToast: {
    background: 'rgba(220, 38, 38, 0.96)',
    color: '#fff',
    padding: '4px 14px',
    borderRadius: 20,
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    fontWeight: 700,
    boxShadow: '0 2px 8px rgba(0,0,0,0.22)',
    whiteSpace: 'nowrap',
    animation: 'scratch-toast-in 0.18s ease',
  },
  broadcastToastIcon: { fontSize: '0.75rem' },
  askBox: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    display: 'grid',
    gap: 8,
    padding: 10,
    background: '#fff',
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 8,
    boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
  },
  askLabel: {
    fontFamily: 'var(--font-body)',
    fontSize: 13,
    fontWeight: 700,
    color: 'var(--colour-text)',
  },
  askRow: { display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 },
  askInput: {
    minWidth: 0,
    padding: '8px 10px',
    border: '1px solid var(--ui-border-neutral-strong)',
    borderRadius: 6,
    fontFamily: 'var(--font-body)',
    fontSize: 14,
  },
  askBtn: { padding: '8px 12px', fontSize: 13, borderRadius: 6 },
  controls: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  greenFlagBtn: {
    width: 44,
    height: 36,
    padding: 0,
    minWidth: 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderColor: 'var(--colour-muted-soft)',
  },
  stopFlagBtn: {
    width: 44,
    height: 36,
    padding: 0,
    minWidth: 44,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ef4444',
    borderColor: '#dc2626',
    color: '#fff',
  },
  stopIcon: { width: 14, height: 14, display: 'inline-block', background: '#fff', borderRadius: 2 },
  resetBtn: { padding: '8px 14px', fontSize: 14 },
  checkBtn: { padding: '10px 20px', fontSize: 15 },
  centre: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    padding: 32,
  },
  loadingText: { fontFamily: 'var(--font-body)', color: 'var(--colour-text)', fontSize: '1rem' },
  errorText: { fontFamily: 'var(--font-body)', color: '#ef4444', fontSize: '1rem' },
  checkNone: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.85rem',
    color: 'var(--colour-muted-soft)',
  },
}
