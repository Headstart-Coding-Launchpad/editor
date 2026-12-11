import React, { useRef, useState } from 'react'
import { CodeEditor } from '../../shared/CodeEditor'
import AssetBrowser from '../../shared/AssetBrowser'
import EmojiPickerButton from '../../shared/EmojiPickerButton'
import { useShowTouchKeys } from '../../shared/useShowTouchKeys'
import { CalmKeyRow } from '../python/PythonEditor'

// The HTML calm key row on a touch screen (Python's CalmKeyRow): < > / = " first, the rest behind
// More keys, both rows in this order.
const HTML_KEYS = ['<', '>', '/', '=', '"', "'", '!', '-', ':', ';', '{', '}', '#', '.', '(', ')']
const HTML_KEY_LIST = { symbols: HTML_KEYS, common: HTML_KEYS.slice(0, 5), order: HTML_KEYS }

export default function HtmlEditor({
  files = [],
  activeFile,
  onTabChange,
  onFileChange,
  onSelectionChange,
  onActivity,
  remoteSelection,
  teacherHighlights,
  onHighlightDismiss,
  readOnly = false,
  assetsPath,
  assets,
  storageAssets,
  attachedTop = false,
  errorLine = null,
  // fileName → the author line-hint sets for that file (getTaskLineHintSets), or omitted.
  lineHintSetsFor,
  onRunShortcut,
  // Live scrubbing of CSS and attribute values (src/shared/scrub/): getTaskScrub's settings,
  // onScrubPreview(content, fileName, { notify }) (the preview re-run) and onScrubCommit({ kind }).
  scrub = null,
  onScrubPreview,
  onScrubCommit,
}) {
  const [showAssets, setShowAssets] = useState(false)
  const editorRef = useRef(null)
  const current = files.find((f) => f.name === activeFile) ?? files[0]
  const hasAssets = !!(assetsPath && assets?.length) || storageAssets?.length > 0
  const touchKeys = useShowTouchKeys() && !readOnly
  const renderKey = (symbol) => (
    <button
      key={symbol}
      type="button"
      style={s.key}
      aria-label={symbol}
      onClick={() => editorRef.current?.insertAtCursor(symbol)}
    >
      {symbol}
    </button>
  )

  return (
    <div style={s.wrap} data-testid="editor-panel">
      {/* File tabs + Assets toggle */}
      <div style={{ ...s.tabs, ...(attachedTop ? s.tabsAttachedTop : {}) }} className="ui-tabs">
        {files.map((f) => (
          <button
            key={f.name}
            className={`ui-tab ui-tab--code${f.name === activeFile ? ' is-active' : ''}`}
            style={{
              ...s.tab,
              ...(f.name === activeFile ? s.tabActive : {}),
            }}
            onClick={() => onTabChange?.(f.name)}
          >
            {f.name}
          </button>
        ))}
        {hasAssets && (
          <button
            className={`ui-tab${showAssets ? ' is-active' : ''}`}
            style={{
              ...s.tab,
              ...s.assetsTab,
              ...(showAssets ? s.assetsTabActive : {}),
            }}
            onClick={() => setShowAssets((o) => !o)}
          >
            Assets
          </button>
        )}
      </div>

      {/* Asset panel */}
      {showAssets && hasAssets && (
        <div style={s.assetPanel}>
          <AssetBrowser
            assetsPath={assetsPath}
            assets={assets}
            storageAssets={storageAssets}
            copyMode="relative"
          />
        </div>
      )}

      {/* Editor */}
      {current && touchKeys && (
        <CalmKeyRow keyList={HTML_KEY_LIST} renderKey={renderKey} label="HTML keys" />
      )}
      {current && !readOnly && (
        <div style={s.symbolBar} role="toolbar" aria-label="Insert emoji">
          <EmojiPickerButton onInsert={(emoji) => editorRef.current?.insertAtCursor(emoji)} />
        </div>
      )}
      {current && (
        <CodeEditor
          key={current.name}
          ref={editorRef}
          value={current.content}
          language={current.type ?? 'html'}
          readOnly={readOnly}
          onChange={(content) => onFileChange?.(current.name, content)}
          onSelectionChange={(selection) => onSelectionChange?.(selection, current.name)}
          onActivity={(activity) => onActivity?.(activity, current.name)}
          remoteSelection={remoteSelection}
          teacherHighlights={teacherHighlights}
          onHighlightDismiss={onHighlightDismiss}
          errorLine={errorLine}
          lineHints={lineHintSetsFor?.(current.name) ?? null}
          onRunShortcut={onRunShortcut}
          scrub={scrub}
          onScrubPreview={
            onScrubPreview
              ? (content, options) => onScrubPreview(content, current.name, options)
              : undefined
          }
          onScrubCommit={onScrubCommit}
          style={{ flex: 1, minHeight: 240, ...(attachedTop ? s.editorAttachedTop : {}) }}
        />
      )}
    </div>
  )
}

const s = {
  wrap: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 240,
  },
  tabs: {
    display: 'flex',
    gap: 2,
    background: '#e5e7eb',
    padding: '4px 4px 0',
    borderRadius: '8px 8px 0 0',
    overflowX: 'auto',
    flexShrink: 0,
  },
  tabsAttachedTop: {
    borderRadius: 0,
  },
  tab: {
    background: 'transparent',
    color: 'var(--colour-text)',
    fontFamily: 'var(--font-code)',
    fontSize: '0.8rem',
    padding: '5px 14px',
    borderRadius: '6px 6px 0 0',
    border: 'none',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    opacity: 0.65,
  },
  tabActive: {
    background: '#fafafa',
    opacity: 1,
    fontWeight: 700,
  },
  assetsTab: {
    marginLeft: 'auto',
    opacity: 0.75,
    background: 'transparent',
  },
  assetsTabActive: {
    background: 'var(--colour-primary)',
    color: '#fff',
    opacity: 1,
    borderRadius: '6px 6px 0 0',
  },
  assetPanel: {
    maxHeight: 200,
    overflowY: 'auto',
    flexShrink: 0,
    borderBottom: '1px solid #e5e7eb',
  },
  editorAttachedTop: {
    borderRadius: '0 0 8px 8px',
  },
  symbolBar: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 0,
    padding: '6px 0',
  },
  key: {
    minWidth: 44,
    height: 44,
    padding: '0 8px',
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: '0.9rem',
    color: 'var(--colour-text)',
    background: '#fff',
    border: '1px solid #e5e7eb',
    borderRadius: 6,
  },
}
