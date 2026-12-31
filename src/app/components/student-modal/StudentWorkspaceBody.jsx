import React, { useEffect, useRef, useState } from 'react'
import { CodeEditor } from '../../../shared/CodeEditor'
import ExplainerPanel from '../ExplainerPanel'
import InformationTask from '../InformationTask'
import IframePreview from '../IframePreview'
import OutputPanel from '../OutputPanel'
import { ActivityView } from '../../../activities/ActivityHost.jsx'
import { getTaskActivity } from '../../../activities/registry.pure.js'
import { getModuleHostedActivityUi } from '../../../activities/registry.js'
import { readActivityAnswer, studentStateField } from '../../../activities/state.js'
import { HIGHLIGHT_EMOJI_LABELS, HIGHLIGHT_EMOJI_OPTIONS, HIGHLIGHT_EMOJI_WORDS } from './constants'
import { PIN_NOTE_MAX } from '../../../shared/teacherHighlightsEditor'
import QuickNoteMenus from './QuickNoteMenus'
import { readAnswerDraft } from '../../../shared/answerDrafts'
import { getMirrorLineHintSets, getMirrorLockSets } from './mirrorLineHints'
import { getInspectorConfig } from '../../../modules/html/inspector/config'
import TaskVariablesPanel from '../../../shared/variablesPanel/TaskVariablesPanel.jsx'
import { useVariableLinks } from '../../../shared/variablesPanel/useVariableLinks.js'
import { getPeekBand, panelRunForTask } from '../../../shared/variablesPanel/variablesPanel.js'
import { getRunCountWidgets } from '../../../shared/runCounts.js'
import { taskHistoryMode, typingHistoryForMode } from '../../../shared/typingHistory'
import TypingHistoryPanel from './TypingHistoryPanel'
import CodeStageSplit from './CodeStageSplit'
import StageOutputColumn from './StageOutputColumn'
import StudentSeesStrip from './StudentSeesStrip'
import { GhostKeyRow, GhostRun, useMirrorGlow } from './MirrorGlow'
import { mirroredErrorLine } from '../../mirroredRun'
import { resolveAssetsPath } from '../../../shared/assetPaths'
import { readStageResult } from '../../../shared/stage/sync.js'
import StagePane from '../../../shared/stage/StagePane.jsx'

function answerKey(value) {
  return typeof value === 'string' ? value : JSON.stringify(value ?? null)
}

// While the teacher is editing a student's answer, show the teacher's own
// latest edit immediately instead of waiting for it to round-trip through
// Firebase (which would make typed Fill in the Gaps answers drop keystrokes).
// A remote value the teacher didn't push is the student changing it
// themselves — last write wins, so it replaces the teacher's local copy.
function useTeacherEditableValue(remoteValue, editing) {
  const [local, setLocal] = useState(null)
  const pushedKeysRef = useRef(new Set())
  useEffect(() => {
    if (!editing) {
      setLocal(null)
      pushedKeysRef.current.clear()
    }
  }, [editing])
  const remoteKey = answerKey(remoteValue)
  useEffect(() => {
    if (pushedKeysRef.current.has(remoteKey)) return
    setLocal(null)
  }, [remoteKey])
  function push(value) {
    const keys = pushedKeysRef.current
    keys.add(answerKey(value))
    if (keys.size > 50) keys.delete(keys.values().next().value)
    setLocal({ value })
  }
  return [local ? local.value : remoteValue, push]
}

