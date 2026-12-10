import { useEffect, useMemo, useRef } from 'react'
import PythonEditor from '../python/PythonEditor'
import { taskShowsBlocks } from '../../shared/blockGuides'
import { getTaskLockSets } from '../../shared/lockedLines'
import SplitPane from '../../shared/SplitPane'
import OutputPanel from '../../app/components/OutputPanel'
import { drawTurtleCommands, sizeCanvasToDisplay } from './draw.js'
import { createTurtleState } from './engine.js'
import { describeTurtleDrawing } from './describe.js'
import { hasTaskCourse } from './course.js'
import CoursePicture from './CoursePicture.jsx'
import { getPeekBand, panelRunForTask } from '../../shared/variablesPanel/variablesPanel.js'

const DEFAULT_TURTLE_STATE = createTurtleState()

// `student` is set only in StudentModal (its run is synced: useStudentCodeState.js); the Builder
// has none, so the canvas is blank. `lineHints` (StudentModal only) shows the task's hints
// read-only (getMirrorLineHintSets, app/components/student-modal/mirrorLineHints.js).
export default function TeacherLiveView({
  task,
  displayState,
  student,
  readOnly,
  onChange,
  onActivity,
  lineHints = null,
  lockedLines, // defaults to the task's own (src/shared/lockedLines.js)
  isInSandbox = false,
  // The #@peek "stopped here" band; worked out from the task, code and synced run if not given.
  peekBand,
  runCounts = null, // read-only #@count widgets (src/shared/runCounts.js)
  resultOnly = false, // Show it, result first: just the drawing, no code
  showMarks = true, // false (Show it): no "Ran OK" / "Error" on the build
  showOutput = true, // false: the caller shows the output itself, or not at all
  // StudentModal's tutor code highlights: PythonEditor props (teacherHighlights,
  // onSelectionChange, onPick, onHighlightDismiss, mirror, editorStyle), or null.
  editorHighlights = null,
}) {
  const canvasRef = useRef(null)
  const turtleResult = student?.currentTurtleResult ?? null
  const commands = turtleResult?.commands ?? []
  const background = turtleResult?.state?.background ?? '#ffffff'
  const turtleState = useMemo(
    () => ({ ...DEFAULT_TURTLE_STATE, ...(turtleResult?.state ?? {}) }),
    [turtleResult?.state]
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    function redraw() {
      sizeCanvasToDisplay(canvas)
      const ctx = canvas.getContext('2d')
      // jsdom (unit tests) has no real canvas 2D context and returns null.
      if (ctx) drawTurtleCommands(ctx, commands, { background, turtle: turtleState })
    }
    redraw()
    const observer = new ResizeObserver(redraw)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [commands, background, turtleState])

  const editor = (
    <div style={s.editor}>
      <PythonEditor
        showBlocks={taskShowsBlocks(task)}
        code={displayState ?? ''}
        readOnly={readOnly}
        onChange={onChange}
        onActivity={onActivity}
        lineHints={lineHints}
        lockedLines={isInSandbox ? null : (lockedLines ?? getTaskLockSets(task))}
        peekBand={
          peekBand !== undefined
            ? peekBand
            : isInSandbox
              ? null
              : getPeekBand(
                  task,
                  displayState ?? '',
                  student
                    ? panelRunForTask(task, { synced: student.currentVariables ?? null })
                    : null
                )
        }
        runCounts={isInSandbox ? null : runCounts}
        pyodideStatus="ready"
        {...editorHighlights}
      />
    </div>
  )

  // A course task (task.course) shows the student's last run on its map(s), finished.
  const canvas = hasTaskCourse(task) ? (
    <div style={s.canvasWrap}>
      <CoursePicture task={task} code={displayState ?? ''} result={turtleResult} animate={false} />
    </div>
  ) : (
    <div style={s.canvasWrap}>
      <canvas
        ref={canvasRef}
        style={s.canvas}
        role="img"
        aria-label={describeTurtleDrawing({ commands, state: turtleState })}
      />
    </div>
  )

  if (resultOnly) return <div style={s.resultWrap}>{canvas}</div>

  // The student's output and input() question under the drawing, read only, as for Python.
  const prompt = student?.currentInputPrompt ?? null
  const picture = (
    <div style={s.picture}>
      {canvas}
      {showOutput && (prompt !== null || !!student?.currentOutput) && (
        <OutputPanel
          output={student.currentOutput ?? ''}
          runStatus={student.lastRunStatus}
          hideStatus={!showMarks}
          inputPrompt={prompt}
          inputReadOnly
          mirroredInputValue={student.currentInput ?? ''}
          collapsible={false}
        />
      )}
    </div>
  )

  return <SplitPane style={s.wrap} defaultSplit={50} left={editor} right={picture} />
}

const s = {
  resultWrap: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' },
  wrap: { flex: '1 1 auto', minHeight: 0, height: '100%' },
  editor: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 },
  picture: { display: 'flex', flexDirection: 'column', gap: 8, height: '100%', minHeight: 0 },
  canvasWrap: {
    display: 'flex',
    height: '100%',
    minHeight: 150,
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    overflow: 'hidden',
  },
  canvas: { width: '100%', height: '100%', display: 'block' },
}
