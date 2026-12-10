// Scratch direction maths (90 = right, 0 = up, 180 = down, -90 = left) and target lookup, shared
// by go to, glide to, point towards, distance to and the stage drawing.

// A direction wrapped into [0, 360), the range the turn and bounce blocks keep.
export const wrapDirection = (d) => ((d % 360) + 360) % 360

// The direction from one point to another as Scratch's "point towards" works it out, in
// Scratch's own -179..180 (left is -90, as the sprite settings field shows); your own spot is 90.
export function directionTowards(from, to) {
  const d = wrapDirection(90 - (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI)
  return d > 180 ? d - 360 : d
}

// How a costume is drawn for a direction and rotation style, as in Scratch: "left-right"
// mirrors the costume when the sprite points anywhere to the left (direction below 0 in
// Scratch's -179..180) and never turns it; "don't rotate" keeps it as drawn.
export function spriteRotation(direction, rotationStyle = 'all around') {
  const dir = Number.isFinite(Number(direction)) ? Number(direction) : 90
  if (rotationStyle === 'left-right') return { rot: 0, flipH: wrapDirection(dir) > 180 }
  if (rotationStyle === "don't rotate") return { rot: 0, flipH: false }
  return { rot: (dir - 90) * (Math.PI / 180), flipH: false }
}

// Where a target menu value points: the mouse, a random stage position, or another sprite's
// position. null when the chosen sprite isn't there.
export function targetPosition(target, { signal, allSprites }) {
  if (target === '_mouse_') return { x: signal.mouseX ?? 0, y: signal.mouseY ?? 0 }
  if (target === '_random_') {
    return { x: Math.round(Math.random() * 480 - 240), y: Math.round(Math.random() * 360 - 180) }
  }
  const sp = allSprites?.find((s) => s.id === target)
  return sp ? { x: sp.state.x, y: sp.state.y } : null
}
