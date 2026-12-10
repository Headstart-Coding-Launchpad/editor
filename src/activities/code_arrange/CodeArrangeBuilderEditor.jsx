import React, { useRef, useState } from 'react'
import { getLessonModule } from '../../modules/registry'
import {
  evaluateFeedbackCheckResults,
  evaluateSingleCheck,
  normalizeChecks,
  outputForChecks,
} from '../../modules/checks'
import {
  assembleCodeArrangement,
  buildSolutionSlotState,
  getCodeArrangeEntryFile,
  getTaskPool,
  isArrangementComplete,
  pruneSlotState,
} from '../../shared/codeArrange'
import { INDENT_MODE, MAX_INDENT_DEPTH, isIndentArrangeTask } from '../../shared/codeArrangeIndent'
import { taskShowsBlocks } from '../../shared/blockGuides'
import CodeArrangeTask from './CodeArrangeTask'
import {
  getSlotTileFeedback,
  setSlotTileFeedback,
  switchArrangeMode,
} from './codeArrangeBuilder.js'
import { Field } from '../../builder/components/task-editor/TaskEditorFields'
import TaskPreviewPanel from '../../builder/components/task-editor/TaskPreviewPanel'
import { getModuleDefinition } from '../../modules/definitions.js'
import CoursePicture from '../../modules/turtle/CoursePicture.jsx'
import StagePane from '../../shared/stage/StagePane.jsx'
import { CODE_ARRANGE_PYTHON_MODULE_TYPES } from '../legacyValidation.js'
import { hostModuleFor, usesHostWorkspace } from './definition.js'

// The Arrange form's Language choice: the code-arrange host modules.
const LANGUAGE_CHOICES = [
  { value: 'python', label: 'Python' },
  { value: 'turtle', label: 'Python Turtle' },
  { value: 'html', label: 'HTML' },
]

let nextFragmentSeq = 1
function makeFragmentId(prefix) {
  return `${prefix}-${Date.now()}-${nextFragmentSeq++}`
}

function makeSlotPart() {
  return { type: 'slot', id: makeFragmentId('slot'), code: '' }
}

// A newly added line defaults to a single blank with no surrounding text —
// the degenerate "whole line" shape — since that's the most common case;
// authors extend it with fixed text and/or more blanks via the composer.
function makeLine() {
  return { id: makeFragmentId('line'), parts: [makeSlotPart()] }
}

// Indent mode: a line is its code and correct depth.
function makeIndentLine(depth = 0) {
  return { id: makeFragmentId('line'), code: '', depth }
}

const DEPTH_CHOICES = Array.from({ length: MAX_INDENT_DEPTH + 1 }, (_, depth) => depth)

