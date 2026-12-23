// How each LED colour is drawn: `fill` lit, `offFill` unlit, `stroke` the outline, `glow` the halo
// when lit. White is grey when unlit, so lit and unlit differ on the cream board.
export const LED_COLOR_OPTIONS = [
  {
    value: 'red',
    label: 'Red',
    fill: '#fb7185',
    offFill: '#fecdd3',
    stroke: '#be123c',
    glow: '#fb7185',
  },
  {
    value: 'green',
    label: 'Green',
    fill: '#4ade80',
    offFill: '#bbf7d0',
    stroke: '#15803d',
    glow: '#22c55e',
  },
  {
    value: 'blue',
    label: 'Blue',
    fill: '#60a5fa',
    offFill: '#bfdbfe',
    stroke: '#1d4ed8',
    glow: '#3b82f6',
  },
  {
    value: 'yellow',
    label: 'Yellow',
    fill: '#facc15',
    offFill: '#fef08a',
    stroke: '#a16207',
    glow: '#eab308',
  },
  {
    value: 'white',
    label: 'White',
    fill: '#ffffff',
    offFill: '#cbd5e1',
    stroke: '#64748b',
    glow: '#ffffff',
  },
  {
    value: 'orange',
    label: 'Orange',
    fill: '#fb923c',
    offFill: '#fed7aa',
    stroke: '#c2410c',
    glow: '#f97316',
  },
]
