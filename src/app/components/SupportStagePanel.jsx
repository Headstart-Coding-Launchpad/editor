import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { MarkdownRenderer } from '../../shared/markdown'
import { getModuleDefinition, getModuleLabel } from '../../modules/definitions'
import RenderErrorBoundary from './RenderErrorBoundary'
import { getStageRole } from '../../shared/taskStages'
import { chooseLockedLines } from '../../shared/lockedLines'
import {
  CHANGE_NOTE_MAX,
  cleanCodeLineIndexes,
  pickStageChange,
  stageChangeIsExcerpt,
  stageShowsChange,
} from '../../shared/stageChange'
import { ChangeHunk, FullChangeRows } from './ChangeLines'
import WhatToChangeBox from './WhatToChangeBox'
import { firstAddedLine, whatToChangeLinkStyle } from './whatToChange'

// The change view's wording (platform request 134; docs/authoring/python-tasks.md "Change view").
const CHANGE_VIEW_TEXT = {
  showAll: 'Show all the code',
  showChanges: 'Show only the changes',
  fallback:
    'A lot changed in this step, so here is all of the code. Green lines are new, red lines go.',
  // A Support stage's fall-back: its own lines, which are only part of the program.
  excerptFallback: 'Here is all of this hint. Green lines are new, red lines go.',
}

// Loaded only when a blocks module's Complete stage is shown (it brings Blockly in with it).
const SolutionBlocksPicture = lazy(() => import('../../modules/scratch/SolutionBlocksPicture.jsx'))

// Whether a blocks state (one sprite's, or several keyed by sprite) really has blocks to draw.
function stateHasBlocks(state) {
  if (!state || typeof state !== 'object') return false
  if ((state.blocks?.blocks?.length ?? 0) > 0) return true
  return Object.values(state).some((value) => (value?.blocks?.blocks?.length ?? 0) > 0)
}

function getLanguageLabel(lessonType) {
  return getModuleLabel(lessonType, 'stageReference') ?? 'Code'
}

// How a revealed stage reads, by the module's state kind (capabilities.sandboxState): its text,
// and whether that text is Markdown (a blocks stage's notes) rather than code.
const STAGE_REFERENCE_BY_KIND = {
  code: { text: (stage) => stage.code ?? '' },
  files: {
    text: (stage) => {
      if (stage.code != null) return stage.code
      return (stage.files ?? [])
        .map((file) => `/* ${file.name} */\n${file.content ?? ''}`)
        .join('\n\n')
    },
  },
  fs: { text: (stage) => JSON.stringify(stage.fs ?? {}, null, 2) },
  desktop: { text: (stage) => JSON.stringify(stage.desktop ?? {}, null, 2) },
  blocks: { text: (stage) => stage.markdown ?? '', markdown: true },
}

function stageReferenceFor(lessonType) {
  const kind = getModuleDefinition(lessonType)?.capabilities?.sandboxState
  return Object.hasOwn(STAGE_REFERENCE_BY_KIND, kind ?? '') ? STAGE_REFERENCE_BY_KIND[kind] : null
}

// Text for a revealed stage, by the module's state kind (capabilities.sandboxState).
export function stageToText(stage, lessonType) {
  if (!stage) return ''
  return stageReferenceFor(lessonType)?.text(stage) ?? ''
}

// The author line hints of a stage's text (stageToText) by 0-based line: `lineHintsFor(file)`
// gives a code stage's hints (file null) or one file's ([{ line, text }], 1-based lines in that
// code); a files stage's hints are shifted past each file's `/* name */` header.
export function stageHintsByLine(stage, lessonType, lineHintsFor) {
  const byLine = new Map()
  if (!stage || !lineHintsFor) return byLine
  const add = (index, text) =>
    byLine.set(index, byLine.has(index) ? `${byLine.get(index)} · ${text}` : text)
  const kind = getModuleDefinition(lessonType)?.capabilities?.sandboxState
  if (kind === 'code' || (kind === 'files' && stage.code != null)) {
    for (const hint of lineHintsFor(null) ?? []) add(hint.line - 1, hint.text)
  } else if (kind === 'files') {
    let offset = 0
    for (const file of stage.files ?? []) {
      for (const hint of lineHintsFor(file.name) ?? []) add(offset + hint.line, hint.text)
      offset += 1 + String(file.content ?? '').split('\n').length + 1
    }
  }
  return byLine
}

// The whole-program rows with the Complete's lock tags and author line hints: each row but a
// removed one is the next cleaned Complete line, placed in the stage code by cleanCodeLineIndexes.
function withLineNotes(rows, code, lockedIndexes, hintsByLine) {
  if (!lockedIndexes.size && !hintsByLine.size) return rows
  const places = cleanCodeLineIndexes(code)
  let next = 0
  return rows.map((row) => {
    if (row.type === 'remove') return row
    const index = places[next]
    next += 1
    const locked = lockedIndexes.has(index)
    const hint = hintsByLine.get(index) ?? null
    return locked || hint ? { ...row, locked, hint } : row
  })
}

