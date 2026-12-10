import { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import StudentView from './StudentView'
import LoadingScreen from '../components/LoadingScreen'
import PlaygroundHelpTopics from '../components/PlaygroundHelpTopics'
import PlaygroundKitChooser from '../components/PlaygroundKitChooser'
import { PLAYGROUND_LESSON_TYPES } from '../../shared/composedLesson'
import { getModuleDefinition, getModuleLabel } from '../../modules/definitions'
import {
  CHOOSER_PATH,
  canSwitchKit,
  getKit,
  getPythonKit,
  hasKitChooser,
  kitIdForPlayground,
  kitPath,
  loadLastKitId,
  pythonKitLessonId,
  saveLastKitId,
} from '../playgroundKits'
import { applyPlaygroundCarry, arrivalState, readPlaygroundCarry } from '../playgroundCarry'

const PLAYGROUND_TYPES = new Set(PLAYGROUND_LESSON_TYPES)

function makeLesson(type, kit = null) {
  // Each playground module declares its one task (lifecycle.playgroundTask in its definition.js).
  // A Python kit swaps in its own starter.
  const baseTask = getModuleDefinition(type).lifecycle.playgroundTask()
  const task = kit
    ? { ...baseTask, title: `${kit.label} playground`, starterCode: kit.starterCode }
    : baseTask

  const playgroundTitle = kit?.label ?? getModuleLabel(type) ?? 'Python'

  return {
    // This is intentionally not a valid lesson ID. Playground work must never
    // share local persistence or a Storage asset folder with a real lesson.
    id: kit ? pythonKitLessonId(kit.id) : `__playground__${type}`,
    isPlayground: true,
    type,
    title: `${playgroundTitle} Playground`,
    description: 'A private, local coding space.',
    tasks: [task],
  }
}

export default function PlaygroundView() {
  const { type } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  // The Python playground opens on the kit chooser until a kit is picked (?kit=<id>).
  const kitParam = hasKitChooser(type) ? searchParams.get('kit') : null
  const kit = getPythonKit(kitParam)
  // ?kit=turtle or ?kit=game names a kit with its own playground: go there. Unknown ids fall
  // through to the chooser.
  const namedKit = getKit(kitParam)
  const ownPlaygroundKit = namedKit?.playgroundType ? namedKit : null
  const showChooser = hasKitChooser(type) && !kit
  const lesson = useMemo(
    () => (PLAYGROUND_TYPES.has(type) && !showChooser ? makeLesson(type, kit) : null),
    [type, kit, showChooser]
  )

  // Opening a kit (from the chooser, a lesson's Open Playground or a link) makes it the chooser's
  // "Carry on" kit next time.
  const openedKitId = lesson ? kitIdForPlayground(type, kit) : null
  useEffect(() => {
    if (openedKitId) saveLastKitId(openedKitId)
  }, [openedKitId])
  // Code from a lesson's end (src/app/playgroundCarry.js): read once, then the query is dropped so
  // a reload opens the playground as it is. It belongs to the playground it arrived in: another
  // type or kit drops it. A choice that changed the code remounts the workspace (`loads`).
  const [carry, setCarry] = useState(() => readPlaygroundCarry(searchParams, type))
  const [loads, setLoads] = useState(0)
  const carryHome = carry && lesson?.id === `__playground__${type}` && carry.type === type
  useEffect(() => {
    if (carry && !carryHome) setCarry(null)
  }, [carry, carryHome])
  const carryPath = searchParams.has('from') && (kit ? kitPath(kit) : `/playground/${type}`)
  useEffect(() => {
    if (carryPath) navigate(carryPath, { replace: true })
  }, [carryPath, navigate])

  if (ownPlaygroundKit) return <Navigate to={kitPath(ownPlaygroundKit)} replace />
  if (showChooser) return <KitChooserScreen onPick={(picked) => navigate(kitPath(picked))} />
  if (!lesson) return <LoadingScreen error="That playground is not available." />

  // Turtle and Arcade are kits in the Python chooser too, so they get Switch kit as well.
  const controls = (
    <>
      {canSwitchKit(type) && (
        <button
          type="button"
          className="btn-ghost"
          style={s.topBarBtn}
          onClick={() => navigate(CHOOSER_PATH)}
        >
          Switch kit
        </button>
      )}
      <PlaygroundHelpTopics type={type} style={s.topBarBtn} />
    </>
  )

  const choose = (anonymousId, choice) => {
    const result = choice && applyPlaygroundCarry(carry, anonymousId, choice)
    if (result === 'kept' || result === 'applied') setLoads((n) => n + 1)
    const done = result === 'blocked' || choice !== 'empty' ? result : 'empty'
    setCarry(result ? { ...carry, done } : null)
  }
  const banner = (anonymousId) =>
    carryHome && (
      <PlaygroundCarryBanner
        carry={carry}
        anonymousId={anonymousId}
        onChoose={(choice) => choose(anonymousId, choice)}
      />
    )

  return (
    <StudentView
      // A new kit is a new lesson (and a carry choice new code): remount, nothing carries over.
      key={`${lesson.id}#${loads}`}
      lessonId={lesson.id}
      lesson={lesson}
      forceSolo
      allowUnrestrictedTaskNavigation
      playgroundControls={controls}
      playgroundBanner={banner}
    />
  )
}

// One line under the top bar (sketch OK, 9 Dec): whose code this is, and the one choice. What it
// offers is worked out once on arrival (arrivalState); after a choice it shows that choice's
// outcome. Nothing destructive is offered when the child's work could not be kept.
const CARRY_BANNERS = {
  carried: ['', [['Start empty instead', 'empty']]],
  pick: [
    ' is ready',
    [
      ['Use lesson code', 'lesson'],
      ['Keep my playground', null],
    ],
  ],
  blocked: [
    ' is ready. Your playground already has saved work, so it stays as it is.',
    [['Keep my playground', null]],
  ],
  kept: [' (your earlier playground code is kept)', []],
  applied: ['', []],
}
function PlaygroundCarryBanner({ carry, anonymousId, onChoose }) {
  const [arrival] = useState(() => arrivalState(carry, anonymousId))
  const banner = CARRY_BANNERS[carry.done ?? arrival]
  if (!banner) return null
  return (
    <div className="playground-carry" role="status">
      <span>
        Your code from <strong>{carry.title || 'your lesson'}</strong>
        {banner[0]}
      </span>
      {banner[1].map(([label, choice]) => (
        <button key={label} type="button" onClick={() => onChoose(choice)}>
          {label}
        </button>
      ))}
    </div>
  )
}

// Reads the Carry on kit once each time the chooser is shown (PlaygroundView itself stays mounted
// across ?kit= changes, so the read lives here).
function KitChooserScreen({ onPick }) {
  const [carryOnKitId] = useState(loadLastKitId)
  return <PlaygroundKitChooser carryOnKitId={carryOnKitId} onPick={onPick} />
}

const s = {
  topBarBtn: { fontSize: 13, padding: '5px 10px', whiteSpace: 'nowrap', flexShrink: 0 },
}