// Visual authoring UI (not a raw JSON-shaped form) for the `code_arrange`
// task type: an ordered, reorderable list of lines, each built the same way
// as an alternating fixed-text / blank-slot "parts" composer (a line that's
// just one blank with no text is a whole draggable line; a line mixing text
// and blanks reads like `for i in range(___):`) — plus one shared task-level
// list of distractor tiles, an entry-file picker for HTML, the module's
// ordinary completion-check editor, and a live preview that runs the
// assembled program through the *same* runtime module the student pipeline
// uses (getLessonModule(...).runtime), so authors can drag a test
// arrangement and confirm their checks pass before publishing.
//
// A Turtle arrangement's preview also draws the run (its course map(s) too), and a Python one
// that draws on the Stage shows the Stage; the Turtle and Stage checks read that run. The
// module's own fields (course, stageTarget, slowMo, showVariables) are kept as authored.
export default function CodeArrangeEditor({ task, onUpdate }) {
  const indentMode = isIndentArrangeTask(task)
  // Indent mode is Python-language only (python, turtle).
  const moduleType =
    indentMode && !CODE_ARRANGE_PYTHON_MODULE_TYPES.includes(task.moduleType)
      ? 'python'
      : hostModuleFor(task.moduleType)
  const usesPython = getModuleDefinition(moduleType)?.meta?.language === 'python'
  const isTurtle = moduleType === 'turtle'
  const lessonMod = getLessonModule(moduleType)
  const lines = task.lines ?? []
  const distractors = task.distractors ?? []

  const [previewSlotState, setPreviewSlotState] = useState({})
  const [previewOutput, setPreviewOutput] = useState('')
  const previewRuntimeTextRef = useRef(undefined)
  const [previewRunStatus, setPreviewRunStatus] = useState(null)
  const [previewRunning, setPreviewRunning] = useState(false)
  const [previewIframeSrc, setPreviewIframeSrc] = useState(null)
  const [previewCheckPassed, setPreviewCheckPassed] = useState(false)
  const [previewCheckAttempted, setPreviewCheckAttempted] = useState(false)
  const [previewPyodideStatus, setPreviewPyodideStatus] = useState(
    lessonMod.runtime.isReady?.() ? 'ready' : 'idle'
  )
  const [previewInputPrompt, setPreviewInputPrompt] = useState(null)
  // The last preview run's Turtle drawing / Stage drawing (with its stageTarget's commands).
  const [previewTurtle, setPreviewTurtle] = useState(null)
  const [previewStage, setPreviewStage] = useState(null)
  const iframeRef = React.useRef(null)
  const previewAppendOutputRef = useRef(null)

  function set(field, value) {
    onUpdate({ ...task, [field]: value })
  }

  // Every structural edit (removing a line, a part, or a distractor) can
  // invalidate ids the in-progress Builder preview arrangement is holding
  // onto. Rather than track that per call site, re-derive the next task and
  // drop any preview selection that no longer resolves to a real slot/tile —
  // harmless no-op when nothing changed, cheap given these tasks are small.
  function applyTask(nextTask) {
    onUpdate(nextTask)
    setPreviewSlotState((prev) => pruneSlotState(nextTask, prev))
  }

  function handleModeChange(mode) {
    applyTask(switchArrangeMode(task, mode))
    resetPreviewRun()
  }

  function applyLines(nextLines) {
    applyTask({ ...task, lines: nextLines })
  }

  function updateLine(index, updater) {
    applyLines(lines.map((line, i) => (i === index ? updater(line) : line)))
  }

  function addLine(afterIndex) {
    const next = [...lines]
    // A new indent line starts level with the one above it.
    const line = indentMode ? makeIndentLine(lines[afterIndex]?.depth ?? 0) : makeLine()
    next.splice(afterIndex + 1, 0, line)
    applyLines(next)
  }

  function removeLine(index) {
    applyLines(lines.filter((_, i) => i !== index))
  }

  function moveLine(index, direction) {
    const target = index + direction
    if (target < 0 || target >= lines.length) return
    const next = [...lines]
    ;[next[index], next[target]] = [next[target], next[index]]
    applyLines(next)
  }

  function addPart(index, type) {
    updateLine(index, (line) => ({
      ...line,
      parts: [...(line.parts ?? []), type === 'slot' ? makeSlotPart() : { type: 'text', text: '' }],
    }))
  }
  function updatePart(index, partIndex, updater) {
    updateLine(index, (line) => ({
      ...line,
      parts: line.parts.map((p, i) => (i === partIndex ? updater(p) : p)),
    }))
  }
  function removePart(index, partIndex) {
    updateLine(index, (line) => ({ ...line, parts: line.parts.filter((_, i) => i !== partIndex) }))
  }
  function movePart(index, partIndex, direction) {
    updateLine(index, (line) => {
      const target = partIndex + direction
      if (target < 0 || target >= line.parts.length) return line
      const parts = [...line.parts]
      ;[parts[partIndex], parts[target]] = [parts[target], parts[partIndex]]
      return { ...line, parts }
    })
  }
  function updatePartText(index, partIndex, text) {
    updatePart(index, partIndex, (part) => ({ ...part, text }))
  }
  function updatePartCode(index, partIndex, code) {
    updatePart(index, partIndex, (part) => ({ ...part, code }))
  }
  function updatePartTileFeedback(index, partIndex, tileId, feedback) {
    updatePart(index, partIndex, (part) => setSlotTileFeedback(part, tileId, feedback))
  }

  function applyDistractors(nextDistractors) {
    applyTask({ ...task, distractors: nextDistractors })
  }
  function addDistractor() {
    applyDistractors([...distractors, { id: makeFragmentId('distractor'), code: '' }])
  }
  function updateDistractor(index, code) {
    applyDistractors(distractors.map((d, i) => (i === index ? { ...d, code } : d)))
  }
  // Tile feedback: shown the moment this distractor is dropped into any blank. An empty hint is
  // removed rather than saved as "".
  function updateDistractorHint(index, hint) {
    applyDistractors(
      distractors.map((d, i) => {
        if (i !== index) return d
        const { hint: _hint, ...rest } = d
        return hint ? { ...rest, hint } : rest
      })
    )
  }
  function removeDistractor(index) {
    applyDistractors(distractors.filter((_, i) => i !== index))
  }

  function handleEntryFileChange(entryFile) {
    const files = task.starterFiles?.length ? [...task.starterFiles] : []
    if (!files.some((f) => f.name === entryFile))
      files.unshift({ name: entryFile, type: 'html', content: '' })
    onUpdate({ ...task, entryFile, starterFiles: files })
  }

  function updateStaticFile(index, updates) {
    const files = (task.starterFiles ?? []).map((f, i) => (i === index ? { ...f, ...updates } : f))
    set('starterFiles', files)
  }

  function addStaticFile() {
    set('starterFiles', [
      ...(task.starterFiles ?? []),
      { name: 'style.css', type: 'css', content: '' },
    ])
  }

  function removeStaticFile(index) {
    set(
      'starterFiles',
      (task.starterFiles ?? []).filter((_, i) => i !== index)
    )
  }

  function resetPreviewRun() {
    setPreviewOutput('')
    setPreviewRunStatus(null)
    setPreviewCheckAttempted(false)
    setPreviewCheckPassed(false)
    setPreviewIframeSrc(null)
    setPreviewInputPrompt(null)
    setPreviewTurtle(null)
    setPreviewStage(null)
  }

  function buildPreviewFiles(assembledCode) {
    const entryFile = getCodeArrangeEntryFile(task)
    const others = (task.starterFiles ?? []).filter((f) => f.name !== entryFile)
    return [{ name: entryFile, type: 'html', content: assembledCode ?? '' }, ...others]
  }

  async function handlePreviewRun() {
    const assembled = assembleCodeArrangement(task, previewSlotState)
    if (assembled == null || previewRunning) return
    setPreviewRunning(true)
    resetPreviewRun()

    if (usesPython) {
      try {
        if (!lessonMod.runtime.isReady()) {
          setPreviewPyodideStatus('loading')
          await lessonMod.runtime.init((msg) => setPreviewPyodideStatus(msg))
          setPreviewPyodideStatus('ready')
        }
        let accumulated = ''
        const echoOutput = (text) => {
          accumulated += text
          setPreviewOutput(accumulated)
        }
        previewAppendOutputRef.current = echoOutput
        const result = await lessonMod.runtime.run(assembled, task, {
          onOutput: echoOutput,
          onInputRequired: (p) => setPreviewInputPrompt(p),
        })
        setPreviewInputPrompt(null)
        previewRuntimeTextRef.current = result.runtimeText

        if (result.status === 'stopped') return

        setPreviewRunStatus(result.status)
        const stage = result.stage
          ? { commands: result.stage.commands ?? [], target: result.stageTarget ?? null }
          : null
        setPreviewTurtle(result.turtle ?? null)
        setPreviewStage(stage)
        if (task.check) {
          // The same context a classroom Run builds (src/app/hooks/runWithRuntime.js).
          const context = {
            status: result.status,
            code: assembled,
            variables: result.variables ?? {},
            turtle: result.turtle ?? null,
            stage,
            ran: true,
          }
          const passed = normalizeChecks(task.check).every((c) =>
            evaluateSingleCheck(c, outputForChecks(accumulated, result), context)
          )
          setPreviewCheckPassed(passed)
          setPreviewCheckAttempted(true)
          set('_checkTested', true)
        }
      } catch {
        lessonMod.runtime.stop()
        setPreviewRunStatus('error')
      } finally {
        setPreviewRunning(false)
      }
      return
    }

    const files = buildPreviewFiles(assembled)
    const src = lessonMod.runtime.buildPreviewSrc(
      { files, entryFile: getCodeArrangeEntryFile(task) },
      task,
      { assets: [], assetsPath: '', storageAssets: [] }
    )
    setPreviewIframeSrc(src)
    setPreviewRunStatus('success')
    lessonMod.runtime
      .waitForPreviewText()
      .then((text) => {
        setPreviewOutput(text)
        if (task.check) {
          const iframeDoc = lessonMod.runtime.getPreviewDoc(src)
          const codeStr = files.map((f) => f.content).join('\n')
          const passed = normalizeChecks(task.check).every((c) =>
            evaluateSingleCheck(c, text, { code: codeStr, iframeDoc, ran: true })
          )
          setPreviewCheckPassed(passed)
          setPreviewCheckAttempted(true)
          set('_checkTested', true)
        }
        setPreviewRunning(false)
      })
      .catch((err) => {
        console.error('Failed to read HTML preview output for check evaluation', err)
        setPreviewRunStatus('error')
        setPreviewRunning(false)
      })
  }

  function handlePreviewInputSubmit(value) {
    previewAppendOutputRef.current?.(value + '\n')
    setPreviewInputPrompt(null)
    lessonMod.runtime.provideInput(value)
  }

  function handleLoadSolution() {
    setPreviewSlotState(buildSolutionSlotState(task))
    resetPreviewRun()
  }

  function handleClearPreview() {
    setPreviewSlotState({})
    resetPreviewRun()
  }

  const CheckEditor = lessonMod?.CheckEditor ?? null
  const pool = indentMode ? [] : getTaskPool(task)
  const previewAssembled = assembleCodeArrangement(task, previewSlotState)
  const previewComplete = isArrangementComplete(task, previewSlotState)
  const feedbackPreview =
    task.check && previewCheckAttempted
      ? evaluateFeedbackCheckResults(
          task,
          outputForChecks(previewOutput, { runtimeText: previewRuntimeTextRef.current }),
          { code: previewAssembled ?? '', status: previewRunStatus }
        )
      : []

  return (
    <>
      <Field label="Arrange mode">
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <label className="te-carry-radio-label">
            <input type="radio" checked={!indentMode} onChange={() => handleModeChange('slots')} />
            Tiles into blanks
          </label>
          <label className="te-carry-radio-label">
            <input
              type="radio"
              checked={indentMode}
              onChange={() => handleModeChange(INDENT_MODE)}
            />
            Indent (lines fixed, students set each depth)
          </label>
        </div>
      </Field>

      {indentMode && (
        <IndentModeFields
          task={task}
          lines={lines}
          onUpdate={onUpdate}
          updateLine={updateLine}
          moveLine={moveLine}
          addLine={addLine}
          removeLine={removeLine}
        />
      )}

      <Field label="Language">
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          {LANGUAGE_CHOICES.filter(
            (choice) => !indentMode || CODE_ARRANGE_PYTHON_MODULE_TYPES.includes(choice.value)
          ).map((choice) => (
            <label key={choice.value} className="te-carry-radio-label">
              <input
                type="radio"
                checked={moduleType === choice.value}
                onChange={() => onUpdate({ ...task, moduleType: choice.value })}
              />
              {choice.label}
            </label>
          ))}
        </div>
      </Field>

      {!indentMode && (
        <>
          {moduleType === 'html' && (
            <Field label="Entry file" hint="The assembled lines become this file's content">
              <input
                className="te-input"
                value={task.entryFile ?? 'index.html'}
                onChange={(e) => handleEntryFileChange(e.target.value)}
              />
            </Field>
          )}

          <Field
            label="Program lines"
            hint="Each line is built from fixed text and blanks — a line with just one blank behaves like a whole draggable line"
          >
            <div style={caStyles.lineList}>
              {lines.map((line, index) => (
                <LineEditor
                  key={line.id}
                  line={line}
                  index={index}
                  total={lines.length}
                  onMoveUp={() => moveLine(index, -1)}
                  onMoveDown={() => moveLine(index, 1)}
                  onInsertBelow={() => addLine(index)}
                  onRemove={() => removeLine(index)}
                  disableRemove={lines.length <= 1}
                  onAddPart={(type) => addPart(index, type)}
                  onUpdatePartText={(partIndex, text) => updatePartText(index, partIndex, text)}
                  onUpdatePartCode={(partIndex, code) => updatePartCode(index, partIndex, code)}
                  onUpdatePartTileFeedback={(partIndex, tileId, feedback) =>
                    updatePartTileFeedback(index, partIndex, tileId, feedback)
                  }
                  pool={pool}
                  onMovePart={(partIndex, direction) => movePart(index, partIndex, direction)}
                  onRemovePart={(partIndex) => removePart(index, partIndex)}
                />
              ))}
            </div>
            <button
              type="button"
              className="te-secondary-btn"
              onClick={() => addLine(lines.length - 1)}
              style={{ marginTop: 8 }}
            >
              + Add line
            </button>
          </Field>

          <Field
            label="Distractor tiles"
            hint="Wrong tiles added to the one shared pool — students can drag any of these into any blank. A hint shows in red under the line the moment that tile is dropped into a blank."
          >
            <div className="te-quiz-answer-stack">
              {distractors.map((d, index) => (
                <div key={d.id} className="te-quiz-answer-card">
                  <input
                    className="te-input"
                    style={caStyles.chipInput}
                    value={d.code ?? ''}
                    onChange={(e) => updateDistractor(index, e.target.value)}
                    placeholder="A plausible but wrong value"
                    spellCheck={false}
                  />
                  <input
                    className="te-input"
                    style={caStyles.hintInput}
                    value={d.hint ?? ''}
                    onChange={(e) => updateDistractorHint(index, e.target.value)}
                    placeholder="Hint when dropped (optional)"
                    aria-label={`Distractor ${index + 1} hint`}
                  />
                  <button
                    type="button"
                    className="te-remove-btn"
                    onClick={() => removeDistractor(index)}
                    title="Remove distractor"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="te-secondary-btn"
              onClick={addDistractor}
              style={{ marginTop: 8 }}
            >
              + Add distractor
            </button>
          </Field>
        </>
      )}

      {moduleType === 'html' && (
        <Field
          label="Other files"
          hint="Static files that aren't assembled from tiles, e.g. style.css"
        >
          <div className="te-quiz-answer-stack">
            {(task.starterFiles ?? [])
              .filter((f) => f.name !== (task.entryFile ?? 'index.html'))
              .map((f) => {
                const index = (task.starterFiles ?? []).findIndex((candidate) => candidate === f)
                return (
                  <div key={f.name} className="te-quiz-answer-card">
                    <input
                      className="te-input"
                      style={{ maxWidth: 160 }}
                      value={f.name}
                      onChange={(e) => updateStaticFile(index, { name: e.target.value })}
                    />
                    <textarea
                      className="te-input"
                      style={caStyles.codeTextarea}
                      value={f.content ?? ''}
                      onChange={(e) => updateStaticFile(index, { content: e.target.value })}
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      className="te-secondary-btn"
                      onClick={() => removeStaticFile(index)}
                    >
                      Remove
                    </button>
                  </div>
                )
              })}
          </div>
          <button
            type="button"
            className="te-secondary-btn"
            onClick={addStaticFile}
            style={{ marginTop: 8 }}
          >
            Add file
          </button>
        </Field>
      )}

      <Field label="Completion check">
        <label
          className={
            task.check
              ? 'te-option-toggle-card te-option-toggle-card--active'
              : 'te-option-toggle-card'
          }
        >
          <input
            type="checkbox"
            checked={!!task.check}
            onChange={(e) =>
              set('check', e.target.checked ? (lessonMod?.defaultCheck?.('run') ?? null) : null)
            }
            className="te-option-choice-input"
          />
          <span className="te-option-choice-title">Enable check</span>
          <span
            className={
              task.check
                ? 'te-option-choice-text te-option-choice-text--active'
                : 'te-option-choice-text'
            }
          >
            Evaluated against the real run result of the assembled program.
          </span>
        </label>
        {task.check && CheckEditor && (
          <CheckEditor
            task={task}
            lesson={{ type: moduleType }}
            onUpdate={onUpdate}
            interactionMode="run"
            output={previewOutput}
            activePythonCode={previewAssembled ?? ''}
            activeFiles={buildPreviewFiles(previewAssembled ?? '')}
          />
        )}
      </Field>

      <TaskPreviewPanel>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="te-secondary-btn"
            onClick={handleLoadSolution}
            disabled={Object.keys(buildSolutionSlotState(task)).length === 0}
          >
            Load authored solution
          </button>
          <button type="button" className="te-secondary-btn" onClick={handleClearPreview}>
            Clear
          </button>
        </div>
        <CodeArrangeTask
          task={task}
          moduleType={moduleType}
          selectedAnswer={previewSlotState}
          onSelectAnswer={setPreviewSlotState}
          output={previewOutput}
          runStatus={previewRunStatus}
          inputPrompt={previewInputPrompt}
          onInputSubmit={handlePreviewInputSubmit}
          running={previewRunning}
          checkPassed={previewCheckPassed}
          checkAttempted={previewCheckAttempted}
          pyodideStatus={previewPyodideStatus}
          iframeSrc={previewIframeSrc}
          iframeRef={iframeRef}
          onRun={handlePreviewRun}
          resultExtra={
            isTurtle ? (
              <div style={caStyles.previewPicture}>
                <CoursePicture task={task} result={previewTurtle} animate={false} />
              </div>
            ) : usesHostWorkspace(task) ? (
              <StagePane
                commands={previewStage?.commands ?? []}
                target={previewStage?.target ?? null}
                ran={!!previewStage}
                style={caStyles.previewStage}
              />
            ) : null
          }
        />
        {previewCheckAttempted && (
          <div
            style={{
              marginTop: 10,
              border: '1px solid',
              borderRadius: 8,
              padding: '10px 14px',
              fontFamily: 'var(--font-body)',
              fontSize: '0.88rem',
              lineHeight: 1.6,
              background: previewCheckPassed ? '#f0fdf4' : '#fffbeb',
              borderColor: previewCheckPassed ? '#bbf7d0' : '#fde68a',
            }}
          >
            {previewCheckPassed
              ? 'Check passes — students will see the completion banner.'
              : 'Check does not pass with this ordering — try another arrangement or review the check.'}
            {feedbackPreview.some((r) => r.passed) && (
              <div style={{ marginTop: 6, color: '#92400e' }}>
                Feedback check matched:{' '}
                {feedbackPreview.find((r) => r.passed)?.hint || '(no hint set)'}
              </div>
            )}
          </div>
        )}
        {!previewComplete && (
          <div
            style={{
              marginTop: 10,
              fontFamily: 'var(--font-body)',
              fontSize: '0.82rem',
              color: '#6b7280',
            }}
          >
            Drag tiles into every slot above, or use "Load authored solution", to test-run this
            task.
          </div>
        )}
      </TaskPreviewPanel>
    </>
  )
}

// Indent mode's own fields: the fixed lines (code, correct depth, starting depth, lock) and the
// block-bracket option.
function IndentModeFields({ task, lines, onUpdate, updateLine, moveLine, addLine, removeLine }) {
  return (
    <>
      <Field
        label="Program lines"
        hint="Lines stay in this order. Depth is the correct indent (0 = none). Starts at sets where a line begins, for a fix-the-indent task. Locked lines can't be moved."
      >
        <div style={caStyles.lineList}>
          {lines.map((line, index) => (
            <IndentLineEditor
              key={line.id}
              line={line}
              index={index}
              total={lines.length}
              onChange={(next) => updateLine(index, () => next)}
              onMoveUp={() => moveLine(index, -1)}
              onMoveDown={() => moveLine(index, 1)}
              onInsertBelow={() => addLine(index)}
              onRemove={() => removeLine(index)}
              disableRemove={lines.length <= 1}
            />
          ))}
        </div>
        <button
          type="button"
          className="te-secondary-btn"
          onClick={() => addLine(lines.length - 1)}
          style={{ marginTop: 8 }}
        >
          + Add line
        </button>
      </Field>

      <Field label="Block brackets" hint="optional">
        <label className="te-check-toggle" style={{ alignSelf: 'flex-start' }}>
          <input
            type="checkbox"
            checked={taskShowsBlocks(task)}
            onChange={(e) => {
              const { showBlocks: _showBlocks, ...rest } = task
              onUpdate(e.target.checked ? rest : { ...task, showBlocks: false })
            }}
          />
          Show coloured brackets for each indented block (students can hide them)
        </label>
      </Field>
    </>
  )
}

// Indent mode: one line's code, correct depth, starting depth and lock, with the same
// reorder/insert/remove controls as a tile line.
function IndentLineEditor({
  line,
  index,
  total,
  onChange,
  onMoveUp,
  onMoveDown,
  onInsertBelow,
  onRemove,
  disableRemove,
}) {
  const n = index + 1
  const locked = line.locked === true
  function setField(field, value) {
    const next = { ...line }
    if (value === undefined) delete next[field]
    else next[field] = value
    onChange(next)
  }
  return (
    <div style={caStyles.lineCard}>
      <div style={caStyles.indentRow}>
        <span className="te-quiz-answer-badge">{n}</span>
        <input
          className="te-input"
          style={{ ...caStyles.chipInput, flex: 1, minWidth: 180 }}
          value={line.code ?? ''}
          onChange={(e) => setField('code', e.target.value.trimStart())}
          placeholder="Code for this line (no leading spaces)"
          aria-label={`Line ${n} code`}
          spellCheck={false}
        />
        <label style={caStyles.indentLabel}>
          Depth
          <select
            className="te-input"
            style={caStyles.depthSelect}
            value={line.depth ?? 0}
            onChange={(e) => setField('depth', Number(e.target.value))}
            aria-label={`Line ${n} depth`}
          >
            {DEPTH_CHOICES.map((depth) => (
              <option key={depth} value={depth}>
                {depth}
              </option>
            ))}
          </select>
        </label>
        <label style={caStyles.indentLabel}>
          Starts at
          <select
            className="te-input"
            style={caStyles.depthSelect}
            value={line.start == null ? '' : line.start}
            onChange={(e) =>
              setField('start', e.target.value === '' ? undefined : Number(e.target.value))
            }
            disabled={locked}
            aria-label={`Line ${n} starts at`}
          >
            <option value="">0 (default)</option>
            {DEPTH_CHOICES.map((depth) => (
              <option key={depth} value={depth}>
                {depth}
              </option>
            ))}
          </select>
        </label>
        <label className="te-check-toggle" style={caStyles.indentLabel}>
          <input
            type="checkbox"
            checked={locked}
            onChange={(e) => setField('locked', e.target.checked ? true : undefined)}
            aria-label={`Lock line ${n}`}
          />
          Locked
        </label>
        <div style={caStyles.lineControls}>
          <button
            type="button"
            className="te-remove-btn"
            onClick={onMoveUp}
            disabled={index === 0}
            title="Move line up"
          >
            ▲
          </button>
          <button
            type="button"
            className="te-remove-btn"
            onClick={onMoveDown}
            disabled={index === total - 1}
            title="Move line down"
          >
            ▼
          </button>
          <button type="button" className="te-secondary-btn" onClick={onInsertBelow}>
            + Insert below
          </button>
          <button
            type="button"
            className="te-remove-btn"
            onClick={onRemove}
            disabled={disableRemove}
            title="Remove line"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  )
}

// One line's authoring card: reorder/insert/remove controls, and the parts
// composer every line uses (a "whole line" is just a single-slot line
// composed the same way as any other).
function LineEditor({
  line,
  index,
  total,
  disableRemove,
  onMoveUp,
  onMoveDown,
  onInsertBelow,
  onRemove,
  onAddPart,
  onUpdatePartText,
  onUpdatePartCode,
  onUpdatePartTileFeedback,
  onMovePart,
  onRemovePart,
  pool = [],
}) {
  return (
    <div style={caStyles.lineCard}>
      <div style={caStyles.lineHeader}>
        <span className="te-quiz-answer-badge">{index + 1}</span>
        <div style={caStyles.lineControls}>
          <button
            type="button"
            className="te-remove-btn"
            onClick={onMoveUp}
            disabled={index === 0}
            title="Move line up"
          >
            ▲
          </button>
          <button
            type="button"
            className="te-remove-btn"
            onClick={onMoveDown}
            disabled={index === total - 1}
            title="Move line down"
          >
            ▼
          </button>
          <button type="button" className="te-secondary-btn" onClick={onInsertBelow}>
            + Insert below
          </button>
          <button
            type="button"
            className="te-remove-btn"
            onClick={onRemove}
            disabled={disableRemove}
            title="Remove line"
          >
            ✕
          </button>
        </div>
      </div>

      <div style={caStyles.lineBody}>
        <div style={caStyles.partsComposer}>
          {(line.parts ?? []).length === 0 && (
            <span style={caStyles.emptyHint}>No parts yet — add fixed text or a blank below.</span>
          )}
          {(line.parts ?? []).map((part, partIndex) =>
            part?.type === 'slot' ? (
              <SlotPartChip
                key={partIndex}
                part={part}
                index={partIndex}
                total={line.parts.length}
                onUpdateCode={(code) => onUpdatePartCode(partIndex, code)}
                onUpdateTileFeedback={(tileId, feedback) =>
                  onUpdatePartTileFeedback?.(partIndex, tileId, feedback)
                }
                otherTiles={pool.filter((tile) => tile.id !== part.id)}
                onMove={(direction) => onMovePart(partIndex, direction)}
                onRemove={() => onRemovePart(partIndex)}
              />
            ) : (
              <TextPartChip
                key={partIndex}
                part={part}
                index={partIndex}
                total={line.parts.length}
                onUpdateText={(text) => onUpdatePartText(partIndex, text)}
                onMove={(direction) => onMovePart(partIndex, direction)}
                onRemove={() => onRemovePart(partIndex)}
              />
            )
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button type="button" className="te-secondary-btn" onClick={() => onAddPart('text')}>
            + Add fixed text
          </button>
          <button type="button" className="te-secondary-btn" onClick={() => onAddPart('slot')}>
            + Add blank
          </button>
        </div>
        <LinePreview parts={line.parts ?? []} />
      </div>
    </div>
  )
}

// A read-only strip showing how the parts sequence currently reads, so
// authors can see fixed text vs. blanks at a glance while composing.
function LinePreview({ parts }) {
  if (parts.length === 0) return null
  return (
    <div style={caStyles.linePreview}>
      {parts.map((part, i) =>
        part.type === 'slot' ? (
          <span key={i} style={caStyles.linePreviewSlot}>
            {part.code?.trim() ? part.code : '(blank)'}
          </span>
        ) : (
          <span key={i} style={caStyles.linePreviewText}>
            {part.text || '·'}
          </span>
        )
      )}
    </div>
  )
}

// A fixed-text segment in the parts composer.
function TextPartChip({ part, index, total, onUpdateText, onMove, onRemove }) {
  return (
    <div style={caStyles.textChip}>
      <span style={caStyles.chipLabel}>Text</span>
      <input
        className="te-input"
        style={caStyles.chipInput}
        value={part.text ?? ''}
        onChange={(e) => onUpdateText(e.target.value)}
        placeholder="Fixed text"
        spellCheck={false}
      />
      <div style={caStyles.chipControls}>
        <button
          type="button"
          className="te-remove-btn"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          title="Move earlier"
        >
          ◀
        </button>
        <button
          type="button"
          className="te-remove-btn"
          onClick={() => onMove(1)}
          disabled={index === total - 1}
          title="Move later"
        >
          ▶
        </button>
        <button type="button" className="te-remove-btn" onClick={onRemove} title="Remove text">
          ✕
        </button>
      </div>
    </div>
  )
}

// A blank-slot segment in the parts composer: just its own correct value —
// distractors are authored once, task-wide, in the shared "Distractor
// tiles" field below the line list.
function SlotPartChip({
  part,
  index,
  total,
  onUpdateCode,
  onUpdateTileFeedback,
  otherTiles = [],
  onMove,
  onRemove,
}) {
  return (
    <div style={caStyles.slotChip}>
      <div style={caStyles.chipHeader}>
        <span style={{ ...caStyles.chipLabel, ...caStyles.chipLabelSlot }}>Blank</span>
        <div style={caStyles.chipControls}>
          <button
            type="button"
            className="te-remove-btn"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            title="Move earlier"
          >
            ◀
          </button>
          <button
            type="button"
            className="te-remove-btn"
            onClick={() => onMove(1)}
            disabled={index === total - 1}
            title="Move later"
          >
            ▶
          </button>
          <button type="button" className="te-remove-btn" onClick={onRemove} title="Remove blank">
            ✕
          </button>
        </div>
      </div>
      <input
        className="te-input"
        style={caStyles.chipInput}
        value={part.code ?? ''}
        onChange={(e) => onUpdateCode(e.target.value)}
        placeholder="Correct value for this blank"
        spellCheck={false}
      />
      {otherTiles.length > 0 && (
        <SlotTileFeedbackEditor
          part={part}
          otherTiles={otherTiles}
          onChange={onUpdateTileFeedback}
        />
      )}
    </div>
  )
}

// Optional tile feedback for one blank: for each other tile in the pool, whether it is known to
// be wrong here (flagged with a hint the moment it is dropped in), also fine here (never
// flagged), or left to the run (the default). Distractors are flagged anyway once a task uses
// tile feedback; marking one wrong here gives it a hint specific to this blank.
function SlotTileFeedbackEditor({ part, otherTiles, onChange }) {
  const setCount =
    (Array.isArray(part.wrongTiles) ? part.wrongTiles.length : 0) +
    (Array.isArray(part.alsoAccepts) ? part.alsoAccepts.length : 0)
  return (
    <details style={caStyles.feedbackDetails}>
      <summary style={caStyles.feedbackSummary}>
        Tile feedback{setCount > 0 ? ` (${setCount})` : ''}
      </summary>
      <div style={caStyles.feedbackList}>
        {otherTiles.map((tile) => {
          const feedback = getSlotTileFeedback(part, tile.id)
          const label = tile.code?.trim() ? tile.code : '(empty)'
          return (
            <div key={tile.id} style={caStyles.feedbackRow}>
              <code style={caStyles.feedbackCode}>{label}</code>
              <select
                className="te-input"
                style={caStyles.feedbackSelect}
                value={feedback.kind}
                aria-label={`In this blank: ${label}`}
                onChange={(e) => onChange?.(tile.id, { kind: e.target.value, hint: feedback.hint })}
              >
                <option value="none">Run decides</option>
                <option value="wrong">Wrong here</option>
                <option value="accept">Also fine here</option>
              </select>
              {feedback.kind === 'wrong' && (
                <input
                  className="te-input"
                  style={caStyles.hintInput}
                  value={feedback.hint}
                  onChange={(e) => onChange?.(tile.id, { kind: 'wrong', hint: e.target.value })}
                  placeholder="Hint shown when dropped here"
                  aria-label={`Hint when ${label} is dropped here`}
                />
              )}
            </div>
          )
        })}
      </div>
    </details>
  )
}

// JetBrains Mono renders operators like != and <= as ligatures (≠, ≤);
// students must see the literal characters they will type.
const codeFont = {
  fontFamily: "'JetBrains Mono', monospace",
  fontVariantLigatures: 'none',
  fontFeatureSettings: '"liga" 0, "calt" 0',
}

const caStyles = {
  // The preview run's Turtle picture / Stage, above its console.
  previewPicture: {
    display: 'flex',
    height: 260,
    flexShrink: 0,
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    overflow: 'hidden',
  },
  previewStage: { flexShrink: 0, height: 260 },
  indentRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  indentLabel: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontFamily: 'var(--font-body)',
    fontSize: '0.82rem',
    color: '#4b5563',
  },
  depthSelect: {
    width: 'auto',
    minWidth: 64,
    padding: '4px 6px',
  },
  codeTextarea: {
    minHeight: 80,
    resize: 'vertical',
    ...codeFont,
    fontSize: '0.86rem',
    whiteSpace: 'pre',
    overflow: 'auto',
  },
  lineList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  lineCard: {
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    padding: 12,
    background: '#fff',
  },
  lineHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  lineControls: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
  },
  lineBody: {
    display: 'flex',
    flexDirection: 'column',
  },
  partsComposer: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    background: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
  },
  emptyHint: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.82rem',
    color: '#9ca3af',
  },
  chipLabel: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.68rem',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: '#6b7280',
  },
  chipLabelSlot: {
    color: 'var(--colour-primary)',
  },
  chipInput: {
    width: 160,
    ...codeFont,
    fontSize: '0.85rem',
  },
  chipControls: {
    display: 'flex',
    gap: 4,
  },
  chipHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  textChip: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: '6px 10px',
    borderRadius: 6,
    border: '1px dashed #d1d5db',
    background: '#fff',
  },
  slotChip: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 200,
    padding: '8px 10px',
    borderRadius: 6,
    border: '2px solid var(--colour-primary)',
    background: '#f5f3ff',
  },
  hintInput: {
    flex: 1,
    minWidth: 160,
    fontSize: '0.85rem',
  },
  feedbackDetails: {
    marginTop: 6,
  },
  feedbackSummary: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.78rem',
    fontWeight: 600,
    color: '#6b7280',
    cursor: 'pointer',
  },
  feedbackList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    marginTop: 6,
  },
  feedbackRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  feedbackCode: {
    ...codeFont,
    fontSize: '0.8rem',
    whiteSpace: 'pre',
    padding: '1px 6px',
    borderRadius: 4,
    background: '#fff',
    border: '1px solid #e5e7eb',
  },
  feedbackSelect: {
    width: 'auto',
    fontSize: '0.8rem',
  },
  linePreview: {
    marginTop: 10,
    padding: '8px 10px',
    borderRadius: 6,
    background: '#111827',
    ...codeFont,
    fontSize: '0.84rem',
    whiteSpace: 'pre-wrap',
    lineHeight: 1.6,
  },
  linePreviewText: {
    color: '#e5e7eb',
    whiteSpace: 'pre',
  },
  linePreviewSlot: {
    color: '#fbbf24',
    background: 'rgba(251, 191, 36, 0.15)',
    borderRadius: 3,
    padding: '0 4px',
    margin: '0 1px',
  },
}
