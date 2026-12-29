import React, { useEffect, useMemo, useRef, useState } from 'react'
import PythonEditor from '../python/PythonEditor'
import { taskShowsBlocks } from '../../shared/blockGuides'
import { getTaskLineHintSets } from '../../shared/lineHints'
import { freezeValueLocks, getTaskLockSets } from '../../shared/lockedLines'
import OutputPanel from '../../app/components/OutputPanel'
import { useRemoteRunTrigger } from '../../shared/useRemoteRunTrigger'
import LastCodeLine from '../../shared/LastCodeLine'
import SplitPane from '../../shared/SplitPane'
import { CollapseTabButton } from '../../app/components/CollapsiblePanelControls'
import CalmCodeRow, { ConsoleStrip } from '../../shared/calmCode/CalmCodeRow.jsx'
import { taskKeyCode } from '../python/keyRow.js'
import CopyCodePanel from '../../app/components/CopyCodePanel'
import { playgroundFileItems, usePlaygroundFile } from '../python/PlaygroundFileButtons'
import { completeCodeOf, starterCodeOf } from '../moduleContract'
// A course task (task.course) shows its map and vehicle; any other task the plain picture.
import TurtlePicture from './CoursePicture.jsx'
// Course mode's tap-to-paint map editor (course.studentMap, turtle.course_map).
import CourseMapEditor from './CourseMapEditor.jsx'
import { getTaskCourse } from './course.js'
import TaskVariablesPanel from '../../shared/variablesPanel/TaskVariablesPanel.jsx'
import { useVariableLinks } from '../../shared/variablesPanel/useVariableLinks.js'
import { getTaskScrub } from '../../shared/scrub/scrubConfig.js'
import ScrubReplayNote from '../../shared/scrub/ScrubReplayNote.jsx'
import ScrubOpenedCue from '../../shared/scrub/ScrubOpenedCue.jsx'
import { usePythonSlowMo } from '../python/slowMo/usePythonSlowMo.js'
import PredictRunLockNote, {
  PREDICT_RUN_LOCK_NOTE_ID,
} from '../../shared/variablesPanel/PredictRunLockNote.jsx'
import SlowMoBar, { SlowMoRunLabel } from '../python/slowMo/SlowMoBar.jsx'
import { PYTHON_SLOW_MO_RUN_TITLE } from '../python/slowMo/config.js'
import SlowMoNameTags from '../python/slowMo/SlowMoNameTags.jsx'
import PuzzleBar from '../../shared/puzzle/PuzzleBar.jsx'
import {
  getPeekBand,
  getShowVariables,
  panelRunForTask,
  taskShowsVariables,
} from '../../shared/variablesPanel/variablesPanel.js'
import ResultPane from '../../shared/resultPane/ResultPane.jsx'
import { getRunCountWidgets } from '../../shared/runCounts.js'
import { useResultPane, useRunFinishedToken } from '../../shared/resultPane/useResultPane.js'
import { useWorkspaceLayout } from '../../shared/resultPane/useWorkspaceLayout.js'

// The editor's share of the width when side by side (percent): the picture gets the room.
const TURTLE_SPLIT = 45

