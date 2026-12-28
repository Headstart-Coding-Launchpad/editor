import React, { useEffect, useRef, useState } from 'react'
import { shownCategory } from './paletteCategories.js'

/**
 * One tap jumps the block palette to a category (calm Scratch screen, laptop and tablet). The
 * category on show is marked, following the child's own scrolling. `getWorkspace` gives the
 * selected sprite's Blockly workspace; `watchKey` changes when that workspace does.
 */
export default function CategoryButtons({
  categories,
  place,
  paletteOpen,
  getWorkspace,
  watchKey,
  onPick,
}) {
  const [shown, setShown] = useState(null)
  const tappedRef = useRef(null)
  const getWorkspaceRef = useRef(getWorkspace)
  getWorkspaceRef.current = getWorkspace

  useEffect(() => {
    const workspace = getWorkspaceRef.current()
    const palette = workspace?.getFlyout?.()?.getWorkspace?.()
    if (!paletteOpen || !palette) return undefined
    const update = () => setShown((now) => shownCategory(workspace, tappedRef.current) ?? now)
    update()
    palette.addChangeListener(update)
    return () => palette.removeChangeListener(update)
  }, [paletteOpen, watchKey])

  const current = categories.some((c) => c.name === shown) ? shown : categories[0].name
  return (
    <div
      role="group"
      aria-label="Block categories"
      className="scratch-categories"
      data-place={place}
    >
      {categories.map(({ name, colour }) => (
        <button
          key={name}
          type="button"
          aria-current={paletteOpen && name === current ? 'true' : undefined}
          onClick={() => {
            tappedRef.current = name
            setShown(name)
            onPick(name)
          }}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="10" fill={colour} />
          </svg>
          {name}
        </button>
      ))}
    </div>
  )
}
