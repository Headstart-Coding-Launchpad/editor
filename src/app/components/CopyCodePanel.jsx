import React, { useId, useMemo, useReducer } from 'react'
import { getCodeLanguageLabel } from '../../shared/codeLanguages'
import { copyAnchorRows } from '../../shared/stageChange'
import { ChangeHunk } from './ChangeLines'
import PanelTabs from './PanelTabs'
import WhatToChangeBox from './WhatToChangeBox'
import { firstAddedLine } from './whatToChange'

// `after` / `before`: the task's copyAfter / copyBefore, the exact text of the line the typed
// lines go after (or, for a change at the top, before). With one, the panel shows that line
// dimmed and the typed lines in green with Add, like a Complete stage's change view. `starter`:
// the task's starter code (starterCodeOf); a typed line that only extends one of its lines shows
// only the extension (request 135), and its line on the other side shows too (copyAnchorRows).
// `calm` (the Python calm code screen): the lines show in the one "What to change" box
// (WhatToChangeBox), `folded` to one line after a passing Run, `onToggleFolded` on a tap.
// `ideas` (copyIdeasOf, in place of `code`): the same box on any screen, a tab per idea showing
// its own change (a small swap of the line beside the place line is a Change row); the open tab
// is this screen's own, never stored (Ryan 3 Dec 2026), kept here through a re-layout (a tablet
// turned round remounts the box) under `rememberAs` (lesson:task, and student for a tutor).
const pickedIdeas = new Map()

export default function CopyCodePanel({
  code,
  language = 'python',
  after,
  before,
  starter,
  calm = false,
  folded = false,
  onToggleFolded,
  ideas = null,
  rememberAs = '',
}) {
  const [, redraw] = useReducer((n) => n + 1, 0)
  const picked = pickedIdeas.get(rememberAs) ?? 0
  const tabsId = useId()
  const index = ideas ? Math.min(picked, ideas.length - 1) : 0
  const idea = ideas?.[index]
  const [shown, at, until] = idea
    ? [idea.copyCode, idea.copyAfter, idea.copyBefore]
    : [code, after, before]
  const text = typeof shown === 'string' ? shown : ''
  const swaps = !!ideas
  const anchored = useMemo(
    () => copyAnchorRows({ code: text, after: at, before: until, starter, swaps }),
    [text, at, until, starter, swaps]
  )

  if (!text.trim()) return null

  const languageLabel = getCodeLanguageLabel(language)

  if (calm || ideas) {
    const preview = anchored
      ? firstAddedLine(anchored.rows, swaps)
      : (text.split('\n').find((line) => line.trim()) ?? '').trim()
    // An idea's change is the panel of its tab; without ideas the div is only a wrapper.
    const panel = ideas && {
      role: 'tabpanel',
      id: `${tabsId}-tabpanel-${index}`,
      'aria-labelledby': `${tabsId}-tab-${index}`,
    }
    const tabs = ideas && (
      <PanelTabs
        tabs={ideas.map((item, i) => ({
          id: String(i),
          label: `${item.emoji ?? ''} ${item.title}`.trim(),
        }))}
        activeId={String(index)}
        onChange={(id) => redraw(pickedIdeas.set(rememberAs, Number(id)))}
        label="Ideas"
        idPrefix={tabsId}
        className="ui-tabs--ideas"
        tabClassName="ui-tab--idea"
      />
    )
    return (
      <WhatToChangeBox
        folded={calm ? folded : undefined}
        onToggle={calm ? onToggleFolded : undefined}
        preview={preview}
        headerAction={ideas && <span style={s.pick}>Pick one idea (or try them all)</span>}
        tabs={tabs}
      >
        <div {...panel}>
          {anchored ? (
            <ChangeHunk {...anchored} />
          ) : (
            <pre style={s.calmPre}>
              <code style={s.code}>{text}</code>
            </pre>
          )}
        </div>
      </WhatToChangeBox>
    )
  }

  return (
    <section
      style={s.panel}
      aria-label={`${languageLabel} reference code`}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div style={s.header}>
        {/* Says what to do, not where it is: lesson text pointing at "the panel above" read
            wrongly beside the instructions. Lessons can name it: the "Type this out" box. */}
        <span style={s.title}>⌨️ Type this out</span>
      </div>
      {anchored ? (
        <div style={s.anchored}>
          <ChangeHunk {...anchored} />
        </div>
      ) : (
        <pre style={s.pre}>
          <code style={s.code}>{text}</code>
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
    maxHeight: 240,
    border: '1px solid #cbd5e1',
    borderRadius: 8,
    background: '#f8fafc',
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
    padding: '7px 10px',
    background: '#eef2f7',
    borderBottom: '1px solid #cbd5e1',
  },
  title: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.82rem',
    color: '#334155',
    lineHeight: 1.2,
  },
  pre: {
    margin: 0,
    padding: '11px 12px',
    overflow: 'auto',
    whiteSpace: 'pre',
    lineHeight: 1.55,
    fontSize: 13,
    color: '#111827',
  },
  calmPre: {
    margin: 0,
    padding: '4px 12px',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    lineHeight: 1.55,
    fontSize: 14,
    color: '#111827',
  },
  anchored: { minHeight: 0, overflow: 'auto', padding: '8px 0' },
  pick: { marginLeft: 'auto', fontSize: 12, fontWeight: 600, color: '#1e3a8a', textAlign: 'right' },
  code: {
    fontFamily: 'var(--font-code)',
    fontVariantLigatures: 'none',
    fontFeatureSettings: '"liga" 0, "calt" 0',
  },
}
