import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import SplitPane from '../../shared/SplitPane'
import { useIsTouchDevice } from '../../shared/useIsTouchDevice'
import { useKeyboardInset } from '../../shared/resultPane/useKeyboardInset.js'
import OutputPanel from '../../app/components/OutputPanel'
import PythonEditor from '../python/PythonEditor.jsx'
import {
  COMPONENT_DESCRIPTIONS,
  COMPONENT_LABELS,
  COMPONENT_TYPES,
  DEFAULT_MICROPYTHON_CODE,
  WIRE_COLORS,
  circuitHasShort,
  cloneCircuit,
  getComponentState,
  getMicrocontrollerCode,
  getShortCircuitPath,
  getWireCurrentDirection,
  getWireColorForPins,
  getWireState,
  isMicrocontrollerSignalPin,
  makeNextGpioPinName,
  makeComponent,
  normalizeGpioPinName,
  normalizeMicrocontrollerPins,
  normalizeAvailableComponents,
  pinRef,
} from './circuit'
import { ComponentBody, LockGlyph, PaletteGlyph } from './ComponentArt.jsx'
import {
  BOARD_PAD,
  GRID_X,
  GRID_Y,
  PART_H,
  PART_W,
  boardMetrics,
  clampPartPosition,
  componentAnchorOffset,
  componentDimensions,
  normalizeRotation,
  partPoint,
  pinHandleStyle,
  pinOffset,
  pinPointOn,
} from './boardGeometry'
import { firstBrokenLamp, followToBreak } from './breakGlow'
import { BreakGlow, FollowLine, FollowedWire } from './FollowOverlay.jsx'
import { followPartStyle, followWireStyle } from './followPath'
import Inspector from './Inspector.jsx'
import { PopCard, PopPuff, SafeLine } from './LedPop.jsx'
import TidyButton from './TidyButton.jsx'
import { useLedPop } from './useLedPop'
import { useTidyBoard } from './useTidyBoard'
import { addWireHops } from './wireHops'
import { directWirePath, routeBoardWires } from './wireRouting'
import { PART_BORDER, PART_LIVE, SELECTION_COLOUR, SHORT_COLOUR, s } from './workspaceStyles'

const PALETTE = COMPONENT_TYPES.map((type) => [type, COMPONENT_LABELS[type] ?? type])

const PIN_SNAP_RADIUS = 34
// How far (screen px) a press may move and still count as a tap on a part.
const TAP_SLOP_PX = 8
const CONTROL_SLIDE_RANGE_PX = 64
// Semantic colours from docs/UI_STYLE_GUIDE.md. Everything else in this file's chrome

const HIDDEN_EDGE_HOLE_ROWS = 1
const BOARD_SCALE_MIN = 0.3
const BOARD_SCALE_MAX = 1.5
const BOARD_SCALE_STEP = 0.1
// Breathing room kept around the board when auto-fitting it to the pane.
const BOARD_FIT_MARGIN = 40

// On a touch screen the auto-fit never goes below this: at 57% (a full 20x14 board in a tablet
// pane) the pins were a few pixels across, too small to wire with a finger (HSC Audit 09). The
// board scrolls and pans instead, and Fit / − still zoom further out on request.
export const TOUCH_FIT_MIN_SCALE = 0.85

function clampBoardScale(value) {
  return Math.min(BOARD_SCALE_MAX, Math.max(BOARD_SCALE_MIN, Math.round(value * 100) / 100))
}

// The auto-fit zoom: the largest scale (never past 100%) at which the board fits the space,
// floored at `minScale` (TOUCH_FIT_MIN_SCALE on touch screens). Null when there is no space yet.
export function boardFitScale({
  availableWidth,
  availableHeight,
  boardWidth,
  boardHeight,
  minScale = 0,
}) {
  if (availableWidth <= 0 || availableHeight <= 0) return null
  const fit = Math.min(1, availableWidth / boardWidth, availableHeight / boardHeight)
  return clampBoardScale(Math.max(fit, minScale))
}

