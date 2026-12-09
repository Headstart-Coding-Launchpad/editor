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
import { applyPlaygroundCarry, readPlaygroundCarry } from '../playgroundCarry'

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

  // Opening a kit (chooser, lesson end, link) makes it the chooser's "Carry on" kit next time.
  const openedKitId = lesson ? kitIdForPlayground(type, kit) : null
  useEffect(() => {
    if (openedKitId) saveLastKitId(openedKitId)
  }, [openedKitId])
  // Code from a lesson's end (src/app/playgroundCarry.js): read once, then the query is dropped so
  // a reload opens the playground as it is. A choice (`done`) remounts the workspace on new code.
  const [carry, setCarry] = useState(() => readPlaygroundCarry(searchParams, type))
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
    if (choice) applyPlaygroundCarry(carry, anonymousId, choice)
    setCarry(choice && { ...carry, done: choice })
  }
  const banner = (anonymousId) =>
    carry &&
    carry.done !== 'empty' &&
    lesson.id === `__playground__${type}` && (
      <PlaygroundCarryBanner carry={carry} onChoose={(choice) => choose(anonymousId, choice)} />
    )

  return (
    <StudentView
      // A new kit is a new lesson (and a carry choice new code): remount, nothing carries over.
      key={`${lesson.id}#${carry?.done ?? ''}`}
      lessonId={lesson.id}
      lesson={lesson}
      forceSolo
      allowUnrestrictedTaskNavigation
      playgroundControls={controls}
      playgroundBanner={banner}
    />
  )
}

// One line under the top bar (sketch OK, 9 Dec): whose code this is, and the one choice. After
// "Use lesson code" it only says the playground work is kept (no Start empty, which would lose it).
function PlaygroundCarryBanner({ carry, onChoose }) {
  const kept = carry.done === 'lesson'
  const actions = kept ? [] : carry.pick ? CHOOSE : [['Start empty instead', 'empty']]
  return (
    <div className="playground-carry" role="status">
      <span>
        Your code from <strong>{carry.title || 'your lesson'}</strong>
        {kept ? ' (your earlier playground code is kept)' : carry.pick && ' is ready'}
      </span>
      {actions.map(([label, choice]) => (
        <button key={label} type="button" onClick={() => onChoose(choice)}>
          {label}
        </button>
      ))}
    </div>
  )
}
const CHOOSE = [
  ['Use lesson code', 'lesson'],
  ['Keep my playground', null],
]

// Reads the Carry on kit once each time the chooser is shown (PlaygroundView itself stays mounted
// across ?kit= changes, so the read lives here).
function KitChooserScreen({ onPick }) {
  const [carryOnKitId] = useState(loadLastKitId)
  return <PlaygroundKitChooser carryOnKitId={carryOnKitId} onPick={onPick} />
}

const s = {
  topBarBtn: { fontSize: 13, padding: '5px 10px', whiteSpace: 'nowrap', flexShrink: 0 },
}
