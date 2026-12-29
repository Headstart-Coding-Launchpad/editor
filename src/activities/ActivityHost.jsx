import React, { useMemo, useState } from 'react'
import { MarkdownRenderer } from '../shared/markdown'
import { unmetRequirements } from '../shared/input/index.js'
import { useInputCapabilities } from '../shared/input/useInputCapabilities.js'
import { getTaskActivityUi } from './registry.js'
import { UNKNOWN_ACTIVITY_ID } from './resolve.js'
import { deserializeActivityState } from './state.js'
import { effectiveCapabilities } from './device.js'
import { ChoiceEntranceProvider } from './ui/choiceEntrance.jsx'
import { useBoardTileHighlights } from '../app/hooks/useBoardTileHighlights.js'
import { ActivityPresentationContext } from './ui/presentation.js'
import { supportsTileHighlights } from '../shared/tutorTileHighlights.js'

// ActivityHost renders a hosted activity task (taskType 'activity', or a legacy quiz) in the
// classroom. The
// state, persistence, live sync, grading, reset and teacher-edit rules live once in
// useActivityState (src/app/hooks); this component picks which state to show and applies the
// device rules:
//   - the student's own state (editable), an earlier task's saved state (review, read-only), or
//     a teacher's Go Live broadcast (teacherLive.answer, read-only);
//   - `requires` checked with unmetRequirements; `touchFallback` decides what happens when a
//     requirement is missing ('virtual_keyboard' → on-screen keyboard, 'block' → notice,
//     'equivalent' → touch gestures count);
//   - an unknown activityType shows a friendly "not available" notice.

export function UnavailableActivityNotice() {
  return (
    <div
      className="act-notice act-notice--warning"
      role="status"
      data-testid="activity-unavailable"
    >
      🧩 This activity isn't available in this version of Head Start. Try reloading the page, or ask
      your teacher to help you move on to the next task.
    </div>
  )
}