export default function SupportStagePanel({
  stage,
  lessonType,
  // The task, for a blocks module's read-only view of a Complete stage.
  task = null,
  revealed,
  sourceLabel,
  lineHintsFor,
  // The task's lock sets (getTaskLockSets): a code stage marks the lines a student can't change.
  lockSets = null,
  // The lesson code to compare with (stageChangeBases, or one string): a stageShowsChange stage
  // then shows only what changes, the same for every student (capabilities.stageChangeView).
  changeBase = null,
  // Told whether the change view (not the whole program) is on screen, for the load button's words.
  onChangeViewShown,
  // The calm code screen (Python): a change view shows in the one "What to change" box
  // (WhatToChangeBox), `folded` to one line after a passing Run, `onToggleFolded` on a tap. Left
  // undefined (a reference the tutor put there), the box keeps its own fold, changed only by a tap.
  calm = false,
  folded,
  onToggleFolded,
}) {
  const text = stageToText(stage, lessonType)
  const basesKey = changeBase == null ? null : [].concat(changeBase).join('\u0000')
  const showsChange =
    revealed &&
    basesKey != null &&
    stageShowsChange(stage) &&
    !!getModuleDefinition(lessonType)?.capabilities?.stageChangeView
  const excerpt = stageChangeIsExcerpt(stage)
  const change = useMemo(
    () => (showsChange ? pickStageChange(basesKey.split('\u0000'), stage.code, { excerpt }) : null),
    [showsChange, basesKey, stage?.code, excerpt]
  )
  // Only real changes ('changes') can be shown on their own; a fall-back always shows the whole
  // program. `view` is the student's choice from the toggle.
  const [view, setView] = useState('changes')
  const canShowChanges = change?.kind === 'changes'
  const changeViewShown = canShowChanges && view === 'changes'
  const changeNote = `${stage?.changeNote ?? ''}`.trim().slice(0, CHANGE_NOTE_MAX)
  const onChangeViewShownRef = useRef(onChangeViewShown)
  onChangeViewShownRef.current = onChangeViewShown
  useEffect(() => {
    onChangeViewShownRef.current?.(changeViewShown)
  }, [changeViewShown])
  useEffect(() => () => onChangeViewShownRef.current?.(false), [])

  // A blocks module's Complete stage is shown as its blocks (still pictures), with any notes under.
  const showsBlocks = !!(
    task &&
    stateHasBlocks(stage?.blocks) &&
    getStageRole(stage) === 'complete' &&
    stageReferenceFor(lessonType)?.markdown
  )
  if (!revealed || (!showsBlocks && !text.trim())) return null
  const hintsByLine = stageHintsByLine(stage, lessonType, lineHintsFor)
  const lockedIndexes =
    lockSets &&
    stage?.code != null &&
    stageReferenceFor(lessonType) === STAGE_REFERENCE_BY_KIND.code
      ? new Set(chooseLockedLines(text, lockSets).map((line) => line - 1))
      : new Set()

  const title = stage?.label || 'Stage reference'
  const languageLabel = getLanguageLabel(lessonType)

  const changeRows = change ? (
    <>
      {changeNote && <p style={s.changeNote}>{changeNote}</p>}
      {change.kind === 'fallback' && change.reason !== 'same' && (
        <p style={s.changeNote}>
          {excerpt ? CHANGE_VIEW_TEXT.excerptFallback : CHANGE_VIEW_TEXT.fallback}
        </p>
      )}
      {/* The changes alone carry no lock tags or line hints; "Show all the code" has both. */}
      {changeViewShown ? (
        change.hunks.map((hunk, index) => <ChangeHunk key={index} {...hunk} />)
      ) : (
        <FullChangeRows
          rows={withLineNotes(change.fullRows, stage.code, lockedIndexes, hintsByLine)}
        />
      )}
    </>
  ) : null

  if (calm && change) {
    const preview =
      change.kind === 'changes'
        ? firstAddedLine(change.hunks.flatMap((hunk) => hunk.rows ?? []))
        : change.kind === 'fallback'
          ? firstAddedLine(change.fullRows)
          : ''
    return (
      <WhatToChangeBox
        folded={folded}
        onToggle={onToggleFolded}
        preview={preview}
        // Where it came from ("Live from your teacher's screen", "Opened by your teacher"...), as
        // the full panel says it.
        sourceLabel={sourceLabel}
        headerAction={
          canShowChanges ? (
            <button
              type="button"
              style={whatToChangeLinkStyle}
              onClick={() => setView(view === 'all' ? 'changes' : 'all')}
            >
              {view === 'all' ? CHANGE_VIEW_TEXT.showChanges : CHANGE_VIEW_TEXT.showAll}
            </button>
          ) : null
        }
      >
        {/* Named for the stage, as the full panel is, so the view reads the same to a screen
            reader and to the tests that find it. */}
        <div
          role="group"
          aria-label={`${title} stage reference`}
          data-testid="stage-change-view"
          style={s.calmChangeBody}
        >
          {changeRows}
        </div>
      </WhatToChangeBox>
    )
  }

  return (
    <section
      style={showsBlocks ? { ...s.panel, maxHeight: 340 } : s.panel}
      aria-label={`${title} stage reference`}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div style={s.header}>
        <div style={s.titleWrap}>
          <span style={s.kicker}>{languageLabel} reference</span>
          <span style={s.title}>{title}</span>
          {sourceLabel && <span style={s.source}>{sourceLabel}</span>}
        </div>
        {canShowChanges && (
          <button
            type="button"
            style={s.toggle}
            onClick={() => setView(view === 'all' ? 'changes' : 'all')}
          >
            {view === 'all' ? CHANGE_VIEW_TEXT.showChanges : CHANGE_VIEW_TEXT.showAll}
          </button>
        )}
      </div>
      {showsBlocks ? (
        <div style={s.blocksView} data-testid="stage-blocks-view">
          <RenderErrorBoundary variant="child" resetKey={task.id}>
            <Suspense fallback={null}>
              <SolutionBlocksPicture task={task} blocks={stage.blocks} />
            </Suspense>
          </RenderErrorBoundary>
          {text.trim() && (
            <div style={s.markdown}>
              <MarkdownRenderer content={text} topicType={lessonType} disableCopy />
            </div>
          )}
        </div>
      ) : change ? (
        <div style={s.changeBody} data-testid="stage-change-view">
          {changeRows}
        </div>
      ) : stageReferenceFor(lessonType)?.markdown ? (
        <div style={s.markdown}>
          <MarkdownRenderer content={text} topicType={lessonType} disableCopy />
        </div>
      ) : (
        <pre style={s.pre}>
          <code style={s.code}>
            {hintsByLine.size === 0 && lockedIndexes.size === 0
              ? text
              : text.split('\n').map((line, index, lines) => (
                  <React.Fragment key={index}>
                    {line}
                    {lockedIndexes.has(index) && (
                      <span style={s.lockedTag} title="Locked line">
                        <span aria-hidden="true">🔒 </span>Locked
                      </span>
                    )}
                    {hintsByLine.has(index) && (
                      <span style={s.lineHint} title={hintsByLine.get(index)}>
                        {hintsByLine.get(index)}
                      </span>
                    )}
                    {index < lines.length - 1 ? '\n' : null}
                  </React.Fragment>
                ))}
          </code>
        </pre>
      )}
    </section>
  )
}

