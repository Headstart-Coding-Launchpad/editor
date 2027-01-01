import React from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkBreaks from 'remark-breaks'
import hljs from 'highlight.js/lib/core'
import hljsPython from 'highlight.js/lib/languages/python'
import hljsXml from 'highlight.js/lib/languages/xml'
import hljsCss from 'highlight.js/lib/languages/css'
import hljsJs from 'highlight.js/lib/languages/javascript'
import hljsLua from 'highlight.js/lib/languages/lua'
import {
  expandTopicLinks,
  findRelatedTopicId,
  parseTopicHref,
  useTopicLibrary,
} from './topicLibrary'
import { TopicLibraryDialog, TopicReference } from './TopicLibraryView'
import { useBadgeSignals } from './badgeSignalsContext'
import { TOPIC_LIBRARY_OPEN_ID } from '../badges/signals.js'
import { looksLikeScratchBlocks } from './markdown/scratchFence'
// Scratch fences and inline blocks are drawn by the real Blockly engine (text as fallback).
import {
  InlineScratchBlock,
  RealScratchBlocks as ScratchBlocks,
} from './markdown/RealScratchBlocks'
import { parseMarkdownBlocks } from './markdown/exampleFence.js'
import { ExampleFenceButton } from './markdown/ExampleFenceButton.jsx'
import { codeLinesForFence, markedLinesLabel, splitHighlightedLines } from './markdown/codeLines.js'
import { anchorProps, blockAnchor, rehypeMarkdownAnchors, tableRowAnchor } from './markdown/anchors'
import { staggerStyle } from './motion'

hljs.registerLanguage('python', hljsPython)
hljs.registerLanguage('xml', hljsXml)
hljs.registerLanguage('css', hljsCss)
hljs.registerLanguage('javascript', hljsJs)
hljs.registerLanguage('lua', hljsLua) // Roblox scripts (PanelScripts.jsx)

const INLINE_LANG_MAP = { python: 'python', html: 'xml', css: 'css', js: 'javascript' }
const CODE_FONT_STYLE = {
  fontFamily: "'JetBrains Mono', monospace",
  fontVariantLigatures: 'none',
  fontFeatureSettings: '"liga" 0, "calt" 0',
}

const escapeHtml = (code) => code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const hljsName = (lang) =>
  Object.hasOwn(INLINE_LANG_MAP, lang) ? INLINE_LANG_MAP[lang] : lang
// highlight.js HTML for code in an hljs language; when that fails, the code escaped (or null).
// Also the click-the-line quiz's rows (src/app/components/quiz/CodeLinesQuiz.jsx).
export function highlightHtml(code, hljsLang, escapeOnFail = true) {
  try {
    return hljs.highlight(code, { language: hljsLang }).value
  } catch {
    return escapeOnFail ? escapeHtml(code) : null
  }
}

function InlineHighlightedCode({ lang, code }) {
  const hljsLang = INLINE_LANG_MAP[lang]
  const multiline = String(code ?? '').includes('\n')
  const highlighted = highlightHtml(code, hljsLang)
  return (
    <code
      className={`language-${hljsLang}`}
      style={{
        ...CODE_FONT_STYLE,
        fontSize: '0.88em',
        background: '#fafafa',
        color: '#1f2937',
        border: '1px solid #e5e7eb',
        padding: '2px 6px',
        borderRadius: '4px',
        display: multiline ? 'inline-block' : 'inline',
        whiteSpace: 'pre-wrap',
        textAlign: 'left',
      }}
      dangerouslySetInnerHTML={{ __html: highlighted }}
    />
  )
}

// A worked example's code in the "See example" dialog (./markdown/ExampleFenceButton.jsx): the same
// highlighting and block style as a fenced code block, with no wrapping (the dialog is wide and
// scrolls sideways). Scratch examples draw as blocks.
// Example languages drawn as blocks rather than highlighted text (a fence language, as in
// ```scratch, not a lesson type).
const EXAMPLE_BLOCK_RENDERERS = { scratch: ScratchBlocks }