// The same purple title bar as other tasks' instructions (HSC Audit 14). `topicLibrary`
// ({ onTopicOpen, onTopicClose, openTopicId }) wires [[topic]] links, a tutor's topic push and
// reports to the tutor, as the task explainer does; the Topic library chip itself is hidden
// (libraryButton={false}, Ryan, 7 Nov 2026). With no title or text there is no header, as before.
function ActivityHeader({ task, lessonType, topicLibrary = null }) {
  const text = task?.explainer ?? task?.description ?? ''
  const [open, setOpen] = useState(false)
  if (!task?.title && !text) return null
  // Long instructions are clamped to one line (Layout briefs, owner decision 7); "more" opens them.
  // Collapsed: newlines become spaces; remark-breaks' <br> would force extra lines past nowrap.
  const long = text.length > 90 || /\n/.test(text)
  return (
    <section className={`act-header act-header--clamp${open ? ' act-header--open' : ''}`}>
      {task?.title && <h2 className="act-title">{task.title}</h2>}
      {text && (
        <div className="act-header__body">
          <div className="act-header__text">
            <MarkdownRenderer
              content={open ? text : text.replace(/\s*\n+\s*/g, ' ')}
              topicType={lessonType ?? null}
              disableCopy
              showLibrary={!!topicLibrary}
              libraryButton={false}
              onTopicOpen={topicLibrary?.onTopicOpen}
              onTopicClose={topicLibrary?.onTopicClose}
              openTopicId={topicLibrary?.openTopicId}
            />
          </div>
          {long && (
            <button
              type="button"
              className="act-header__more"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? 'less' : 'more'}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * Presentational activity surface: header plus the activity's StudentView (or its
 * TeacherLiveView when `teacher`). Used by ActivityHost, the teacher's StudentModal and the
 * teacher editor panel. `state` is the parsed activity state; `result` ({ submitted, passed })
 * is the run status and check result of the answer shown, for UIs that display a verdict (the
 * quizzes). A UI with `ownsLayout` (the quizzes) renders its own question and full-height
 * layout, so no header or act-host frame is added.
 */
export function ActivityView({
  task,
  state,
  onChange,
  onSubmit,
  // (text) => void: an unsubmitted answer typed so far, for the tutor (useActivityState onDraft).
  onDraft,
  savedDraft,
  readOnly = false,
  teacher = false,
  device = {},
  showHeader = true,
  lessonType = null,
  result = null,
  // Which task is shown (usually firstViewKey(lessonId, taskId)): its answer choices rise in on
  // the task's first view. Null (the Builder's editor preview, StudentModal) never animates.
  entranceKey = null,
  // Tutor "look again" highlights to draw, { [targetId]: { id, tileId, note } }, and
  // StudentModal's tap-to-highlight (onTargetTap(targetId, tileId)); see
  // src/shared/tutorTileHighlights.js.
  tileHighlights = null,
  onTargetTap = null,
  // The student's typing history pushed by the tutor (sessions/{lessonId}/typingHistory/
  // {anonymousId}, src/shared/typingHistory.js), for activities with `history` hooks; null when
  // there is none.
  history = null,
  // { onTopicOpen, onTopicClose, openTopicId }: the header's topic links and tutor topic pushes.
  topicLibrary = null,
  // The lesson's resolved assets base URL (resolveAssetsPath(lesson.assetsPath)), for activities
  // that show lesson pictures by relative path (Real or AI).
  assetsPath = '',
  // Display mode (Show it): nothing marks the build. See ui/presentation.js.
  presentation = false,
  // The lesson id (also the live session id), for activities whose content is the same for a whole
  // class: Game agent random courses with seed: class.
  lessonId = null,
}) {
  const ui = getTaskActivityUi(task)
  if (!ui || ui.id === UNKNOWN_ACTIVITY_ID || !ui.StudentView) {
    return (
      <div className="act-host" data-tp-pane="activity">
        {showHeader && (
          <ActivityHeader task={task} lessonType={lessonType} topicLibrary={topicLibrary} />
        )}
        <UnavailableActivityNotice />
      </div>
    )
  }
  const View = teacher && ui.TeacherLiveView ? ui.TeacherLiveView : ui.StudentView
  const view = (
    <View
      // Remount per task so item navigation and recorders never carry across tasks.
      key={task?.id}
      task={task}
      state={state}
      onChange={readOnly ? undefined : onChange}
      onSubmit={readOnly ? undefined : onSubmit}
      onDraft={readOnly ? undefined : onDraft}
      savedDraft={savedDraft}
      readOnly={readOnly}
      device={device}
      teacher={teacher}
      result={presentation ? null : result}
      presentation={presentation}
      tileHighlights={tileHighlights}
      onTargetTap={onTargetTap}
      history={history}
      assetsPath={assetsPath}
      lessonId={lessonId}
    />
  )
  const body = (
    <ChoiceEntranceProvider entranceKey={entranceKey}>
      {ui.ownsLayout ? (
        view
      ) : (
        <div className="act-host" data-activity={ui.id}>
          {showHeader && (
            <ActivityHeader task={task} lessonType={lessonType} topicLibrary={topicLibrary} />
          )}
          {view}
        </div>
      )}
    </ChoiceEntranceProvider>
  )
  if (!presentation) return body
  return (
    <ActivityPresentationContext.Provider value>
      <div className="act-presentation" data-presentation="true">
        {body}
      </div>
    </ActivityPresentationContext.Provider>
  )
}

function RequirementNotice({ unmet, fallback, onHaveKeyboard }) {
  if (!unmet.length) return null
  if (fallback === 'block') {
    return (
      <div className="act-notice act-notice--warning" role="status" data-testid="activity-blocked">
        {unmet.includes('physicalKeyboard')
          ? '⌨️ This activity needs a real keyboard.'
          : '🖱️ This activity needs a mouse or trackpad.'}{' '}
        Ask your teacher what to do next.
        {unmet.includes('physicalKeyboard') && (
          <button type="button" className="btn-ghost-outline act-btn" onClick={onHaveKeyboard}>
            I have a keyboard
          </button>
        )}
      </div>
    )
  }
  if (unmet.includes('physicalKeyboard')) {
    return (
      <div className="act-notice" role="status" data-testid="activity-virtual-keyboard">
        ⌨️ No keyboard found, so you can use the keyboard on the screen.
        <button type="button" className="btn-ghost-outline act-btn" onClick={onHaveKeyboard}>
          I have a keyboard
        </button>
      </div>
    )
  }
  if (unmet.includes('finePointer') || unmet.includes('hover')) {
    return (
      <div className="act-notice" role="status" data-testid="activity-touch">
        👆 On a touch screen: tap to click, double-tap to double-click, and press and hold to
        right-click.
      </div>
    )
  }
  return null
}

/**
 * Classroom host for the displayed activity task.
 *
 * - `activity`: useActivityState's result (cs.activity) for the student's current task.
 * - `broadcastAnswer`: teacherLive.answer while a broadcast is forced on this screen
 *   (undefined when not broadcasting).
 * - `reviewing`: the student is looking back at an earlier task (read-only saved state).
 * - `result`: { submitted, passed } for the state shown (the student's own run status and check
 *   result, or the broadcast's), for UIs that display a verdict.
 */
export default function ActivityHost({
  task,
  activity,
  broadcastAnswer,
  reviewing = false,
  lessonType = null,
  result = null,
  // Passed to ActivityView: the task's first view plays its choices' entrance.
  entranceKey = null,
  // The tutor's tile highlights on this task (cs.tileHighlights) and their removal
  // (cs.dismissTileHighlights): drawn on the student's own board only.
  tileHighlights = null,
  onDismissTileHighlights,
  // The student's own typing history (cs.typingHistory), passed to ActivityView.
  history = null,
  // { onTopicOpen, onTopicClose, openTopicId } from the classroom, for the header's Topic
  // library chip (opens are reported to the tutor like the task explainer's).
  topicLibrary = null,
  // The lesson's resolved assets base URL, passed to ActivityView.
  assetsPath = '',
  // The lesson id, passed to ActivityView (see there).
  lessonId = null,
}) {
  const capabilities = useInputCapabilities()
  const [keyboardOverride, setKeyboardOverride] = useState(false)
  const ui = getTaskActivityUi(task)
  const broadcasting = broadcastAnswer !== undefined
  const ownTask = !broadcasting && !reviewing && activity?.task?.id === task?.id
  const readOnly = !ownTask

  const broadcastState = useMemo(
    () => (broadcasting ? deserializeActivityState(ui, task, broadcastAnswer) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [broadcasting, broadcastAnswer, task?.id, ui?.id]
  )
  const reviewState = useMemo(
    () => (!broadcasting && !ownTask ? (activity?.readSavedState?.(task) ?? null) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [broadcasting, ownTask, task?.id]
  )
  const state = broadcasting ? broadcastState : ownTask ? activity.state : reviewState
  const shownTileHighlights = useBoardTileHighlights({
    highlights: tileHighlights,
    state,
    taskId: task?.id,
    onDismiss: onDismissTileHighlights,
    enabled: ownTask && supportsTileHighlights(task),
  })

  const effective = effectiveCapabilities(capabilities, { keyboardOverride })
  const unmet = ui && !readOnly ? unmetRequirements(ui.requires ?? {}, effective) : []
  const fallback = ui?.touchFallback ?? 'equivalent'
  const blocked = unmet.length > 0 && fallback === 'block'
  const device = {
    touch: !!effective.touch && !effective.finePointer,
    physicalKeyboard: effective.physicalKeyboard,
    virtualKeyboard: unmet.includes('physicalKeyboard') && fallback === 'virtual_keyboard',
    platform: effective.platform ?? 'other',
  }

  if (blocked) {
    return (
      <div className="act-host">
        <ActivityHeader task={task} lessonType={lessonType} topicLibrary={topicLibrary} />
        <RequirementNotice
          unmet={unmet}
          fallback={fallback}
          onHaveKeyboard={() => setKeyboardOverride(true)}
        />
      </div>
    )
  }

  const view = (
    <ActivityView
      task={task}
      state={state}
      onChange={activity?.onChange}
      onSubmit={activity?.onSubmit}
      onDraft={activity?.onDraft}
      savedDraft={ownTask ? activity?.savedDraft : null}
      readOnly={readOnly}
      device={device}
      lessonType={lessonType}
      result={reviewing ? null : result}
      entranceKey={entranceKey}
      tileHighlights={shownTileHighlights}
      history={history}
      topicLibrary={topicLibrary}
      assetsPath={assetsPath}
      lessonId={lessonId}
    />
  )
  // Quizzes have no device requirements and lay themselves out (see ActivityView).
  if (ui?.ownsLayout) return view
  return (
    <div className="act-host act-host--task" data-testid="activity-host">
      {!readOnly && ui && ui.id !== UNKNOWN_ACTIVITY_ID && (
        <RequirementNotice
          unmet={unmet}
          fallback={fallback}
          onHaveKeyboard={() => setKeyboardOverride(true)}
        />
      )}
      {view}
    </div>
  )
}
