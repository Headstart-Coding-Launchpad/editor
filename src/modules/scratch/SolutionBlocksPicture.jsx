import React, { useEffect, useState } from 'react'
import { EXPLAINER_BLOCK_SCALE } from '../../shared/markdown/RealScratchBlocks.jsx'
import { canDrawRealBlocks } from '../../shared/markdown/blocklyStack.js'

// A Scratch Complete stage's blocks as still pictures (one per sprite with blocks): drawn once by
// an off-screen, read-only Blockly workspace (export/scriptPictures.js, the same drawing the
// tutor's Export work uses), shown as plain images. No second Scratch runtime, stage, palette or
// sound, nothing to run or change, and nothing that can reach the student's checks or sprites.
export default function SolutionBlocksPicture({ task, blocks }) {
  const [state, setState] = useState({ blocks, pictures: null })

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let pictures = []
      try {
        if (!canDrawRealBlocks()) throw new Error('no real browser')
        const [{ resolveScratchProject }, { renderScriptPictures }] = await Promise.all([
          import('./export/projectModel.js'),
          import('./export/scriptPictures.js'),
        ])
        pictures = await renderScriptPictures(resolveScratchProject(task, blocks), { png: false })
      } catch {
        // The notice below says the blocks could not be drawn.
      }
      if (!cancelled) setState({ blocks, pictures })
    })()
    return () => {
      cancelled = true
    }
  }, [task, blocks])

  if (state.blocks !== blocks || !state.pictures) return <p style={s.note}>Drawing the blocks…</p>
  if (!state.pictures.length) return <p style={s.note}>The solution blocks cannot be shown here.</p>
  return (
    <div style={s.wrap} data-testid="solution-blocks">
      {state.pictures.map((picture) => (
        <figure key={picture.label} style={s.figure}>
          {state.pictures.length > 1 && <figcaption style={s.caption}>{picture.label}</figcaption>}
          <img
            alt={`${picture.label} solution blocks`}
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