function ExampleCode({ language, code }) {
  const Blocks = EXAMPLE_BLOCK_RENDERERS[language]
  if (Blocks) return <Blocks code={code} />
  const hljsLang = INLINE_LANG_MAP[language]
  const highlighted = hljsLang ? highlightHtml(code, hljsLang, false) : null
  return (
    <pre
      style={{
        background: '#fafafa',
        border: '1px solid #e5e7eb',
        borderRadius: '8px',
        padding: '12px 14px',
        overflowX: 'auto',
        ...CODE_FONT_STYLE,
        fontSize: '15px',
        margin: '10px 0 0',
        lineHeight: 1.6,
        whiteSpace: 'pre',
      }}
    >
      {highlighted != null ? (
        <code
          className={`hljs language-${hljsLang}`}
          style={CODE_FONT_STYLE}
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      ) : (
        <code style={CODE_FONT_STYLE}>{code}</code>
      )}
    </pre>
  )
}

// ── Markdown components ───────────────────────────────────────────────────────

const BlockCodeContext = React.createContext(false)
const MarkdownScaleContext = React.createContext(1)
const MarkdownInheritColorContext = React.createContext(false)
const MarkdownImageMaxHeightContext = React.createContext('min(420px, 60vh)')
// 'stacked' (default) keeps images full-width in document flow; 'float' lets an image sit
// beside its surrounding paragraph text (used by information tasks) instead of always
// breaking onto its own line.
const MarkdownImageLayoutContext = React.createContext('stacked')
// True when list items should slide in one after another (the explainer and information task
// bodies on a task's first view; see MarkdownRenderer's `animateLists`).
const MarkdownAnimateListsContext = React.createContext(false)
const INLINE_CODE_LINE_BREAK = '@@HSC_INLINE_CODE_LINE_BREAK@@'

// InlineMarkdown only allows inline elements (see allowedElements below) — headings,
// lists, blockquotes, and thematic breaks are never meant to render here. But short
// literal answers like "-", ">", "==", or "1." are common in quiz tiles/blanks, and
// each of those is also valid CommonMark syntax for an empty/near-empty block element
// (bullet list, blockquote, heading, ordered list). Once parsed as a block, the marker
// character is consumed as syntax and disappears instead of showing as text. Escape
// leading block-marker syntax per line so these render as plain text.
function escapeInlineBlockSyntax(text) {
  return String(text ?? '')
    .split('\n')
    .map((line) => {
      const [, leading, rest] = line.match(/^( {0,3})(.*)$/s)

      // Thematic break: 3+ of the same -, _, or * (optionally space-separated)
      if (/^([-*_])( *\1){2,}$/.test(rest)) {
        return leading + rest.replace(/[-*_]/g, (m) => `\\${m}`)
      }
      // ATX heading: 1-6 '#' followed by a space or end of line
      if (/^#{1,6}(\s|$)/.test(rest)) return leading + '\\' + rest
      // Blockquote marker
      if (rest.startsWith('>')) return leading + '\\' + rest
      // Bullet list marker: -, +, or * followed by a space or end of line
      if (/^[-+*](\s|$)/.test(rest)) return leading + '\\' + rest
      // Ordered list marker: digits followed by '.' or ')' then a space or end of line
      const ordered = rest.match(/^(\d{1,9})([.)])(\s|$)/)
      if (ordered) return leading + ordered[1] + '\\' + rest.slice(ordered[1].length)

      return line
    })
    .join('\n')
}

function preserveInlineCodeLineBreaks(text) {
  const source = String(text ?? '')
  let output = ''
  let i = 0

  while (i < source.length) {
    if (source[i] !== '`') {
      output += source[i]
      i++
      continue
    }

    let runLength = 1
    while (source[i + runLength] === '`') runLength++

    const marker = '`'.repeat(runLength)
    const close = source.indexOf(marker, i + runLength)
    if (close === -1) {
      output += marker
      i += runLength
      continue
    }

    const rawCode = source.slice(i + runLength, close).replace(/\r\n?/g, '\n')
    const code = (runLength >= 3 ? rawCode.replace(/^\n+|\n+$/g, '') : rawCode).replace(
      /\n/g,
      INLINE_CODE_LINE_BREAK
    )
    output += marker + code + marker
    i = close + runLength
  }

  return output
}

// The `a` renderer: a [[topic]] link opens its topic card; other links stay links where
// keepLinks (block Markdown) and plain text otherwise.
function topicLinkRenderer(topics, keepLinks, onOpen) {
  return function TopicLink({ href, children }) {
    const topicId = parseTopicHref(href)
    if (!topicId && keepLinks) return <a href={href}>{children}</a>
    const topic = topicId && topics.find((item) => item.id === topicId)
    if (!topic) return <span>{children}</span>
    return (
      <TopicReference
        topic={topic}
        label={children}
        renderSummary={InlineMarkdown}
        onOpen={onOpen}
      />
    )
  }
}

