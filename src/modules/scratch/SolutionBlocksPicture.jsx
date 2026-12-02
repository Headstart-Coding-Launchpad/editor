import { useEffect, useRef, useState } from 'react'
import { EXPLAINER_BLOCK_SCALE } from '../../shared/markdown/RealScratchBlocks.jsx'
import { canDrawRealBlocks } from '../../shared/markdown/blocklyStack.js'

// A Scratch Complete stage's blocks as still pictures (one per sprite with blocks): drawn once by
// an off-screen, read-only Blockly workspace (export/scriptPictures.js, the same drawing the
// tutor's Export work uses), shown as plain images. No second Scratch runtime, stage, palette or
// sound, nothing to run or change, and nothing that can reach the student's checks or sprites.
// Redrawn only when the blocks' content changes (the old pictures stay until the new ones are
// ready). Nothing to draw shows nothing; only a drawing that failed says so.
export default function SolutionBlocksPicture({ task, blocks }) {
  const content = JSON.stringify(blocks ?? null)
  const taskRef = useRef(task)
  taskRef.current = task
  const [drawn, setDrawn] = useState(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let next
      try {
        if (!canDrawRealBlocks()) throw new Error('no real browser')
        const [{ resolveScratchProject }, { renderScriptPictures }] = await Promise.all([
          import('./export/projectModel.js'),
          import('./export/scriptPictures.js'),
        ])
        const pictures = await renderScriptPictures(
          resolveScratchProject(taskRef.current, JSON.parse(content)),
          { png: false }
        )
        next = { pictures, failed: false }
      } catch {
        next = { pictures: [], failed: true }
      }
      if (!cancelled) setDrawn(next)
    })()
    return () => {
      cancelled = true
    }
  }, [task?.id, content])

  if (!drawn) return <p style={s.note}>Drawing the blocks…</p>
  if (drawn.failed) return <p style={s.note}>The solution blocks cannot be shown here.</p>
  if (!drawn.pictures.length) return null
  return (
    <div style={s.wrap} data-testid="solution-blocks">
      {drawn.pictures.map((picture) => (
        <figure key={picture.id} style={s.figure}>
          {drawn.pictures.length > 1 && <figcaption style={s.caption}>{picture.label}</figcaption>}
          <img
            alt={`${picture.label}: ${picture.scripts} ${picture.scripts === 1 ? 'script' : 'scripts'} of solution blocks`}
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(picture.svg)}`}
            width={Math.round(picture.width * EXPLAINER_BLOCK_SCALE)}
            height={Math.round(picture.height * EXPLAINER_BLOCK_SCALE)}
            style={s.img}
            draggable={false}
          />
        </figure>
      ))}
    </div>
  )
}

const s = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 12px' },
  figure: { margin: 0, minWidth: 0 },
  caption: {
    fontFamily: 'var(--font-body)',
    fontWeight: 700,
    fontSize: '0.8rem',
    color: '#1e3a8a',
  },
  img: { display: 'block', maxWidth: '100%', height: 'auto' },
  note: { margin: 0, padding: '10px 12px', fontFamily: 'var(--font-body)', fontSize: '0.88rem' },
}