export default function StudentWorkspace({
  task,
  lesson,
  cs,
  isSandbox,
  isMobile,
  viewingTaskId,
  isViewingPrev,
  isForcedTeacherLive,
  isTeacherEditing,
  displayCode,
  displayTurtleResult,
  displayVariablesPanel = null,
  // The presenter's slow-mo playback in Go Live (teacherLive.pythonSlowMo).
  displayPythonSlowMo = null,
  teacherLiveCode,
  onVisiblePanesChange,
  // A Code Arrange task (src/activities/code_arrange/): `arrangeBoard({ onRun, runLabel })`
  // renders the tile board in the editor's place, and `arrangeReady` says every blank is filled.
  // The board owns Run and the tutor's remote Run; the picture, name tags, slow-mo and course maps
  // are this workspace's own.
  arrangeBoard = null,
  arrangeReady = true,
  // The calm host (LessonTaskContent, capabilities.calmCodeScreen): the "What to change" fold
  // `{ folded, onToggle, hideCopyCode }`, and the Topic library (a More item) when the code row
  // holds it.
  whatToChange = null,
  onOpenTopicLibrary,
}) {
  const [outputCollapsed, setOutputCollapsed] = useState(true)
  const [mapEditorOpen, setMapEditorOpen] = useState(false)

  const savedCode = isViewingPrev ? cs.readSavedTaskCode(viewingTaskId) : null
  const readOnly = isViewingPrev || isForcedTeacherLive || isTeacherEditing
  // Loading, or really stuck ("Python fell asleep", R3): Run waits either way. A plain load
  // error keeps Run on: pressing it retries Python, as before.
  const pythonNotReady = cs.pyodideStatus === 'loading' || !!cs.pythonStuck
  const code = isForcedTeacherLive
    ? displayCode
    : isTeacherEditing
      ? (teacherLiveCode ?? '')
      : isViewingPrev
        ? (savedCode?.code ?? '')
        : cs.code

  // Slow-mo (task.slowMo, src/modules/python/slowMo/): the recorded run drawn step by step. A Go
  // Live viewer follows the presenter's playback. Free play (a sandbox) has none.
  const slowMoShown = !isViewingPrev && !isTeacherEditing && !isSandbox && !cs.inPersonalSandbox
  const slowMo = usePythonSlowMo({
    task: slowMoShown ? task : null,
    cs,
    code: cs.code,
    readOnly,
    live: isForcedTeacherLive ? displayPythonSlowMo : undefined,
  })
  const slowMoView = slowMoShown ? slowMo.view : null
  const slowMoControls = {
    ...slowMo,
    slowMo: () => {
      setOutputCollapsed(false)
      slowMo.slowMo()
    },
    step: () => {
      setOutputCollapsed(false)
      slowMo.step()
    },
  }

  // Draw state isn't persisted: the student's own last run, or the Go Live broadcast. A previous
  // task and a tutor editing show an empty canvas (only the code is saved).
  const slowMoTurtle = useMemo(
    () =>
      slowMoView
        ? { commands: slowMoView.turtle?.commands ?? [], state: slowMoView.turtle?.state ?? null }
        : null,
    [slowMoView]
  )
  const turtleResult = slowMoTurtle
    ? slowMoTurtle
    : isForcedTeacherLive
      ? displayTurtleResult
      : !readOnly
        ? cs.turtleResult
        : null
  // While a Run's drawing plays (TurtlePicture), the check result waits for it to finish or be
  // skipped, as it does for slow-mo's last step.
  const [drawingPlaying, setDrawingPlaying] = useState(false)
  const holdResult = (!!slowMoView && !slowMoView.finished) || drawingPlaying

  // Smaller screens (src/shared/resultPane/): the editor plus ONE result pane with tabs Picture ·
  // Tags · Console, beside the editor or below it on portrait screens and phones. Wide desktops
  // keep the picture, name tags and output side by side as before.
  const inFreePlay = isSandbox || cs.inPersonalSandbox
  const tagsAvailable =
    !inFreePlay && !isViewingPrev && !isTeacherEditing && taskShowsVariables(task)
  // The #@peek "stopped here" band (showVariables.at: marker), from when the task opens; not
  // while the panel is hidden or slow-mo steps through the run.
  const variablesSynced = isForcedTeacherLive ? displayVariablesPanel : undefined
  const panelRun = panelRunForTask(task, { panel: cs.variablesPanel, synced: variablesSynced })
  const peekBand = !tagsAvailable || slowMoView ? null : getPeekBand(task, code, panelRun)
  // Linked name tags (showVariables.link): each tag and its variable in the code share a colour
  // and a number.
  const variableLinks = useVariableLinks(task, panelRun, { enabled: tagsAvailable })
  // Run-count boxes and counts at the end of #@count lines (task runCounts, src/shared/
  // runCounts.js; a stamp line counts its stamps): the student's own, or the presenter's in Go
  // Live. Not in free play, on a previous task, the tutor editing, or during slow-mo playback.
  const runCountWidgets =
    inFreePlay || isViewingPrev || isTeacherEditing || slowMoView
      ? null
      : getRunCountWidgets(
          task,
          code,
          isForcedTeacherLive ? { synced: displayVariablesPanel } : { panel: cs.variablesPanel },
          { readOnly, running: cs.running }
        )
  const resultPanes = ['picture', tagsAvailable && 'tags', 'console'].filter(Boolean)
  const {
    ref: workspaceRef,
    layout,
    inset,
  } = useWorkspaceLayout({ isMobile, split: TURTLE_SPLIT, paneCount: resultPanes.length })
  // Tabs only for the name tags; otherwise the picture keeps the room, the console a strip under it.
  const tabbed = layout !== 'side' && tagsAvailable
  const runToken = useRunFinishedToken({
    running: !readOnly && cs.running,
    // A Go Live viewer: each new broadcast run of the presenter's drawing.
    liveKey: isForcedTeacherLive ? (displayTurtleResult?.runId ?? null) : null,
  })
  const shownOutput = slowMoView ? slowMoView.output : cs.output
  const result = useResultPane({
    task,
    available: resultPanes,
    tabbed,
    tagsMode: tagsAvailable ? (getShowVariables(task)?.mode ?? null) : null,
    // A course (a maze or track to drive) is a picture goal from the start.
    pictureGoal: !inFreePlay && !!task?.course,
    preferPicture: true,
    slowMo: !!slowMoView,
    runToken,
    drew: (turtleResult?.commands?.length ?? 0) > 0,
    error: cs.runStatus === 'error',
    output: shownOutput,
  })

  // The console opens by itself when a run prints, crashes or asks with input() (the Python
  // screen's box, on the student's own run only), and after each run; a fold in between holds.
  const inputPrompt = readOnly || slowMoView ? null : (cs.inputPrompt ?? null)
  const asking = inputPrompt !== null
  const shouldOpenConsole = asking || !!shownOutput?.trim() || cs.runStatus === 'error'
  useEffect(() => {
    if (shouldOpenConsole) setOutputCollapsed(false)
    if (asking) result.select('console')
  }, [shouldOpenConsole, asking, runToken])

  // What's on screen, for the tutor's student card ('canvas' is the Picture tab).
  const stackedIds = ['picture', 'tags']
  // Side by side: the picture, the tags and the console unless it is folded away.
  const shownResultPanes = !tabbed
    ? resultPanes.filter((id) => id !== 'console' || !outputCollapsed)
    : resultPanes.filter(
        (id) =>
          id === result.active ||
          (result.stacked && stackedIds.includes(id) && stackedIds.includes(result.active))
      )
  const visiblePanesKey = [
    'code',
    ...shownResultPanes.map((id) => (id === 'picture' ? 'canvas' : id)),
  ].join(',')
  useEffect(() => {
    onVisiblePanesChange?.(visiblePanesKey.split(','))
  }, [visiblePanesKey, onVisiblePanesChange])

  // Student-made maps (course.studentMap): the map editor writes turtle.course_map(...) into the code.
  const taskCourse = useMemo(() => getTaskCourse(task), [task])
  const mapEditorAvailable = !readOnly && !inFreePlay && !!taskCourse?.studentMap

  const showCopyCode =
    !cs.inPersonalSandbox &&
    typeof task?.copyCode === 'string' &&
    !!task.copyCode.trim() &&
    !whatToChange?.hideCopyCode
  const editorApiRef = useRef(null)
  const keyCode = useMemo(() => taskKeyCode(task), [task])
  // The playground's Open file and Save file, in More (a .py file, as the Python playground's).
  const playgroundFile = usePlaygroundFile({ cs, task })
  const fileItems = lesson?.isPlayground ? playgroundFileItems(playgroundFile, cs.running) : []

  // Predict mode's Run lock (cs.predictRunLock, showVariables.lockRun): Run, slow-mo and the
  // run shortcut wait for every prediction, until the first Run. Never on a read-only view.
  const runLock = readOnly ? null : (cs.predictRunLock ?? null)

  // On a slow-mo task Run plays the run in slow-mo ("▶ Run (slow-mo)"), unless the task keeps a
  // separate Slow-mo button (slowMo.separateButton). The run shortcut, a Code Arrange board's Run
  // and the tutor's remote Run go through here too.
  const runIsSlowMo = slowMoShown && slowMo.throughRun

  function handleRunClick() {
    if (cs.running) {
      cs.handleStop()
      return
    }
    if (runLock) return
    if (runIsSlowMo) slowMo.run()
    else cs.handleRun()
  }

  // A Code Arrange board handles the tutor's remote Run itself (only a full board can run).
  useRemoteRunTrigger(
    arrangeBoard ? null : cs.remoteRunToken,
    () => {
      if (!cs.running) handleRunClick()
    },
    { enabled: !readOnly, onHandled: cs.acknowledgeRemoteRun }
  )

  // A Code Arrange task: slow-mo's bar above the tile board (slow-mo runs the assembled program,
  // so it waits for a full board).
  const arrangePane = arrangeBoard && (
    <div style={s.arrangePane}>
      {slowMoShown && (!readOnly || slowMoView) && (
        <SlowMoBar
          slowMo={slowMoControls}
          runDisabled={cs.running || pythonNotReady || !arrangeReady || !!runLock}
        />
      )}
      {arrangeBoard({
        onRun: handleRunClick,
        runLabel: runIsSlowMo ? <SlowMoRunLabel /> : undefined,
      })}
    </div>
  )

  const editor = arrangePane || (
    <div style={s.editorPane}>
      {showCopyCode && (
        <CopyCodePanel
          code={task.copyCode}
          language="python"
          after={task.copyAfter}
          before={task.copyBefore}
          starter={starterCodeOf(task)}
          complete={completeCodeOf(task)}
          calm={!!whatToChange}
          folded={!!whatToChange?.folded}
          onToggleFolded={whatToChange?.onToggle}
        />
      )}
      {!readOnly && (
        <CalmCodeRow
          onEmoji={(emoji) => editorApiRef.current?.insertAtCursor(emoji)}
          showBlocks={taskShowsBlocks(task)}
          run={{
            word: runIsSlowMo ? 'Draw (slow-mo)' : 'Draw',
            stop: cs.running,
            busyLabel: cs.pyodideStatus === 'loading' ? 'Getting Python ready...' : undefined,
            onClick: handleRunClick,
            disabled: !cs.running && (pythonNotReady || !!runLock),
            title:
              !cs.running && runLock
                ? runLock.message
                : runIsSlowMo && !cs.running
                  ? PYTHON_SLOW_MO_RUN_TITLE
                  : undefined,
            describedBy: !cs.running && runLock ? PREDICT_RUN_LOCK_NOTE_ID : undefined,
          }}
          more={[
            ...fileItems,
            {
              id: 'reset',
              icon: '↺',
              label: 'Reset code',
              onClick: cs.handleResetCode,
              disabled: cs.running,
            },
            mapEditorAvailable && {
              id: 'map',
              icon: '🧱',
              label: 'Map editor',
              onClick: () => setMapEditorOpen(true),
              disabled: cs.running,
            },
            slowMoShown &&
              slowMo.config &&
              !slowMo.throughRun && {
                id: 'slowmo',
                icon: '🐢',
                label: 'Slow-mo',
                onClick: slowMoControls.slowMo,
                disabled: cs.running || pythonNotReady || !!runLock,
              },
            onOpenTopicLibrary && {
              id: 'topics',
              icon: '📚',
              label: 'Topic library',
              onClick: onOpenTopicLibrary,
            },
          ]}
        />
      )}
      {!readOnly && !cs.running && runLock && (
        <PredictRunLockNote
          lock={runLock}
          // To the first empty tag: with tabs, open the Tags tab first.
          onReveal={() => tabbed && result.select('tags')}
        />
      )}
      {!readOnly && <LastCodeLine cs={cs} />}
      {/* Slow-mo's controls once a recording plays (Draw or More's Slow-mo starts one). */}
      {slowMoShown && (slowMoView || slowMo.pending) && (
        <SlowMoBar
          slowMo={slowMoControls}
          runDisabled={cs.running || pythonNotReady || !!runLock}
        />
      )}
      {/* setupNote, the puzzle's line counter and, after a pass, its par (src/shared/puzzle/). */}
      {!isSandbox && !cs.inPersonalSandbox && (
        <PuzzleBar task={task} code={code} passed={!readOnly && !!cs.checkPassed} />
      )}
      <ScrubOpenedCue show={!readOnly && cs.scrubJustOpened} />
      <PythonEditor
        calm
        keyCode={keyCode}
        editorApiRef={editorApiRef}
        code={code}
        readOnly={readOnly}
        onChange={readOnly ? undefined : cs.handleCodeChange}
        // Live number / colour scrubbing (task `scrub`, src/shared/scrub/); not in a sandbox.
        // scrub.afterPass: none until the task's first pass (cs.scrubHeld).
        scrub={
          readOnly || isSandbox || cs.inPersonalSandbox || cs.scrubHeld ? null : getTaskScrub(task)
        }
        onScrubPreview={
          cs.scrubPreview ? (value, options) => cs.scrubPreview(value, null, options) : undefined
        }
        // A finished scrub: counted for the report, and checked once as a Run (checkOnRelease).
        onScrubCommit={cs.handleScrubCommit}
        // The tutor's code highlights, as on Python (hidden while viewing, broadcast or edited).
        teacherHighlights={readOnly ? [] : cs.teacherHighlights}
        onHighlightDismiss={readOnly ? undefined : cs.dismissHighlight}
        pyodideStatus={cs.pyodideStatus}
        onPythonReload={cs.reloadAfterPythonStuck}
        pythonCodeSafe={cs.pythonReloadRestoresCode}
        errorLine={readOnly ? null : cs.errorLine}
        // Line hints are scaffolding: once the check passes they go, not linger after the code.
        lineHints={
          readOnly || isSandbox || cs.inPersonalSandbox || cs.checkPassed
            ? null
            : getTaskLineHintSets(task)
        }
        // Locked lines (#@lock, puzzle.onlyEdit) show in every view, Go Live included.
        // scrub.afterPass holds #@lock-values values shut until the first pass.
        lockedLines={
          isSandbox || cs.inPersonalSandbox
            ? null
            : !readOnly && cs.scrubHeld
              ? freezeValueLocks(getTaskLockSets(task))
              : getTaskLockSets(task)
        }
        showBlocks={taskShowsBlocks(task)}
        onRunShortcut={readOnly ? undefined : handleRunClick}
        slowMoMarker={slowMoView?.marker ?? null}
        peekBand={peekBand}
        variableLinks={variableLinks.editor}
        runCounts={
          runCountWidgets && {
            ...runCountWidgets,
            onChange: cs.variablesPanel?.setCountPrediction,
            onCommit: cs.variablesPanel?.commitPredictions,
          }
        }
      />
    </div>
  )

  // One picture element for every layout, so course props go here once. Switching side-by-side /
  // tabs remounts it with the finished drawing (useTurtlePlayback.js); switching tabs only hides
  // it, so a playing drawing carries on. Slow-mo and scrub previews (no runId) draw at once.
  const picture = (
    <div style={s.canvasWrap}>
      {/* "Using your last answers: …" while a scrub preview replays the last Run's answers. */}
      <ScrubReplayNote answers={readOnly ? null : cs.scrubReplayAnswers} style={s.replayNote} />
      <TurtlePicture
        task={task}
        code={code}
        result={turtleResult}
        animate={!slowMoView}
        onPlayingChange={setDrawingPlaying}
      />
    </div>
  )

  const variablesStyle = tabbed ? s.variablesFill : s.variablesPanel
  const variablesPanel = slowMoView ? (
    <SlowMoNameTags task={task} slowMo={slowMo} style={variablesStyle} {...variableLinks.panel} />
  ) : (
    <TaskVariablesPanel
      task={inFreePlay ? null : task}
      panel={cs.variablesPanel}
      synced={variablesSynced}
      code={code}
      running={cs.running}
      hidden={isViewingPrev || isTeacherEditing}
      style={variablesStyle}
      {...variableLinks.panel}
    />
  )

  const outputPanel = (
    <OutputPanel
      // During slow-mo the output grows step by step and the check result waits for the
      // last step (the recorded run was checked like any Run).
      output={shownOutput}
      runStatus={holdResult ? null : cs.runStatus}
      inputPrompt={inputPrompt}
      onInputSubmit={cs.handleInputSubmit}
      onInputChange={cs.handleInputChange}
      shown={!tabbed || result.active === 'console'}
      errorHelp={!readOnly && !holdResult}
      code={cs.code}
      checkPassed={holdResult ? false : cs.checkPassed}
      hasCheck={holdResult ? false : !!task?.check}
      checkAttempted={holdResult ? false : cs.checkAttempted}
      fill
      collapsible={false}
      // With tabs the Console is its own tab, so it never folds away.
      leadingActions={
        tabbed ? null : (
          <CollapseTabButton
            onClick={() => setOutputCollapsed(true)}
            direction="down"
            title="Collapse Output"
            ariaLabel="Collapse Output"
          />
        )
      }
    />
  )

  const canvasAndOutput = (
    <div style={s.rightPane}>
      {picture}
      {variablesPanel}
      {!outputCollapsed && <div style={s.outputPane}>{outputPanel}</div>}
      {outputCollapsed && (
        <ConsoleStrip output={shownOutput} onOpen={() => setOutputCollapsed(false)} />
      )}
    </div>
  )

  const resultPane = (
    <ResultPane
      panes={resultPanes.map((id) => ({
        id,
        content: id === 'picture' ? picture : id === 'tags' ? variablesPanel : outputPanel,
      }))}
      active={result.active}
      onSelect={result.select}
      stacked={result.stacked}
      badges={result.badges}
      announcement={result.announcement}
      idPrefix="turtle-result"
      label="Result"
    />
  )

  const body =
    layout === 'below' ? (
      <div style={s.belowStack}>
        <div style={s.belowEditor}>{editor}</div>
        <div style={s.belowResult}>{tabbed ? resultPane : canvasAndOutput}</div>
      </div>
    ) : (
      <SplitPane
        style={s.splitPane}
        defaultSplit={TURTLE_SPLIT}
        left={editor}
        right={tabbed ? resultPane : canvasAndOutput}
      />
    )

  // The outer box is measured (never padded, so its size is steady); the inner one makes room
  // for a tablet's on-screen keyboard so the editor and the result pane stay in view.
  return (
    <div ref={workspaceRef} style={s.workspace} data-layout={layout}>
      <div style={inset ? { ...s.workspaceInner, paddingBottom: inset } : s.workspaceInner}>
        {body}
      </div>
      {lesson?.isPlayground && playgroundFile.element}
      {mapEditorOpen && mapEditorAvailable && (
        <CourseMapEditor
          code={cs.code}
          course={taskCourse}
          onApply={(nextCode) => {
            cs.handleCodeChange(nextCode)
            setMapEditorOpen(false)
          }}
          onClose={() => setMapEditorOpen(false)}
        />
      )}
    </div>
  )
}