export function InlineMarkdown({ content, topicType = null }) {
  const topicEnabled =
    String(content ?? '').includes('[[') || String(content ?? '').includes('#topic/')
  const { topics } = useTopicLibrary(topicType, topicEnabled)
  const badgeSignals = useBadgeSignals()
  const [libraryOpen, setLibraryOpen] = React.useState(false)
  const [selectedTopicId, setSelectedTopicId] = React.useState('')
  const inlineComponents = {
    ...components,
    a: topicLinkRenderer(topics, false, (id) => {
      setSelectedTopicId(id)
      setLibraryOpen(true)
      badgeSignals?.reportTopicOpen?.(id, { via: 'card' })
    }),
  }

  return (
    <>
      <ReactMarkdown
        remarkPlugins={[remarkBreaks]}
        components={inlineComponents}
        allowedElements={['strong', 'em', 'code', 'br', 'span', 'a']}
        unwrapDisallowed
      >
        {escapeInlineBlockSyntax(
          preserveInlineCodeLineBreaks(topicEnabled ? expandTopicLinks(content, topics) : content)
        )}
      </ReactMarkdown>
      {libraryOpen && (
        <TopicLibraryDialog
          topics={topics}
          initialTopicId={selectedTopicId}
          renderMarkdown={MarkdownRenderer}
          topicType={topicType}
          onClose={() => setLibraryOpen(false)}
        />
      )}
    </>
  )
}