export default function StudentWorkspaceBody({
  lesson,
  task,
  student,
  session,
  seenCards,
  isInformation,
  isQuiz,
  isActivity = false,
  activityState = null,
  isSessionSandbox,
  // How the student's work is mirrored — the module's capabilities.studentMirror ('code',
  // 'files', 'blocks' or 'view'), null when no module applies. 'blocks' and 'view' render the
  // module's own TeacherLiveView (ModuleTeacherLiveView) with the Scratch mirrors or the
  // module display state respectively.
  mirror = null,
  isCodeArrangeTask,
  ModuleTeacherLiveView,
  moduleDisplayState,
  // The code a 'view' mirror's editor shows (getMirroredCode; null when none shows).
  mirroredCode = null,
  files,
  activeFile,
  setActiveFile,
  activeFileObj,
  remoteSelection,
  scratchState,
  spriteState,
  cursorState,
  blockDragState,
  iframeSrc,
  iframeRef,
  canHighlight,
  pendingHighlight,
  // The module's code language (definition `meta.language`): picks the ready messages.
  codeLanguage = null,
  highlights,
  onMirrorSelectionChange,
  onMirrorPick,
  onDismissHighlight,
  highlightEmoji,
  onHighlightEmojiChange,
  highlightNote,
  onHighlightNoteChange,
  onSendHighlight,
  onSendQuickNote,
  onCancelHighlight,
  answerEditing = false,
  onEditAnswer,
  // Tutor tile highlights on the mirrored board ({ [targetId]: { id, tileId, note } }) and the
  // highlight-mode tap (onTileTargetTap(targetId, tileId)); see src/shared/tutorTileHighlights.js.
  tileHighlights = null,
  onTileTargetTap = null,
  // Typing history (src/shared/typingHistory.js): the node pushed to this student and their
  // saved entries (newest first), for a typing task's history line and "Typing history" list.
  typingHistory = null,
  typingEntries = null,
  // Show it: the output rail starts open and shares the height with the code (the output is
  // the point on the big screen).
  outputOpen = false,
  // false = display mode (Show it): the build only, with no marking of any kind: no hints,
  // ticks, "Correct", pass/fail colours, check results, tutor highlights or tutor-only notes.
  showMarks = true,
  // Size the code to its content and give the rest of the height to the output (Show it).
  fitCode = false,
  // Show it, result first: the build's result only (Stage / Turtle drawing, HTML page, output
  // text), big, with no code. Applies to the code, files and turtle mirrors.
  resultOnly = false,
  // StudentModal: the student's Output in its own always-open right-hand column (code mirror),
  // and Scratch with its blocks and Stage side by side, as the student sees them.
  outputColumn = false,
  wideScratch = false,
  blocksNote = null,
}) {
  const [editableAnswer, pushEditableAnswer] = useTeacherEditableValue(
    student.currentAnswer ?? '',
    answerEditing
  )
  const [editableSlots, pushEditableSlots] = useTeacherEditableValue(
    student.currentCodeArrangeSlots ?? null,
    answerEditing
  )
  // A 'view' mirror's code editor is on screen (onCodeShownChange; null = always): the bar shows.
  const [viewCodeShown, setViewCodeShown] = useState(null)
  // Teacher edits of an activity chain on the latest edited state, not the last render's, so
  // an activity UI that updates several times in one event never loses a step.
  const activityEditRef = useRef(null)
  // The task's line hints on the mirrored code, as the student's editor shows them
  // (display only — see mirrorLineHints.js).
  const lineHints = getMirrorLineHintSets(task, {
    mirror,
    file: activeFileObj?.name ?? null,
    isSessionSandbox: isSessionSandbox || !showMarks,
  })
  // The task's locked lines on the mirrored code (display only, like the hints).
  const lockedLines = getMirrorLockSets(task, { mirror, isSessionSandbox })
  // The #@peek "stopped here" band on the mirrored code, as the student's editor shows it.
  const peekBandFor = (code) =>
    isSessionSandbox
      ? null
      : getPeekBand(task, code, panelRunForTask(task, { synced: student.currentVariables ?? null }))
  // The run-count boxes / counts on the mirrored code's #@count lines (task runCounts,
  // src/shared/runCounts.js), read-only: the student's predictions as they type them (when
  // watched) and their last Run's counts.
  const runCountsFor = (code) =>
    isSessionSandbox
      ? null
      : getRunCountWidgets(
          task,
          code,
          { synced: student.currentVariables ?? null },
          { readOnly: true }
        )
  // Linked name tags (showVariables.link) on the mirrored Python code, as the student sees them.
  const variableLinks = useVariableLinks(
    task,
    panelRunForTask(task, { synced: student.currentVariables ?? null }),
    { enabled: mirror === 'code' && !isSessionSandbox }
  )

  // The Run button or key the tutor made glow, shown only while it glows on the child's screen.
  const glow = useMirrorGlow(student, session, lesson?.type)
  // One bar, no Highlight / Pin switch (sketch OK'd 2 Dec 2026): a tapped spot is a pin, dragged
  // code a highlight. A ready message is sent at once; the tutor's own words need Send, and a pin
  // needs words. Two fixed-height rows, so the code never moves.
  const pinPending = pendingHighlight?.kind === 'pin'
  const canSend = !!pendingHighlight && (!pinPending || !!highlightNote.trim())
  const highlightComposer = canHighlight && (
    <div style={s.highlightComposer} data-testid="highlight-composer">
      <div style={s.composerRow}>
        <div style={s.quickNotes}>
          <QuickNoteMenus
            language={codeLanguage}
            canSend={!!pendingHighlight}
            onPick={onSendQuickNote}
          />
        </div>
        {glow?.id === 'run' && <GhostRun />}
      </div>
      <div style={s.composerRow}>
        <div style={s.highlightEmojiRow} role="group" aria-label="Mark">
          {HIGHLIGHT_EMOJI_OPTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              style={{
                ...s.highlightEmojiBtn,
                ...(emoji === highlightEmoji ? s.highlightEmojiBtnActive : {}),
              }}
              aria-pressed={emoji === highlightEmoji}
              aria-label={HIGHLIGHT_EMOJI_LABELS[emoji] ?? emoji}
              className="hover-tip"
              data-tip={`${HIGHLIGHT_EMOJI_WORDS[emoji]}: puts a ${emoji} on their code`}
              onClick={() => onHighlightEmojiChange(emoji)}
            >
              {emoji}
              {emoji === highlightEmoji && (
                <span style={s.highlightEmojiWord}>{HIGHLIGHT_EMOJI_WORDS[emoji]}</span>
              )}
            </button>
          ))}
        </div>
        <input
          type="text"
          style={s.highlightNoteInput}
          aria-label="Your own words"
          maxLength={PIN_NOTE_MAX}
          placeholder={
            pendingHighlight ? 'Or type your own words…' : 'Tap a spot or drag across the code…'
          }
          value={highlightNote}
          onChange={(e) => onHighlightNoteChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canSend) onSendHighlight()
          }}
        />
        <button
          className="btn-primary"
          style={s.composerBtn}
          onClick={onSendHighlight}
          disabled={!canSend}
        >
          Send
        </button>
        {(pendingHighlight || highlightNote) && (
          <button className="btn-ghost-outline" style={s.composerBtn} onClick={onCancelHighlight}>
            Clear
          </button>
        )}
      </div>
    </div>
  )

  // Introduction, recap and Badge Summary information tasks have no explainer of their own to
  // show (an introduction is just the lesson's title and meta), so they render the student's own
  // InformationTask view: the Badge Summary as this student sees it (their moments, then the class).
  if (isInformation && (task?.informationType ?? 'standard') !== 'standard')
    return (
      <InformationTask
        task={task}
        lesson={lesson}
        badgeWall={{
          decisions: session?.badges ?? {},
          students: session?.students ?? {},
          viewerId: student?.anonymousId ?? null,
          variant: 'student',
        }}
      />
    )

  if (isInformation)
    return (
      <ExplainerPanel
        title={task?.title}
        content={task?.explainer ?? ''}
        collapsible={false}
        fill
        topicType={lesson?.type}
      />
    )

  // Quizzes and activities: the student's mirrored answer, read-only, or editable with
  // "Edit answers" (pushed live, see pushTeacherAnswerEdit).
  if ((isQuiz && !isSessionSandbox) || isActivity) {
    const definition = getTaskActivity(task)
    const shownState = answerEditing
      ? readActivityAnswer(task, editableAnswer)
      : (activityState ?? readActivityAnswer(task, student.currentAnswer ?? ''))
    activityEditRef.current = shownState
    // A partial edit just updates the student's state, like dragging one quiz tile. It is
    // marked on the student's screen when it is final: a passing change for activities, or
    // the verdict the quiz UI gives an answer it submits (`submitsAnswers`: true / false when
    // every tile is placed, none — so unmarked — for a chosen option).
    const pushEdit = (update, final, verdict) => {
      if (!definition) return
      const prev = activityEditRef.current
      const next = typeof update === 'function' ? update(prev) : update
      if (next == null || (!final && next === prev)) return
      activityEditRef.current = next
      const serialized = definition.serialize(next)
      pushEditableAnswer(serialized)
      let passed = null
      if (final) passed = verdict
      else if (
        !definition.submitsAnswers &&
        definition.isGraded(task) &&
        definition.grade(task, next).passed
      )
        passed = true
      onEditAnswer?.({ answer: serialized, passed })
    }
    // What the student is typing but has not submitted (short answer, typed gaps), in full.
    const draftText = isSessionSandbox || !showMarks ? null : readAnswerDraft(student, task?.id)
    const view = (
      <ActivityView
        task={task}
        state={shownState}
        teacher
        readOnly={!answerEditing}
        lessonType={lesson?.type}
        assetsPath={resolveAssetsPath(lesson?.assetsPath)}
        result={{ submitted: student.lastRunStatus === 'submitted', passed: student.checkPassed }}
        presentation={!showMarks}
        tileHighlights={showMarks ? tileHighlights : null}
        onTargetTap={onTileTargetTap}
        history={typingHistory}
        onChange={(update) => pushEdit(update, false)}
        onSubmit={
          definition?.submitsAnswers
            ? (next, meta) => pushEdit(next ?? activityEditRef.current, true, meta?.passedOverride)
            : undefined
        }
      />
    )
    const historyMode = isSessionSandbox || !showMarks ? null : taskHistoryMode(task)
    const historyPanel = historyMode ? (
      <TypingHistoryPanel
        modeHistory={typingHistoryForMode(typingHistory, historyMode)}
        entries={typingEntries}
      />
    ) : null
    if (historyPanel && !draftText) {
      return (
        <div style={s.draftStack}>
          {historyPanel}
          <div style={s.draftView}>{view}</div>
        </div>
      )
    }
    if (!draftText) return view
    return (
      <div style={s.draftStack}>
        <div style={s.draftPanel} role="status" data-testid="modal-draft">
          <div style={s.draftHeading}>✏️ Still typing, not submitted yet</div>
          <div style={s.draftBody}>{draftText}</div>
        </div>
        <div style={s.draftView}>{view}</div>
      </div>
    )
  }

  // A module-hosted activity (code_arrange): its TeacherLiveView shows the watched student's
  // board from the live slot mirror (students/{id}/current<liveChannel>), or from the teacher's
  // own edits while editing the student's answer.
  if (isCodeArrangeTask) {
    const moduleActivity = getModuleHostedActivityUi(task)
    const TeacherLiveView = moduleActivity?.TeacherLiveView
    if (TeacherLiveView) {
      return (
        <TeacherLiveView
          task={task}
          student={student}
          mirror={mirror}
          files={files}
          slots={answerEditing ? editableSlots : student[studentStateField(moduleActivity)]}
          iframeSrc={iframeSrc}
          iframeRef={iframeRef}
          tileHighlights={tileHighlights}
          onTargetTap={onTileTargetTap}
          onEditSlots={
            answerEditing
              ? (next) => {
                  pushEditableSlots(next)
                  onEditAnswer?.({ [moduleActivity.liveChannel]: next })
                }
              : undefined
          }
        />
      )
    }
  }

  // The Python Stage drawing of the student's last run (currentStageResult), if it drew.
  const stageResult = mirror === 'code' ? readStageResult(student.currentStageResult) : null
  // A new pane for another student or task, so a beat playing in the old one stops.
  const stageKey = `${student.anonymousId}:${task?.id}`

  if (mirror === 'code' && resultOnly)
    return (
      <div style={s.resultStack} data-testid="show-it-result">
        {stageResult && (
          <StagePane
            key={stageKey}
            compact
            commands={stageResult.commands}
            truncated={stageResult.truncated}
            title="Stage"
            style={s.resultStage}
          />
        )}
        {(!stageResult || student.currentOutput) && (
          <OutputPanel
            output={student.currentOutput ?? ''}
            runStatus={student.lastRunStatus}
            hideStatus
            inputPrompt={student.currentInputPrompt ?? null}
            inputReadOnly
            mirroredInputValue={student.currentInput ?? ''}
            collapsible={false}
            defaultCollapsed={false}
            fill={!stageResult}
            large={!stageResult}
          />
        )}
      </div>
    )

  if (mirror === 'code') {
    const split = (
      <CodeStageSplit
        stageKey={stageKey}
        // With an output column the Stage sits above the Output there, not beside the code.
        stageResult={outputColumn ? null : stageResult}
        fitCode={fitCode}
        editor={
          <CodeEditor
            value={student.currentCode ?? ''}
            language="python"
            readOnly
            remoteSelection={remoteSelection}
            teacherHighlights={highlights}
            lineHints={lineHints}
            lockedLines={lockedLines}
            mirror
            errorLine={isSessionSandbox || !showMarks ? null : mirroredErrorLine(student, task?.id)}
            peekBand={peekBandFor(student.currentCode ?? '')}
            runCounts={runCountsFor(student.currentCode ?? '')}
            variableLinks={variableLinks.editor}
            onSelectionChange={canHighlight ? onMirrorSelectionChange : undefined}
            onPick={canHighlight ? onMirrorPick : undefined}
            onHighlightDismiss={onDismissHighlight}
            style={{
              height: fitCode ? 'auto' : '100%',
              ...(canHighlight ? s.editorHighlightMode : {}),
            }}
          />
        }
      />
    )
    const submitMode = task?.interactionMode === 'submit' && !isSessionSandbox
    const submitNotice = (
      <div style={s.submitNotice}>
        {student.lastRunStatus === 'submitted' ? 'Code submitted' : 'Waiting for submission'}
      </div>
    )
    const output = (open) => (
      <OutputPanel
        output={student.currentOutput ?? ''}
        runStatus={student.lastRunStatus}
        hasCheck={showMarks && !!task?.check && !isSessionSandbox}
        checkPassed={showMarks && student.checkPassed}
        hideStatus={!showMarks}
        inputPrompt={student.currentInputPrompt ?? null}
        inputReadOnly
        mirroredInputValue={student.currentInput ?? ''}
        // The teacher opened this modal to watch the student, so the
        // student's run output should appear without an extra click.
        openOnOutput
        defaultCollapsed={!open}
        fill={open}
        {...(outputColumn ? { collapsible: false } : {})}
      />
    )
    // The student's name-tag panel (showVariables): their last run and predictions.
    const variables = (
      <TaskVariablesPanel
        task={task}
        synced={student.currentVariables ?? null}
        code={student.currentCode ?? ''}
        audience="tutor"
        hidden={isSessionSandbox}
        style={s.variablesPanel}
        {...variableLinks.panel}
      />
    )
    if (outputColumn)
      return (
        <>
          <div style={s.codeColumn}>
            {highlightComposer}
            {glow?.option && <GhostKeyRow task={task} target={glow} />}
            {split}
          </div>
          {/* One column element whether or not the last run drew, so the Output and the name
              tags keep their state (and "Bigger picture" its choice) when a drawing comes or
              goes: the Stage shows above the Output only when there is one. */}
          <StageOutputColumn
            stageKey={stageKey}
            style={s.outputColumn}
            stageResult={stageResult}
            before={
              <StudentSeesStrip
                key={student.anonymousId}
                student={student}
                session={session}
                cards={seenCards}
              />
            }
            output={submitMode ? submitNotice : output(true)}
            after={variables}
          />
        </>
      )
    return (
      <>
        {highlightComposer}
        {split}
        {submitMode ? submitNotice : output(outputOpen)}
        {variables}
      </>
    )
  }

  if (mirror === 'blocks' && ModuleTeacherLiveView) {
    return (
      <ModuleTeacherLiveView
        key={`student-scratch-${student.anonymousId}-${session?.currentTaskId}`}
        task={task}
        lesson={lesson}
        readOnly
        scratchState={scratchState}
        spriteState={spriteState}
        cursorState={cursorState}
        blockDragState={blockDragState}
        isSessionSandbox={isSessionSandbox}
        inPersonalSandbox={!!student.inPersonalSandbox}
        compact={!wideScratch}
        waitingNote={scratchState ? null : blocksNote}
        forcedPane={resultOnly && spriteState ? 'stage' : null}
        forcedPaneToken={resultOnly && spriteState ? 1 : null}
      />
    )
  }

  if (mirror === 'view' && ModuleTeacherLiveView) {
    // Tutor code highlights on a code view (Turtle, Arcade, Electronics: capabilities.highlights),
    // as on the code mirror (no live cursor); views without a code editor ignore them.
    const editorHighlights = {
      teacherHighlights: highlights ?? [],
      mirror: true,
      onSelectionChange: canHighlight ? onMirrorSelectionChange : undefined,
      onPick: canHighlight ? onMirrorPick : undefined,
      onHighlightDismiss: onDismissHighlight,
      editorStyle: canHighlight ? s.editorHighlightMode : undefined,
    }
    return (
      <>
        {viewCodeShown !== false && highlightComposer}
        <ModuleTeacherLiveView
          task={task}
          lesson={lesson}
          student={student}
          displayState={moduleDisplayState}
          liveState={moduleDisplayState}
          lineHints={lineHints}
          lockedLines={lockedLines}
          peekBand={peekBandFor(mirroredCode ?? '')}
          runCounts={runCountsFor(mirroredCode ?? '')}
          readOnly
          onChange={undefined}
          onActivity={undefined}
          isInSandbox={isSessionSandbox || !!student.inPersonalSandbox}
          activeStage={null}
          resultOnly={resultOnly}
          showMarks={showMarks}
          editorHighlights={editorHighlights}
          onCodeShownChange={setViewCodeShown}
        />
        {/* Turtle's name-tag panel (showVariables); nothing for tasks without one. */}
        <TaskVariablesPanel
          task={task}
          synced={student.currentVariables ?? null}
          code={mirroredCode ?? ''}
          audience="tutor"
          hidden={isSessionSandbox || resultOnly}
          style={s.variablesPanel}
        />
      </>
    )
  }

  const inspectorConfig = mirror === 'files' ? getInspectorConfig(task) : null
  if (mirror === 'files' && resultOnly)
    return (
      <div style={s.iframePane} data-testid="show-it-result">
        <IframePreview src={iframeSrc} iframeRef={iframeRef} fill />
      </div>
    )

  if (mirror === 'files')
    return (
      <>
        <div style={s.htmlEditorPane}>
          {files.length > 1 && (
            <div style={s.tabBar} className="ui-tabs">
              {files.map((f) => (
                <button
                  key={f.name}
                  className={`ui-tab ui-tab--code${f.name === activeFile ? ' is-active' : ''}`}
                  style={{ ...s.tab, ...(f.name === activeFile ? s.tabActive : {}) }}
                  onClick={() => {
                    onCancelHighlight?.()
                    setActiveFile(f.name)
                  }}
                >
                  {f.name}
                </button>
              ))}
            </div>
          )}
          {files.length === 1 && <div style={s.singleFileLabel}>{files[0]?.name}</div>}
          {highlightComposer}
          <div style={s.editorWrap}>
            {activeFileObj && (
              <CodeEditor
                key={activeFileObj.name}
                value={activeFileObj.content}
                language={activeFileObj.type}
                readOnly
                remoteSelection={remoteSelection}
                teacherHighlights={highlights}
                lineHints={lineHints}
                onSelectionChange={canHighlight ? onMirrorSelectionChange : undefined}
                onPick={canHighlight ? onMirrorPick : undefined}
                onHighlightDismiss={onDismissHighlight}
                style={{ height: '100%', ...(canHighlight ? s.editorHighlightMode : {}) }}
              />
            )}
          </div>
        </div>
        {task?.interactionMode !== 'submit' && (
          <div style={s.iframePane}>
            {/* The tutor can inspect the student's page too (task `inspector`); never synced. */}
            <IframePreview
              src={iframeSrc}
              iframeRef={iframeRef}
              fill
              inspector={inspectorConfig ? { config: { ...inspectorConfig, open: false } } : null}
            />
          </div>
        )}
      </>
    )

  return null
}