const s = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    flexShrink: 0,
    minWidth: 0,
    maxHeight: 260,
    border: '1px solid #93c5fd',
    borderRadius: 8,
    background: '#eff6ff',
    overflow: 'hidden',
    boxShadow: '0 1px 2px rgba(15,23,42,0.05)',
    marginBottom: 8,
    userSelect: 'none',
    WebkitUserSelect: 'none',
    MozUserSelect: 'none',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: '8px 10px',
    background: '#dbeafe',
    borderBottom: '1px solid #93c5fd',
    minWidth: 0,
  },
  titleWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    minWidth: 0,
  },
  kicker: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.68rem',
    color: '#1d4ed8',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
  },
  title: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.86rem',
    color: '#1e3a8a',
    lineHeight: 1.2,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  source: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.75rem',
    color: '#1d4ed8',
    fontWeight: 600,
  },
  pre: {
    margin: 0,
    padding: '11px 12px',
    overflow: 'auto',
    whiteSpace: 'pre',
    lineHeight: 1.55,
    fontSize: 13,
    color: '#111827',
    background: '#f8fafc',
  },
  code: {
    fontFamily: 'var(--font-code)',
    fontVariantLigatures: 'none',
    fontFeatureSettings: '"liga" 0, "calt" 0',
  },
  blocksView: { minHeight: 0, overflow: 'auto', background: '#f8fafc' },
  markdown: { overflow: 'auto', padding: '10px 12px', background: '#f8fafc' },
  // The panel's own maxHeight caps it; the changes scroll inside, so a tablet keeps the editor.
  changeBody: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    minHeight: 0,
    overflow: 'auto',
    padding: '8px 0',
    background: '#f8fafc',
    userSelect: 'none',
  },
  calmChangeBody: { display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 },
  changeNote: {
    margin: '0 12px',
    fontFamily: 'var(--font-body)',
    fontSize: '0.88rem',
    color: '#1e3a8a',
    lineHeight: 1.4,
  },
  toggle: {
    flexShrink: 0,
    minHeight: 44,
    padding: '0 14px',
    border: '1px solid #93c5fd',
    borderRadius: 8,
    background: '#ffffff',
    color: '#1d4ed8',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.86rem',
    cursor: 'pointer',
  },
  lockedTag: {
    marginLeft: '1.2em',
    color: '#475569',
    fontFamily: 'var(--font-body)',
    fontSize: '0.85em',
    fontWeight: 600,
  },
  lineHint: {
    marginLeft: '1.5em',
    color: '#9ca3af',
    fontStyle: 'italic',
    fontFamily: 'var(--font-body)',
    fontSize: '0.92em',
  },
}