function MarkdownTable({ headers, align, rows, blockIndex = 0 }) {
  return (
    <div style={tableStyles.scroll}>
      <table style={tableStyles.table}>
        <thead>
          <tr data-md-anchor={tableRowAnchor(blockIndex)}>
            {headers.map((header, i) => (
              <th key={i} style={{ ...tableStyles.th, textAlign: align[i] }}>
                <InlineMarkdown content={header} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} data-md-anchor={tableRowAnchor(blockIndex, rowIndex)}>
              {row.map((cell, i) => (
                <td key={i} style={{ ...tableStyles.td, textAlign: align[i] }}>
                  <InlineMarkdown content={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const headingBase = { fontFamily: 'var(--font-title)', fontWeight: 700, lineHeight: 1.25 }

const tableStyles = {
  scroll: { overflowX: 'auto', margin: '10px 0', border: '1px solid #e5e7eb', borderRadius: '8px' },
  table: { width: '100%', borderCollapse: 'collapse', minWidth: '320px', fontSize: '0.92em' },
  th: {
    background: '#f7f2ff',
    color: 'var(--colour-primary-dark)',
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    padding: '8px 10px',
    borderBottom: '1px solid #e5e7eb',
    verticalAlign: 'top',
  },
  td: { padding: '8px 10px', borderTop: '1px solid #f0f0f0', verticalAlign: 'top' },
}

const CALLOUT_VARIANTS = {
  warning: { border: '#f59e0b', background: '#fffbeb', color: '#78350f' },
  error: { border: '#ef4444', background: '#fef2f2', color: '#7f1d1d' },
  success: { border: '#22c55e', background: '#f0fdf4', color: '#14532d' },
  info: { border: '#3b82f6', background: '#eff6ff', color: '#1e3a8a' },
  default: {
    border: 'var(--colour-secondary)',
    background: '#fffaf0',
    color: 'var(--colour-text)',
  },
}

const CALLOUT_MARKER_PATTERN = /^\s*>?:(warning|error|success|info)\b\s*/i

function getTextFromChildren(children) {
  return React.Children.toArray(children)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') return String(child)
      if (React.isValidElement(child)) return getTextFromChildren(child.props.children)
      return ''
    })
    .join('')
}

function removeCalloutMarker(children) {
  let removed = false
  return React.Children.toArray(children)
    .map((child) => {
      if (removed || !React.isValidElement(child)) return child
      const text = getTextFromChildren(child.props.children)
      const match = text.match(CALLOUT_MARKER_PATTERN)
      if (!match) return child

      removed = true
      const nextChildren = React.Children.toArray(child.props.children)
        .map((nested, index) => {
          if (index !== 0 || typeof nested !== 'string') return nested
          return nested.replace(CALLOUT_MARKER_PATTERN, '')
        })
        .filter((nested) => nested !== '')

      if (!nextChildren.length) return null
      return React.cloneElement(child, child.props, nextChildren)
    })
    .filter(Boolean)
}

// react-markdown renders these through the `components` map below, so they really are
// components - but they have to be written as such (capitalised, declared outside the
// map) for the hooks they call to be visible to React and its lint rules.
function useHeadingStyle(sizeRem, margin) {
  const scale = React.useContext(MarkdownScaleContext)
  const inheritColor = React.useContext(MarkdownInheritColorContext)
  return {
    ...headingBase,
    color: inheritColor ? 'inherit' : 'var(--colour-primary-dark)',
    fontSize: `${sizeRem * scale}rem`,
    margin,
  }
}

// One heading component per level (h1-h4): its size and margins scale with the text.
function markdownHeading(Tag, sizeRem, margin) {
  const Heading = ({ children, ...props }) => (
    <Tag {...anchorProps(props)} style={useHeadingStyle(sizeRem, margin)}>
      {children}
    </Tag>
  )
  Heading.displayName = `Heading${Tag[1]}`
  return Heading
}
const Heading1 = markdownHeading('h1', 1.45, '4px 0 10px')
const Heading2 = markdownHeading('h2', 1.22, '4px 0 8px')
const Heading3 = markdownHeading('h3', 1.05, '8px 0 6px')
const Heading4 = markdownHeading('h4', 0.95, '8px 0 4px')

function MarkdownCode({ node: _node, className, children, ...props }) {
  const isInBlock = React.useContext(BlockCodeContext)
  const inheritColor = React.useContext(MarkdownInheritColorContext)
  const isInline = !isInBlock && !className
  const text = String(children).replaceAll(INLINE_CODE_LINE_BREAK, '\n')
  const multiline = text.includes('\n')
  if (isInline) {
    if (text.startsWith('scratch:')) {
      return <InlineScratchBlock text={text.slice('scratch:'.length).trim()} />
    }
    const langMatch = text.match(/^(python|html|css|js):(.*)$/s)
    if (langMatch) {
      return <InlineHighlightedCode lang={langMatch[1]} code={langMatch[2]} />
    }
    return (
      <code
        style={{
          ...CODE_FONT_STYLE,
          fontSize: '0.88em',
          background: inheritColor ? 'rgba(0,0,0,0.2)' : '#f0eafa',
          color: inheritColor ? 'inherit' : '#4e1aa3',
          padding: '2px 6px',
          borderRadius: '4px',
          display: multiline ? 'inline-block' : undefined,
          whiteSpace: 'pre-wrap',
          textAlign: 'left',
        }}
        {...props}
      >
        {text}
      </code>
    )
  }
  if (className?.includes('language-scratch')) {
    return <ScratchBlocks code={String(children).replace(/\n$/, '')} />
  }
  return (
    <code className={className} style={CODE_FONT_STYLE} {...props}>
      {children}
    </code>
  )
}
// How many monospace columns the longest line takes: an emoji is two wide, a tab up to eight.
const codeColumns = (code) =>
  Math.max(
    ...code
      .split('\n')
      .map(
        (line) =>
          line.replace(/\t/g, ' '.repeat(8)).replace(/\p{Emoji_Presentation}/gu, 'xx').length
      )
  )

function MarkdownPre({ children, ...props }) {
  const scale = React.useContext(MarkdownScaleContext)
  const inheritColor = React.useContext(MarkdownInheritColorContext)
  const descriptionId = React.useId()
  // Pass through without pre styling when the child is a scratch block
  const child = React.Children.toArray(children)[0]
  if (child?.props?.className?.includes('language-scratch')) {
    return <>{children}</>
  }
  const className = child?.props?.className
  const isPlainCodeBlock = child?.type === 'code' && !className
  const plainCode = isPlainCodeBlock ? String(child.props.children ?? '') : null
  if (plainCode && looksLikeScratchBlocks(plainCode)) {
    return <ScratchBlocks code={plainCode.replace(/\n$/, '')} />
  }
  // ```python {lines=3}: numbered rows, marked lines (./markdown/codeLines.js).
  const code = getTextFromChildren(child?.props?.children).replace(/\n$/, '')
  const lines = codeLinesForFence(className, child?.props?.node?.data?.meta, code)
  const marks = lines?.marks ?? []
  return (
    <BlockCodeContext.Provider value={true}>
      <pre
        {...anchorProps(props)}
        className={lines ? 'md-code-box md-code-lines' : 'md-code-box'}
        aria-describedby={marks.length ? descriptionId : undefined}
        style={{
          '--md-code-cols': codeColumns(code), // index.css, .md-float-layout
          background: '#fafafa',
          // On a dark card (inheritColor) the text would be inherited white on this light fence.
          ...(inheritColor ? { color: '#1f2937' } : {}),
          border: '1px solid #e5e7eb',
          borderRadius: '8px',
          padding: lines ? '12px 14px 12px 4px' : '12px 14px',
          overflowX: 'auto',
          ...CODE_FONT_STYLE,
          fontSize: `${14 * scale}px`,
          margin: '10px 0',
          lineHeight: 1.6,
        }}
      >
        {lines ? (
          // One row per line; the number and the marked line's arrow are CSS (index.css,
          // .md-code-lines), so copying the code never picks them up.
          <code className="hljs md-code-lines__code" style={CODE_FONT_STYLE}>
            {splitHighlightedLines(highlightHtml(code, hljsName(lines.language))).map(
              (row, i, rows) => (
                <span
                  key={i}
                  className={`md-code-lines__row${marks.includes(i + 1) ? ' md-code-lines__row--marked' : ''}`}
                  data-line={i + 1}
                  data-marked={marks.includes(i + 1) ? '' : undefined}
                  dangerouslySetInnerHTML={{ __html: i < rows.length - 1 ? `${row}\n` : row }}
                />
              )
            )}
          </code>
        ) : isPlainCodeBlock ? (
          <code style={CODE_FONT_STYLE}>{plainCode}</code>
        ) : (
          children
        )}
        {marks.length > 0 && (
          <span id={descriptionId} hidden>
            {markedLinesLabel(marks)}
          </span>
        )}
      </pre>
    </BlockCodeContext.Provider>
  )
}
function MarkdownStrong({ children }) {
  const inheritColor = React.useContext(MarkdownInheritColorContext)
  const color = inheritColor ? 'inherit' : 'var(--colour-primary)'
  return <strong style={{ fontWeight: 700, color }}>{children}</strong>
}
function MarkdownImage({ src, alt, ...props }) {
  const imageMaxHeight = React.useContext(MarkdownImageMaxHeightContext)
  const imageLayout = React.useContext(MarkdownImageLayoutContext)
  const floating = imageLayout === 'float'
  return (
    <img
      {...anchorProps(props)}
      src={src}
      alt={alt ?? ''}
      className={floating ? 'markdown-img--float' : undefined}
      style={{
        maxHeight: imageMaxHeight,
        height: 'auto',
        objectFit: 'contain',
        borderRadius: 6,
        // Float layout's positioning/spacing/width comes from the .markdown-img--float
        // CSS class instead (it also needs a narrow-screen media query, which an inline
        // style can't express, and an inline maxWidth would override).
        ...(floating ? {} : { maxWidth: '100%', display: 'block', margin: '10px 0' }),
      }}
    />
  )
}

// Numbers a list's items 0, 1, 2… (skipping the whitespace text between them) so each one can
// slide in after the one before. A nested list numbers its own items from 0.
function withListItemIndexes(children) {
  let index = 0
  return React.Children.map(children, (child) =>
    React.isValidElement(child) ? React.cloneElement(child, { motionIndex: index++ }) : child
  )
}
function markdownList(Tag, margin, displayName) {
  const List = ({ children }) => {
    const animate = React.useContext(MarkdownAnimateListsContext)
    const items = animate ? withListItemIndexes(children) : children
    return <Tag style={{ margin, lineHeight: 1.55 }}>{items}</Tag>
  }
  List.displayName = displayName
  return List
}
const MarkdownUnorderedList = markdownList('ul', '6px 0 8px 20px', 'MarkdownUnorderedList')
const MarkdownOrderedList = markdownList('ol', '6px 0 8px 22px', 'MarkdownOrderedList')
function MarkdownListItem({ children, motionIndex, ...props }) {
  const animate = React.useContext(MarkdownAnimateListsContext)
  return (
    <li
      {...anchorProps(props)}
      className={animate ? 'motion-slide-in motion-stagger' : undefined}
      style={{ margin: '3px 0', ...(animate ? staggerStyle(motionIndex) : {}) }}
    >
      {children}
    </li>
  )
}

const components = {
  h1: Heading1,
  h2: Heading2,
  h3: Heading3,
  h4: Heading4,
  code: MarkdownCode,
  pre: MarkdownPre,
  p: ({ children, ...props }) => (
    <p {...anchorProps(props)} style={{ margin: '6px 0', lineHeight: 1.65 }}>
      {children}
    </p>
  ),
  ul: MarkdownUnorderedList,
  ol: MarkdownOrderedList,
  li: MarkdownListItem,
  blockquote({ children, ...props }) {
    const markerText = getTextFromChildren(children)
    const markerMatch = markerText.match(CALLOUT_MARKER_PATTERN)
    const variant = markerMatch ? markerMatch[1].toLowerCase() : 'default'
    const style = CALLOUT_VARIANTS[variant]
    const renderedChildren = markerMatch ? removeCalloutMarker(children) : children

    return (
      <blockquote
        {...anchorProps(props)}
        style={{
          margin: '10px 0',
          padding: '8px 12px',
          borderLeft: `4px solid ${style.border}`,
          background: style.background,
          color: style.color,
          borderRadius: '0 8px 8px 0',
        }}
      >
        {renderedChildren}
      </blockquote>
    )
  },
  em: ({ children }) => <em>{children}</em>,
  strong: MarkdownStrong,
  img: MarkdownImage,
}

export function MarkdownRenderer({
  content,
  style,
  textScale = 1,
  inheritColor = false,
  topicType = null,
  showLibrary = false,
  // With showLibrary: false hides only the floating "Topic library" button; everything
  // showLibrary turns on (the topic list, [[topic]] links, the dialog, openTopicId pushes and
  // tutor reports) stays. Activity headers pass false (Ryan, 7 Nov 2026); the calm code screen
  // has its own chip in the code row, whose request count (0: none) opens the library through
  // libraryRequest, cleared through onLibraryRequestHandled.
  libraryButton = true,
  libraryRequest = 0,
  onLibraryRequestHandled,
  onTopicOpen,
  onTopicClose,
  openTopicId,
  disableCopy = false,
  imageMaxHeight = 'min(420px, 60vh)',
  imageLayout = 'stacked',
  // Slide list items in one after another. Only the explainer and information task bodies pass
  // it, on a task's first view (useFirstView), so it never replays on a revisit.
  animateLists = false,
  // Called with (index, example) when the student opens a "See example" fence's dialog; the
  // task explainer passes it to log the open for the tutor (src/shared/exampleOpens.js).
  onExampleOpen,
}) {
  const topicEnabled =
    showLibrary || String(content ?? '').includes('[[') || String(content ?? '').includes('#topic/')
  const { topics, loading } = useTopicLibrary(topicType, topicEnabled)
  const badgeSignals = useBadgeSignals()
  const [libraryOpen, setLibraryOpen] = React.useState(false)
  const [selectedTopicId, setSelectedTopicId] = React.useState('')
  const blocks = parseMarkdownBlocks(topicEnabled ? expandTopicLinks(content, topics) : content)

  React.useEffect(() => {
    if (!openTopicId) return
    setSelectedTopicId(openTopicId)
    setLibraryOpen(true)
    onTopicOpen?.(openTopicId)
    // openTopicId is the external trigger; only re-run when it changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTopicId])

  function handleTopicLinkOpen(id) {
    setSelectedTopicId(id)
    setLibraryOpen(true)
    onTopicOpen?.(id)
    badgeSignals?.reportTopicOpen?.(id, { via: 'link' })
  }

  function handleLibraryButton() {
    // Open on the topic this text is about, where one is known (not the first alphabetically).
    const related = findRelatedTopicId(content, topics)
    if (related) setSelectedTopicId(related)
    setLibraryOpen(true)
    badgeSignals?.reportTopicOpen?.(TOPIC_LIBRARY_OPEN_ID, { via: 'button' })
  }

  const handleLibraryButtonRef = React.useRef(handleLibraryButton)
  handleLibraryButtonRef.current = handleLibraryButton
  const onLibraryRequestHandledRef = React.useRef(onLibraryRequestHandled)
  onLibraryRequestHandledRef.current = onLibraryRequestHandled
  React.useEffect(() => {
    if (!showLibrary || !libraryRequest) return
    handleLibraryButtonRef.current()
    onLibraryRequestHandledRef.current?.()
  }, [showLibrary, libraryRequest])

  function handleDialogClose() {
    setLibraryOpen(false)
    onTopicClose?.()
  }

  const markdownComponents = {
    ...components,
    a: topicLinkRenderer(topics, true, handleTopicLinkOpen),
  }

  return (
    <MarkdownAnimateListsContext.Provider value={animateLists}>
      <MarkdownInheritColorContext.Provider value={inheritColor}>
        <MarkdownImageMaxHeightContext.Provider value={imageMaxHeight}>
          <MarkdownImageLayoutContext.Provider value={imageLayout}>
            <MarkdownScaleContext.Provider value={textScale}>
              <div
                className={imageLayout === 'float' ? 'md-float-layout' : undefined}
                style={{
                  fontFamily: "'Quicksand', sans-serif",
                  color: inheritColor ? 'inherit' : 'var(--colour-text)',
                  fontSize: `${15 * textScale}px`,
                  lineHeight: 1.65,
                  ...(disableCopy
                    ? {
                        userSelect: 'none',
                        WebkitUserSelect: 'none',
                        MozUserSelect: 'none',
                      }
                    : {}),
                  ...style,
                }}
                {...(disableCopy
                  ? {
                      onCopy: (e) => e.preventDefault(),
                      onCut: (e) => e.preventDefault(),
                      onDragStart: (e) => e.preventDefault(),
                      onContextMenu: (e) => e.preventDefault(),
                    }
                  : {})}
              >
                {showLibrary && libraryButton && (
                  <button
                    type="button"
                    className="tap-44"
                    onClick={handleLibraryButton}
                    style={{
                      float: 'right',
                      margin: '0 0 8px 10px',
                      padding: '5px 10px',
                      border: '1px solid #ded1f3',
                      borderRadius: 999,
                      background: '#f7f2ff',
                      color: 'var(--colour-primary)',
                      cursor: 'pointer',
                      fontFamily: 'var(--font-body)',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                    }}
                  >
                    {loading ? 'Loading library...' : 'Topic library'}
                  </button>
                )}
                {/* Each parsed block sits in a plain wrapper carrying its b{n} anchor (margins
                    still collapse through it); finer anchors come from rehypeMarkdownAnchors.
                    See markdown/anchors.js. */}
                {blocks.map((block, i) => (
                  <div key={i} data-md-anchor={blockAnchor(i)}>
                    {block.type === 'example' ? (
                      <ExampleFenceButton
                        example={block}
                        onOpen={onExampleOpen}
                        disableCopy={disableCopy}
                        renderIntro={(intro) => (
                          <MarkdownRenderer
                            content={intro}
                            textScale={textScale}
                            topicType={topicType}
                            disableCopy={disableCopy}
                          />
                        )}
                        renderCode={(language, code) => (
                          <ExampleCode language={language} code={code} />
                        )}
                      />
                    ) : block.type === 'table' ? (
                      <MarkdownTable
                        headers={block.headers}
                        align={block.align}
                        rows={block.rows}
                        blockIndex={i}
                      />
                    ) : (
                      <ReactMarkdown
                        remarkPlugins={[remarkBreaks]}
                        rehypePlugins={[
                          rehypeHighlight,
                          [rehypeMarkdownAnchors, { prefix: blockAnchor(i) }],
                        ]}
                        components={markdownComponents}
                        allowedElements={[
                          'h1',
                          'h2',
                          'h3',
                          'h4',
                          'p',
                          'strong',
                          'em',
                          'code',
                          'pre',
                          'br',
                          'span',
                          'ul',
                          'ol',
                          'li',
                          'blockquote',
                          'img',
                          'a',
                        ]}
                        unwrapDisallowed
                      >
                        {block.content}
                      </ReactMarkdown>
                    )}
                  </div>
                ))}
              </div>
              {libraryOpen && (
                <TopicLibraryDialog
                  topics={topics}
                  initialTopicId={selectedTopicId}
                  renderMarkdown={MarkdownRenderer}
                  topicType={topicType}
                  onClose={handleDialogClose}
                  onTopicSelect={onTopicOpen}
                />
              )}
            </MarkdownScaleContext.Provider>
          </MarkdownImageLayoutContext.Provider>
        </MarkdownImageMaxHeightContext.Provider>
      </MarkdownInheritColorContext.Provider>
    </MarkdownAnimateListsContext.Provider>
  )
}
