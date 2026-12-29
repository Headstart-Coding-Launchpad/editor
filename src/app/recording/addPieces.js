import { computeStageChange, pairInlineRows } from '../../shared/stageChange'

/** `add` as lines of pieces, each `{ text, fresh }`: fresh when it is not in `before`. */
export function addPieces(before, add) {
  const rows = pairInlineRows(computeStageChange(before, add).fullRows)
  return rows
    .filter((row) => row.type !== 'remove')
    .map(({ type, text, inline }) => {
      const pieces = inline?.pieces
        .filter((p) => p.type !== 'remove')
        .map((p) => ({ text: p.text, fresh: p.type === 'add' }))
      // A line that only lost something is new as a whole.
      return pieces?.some((p) => p.fresh) ? pieces : [{ text, fresh: type !== 'same' }]
    })
}