const s = {
  codeColumn: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  outputColumn: {
    width: 'clamp(300px, 26vw, 460px)',
    flexShrink: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  resultStack: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8 },
  resultStage: { flex: 1, minHeight: 0 },
  variablesPanel: { flexShrink: 0, maxHeight: 260, marginTop: 8 },
  // The unsubmitted draft above a quiz: dashed so it never reads as the submitted answer.
  draftStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    height: '100%',
    minHeight: 0,
  },
  draftPanel: {
    flexShrink: 0,
    maxHeight: '40%',
    overflowY: 'auto',
    padding: '8px 12px',
    borderRadius: 8,
    border: '2px dashed var(--ui-border-strong)',
    background: 'var(--ui-surface-neutral-sunk)',
    fontFamily: 'var(--font-body)',
  },
  draftHeading: {
    fontSize: '0.78rem',
    fontWeight: 700,
    color: 'var(--colour-muted)',
    marginBottom: 4,
  },
  draftBody: {
    fontSize: '0.95rem',
    lineHeight: 1.45,
    color: 'var(--colour-text)',
    fontStyle: 'italic',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
  },
  draftView: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  htmlEditorPane: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    borderRight: '1px solid #e5e7eb',
  },
  iframePane: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  tabBar: {
    display: 'flex',
    flexShrink: 0,
    borderBottom: '1px solid #e5e7eb',
    background: '#f9fafb',
    overflowX: 'auto',
  },
  tab: {
    fontFamily: 'var(--font-code)',
    fontSize: '0.8rem',
    padding: '7px 14px',
    border: 'none',
    borderBottom: '2px solid transparent',
    background: 'transparent',
    color: '#6b7280',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  tabActive: {
    color: 'var(--colour-primary)',
    borderBottom: '2px solid var(--colour-primary)',
    background: '#fff',
    fontWeight: 600,
  },
  singleFileLabel: {
    fontFamily: 'var(--font-code)',
    fontSize: '0.78rem',
    color: '#6b7280',
    padding: '6px 12px',
    borderBottom: '1px solid #e5e7eb',
    background: '#f9fafb',
    flexShrink: 0,
  },
  editorWrap: {
    flex: 1,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  editorHighlightMode: {
    border: '1px solid rgba(37,99,235,0.5)',
    boxShadow: '0 0 0 2px rgba(37,99,235,0.15)',
  },
  composerBtn: { fontSize: 12, padding: '4px 10px', whiteSpace: 'nowrap' },
  composerRow: { display: 'flex', alignItems: 'center', gap: 8, height: 30, minWidth: 0 },
  quickNotes: { flex: 1, minWidth: 0, overflowX: 'auto' },
  highlightComposer: {
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: '6px 12px',
    background: '#eff6ff',
    borderBottom: '1px solid #bfdbfe',
    flexShrink: 0,
  },
  highlightEmojiRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 2,
  },
  highlightEmojiBtn: {
    border: '1px solid transparent',
    background: 'transparent',
    borderRadius: 6,
    fontSize: '1rem',
    padding: '2px 5px',
    cursor: 'pointer',
    lineHeight: 1,
  },
  highlightEmojiWord: { marginLeft: 4, fontSize: '0.75rem', fontWeight: 700, color: '#1d4ed8' },
  highlightEmojiBtnActive: {
    border: '1px solid rgba(37,99,235,0.5)',
    background: 'rgba(37,99,235,0.1)',
  },
  highlightNoteInput: {
    flex: 1,
    fontFamily: 'var(--font-body)',
    fontSize: '0.82rem',
    padding: '4px 8px',
    border: '1px solid #bfdbfe',
    borderRadius: 6,
  },
  submitNotice: {
    padding: '10px 14px',
    borderRadius: 8,
    background: '#eff6ff',
    border: '1px solid #bfdbfe',
    fontFamily: 'var(--font-body)',
    fontSize: '0.9rem',
    color: '#1e40af',
    fontWeight: 600,
    flexShrink: 0,
  },
}