export default function ElectronicsWorkspace({
  circuit,
  onChange,
  readOnly = false,
  showCodeTab = false,
  code = '',
  onCodeChange,
  onRunMicroPython,
  onStopMicroPython,
  onCheck,
  onReset,
  output = '',
  runStatus = null,
  running = false,
  checkPassed = false,
  title = 'Breadboard',
  availableComponents = null,
  setupMode = false,
  boardKey, // whose board this is: a new one opens with nothing lit or selected
  activeTab,
  onTabChange,
  highlightedTabs,
  forcedTab,
  forcedTabToken,
  onActivity,
  isInSandbox,
  // Forced-live viewers follow the broadcast source's output fold continuously, as in
  // python/StudentWorkspace.jsx (publishOutputCollapsed, useTeacherLivePublish.js);
  // null/undefined means "not forced", so the local toggle applies.
  forcedOutputCollapsed = null,
  onOutputCollapsedChange,
  // The task allows Python block brackets in the code tab (see PythonEditor.jsx).
  showBlocks = true,
  // More OutputPanel props: the student's input() box, or the tutor's read-only mirror of it.
  outputProps = null,
  // false: the caller shows the output itself (a shared snapshot), so no Output panel or rail.
  showOutput = true,
  // A phone (useIsMobile): the Output goes under the board instead of beside it.
  isMobile = false,
  // The task's 💡 line hints for the MicroPython tab (getTaskLineHintSets), or null.
  lineHints = null,
  // Tutor code highlights on the MicroPython tab (PythonEditor props: teacherHighlights etc.).
  editorHighlights = null,
  // onCodeShownChange(shown): the MicroPython tab is on screen (the tutor's highlight bar shows).
  onCodeShownChange,
  // Locked lines on the MicroPython tab (the task's lock sets, getTaskLockSets), or null.
  lockedLines = null,
  // Above the MicroPython editor: the student's "What to change" box (the task's copyCode, a
  // CopyCodePanel from StudentWorkspace), or null.
  codeTop = null,
  // The task's ledBurnout: an LED with no resistor in its loop goes pop (useLedPop.js). `popUndo`:
  // the child's own screen, so its card has the "Undo that wire" button.
  ledBurnout = false,
  popUndo = false,
  // The last Check Circuit did not pass: a press that fails shows where a dark lamp's loop stops.
  checkFailed = false,
}) {
  const boardRef = useRef(null)
  const boardWrapRef = useRef(null)
  const panRef = useRef(null)
  // Auto-fit follows the board until the student takes control of the zoom themselves.
  const userSetZoomRef = useRef(false)
  const [tab, setTab] = useState('breadboard')
  // Nothing selected at first for a student: the inspector is a 230px column, and opening it on
  // the first part by itself hid the lamps and motor at laptop sizes (Mini Electronics trial,
  // 21 Dec 2026). Setup (the Builder and the sandbox-starter modal) still opens on the first part.
  const [selectedId, setSelectedId] = useState(() =>
    setupMode ? (circuit.components[0]?.id ?? null) : null
  )
  const [selectedWireId, setSelectedWireId] = useState(null)
  const [drag, setDrag] = useState(null)
  const [isPanning, setIsPanning] = useState(false)
  const [wireColor, setWireColor] = useState('auto')
  const [boardScale, setBoardScale] = useState(1)
  const isTouchDevice = useIsTouchDevice()
  const stacked = isMobile && showOutput
  // An on-screen keyboard over the Output (Python's useKeyboardInset): pad it into view. Used by
  // the stacked layout and, through --elec-kb, the upright-tablet one in index.css.
  const [keyboardInsetRef, keyboardInset] = useKeyboardInset({ enabled: showOutput })
  // Mirrors `hasCodeTab` below, not `showCodeTab`: a task whose Micro Controller comes
  // from the circuit rather than `task.microcontroller.enabled` still gets the MicroPython
  // tab, so it should get the output panel open alongside it.
  const [localOutputCollapsed, setLocalOutputCollapsed] = useState(
    () =>
      !(showCodeTab || circuit.components.some((component) => component.type === 'microcontroller'))
  )
  const outputCollapsed = forcedOutputCollapsed ?? localOutputCollapsed
  function setOutputCollapsed(next) {
    setLocalOutputCollapsed((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next
      onOutputCollapsedChange?.(resolved)
      return resolved
    })
  }
  // Printing, a crash or each new input() opens the Output (as for Turtle); read-only never publishes.
  const isAsking = outputProps?.inputPrompt != null
  const hasOutput = !!output?.trim() || runStatus === 'error'
  const openOutputRef = useRef(null)
  openOutputRef.current = () => {
    if (!localOutputCollapsed || forcedOutputCollapsed != null) return
    if (!readOnly || !onOutputCollapsedChange) setOutputCollapsed(false)
  }
  useEffect(() => {
    if (isAsking || hasOutput) openOutputRef.current()
  }, [isAsking, hasOutput]) // on a change only: a child's Hide holds
  const selectedTab = activeTab ?? tab
  const selected = circuit.components.find((c) => c.id === selectedId) ?? null
  // "Fixed" locks a part's structure for students; setup mode still edits it freely.
  const selectedStructureLocked = Boolean(selected?.locked) && !setupMode
  const selectedWire = circuit.wires.find((wire) => wire.id === selectedWireId) ?? null
  const activeMicrocontroller =
    circuit.components.find((component) => component.type === 'microcontroller') ?? null
  const hasCodeTab = showCodeTab || Boolean(activeMicrocontroller)
  const microPythonCode = activeMicrocontroller ? getMicrocontrollerCode(circuit) : code
  // The calm key row picks its main keys from the code the tab opened with (steady as they type).
  const [keyCode] = useState(() => microPythonCode ?? '')
  const paletteTypes = useMemo(
    () => normalizeAvailableComponents(availableComponents),
    [availableComponents]
  )
  const hasPalette = paletteTypes.length > 0
  // The inspector is the palette column's opposite number: it was holding 230px open on
  // every board to display the words "No selection".
  const hasInspector = !!(selected || selectedWire)
  const board = boardMetrics(circuit)
  const { rows: boardRows, cols: boardCols, width: boardWidth, height: boardHeight } = board
  const { gridWidth: boardGridWidth, gridHeight: boardGridHeight } = board
  const clampComponentPosition = (position, part) => clampPartPosition(position, part, board)
  const componentPoint = (part) => partPoint(part, board)
  const pinPoint = (ref) => pinPointOn(circuit, ref, board)
  // Popped LEDs. The board is drawn as if they were out of it: no light, and no moving dots.
  const changedRef = useRef(null) // the board last changed by hand here
  const pop = useLedPop(circuit, {
    enabled: ledBurnout && !setupMode,
    boardKey,
    canPuff: readOnly || running || changedRef.current === boardKey,
  })
  const poppedKey = pop.ids.join()
  const live = useMemo(() => {
    const out = poppedKey.split(',')
    return { ...circuit, components: circuit.components.filter(({ id }) => !out.includes(id)) }
  }, [circuit, poppedKey])
  const selectedWireState = selectedWire ? getWireState(live, selectedWire) : null
  const [drawnWires, setDrawnWires] = useState([]) // by hand on this screen, oldest first
  const undoableWire = popUndo && !readOnly && drawnWires.filter((id) => pop.wires.has(id)).at(-1)
  function undoPoppedWire() {
    setFollowId(null)
    setSelectedWireId(null)
    update({ ...circuit, wires: circuit.wires.filter(({ id }) => id !== undoableWire) })
  }
  // The other device counts existed only for the status strip; the buzzer tone is the one
  // thing still driven by a live count.
  const buzzersOn = useMemo(
    () =>
      live.components.filter((c) => c.type === 'buzzer' && getComponentState(live, c.id).on).length,
    [live]
  )
  const hasShort = useMemo(() => circuitHasShort(circuit), [circuit])
  // Only walked when there is actually a short, so the common case stays a cheap boolean.
  const shortPath = useMemo(
    () => (hasShort ? getShortCircuitPath(circuit) : { wireIds: [], componentIds: [] }),
    [hasShort, circuit]
  )
  const shortedWireIds = useMemo(() => new Set(shortPath.wireIds), [shortPath])
  const shortedComponentIds = useMemo(() => new Set(shortPath.componentIds), [shortPath])

  // A tapped part's wires and path light up and the rest fades (not on the Builder's setup board).
  // Apart from the selection: closing the panel leaves the path lit on the full-width board.
  // A dark lamp shows where its loop stops: when tapped, or after a Check that failed on this board.
  const [tappedId, setTappedId] = useState(null)
  const [checkedBoard, setCheckedBoard] = useState(null)
  const brokenLamp = useMemo(
    () => (checkFailed && checkedBoard === circuit ? firstBrokenLamp(circuit) : null),
    [checkFailed, checkedBoard, circuit]
  )
  const followId = tappedId ?? brokenLamp
  const follow = useMemo(
    () => (setupMode ? null : followToBreak(circuit, followId)),
    [setupMode, circuit, followId]
  )
  function setFollowId(id) {
    setTappedId(id)
    setCheckedBoard(null)
    pop.clearSafe()
  }
  // The card stays while there is a wire to undo: a button's loop is only live while it is held.
  const showPop =
    (pop.ids.length > 0 || Boolean(undoableWire)) && (!follow || pop.popped.includes(followId))
  const [litOn, setLitOn] = useState(boardKey)
  if (litOn !== boardKey) {
    setLitOn(boardKey)
    setFollowId(null)
    setSelectedId(null)
    setSelectedWireId(null)
  }
  const pressRef = useRef(null) // the last press on the board: what was lit, and if on a control

  // The child's own board, or the tutor's copy while they edit it; not a read-only or setup board.
  const tidy = useTidyBoard(circuit, update, !readOnly && !setupMode)

  function selectTab(nextTab) {
    if (activeTab == null) setTab(nextTab)
  }

  // Scale the board down until it fits the pane, never past 100%. A 20x14 board in a
  // squeezed classroom pane used to open at 100% with both scrollbars, so a student had
  // to scroll to see a circuit that would comfortably fit at 80%. Zooming in past natural
  // size is deliberately not done - parts would read larger here than in any other task.
  function computeFitScale() {
    const pane = boardWrapRef.current
    if (!pane) return null
    // The Fit button: the whole board, even on a touch screen.
    return boardFitScale({
      availableWidth: pane.clientWidth - BOARD_FIT_MARGIN,
      availableHeight: pane.clientHeight - BOARD_FIT_MARGIN,
      boardWidth,
      boardHeight,
    })
  }

  function fitBoardToPane() {
    const scale = computeFitScale()
    if (scale != null) setBoardScale(scale)
    userSetZoomRef.current = 'fit' // the whole board: no touch floor on refits
  }

  function setZoomManually(next) {
    userSetZoomRef.current = true
    setBoardScale(next)
  }

  // Reports the tab actually on screen, including its initial value and changes driven by
  // the controlled `activeTab` prop (teacher-live), not just local clicks.
  useEffect(() => {
    onTabChange?.(selectedTab)
  }, [selectedTab, onTabChange])
  // Before paint (no bar flash on the Breadboard tab); null on unmount (e.g. a Turtle task next).
  const codeShown = selectedTab === 'code' && hasCodeTab
  useLayoutEffect(() => {
    onCodeShownChange?.(codeShown)
    return () => onCodeShownChange?.(null)
  }, [codeShown, onCodeShownChange])

  // Fit the board to the pane on load, and keep it fitted as the pane resizes - the
  // explainer opening and closing changes the available width substantially. Stops as
  // soon as the student sets a zoom themselves, until they press Fit again.
  useEffect(() => {
    if (selectedTab !== 'breadboard') return undefined
    const pane = boardWrapRef.current
    if (!pane) return undefined

    function applyFit() {
      pane.querySelector('[data-component=true]')?.scrollIntoView?.({ block: 'nearest' })
      if (userSetZoomRef.current === true) return
      const scale = boardFitScale({
        availableWidth: pane.clientWidth - BOARD_FIT_MARGIN,
        availableHeight: pane.clientHeight - BOARD_FIT_MARGIN,
        boardWidth,
        boardHeight,
        minScale: isTouchDevice && !userSetZoomRef.current ? TOUCH_FIT_MIN_SCALE : 0,
      })
      if (scale != null) setBoardScale(scale)
    }

    applyFit()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(applyFit)
    observer.observe(pane)
    return () => observer.disconnect()
  }, [selectedTab, boardWidth, boardHeight, isTouchDevice])

  // Teacher "force switch tab" — a one-time jump to Breadboard or MicroPython, applied via
  // the same local `tab` state a manual click would use (not the persistent `activeTab`
  // controlled prop used for live-mirroring), so the student stays free to switch away
  // again right after. Guarded by forcedTabToken (the command's pushedAt) so the same
  // token never re-applies on an unrelated re-render, and skipped entirely while
  // `activeTab` is actively controlling the tab (teacher live view).
  const lastForcedTabTokenRef = useRef(null)
  useEffect(() => {
    if (
      activeTab != null ||
      !forcedTab ||
      forcedTabToken == null ||
      lastForcedTabTokenRef.current === forcedTabToken
    )
      return
    lastForcedTabTokenRef.current = forcedTabToken
    setTab(forcedTab)
  }, [activeTab, forcedTab, forcedTabToken])

  useEffect(() => {
    if (buzzersOn === 0 || typeof window === 'undefined') return undefined
    const AudioContext = window.AudioContext ?? window.webkitAudioContext
    if (!AudioContext) return undefined

    let context
    let oscillator
    let gain
    try {
      context = new AudioContext()
      oscillator = context.createOscillator()
      gain = context.createGain()
      oscillator.type = 'square'
      oscillator.frequency.value = 150
      gain.gain.value = 0.035
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start()
      context.resume?.().catch(() => {})
    } catch {
      return undefined
    }

    return () => {
      try {
        gain.gain.setTargetAtTime(0, context.currentTime, 0.015)
        oscillator.stop(context.currentTime + 0.04)
        window.setTimeout(() => context.close?.(), 80)
      } catch {}
    }
  }, [buzzersOn])

  function update(next) {
    if (readOnly) return
    changedRef.current = boardKey
    onChange?.(cloneCircuit(next))
  }

  function clampPosition(position) {
    return {
      row: Math.min(boardRows, Math.max(1, position.row)),
      col: Math.min(boardCols, Math.max(1, position.col)),
    }
  }

  function boardPoint(event) {
    const rect = boardRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: (event.clientX - rect.left) / boardScale,
      y: (event.clientY - rect.top) / boardScale,
    }
  }

  function handleBoardWheel(event) {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    setZoomManually((prev) =>
      clampBoardScale(prev + (event.deltaY < 0 ? BOARD_SCALE_STEP : -BOARD_SCALE_STEP))
    )
  }

  function positionFromPoint(point, offset = { x: PART_W / 2, y: PART_H / 2 }, component = null) {
    const anchor = component ? componentAnchorOffset(component) : { x: offset.x, y: offset.y }
    const position = {
      col: Math.round((point.x - offset.x + anchor.x - BOARD_PAD) / GRID_X) + 1,
      row: Math.round((point.y - offset.y + anchor.y - BOARD_PAD) / GRID_Y) + 1,
    }
    return component ? clampComponentPosition(position, component) : clampPosition(position)
  }

  function addComponent(type, position) {
    if (!paletteTypes.includes(type)) return
    const count = circuit.components.filter((c) => c.type === type).length + 1
    const next = cloneCircuit(circuit)
    const fallback = {
      row: 2 + (count % Math.max(1, boardRows - 2)),
      col: 3 + (count % Math.max(1, boardCols - 4)),
    }
    let number = count // the first unused id: after a delete the count can be one still there
    while (circuit.components.some((c) => c.id === `${type}${number}`)) number += 1
    const component = makeComponent(type, number, position ?? fallback)
    component.position = clampComponentPosition(component.position, component)
    next.components.push(component)
    if (setupMode) selectComponent(component.id)
    else setFollowId(null) // a new part is never faded
    update(next)
  }

  function moveComponent(id, position) {
    const next = cloneCircuit(circuit)
    next.components = next.components.map((component) =>
      component.id === id
        ? { ...component, position: clampComponentPosition(position, component) }
        : component
    )
    update(next)
  }

  // Only a tap on a part or wire opens the inspector for a student: adding a part, drawing a
  // wire or dragging used to open it too, and on a tablet its column then covered the pin the
  // next wire was going to (touch check, 21 Dec 2026). The Builder (setupMode) still selects
  // what it just made, for its label and settings.
  function selectComponent(id) {
    setSelectedId(id)
    setFollowId(id)
    setSelectedWireId(null)
    boardRef.current?.focus?.()
  }

  // A tap on a part; the same part again clears it. Judged on what was lit at the press: some
  // browsers send both our lift and a click for one tap. A press on a control only works it.
  function tapPart(event, id) {
    const pressed = event.type === 'pointerup' || event.detail > 0
    // Where the press began: a push button's cap moves down from under the pointer.
    const onControl =
      event.target.closest('[data-control-action]') || (pressed && pressRef.current?.onControl)
    if (onControl && !readOnly && !setupMode) return
    const before = pressed ? pressRef.current?.followId : followId
    if (before === id && !setupMode) clearSelection()
    else selectComponent(id)
  }

  function selectWire(id) {
    setSelectedWireId(id)
    setSelectedId(null)
    setFollowId(null)
    boardRef.current?.focus?.()
  }

  function removeSelected() {
    if (!selected && !selectedWire) return
    const next = cloneCircuit(circuit)
    if (selectedWire) {
      if (selectedWire.locked && !setupMode) return
      next.wires = next.wires.filter((wire) => wire.id !== selectedWire.id)
      setSelectedWireId(null)
      setSelectedId(null)
    } else if (selected) {
      if (selected.locked && !setupMode) return
      next.components = next.components.filter((c) => c.id !== selected.id)
      next.wires = next.wires.filter(
        (w) => !w.from.startsWith(`${selected.id}.`) && !w.to.startsWith(`${selected.id}.`)
      )
      delete next.controls[selected.id]
      // Setup moves on to the next part, for its label and settings; a student gets the board back.
      setSelectedId(setupMode ? (next.components[0]?.id ?? null) : null)
      setFollowId(null)
    }
    update(next)
  }

  // The inspector's Close: the board gets its full width back, and the keys (Escape) with it.
  function closePanel() {
    setSelectedId(null)
    setSelectedWireId(null)
    boardRef.current?.focus?.({ preventScroll: true })
  }

  function clearSelection() {
    closePanel()
    setFollowId(null)
  }

  function updateSelectedWireColor(color) {
    if (!selectedWire || (selectedWire.locked && !setupMode)) return
    const next = cloneCircuit(circuit)
    next.wires = next.wires.map((wire) => (wire.id === selectedWire.id ? { ...wire, color } : wire))
    update(next)
  }

  function updateSelectedWireLocked(locked) {
    if (!selectedWire) return
    const next = cloneCircuit(circuit)
    next.wires = next.wires.map((wire) =>
      wire.id === selectedWire.id ? { ...wire, locked } : wire
    )
    update(next)
  }

  function updateSelectedComponentProps(props) {
    if (!selected) return
    const next = cloneCircuit(circuit)
    next.components = next.components.map((component) =>
      component.id === selected.id
        ? { ...component, props: { ...(component.props ?? {}), ...props } }
        : component
    )
    update(next)
  }

  function updateSelectedComponent(updates) {
    if (!selected) return
    const next = cloneCircuit(circuit)
    next.components = next.components.map((component) =>
      component.id === selected.id ? { ...component, ...updates } : component
    )
    update(next)
  }

  function updateMicrocontrollerCode(nextCode) {
    if (!activeMicrocontroller) {
      onCodeChange?.(nextCode)
      return
    }
    const next = cloneCircuit(circuit)
    next.components = next.components.map((component) =>
      component.id === activeMicrocontroller.id
        ? { ...component, props: { ...(component.props ?? {}), code: nextCode } }
        : component
    )
    next.microcontroller = { ...(next.microcontroller ?? {}), enabled: true, code: nextCode }
    update(next)
  }

  function addGpioPin() {
    const target = selected?.type === 'microcontroller' ? selected : activeMicrocontroller
    if (!target) return
    const nextPin = makeNextGpioPinName(target.pins)
    const next = cloneCircuit(circuit)
    const pins = normalizeMicrocontrollerPins([...(target.pins ?? []), nextPin])
    next.components = next.components.map((component) =>
      component.id === target.id ? { ...component, pins } : component
    )
    const control = next.controls?.[target.id] ?? {}
    next.controls = {
      ...(next.controls ?? {}),
      [target.id]: {
        ...control,
        gpio: {
          ...(control.gpio ?? {}),
          [nextPin]: 0,
        },
      },
    }
    setSelectedId(target.id)
    update(next)
  }

  function renameGpioPin(oldPin, rawPin) {
    if (!selected || selected.type !== 'microcontroller') return
    const nextPin = normalizeGpioPinName(rawPin)
    if (!nextPin || nextPin === oldPin) return
    const pins = normalizeMicrocontrollerPins(selected.pins, [])
    if (pins.includes(nextPin)) return
    const oldRef = pinRef(selected.id, oldPin)
    const nextRef = pinRef(selected.id, nextPin)
    const next = cloneCircuit(circuit)
    next.components = next.components.map((component) =>
      component.id === selected.id
        ? { ...component, pins: pins.map((pin) => (pin === oldPin ? nextPin : pin)) }
        : component
    )
    next.wires = next.wires.map((wire) => ({
      ...wire,
      from: wire.from === oldRef ? nextRef : wire.from,
      to: wire.to === oldRef ? nextRef : wire.to,
    }))
    const control = next.controls?.[selected.id]
    if (control?.gpio) {
      const gpio = { ...control.gpio }
      if (Object.prototype.hasOwnProperty.call(gpio, oldPin)) {
        gpio[nextPin] = gpio[oldPin]
        delete gpio[oldPin]
      }
      next.controls = { ...(next.controls ?? {}), [selected.id]: { ...control, gpio } }
    }
    update(next)
  }

  function removeGpioPin(pin) {
    if (!selected || selected.type !== 'microcontroller') return
    const pins = normalizeMicrocontrollerPins(selected.pins, [])
    const signalPins = pins.filter(isMicrocontrollerSignalPin)
    if (signalPins.length <= 1 || !signalPins.includes(pin)) return
    const ref = pinRef(selected.id, pin)
    const next = cloneCircuit(circuit)
    next.components = next.components.map((component) =>
      component.id === selected.id
        ? { ...component, pins: pins.filter((item) => item !== pin) }
        : component
    )
    next.wires = next.wires.filter((wire) => wire.from !== ref && wire.to !== ref)
    const control = next.controls?.[selected.id]
    if (control?.gpio) {
      const gpio = { ...control.gpio }
      delete gpio[pin]
      next.controls = { ...(next.controls ?? {}), [selected.id]: { ...control, gpio } }
    }
    update(next)
  }

  function rotateSelectedComponent() {
    if (!selected || (selected.locked && !setupMode)) return
    const rotation = normalizeRotation((Number(selected.rotation ?? 0) + 90) % 360)
    const rotated = { ...selected, rotation }
    updateSelectedComponent({
      rotation,
      position: clampComponentPosition(rotated.position ?? { row: 1, col: 1 }, rotated),
    })
  }

  function connectPins(from, to) {
    if (readOnly) return
    if (from && to && from !== to) {
      const next = cloneCircuit(circuit)
      const id = `wire${Date.now()}`
      setDrawnWires((ids) => [...ids, id])
      next.wires.push({
        id,
        from,
        to,
        color: getWireColorForPins(from, to, wireColor),
      })
      if (setupMode) {
        setSelectedWireId(next.wires.at(-1)?.id ?? null)
        setSelectedId(null)
      }
      update(next)
    }
  }

  function updateControlFor(componentId, key, value) {
    const next = cloneCircuit(circuit)
    next.controls[componentId] = { ...(next.controls[componentId] ?? {}), [key]: value }
    update(next)
  }

  function nearestPin(point, excludeRef = null, radius = PIN_SNAP_RADIUS) {
    let nearest = null
    circuit.components.forEach((component) => {
      component.pins.forEach((pin) => {
        const ref = pinRef(component.id, pin)
        if (ref === excludeRef) return
        const target = pinPoint(ref)
        if (!target) return
        const distance = Math.hypot(target.x - point.x, target.y - point.y)
        if (distance <= radius && (!nearest || distance < nearest.distance)) {
          nearest = { ref, point: target, distance }
        }
      })
    })
    return nearest
  }

  function isWireEnergized(wire) {
    return getWireState(live, wire).energized
  }

  function handleWorkspaceKeyDown(event) {
    if (event.key === 'Escape' && (selected || selectedWire || follow)) {
      event.preventDefault()
      event.stopPropagation() // the tutor's card stays open
      clearSelection()
      return
    }
    if (readOnly || (event.key !== 'Delete' && event.key !== 'Backspace')) return
    const target = event.target
    const tag = target?.tagName?.toLowerCase()
    if (tag === 'input' || tag === 'select' || tag === 'textarea' || target?.isContentEditable)
      return
    if (!selected && !selectedWire) return
    event.preventDefault()
    removeSelected()
  }

  function startComponentDrag(event, component) {
    if (
      readOnly ||
      (component.locked && !setupMode) ||
      event.button !== 0 ||
      event.target.closest('[data-pin-ref]') ||
      event.target.closest('[data-control-action]')
    )
      return
    event.preventDefault()
    if (setupMode) selectComponent(component.id)
    const point = boardPoint(event)
    const part = componentPoint(component)
    setDrag({
      type: 'component',
      id: component.id,
      offset: { x: point.x - part.x, y: point.y - part.y },
      // Where the finger or mouse went down: lifted near it, the press was a tap (it selects).
      start: { x: event.clientX, y: event.clientY },
      // Only this pointer's lift can be the tap (another finger lifting is not).
      pointerId: event.pointerId,
    })
    boardRef.current?.setPointerCapture?.(event.pointerId)
  }

  function startWireDrag(event, ref) {
    if (readOnly || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (setupMode) selectComponent(String(ref).split('.')[0])
    else setFollowId(null) // nor a new wire
    setDrag({ type: 'wire', from: ref, current: pinPoint(ref) ?? boardPoint(event), to: null })
    boardRef.current?.setPointerCapture?.(event.pointerId)
  }

  // Drags a component's on-canvas slider handle (currently the potentiometer)
  // using the same board-level pointer-capture machinery as component/wire
  // drags. The value change is relative to the pointer's horizontal movement
  // since pointer-down, so it stays correct regardless of the component's
  // on-board position or rotation.
  function startControlSlide(event, component) {
    if (readOnly || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (setupMode) selectComponent(component.id)
    const startValue = Number(circuit.controls[component.id]?.value ?? component.props?.value ?? 50)
    setDrag({ type: 'control', id: component.id, startPoint: boardPoint(event), startValue })
    boardRef.current?.setPointerCapture?.(event.pointerId)
  }

  function handleBoardPointerMove(event) {
    if (!drag) return
    const point = boardPoint(event)
    if (drag.type === 'component') {
      // A drag, not a tap: a moved part is never a faded one.
      if (Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) >= TAP_SLOP_PX)
        setFollowId(null)
      const component = circuit.components.find((item) => item.id === drag.id)
      if (component) moveComponent(drag.id, positionFromPoint(point, drag.offset, component))
    } else if (drag.type === 'wire') {
      const snap = nearestPin(point, drag.from)
      setDrag((current) =>
        current?.type === 'wire'
          ? { ...current, current: snap?.point ?? point, to: snap?.ref ?? null }
          : current
      )
    } else if (drag.type === 'control') {
      const deltaX = point.x - drag.startPoint.x
      const nextValue = Math.round(
        Math.min(100, Math.max(0, drag.startValue + (deltaX / CONTROL_SLIDE_RANGE_PX) * 100))
      )
      updateControlFor(drag.id, 'value', nextValue)
    }
  }

  function handleBoardPointerUp(event) {
    // The board holds the pointer while a part is pressed, so the part's own click never comes:
    // a press that hardly moved is a tap, and opens the part's panel.
    if (
      drag?.type === 'component' &&
      drag.start &&
      drag.pointerId === event.pointerId &&
      Math.hypot(event.clientX - drag.start.x, event.clientY - drag.start.y) < TAP_SLOP_PX
    ) {
      tapPart(event, drag.id)
    }
    if (drag?.type === 'wire') {
      const point = boardPoint(event)
      const snap = nearestPin(point, drag.from)
      connectPins(drag.from, snap?.ref ?? drag.to)
    }
    boardRef.current?.releasePointerCapture?.(event.pointerId)
    setDrag(null)
  }

  // The browser took the pointer (a scroll, a palm, a system gesture): the drag ends where it is,
  // nothing is selected and no wire is joined.
  function handleBoardPointerCancel(event) {
    boardRef.current?.releasePointerCapture?.(event.pointerId)
    setDrag(null)
  }

  function handlePaletteDragStart(event, type) {
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData('application/x-hsc-component', type)
  }

  function handleBoardDrop(event) {
    if (readOnly) return
    const type = event.dataTransfer.getData('application/x-hsc-component')
    if (!paletteTypes.includes(type)) return
    event.preventDefault()
    addComponent(type, positionFromPoint(boardPoint(event)))
  }

  function interactivePanTarget(target) {
    return target?.closest?.(
      '[data-component], [data-pin-ref], [data-wire-hit], [data-control-action], button, input, select, textarea, a'
    )
  }

  function startBoardPan(event) {
    if (event.defaultPrevented || event.button !== 0 || drag || interactivePanTarget(event.target))
      return
    const wrap = boardWrapRef.current
    if (!wrap) return
    event.preventDefault()
    boardRef.current?.focus?.()
    panRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      scrollLeft: wrap.scrollLeft,
      scrollTop: wrap.scrollTop,
    }
    setIsPanning(true)
    wrap.setPointerCapture?.(event.pointerId)
  }

  function moveBoardPan(event) {
    const pan = panRef.current
    const wrap = boardWrapRef.current
    if (!pan || !wrap || pan.pointerId !== event.pointerId) return
    event.preventDefault()
    wrap.scrollLeft = pan.scrollLeft - (event.clientX - pan.x)
    wrap.scrollTop = pan.scrollTop - (event.clientY - pan.y)
  }

  function stopBoardPan(event) {
    const pan = panRef.current
    if (!pan || pan.pointerId !== event.pointerId) return
    const moved = Math.hypot(event.clientX - pan.x, event.clientY - pan.y)
    if (!setupMode && event.type === 'pointerup' && moved < TAP_SLOP_PX) clearSelection()
    boardWrapRef.current?.releasePointerCapture?.(event.pointerId)
    panRef.current = null
    setIsPanning(false)
  }

  const wireRoutes = addWireHops(circuit, routeBoardWires(circuit))

  // Bundled so the inspector takes one handler prop instead of ten.
  const inspectorActions = {
    addGpioPin,
    removeGpioPin,
    renameGpioPin,
    removeSelected,
    rotateSelectedComponent,
    updateControlFor,
    updateSelectedComponent,
    updateSelectedComponentProps,
    updateSelectedWireColor,
    updateSelectedWireLocked,
  }

  // Classes for the upright-tablet layout in index.css; elec-frame: no Output column beside it.
  const frame = hasCodeTab && showOutput && !stacked ? 'elec-shell' : 'elec-shell elec-frame'

  const breadboard = (
    <div style={s.shell} className={setupMode ? undefined : frame}>
      <div style={s.header} className="ui-tabs ui-tabs--editor">
        {/* A label, not a tab. Styled as a muted eyebrow with a divider so it stops
            reading as a third selectable tab beside Breadboard/MicroPython - the Builder
            relies on it to say which board is open ("Starter board"/"Complete board"). */}
        <span style={s.title}>{title}</span>
        <span style={s.titleDivider} aria-hidden="true" />
        <div style={s.tabs}>
          <button
            className={`ui-tab ${selectedTab === 'breadboard' ? 'is-active' : ''} ${highlightedTabs?.includes('breadboard') ? 'pane-highlight-pulse' : ''}`}
            onClick={() => selectTab('breadboard')}
          >
            Breadboard
          </button>
          {hasCodeTab && (
            <button
              className={`ui-tab ${selectedTab === 'code' ? 'is-active' : ''} ${highlightedTabs?.includes('code') ? 'pane-highlight-pulse' : ''}`}
              onClick={() => selectTab('code')}
            >
              MicroPython
            </button>
          )}
        </div>
        <div style={s.actions}>
          {selectedTab === 'breadboard' && (
            <>
              <div style={s.zoomControls}>
                <button
                  type="button"
                  className="btn-ghost-outline"
                  style={s.zoomBtn}
                  onClick={() =>
                    setZoomManually((prev) => clampBoardScale(prev - BOARD_SCALE_STEP))
                  }
                  aria-label="Zoom out"
                >
                  −
                </button>
                <span style={s.zoomLabel}>{Math.round(boardScale * 100)}%</span>
                <button
                  type="button"
                  className="btn-ghost-outline"
                  style={s.zoomBtn}
                  onClick={() =>
                    setZoomManually((prev) => clampBoardScale(prev + BOARD_SCALE_STEP))
                  }
                  aria-label="Zoom in"
                >
                  +
                </button>
                <button
                  type="button"
                  className="btn-ghost-outline"
                  style={s.zoomBtn}
                  onClick={fitBoardToPane}
                >
                  Fit
                </button>
              </div>
              {/* The colour new wires are drawn in - a tool setting, so it belongs with the
                other board tools rather than at the foot of a palette that can be empty
                while wiring is still allowed. */}
              <label style={s.wireColorToolbarField}>
                <span style={s.wireColorToolbarLabel}>Wire colour</span>
                <select
                  disabled={readOnly}
                  value={wireColor}
                  onChange={(event) => setWireColor(event.target.value)}
                  style={s.wireColorToolbarSelect}
                >
                  {WIRE_COLORS.map((color) => (
                    <option key={color.value} value={color.value}>
                      {color.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {setupMode && activeMicrocontroller && (
            <button type="button" className="btn-primary" style={s.actionBtn} onClick={addGpioPin}>
              Add GPIO
            </button>
          )}
          {hasCodeTab && onRunMicroPython && (
            <button
              className={running ? 'btn-danger' : 'btn-primary'}
              style={s.actionBtn}
              data-highlight-target="run stop"
              disabled={running && !onStopMicroPython}
              onClick={running ? onStopMicroPython : onRunMicroPython}
            >
              {running ? 'Stop MicroPython' : 'Run MicroPython'}
            </button>
          )}
          {onCheck && (
            <button
              className="btn-secondary"
              style={s.actionBtn}
              onClick={() => {
                setFollowId(null)
                setCheckedBoard(circuit)
                onCheck()
              }}
            >
              Check Circuit
            </button>
          )}
          {onReset && (
            <button
              className="btn-ghost-outline"
              style={s.actionBtn}
              onClick={() => {
                setFollowId(null)
                onReset()
              }}
            >
              Reset
            </button>
          )}
        </div>
      </div>
      {selectedTab === 'code' && hasCodeTab ? (
        <div style={s.codePane}>
          {codeTop && <div style={s.codeTop}>{codeTop}</div>}
          <PythonEditor
            calmKeys
            keyCode={keyCode}
            code={microPythonCode ?? DEFAULT_MICROPYTHON_CODE}
            onChange={updateMicrocontrollerCode}
            onActivity={onActivity}
            readOnly={readOnly}
            pyodideStatus={running ? 'ready' : null}
            onRunShortcut={
              readOnly || !onRunMicroPython
                ? undefined
                : running
                  ? onStopMicroPython
                  : onRunMicroPython
            }
            showBlocks={showBlocks}
            lineHints={lineHints}
            lockedLines={lockedLines}
            {...editorHighlights}
            editorStyle={{ ...s.codeEditor, ...editorHighlights?.editorStyle }}
          />
        </div>
      ) : (
        <div
          style={{
            ...s.workspace,
            gridTemplateColumns: [hasPalette && '216px', 'minmax(0, 1fr)', hasInspector && '230px']
              .filter(Boolean)
              .join(' '),
          }}
        >
          {/* A task that supplies a pre-built board and no available components used to
              hold a 216px column open for a hint telling students to drag parts on. */}
          {hasPalette && (
            <div style={s.palette} className="elec-palette">
              <p style={s.paletteHint}>
                Drag a part onto the board, then drag from one pin to another to wire them together.
              </p>
              {PALETTE.filter(([type]) => paletteTypes.includes(type)).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  disabled={readOnly}
                  draggable={!readOnly}
                  title={COMPONENT_DESCRIPTIONS[type] ?? label}
                  style={s.paletteBtn}
                  onClick={() => addComponent(type)}
                  onDragStart={(event) => handlePaletteDragStart(event, type)}
                >
                  <span style={s.paletteIcon}>
                    <PaletteGlyph type={type} />
                  </span>
                  <span style={s.paletteLabel}>{label}</span>
                </button>
              ))}
            </div>
          )}
          <div
            ref={boardWrapRef}
            style={{ ...s.boardWrap, ...(isPanning ? s.boardWrapPanning : null) }}
            onPointerDown={startBoardPan}
            onPointerMove={moveBoardPan}
            onPointerUp={stopBoardPan}
            onPointerCancel={stopBoardPan}
            onWheel={handleBoardWheel}
          >
            {hasShort && (
              <p style={s.shortWarning} role="status">
                <span aria-hidden="true" style={s.shortWarningMark}>
                  !
                </span>
                Short circuit - the highlighted wires connect the supply straight back to itself,
                with no part in between.
              </p>
            )}
            <div
              style={{
                ...s.boardScaleSizer,
                width: boardWidth * boardScale,
                height: boardHeight * boardScale,
              }}
            >
              <div
                ref={boardRef}
                style={{
                  ...s.board,
                  width: boardWidth,
                  height: boardHeight,
                  minWidth: boardWidth,
                  minHeight: boardHeight,
                  transform: `scale(${boardScale})`,
                }}
                tabIndex={readOnly ? -1 : 0}
                onPointerDownCapture={({ target }) => {
                  const onControl = !!target.closest('[data-control-action]')
                  pressRef.current = { followId, onControl }
                }}
                onPointerMove={handleBoardPointerMove}
                onPointerUp={handleBoardPointerUp}
                onPointerCancel={handleBoardPointerCancel}
                onKeyDown={handleWorkspaceKeyDown}
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleBoardDrop}
              >
                <div
                  style={{ ...s.boardSurface, width: boardGridWidth, height: boardGridHeight }}
                />
                {Array.from({ length: boardRows }).map((_, row) =>
                  row < HIDDEN_EDGE_HOLE_ROWS || row >= boardRows - HIDDEN_EDGE_HOLE_ROWS
                    ? null
                    : Array.from({ length: boardCols }).map((__, col) => (
                        <span
                          key={`${row}-${col}`}
                          style={{
                            ...s.hole,
                            left: BOARD_PAD + col * GRID_X,
                            top: BOARD_PAD + row * GRID_Y,
                          }}
                        />
                      ))
                )}
                <svg
                  style={{ ...s.wires, width: boardWidth, height: boardHeight }}
                  width={boardWidth}
                  height={boardHeight}
                  viewBox={`0 0 ${boardWidth} ${boardHeight}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {wireRoutes.map(({ wire, path, drawn, drawnBack }) => {
                    if (!path) return null
                    const energized = isWireEnergized(wire)
                    const isSelected = selectedWireId === wire.id
                    const isShorted = shortedWireIds.has(wire.id)
                    const currentPath =
                      getWireCurrentDirection(circuit, wire) === 'reverse' ? drawnBack : drawn
                    return (
                      <g key={wire.id} style={isShorted ? null : followWireStyle(follow, wire.id)}>
                        {isShorted && (
                          <path
                            d={drawn}
                            stroke={SHORT_COLOUR}
                            strokeWidth="14"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                            opacity="0.3"
                            style={{ pointerEvents: 'none' }}
                          >
                            <animate
                              attributeName="opacity"
                              values="0.14;0.42;0.14"
                              dur="1.1s"
                              repeatCount="indefinite"
                            />
                          </path>
                        )}
                        {/* Pressed along its plain route: a hop is only drawn. */}
                        <path
                          data-wire-hit
                          d={path}
                          stroke="transparent"
                          strokeWidth="18"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                          style={{
                            pointerEvents: readOnly ? 'none' : 'stroke',
                            cursor: readOnly ? 'default' : 'pointer',
                          }}
                          onPointerDown={(event) => {
                            if (readOnly || event.button !== 0) return
                            event.preventDefault()
                            event.stopPropagation()
                            selectWire(wire.id)
                          }}
                        />
                        <path
                          d={drawn}
                          stroke={isSelected ? SELECTION_COLOUR : '#1f2937'}
                          strokeWidth={isSelected ? '9' : '7'}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                          opacity={isSelected ? '0.34' : '0.22'}
                          style={{ pointerEvents: 'none' }}
                        />
                        <path
                          d={drawn}
                          stroke={wire.color ?? '#ef4444'}
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                          style={{ pointerEvents: 'none' }}
                        />
                        {!isShorted && (
                          <FollowedWire follow={follow} wireId={wire.id} path={drawn} />
                        )}
                        {energized && (
                          <path
                            d={currentPath}
                            stroke="#fde047"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeDasharray="1 12"
                            fill="none"
                            style={{ pointerEvents: 'none' }}
                          >
                            <animate
                              attributeName="stroke-dashoffset"
                              from="13"
                              to="0"
                              dur="0.45s"
                              repeatCount="indefinite"
                            />
                          </path>
                        )}
                      </g>
                    )
                  })}
                  {drag?.type === 'wire' && pinPoint(drag.from) && (
                    <path
                      d={directWirePath(pinPoint(drag.from), drag.current)}
                      stroke="#0f172a"
                      strokeWidth="3"
                      strokeDasharray="8 7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                      opacity="0.72"
                    />
                  )}
                </svg>
                {circuit.components.map((component) => {
                  const popped = pop.ids.includes(component.id)
                  const state = getComponentState(live, component.id)
                  const point = componentPoint(component)
                  // "Fixed" locks a part's *structure* for students - it cannot be dragged,
                  // rotated, reconfigured or deleted. It stays operable: pressing a fixed
                  // push button, flipping a fixed switch or turning a fixed potentiometer
                  // only writes runtime control state, so a pre-built demo board is still
                  // something the student can work rather than only look at.
                  const structureLocked = component.locked && !setupMode
                  return (
                    <div
                      data-component={innerHeight > innerWidth && selectedId === component.id}
                      data-led-popped={popped ? component.id : undefined}
                      key={component.id}
                      role="button"
                      tabIndex={0}
                      style={{
                        ...s.component,
                        ...componentDimensions(component),
                        left: point.x,
                        top: point.y,
                        borderColor: shortedComponentIds.has(component.id)
                          ? SHORT_COLOUR
                          : selectedId === component.id
                            ? 'var(--colour-primary)'
                            : popped
                              ? '#f59e0b'
                              : state.on || state.powered || state.switched || state.conducting
                                ? PART_LIVE
                                : PART_BORDER,
                        zIndex: selectedId === component.id ? 5 : 4,
                        cursor:
                          readOnly || structureLocked
                            ? 'default'
                            : drag?.type === 'component' && drag.id === component.id
                              ? 'grabbing'
                              : 'grab',
                        ...followPartStyle(follow, component.id, followId === component.id),
                      }}
                      onClick={(event) => tapPart(event, component.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') tapPart(event, component.id)
                      }}
                      onPointerDown={(event) => startComponentDrag(event, component)}
                    >
                      <ComponentBody
                        component={component}
                        state={state}
                        controls={circuit.controls[component.id] ?? {}}
                        readOnly={readOnly}
                        onSlideStart={(event) => startControlSlide(event, component)}
                        rotation={component.rotation ?? 0}
                        onControl={(key, value) => updateControlFor(component.id, key, value)}
                        popped={popped}
                      />
                      {pop.puffs.includes(component.id) && (
                        <PopPuff onEnd={() => pop.endPuff(component.id)} />
                      )}
                      {component.pins.map((pin, pinIndex) => {
                        const ref = pinRef(component.id, pin)
                        const offset = pinOffset(component, pin, pinIndex)
                        return (
                          <span
                            key={pin}
                            data-pin-ref={ref}
                            title={`${component.label} ${pin}`}
                            style={{
                              ...s.pinHandle,
                              ...pinHandleStyle(pin),
                              left: offset.x,
                              top: offset.y,
                              boxShadow:
                                drag?.type === 'wire' && drag.from === ref
                                  ? '0 0 0 5px rgba(98,34,204,0.24)'
                                  : drag?.type === 'wire' && drag.to === ref
                                    ? '0 0 0 6px rgba(22,163,74,0.28)'
                                    : s.pinHandle.boxShadow,
                            }}
                            onPointerDown={(event) => startWireDrag(event, ref)}
                          />
                        )
                      })}
                      {/* Name only. The part is already drawn as what it is, so a type
                        caption underneath was redundant, and spelling out "Fixed" beside
                        the name collided with it on narrower parts - a lock mark carries
                        the same meaning in the corner without competing for the width. */}
                      <strong
                        style={{
                          ...s.componentLabel,
                          ...(component.locked ? s.componentLabelLocked : {}),
                          // A push button's name lies over the top of its cap: press through it.
                          ...(component.type === 'push_button' && { pointerEvents: 'none' }),
                        }}
                        title={component.label}
                      >
                        {component.label}
                      </strong>
                      {component.locked && (
                        <span
                          style={s.fixedBadge}
                          title={
                            setupMode
                              ? 'Fixed for students'
                              : 'Fixed in place - you can still use its controls'
                          }
                          aria-label={setupMode ? 'Fixed for students' : 'Fixed in place'}
                        >
                          <LockGlyph />
                        </span>
                      )}
                    </div>
                  )
                })}
                <BreakGlow gap={follow?.gap} circuit={circuit} board={board} scale={boardScale} />
              </div>
            </div>
            {/* One at a time: they share the strip under the board. */}
            {showPop ? (
              <PopCard onUndo={undoableWire ? undoPoppedWire : null} />
            ) : follow ? (
              <FollowLine follow={follow} lift={(boardHeight - boardGridHeight) * boardScale} />
            ) : pop.safe ? (
              <SafeLine
                name={circuit.components.find(({ id }) => id === pop.safe)?.label}
                onEnd={pop.clearSafe}
              />
            ) : (
              <TidyButton tidy={tidy} boardWidth={boardGridWidth * boardScale} />
            )}
          </div>
          {hasInspector && (
            <Inspector
              circuit={live}
              selected={selected}
              selectedWire={selectedWire}
              selectedWireState={selectedWireState}
              selectedStructureLocked={selectedStructureLocked}
              setupMode={setupMode}
              readOnly={readOnly}
              actions={inspectorActions}
              onClose={closePanel}
            />
          )}
        </div>
      )}
    </div>
  )

  if (!hasCodeTab || !showOutput) return breadboard

  const outputRail = (style) => (
    <button
      style={style}
      onClick={forcedOutputCollapsed !== null ? undefined : () => setOutputCollapsed(false)}
      title={forcedOutputCollapsed !== null ? 'Output (collapsed by the presenter)' : undefined}
    >
      Output
    </button>
  )
  const outputPanel = (
    <OutputPanel
      output={output}
      runStatus={runStatus}
      running={running}
      checkPassed={checkPassed}
      hasCheck
      fill
      collapsible={false} // Hide folds the column; a second fold hid what the run printed
      {...outputProps}
      leadingActions={
        forcedOutputCollapsed === null && (
          <button style={s.collapseOutput} onClick={() => setOutputCollapsed(true)}>
            Hide
          </button>
        )
      }
    />
  )

  // Phones: a right-hand column is too narrow to type an input() answer in, so the Output goes
  // under the board at full width, as on the Python and Turtle screens ('below').
  if (stacked) {
    return (
      <div ref={keyboardInsetRef} style={s.belowStack} data-layout="below">
        <div
          style={
            keyboardInset
              ? { ...s.belowStackInner, paddingBottom: keyboardInset }
              : s.belowStackInner
          }
        >
          <div style={s.belowBoard}>{breadboard}</div>
          {outputCollapsed ? (
            outputRail({ ...s.outputRail, ...s.outputRailBelow })
          ) : (
            <div style={s.belowOutput}>{outputPanel}</div>
          )}
        </div>
      </div>
    )
  }

  const splitHost = { ...s.splitHost, '--elec-kb': `${keyboardInset}px` }
  return (
    <div ref={keyboardInsetRef} className="elec-split" style={splitHost}>
      <SplitPane
        style={s.split}
        defaultSplit={72}
        rightCollapsed={outputCollapsed}
        collapsedRightWidth={44}
        collapsedRight={outputRail(s.outputRail)}
        left={breadboard}
        right={outputPanel}
      />
    </div>
  )
}