const s = {
  splitPane: { flex: '1 1 auto', minHeight: 0, height: 'auto', overflow: 'hidden' },
  workspace: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 auto',
    minHeight: 0,
    minWidth: 0,
  },
  workspaceInner: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 auto',
    minHeight: 0,
    minWidth: 0,
  },
  belowStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    flex: '1 1 auto',
    minHeight: 0,
    overflow: 'hidden',
  },
  belowEditor: { display: 'flex', flexDirection: 'column', flex: '1 1 55%', minHeight: 160 },
  belowResult: { display: 'flex', flexDirection: 'column', flex: '1 1 45%', minHeight: 220 },
  variablesFill: { flex: '1 1 auto', minHeight: 0, maxHeight: '100%' },
  // A Code Arrange task's tile board, scrolling in the editor's place.
  arrangePane: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    padding: '4px 4px 8px',
  },
  editorPane: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    paddingBottom: 4,
  },
  rightPane: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 0,
    gap: 8,
  },
  // Over the top of the picture, so the drawing keeps its size.
  replayNote: { position: 'absolute', top: 6, left: 6, right: 6, zIndex: 1, width: 'fit-content' },
  canvasWrap: {
    position: 'relative',
    display: 'flex',
    flex: '1 1 0',
    minHeight: 160,
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    overflow: 'hidden',
  },
  variablesPanel: { flex: '0 1 auto', maxHeight: '40%' },
  outputPane: {
    display: 'flex',
    flexDirection: 'column',
    flex: '0 0 35%',
    minHeight: 120,
    overflow: 'hidden',
  },
}
