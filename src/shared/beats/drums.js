// Beat Maker's drum kit (docs/authoring/beats.md): kick, snare, closed hi-hat and clap, and 12
// cartoon noises, made in code with Web Audio. No sample files, nothing to license. Each voice works on a live
// AudioContext and on an OfflineAudioContext (the WAV render), so what students hear and what
// they save are the same sounds.

// One second of white noise per audio context, shared by the snare, hat and clap.
const noiseBuffers = new WeakMap()

function noiseBuffer(ctx) {
  let buffer = noiseBuffers.get(ctx)
  if (!buffer) {
    const length = Math.max(1, Math.floor(ctx.sampleRate))
    buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    noiseBuffers.set(ctx, buffer)
  }
  return buffer
}

// A gain node that jumps to `peak` at `when` and dies away to silence over `decay` seconds.
function decayingGain(ctx, out, when, peak, decay) {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(peak, when + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + decay)
  gain.connect(out)
  return gain
}

function noise(ctx, when, duration) {
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx)
  source.start(when)
  source.stop(when + duration + 0.02)
  return source
}

function filter(ctx, type, frequency, q = 1) {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = frequency
  node.Q.value = q
  return node
}

// A deep, punchy kick: a sine that drops fast in pitch, with a tiny click on top.
function kick(ctx, out, when, level) {
  const body = ctx.createOscillator()
  body.type = 'sine'
  body.frequency.setValueAtTime(160, when)
  body.frequency.exponentialRampToValueAtTime(48, when + 0.12)
  body.connect(decayingGain(ctx, out, when, 0.95 * level, 0.42))
  body.start(when)
  body.stop(when + 0.45)
  noise(ctx, when, 0.012)
    .connect(filter(ctx, 'highpass', 2500))
    .connect(decayingGain(ctx, out, when, 0.25 * level, 0.012))
}

// A snappy snare: bright noise for the rattle, a short tone for the drum's body.
function snare(ctx, out, when, level) {
  noise(ctx, when, 0.2)
    .connect(filter(ctx, 'highpass', 1200))
    .connect(decayingGain(ctx, out, when, 0.55 * level, 0.2))
  const body = ctx.createOscillator()
  body.type = 'triangle'
  body.frequency.setValueAtTime(220, when)
  body.frequency.exponentialRampToValueAtTime(160, when + 0.08)
  body.connect(decayingGain(ctx, out, when, 0.4 * level, 0.1))
  body.start(when)
  body.stop(when + 0.12)
}

// A closed hi-hat: a very short tick of very high noise.
function hat(ctx, out, when, level) {
  noise(ctx, when, 0.06)
    .connect(filter(ctx, 'highpass', 7000))
    .connect(filter(ctx, 'peaking', 10000, 1.2))
    .connect(decayingGain(ctx, out, when, 0.3 * level, 0.05))
}

// A clap: three fast slaps of mid noise, then a short room tail.
function clap(ctx, out, when, level) {
  const band = filter(ctx, 'bandpass', 1400, 1.4)
  band.connect(out)
  for (const offset of [0, 0.011, 0.022]) {
    noise(ctx, when + offset, 0.012).connect(
      decayingGain(ctx, band, when + offset, 0.8 * level, 0.012)
    )
  }
  noise(ctx, when + 0.03, 0.16).connect(decayingGain(ctx, band, when + 0.03, 0.6 * level, 0.16))
}

const VOICES = { kick, snare, hat, clap }

// The cartoon noises (BEAT_NOISES in ./patterns.js), several started from Scratch's code-made
// sounds (src/modules/scratch/scratchSounds.js). Each layer is a wave (or 'noise') gliding from
// f[0] to f[1], starting at t[0] for t[1] seconds, at volume v, through an optional filter
// [type, frequency, glide to, Q]. `hold` is how much of the layer stays loud before it fades
// (0: it dies away at once, like a bell).
const tone = (w, f, t, v, extra) => ({ w, f, t, v, hold: 0.5, ...extra })
const NOISES = {
  moo: [
    tone('sawtooth', [115, 150], [0, 0.12], 0.4, { filter: ['lowpass', 700] }),
    tone('sawtooth', [150, 105], [0.12, 0.3], 0.4, { filter: ['lowpass', 700, 400] }),
  ],
  meow: [
    tone('sawtooth', [650, 950], [0, 0.1], 0.25, { filter: ['lowpass', 2500] }),
    tone('sawtooth', [950, 450], [0.1, 0.25], 0.25, { filter: ['lowpass', 2500] }),
  ],
  woof: [
    tone('square', [260, 120], [0, 0.13], 0.35, { filter: ['lowpass', 900] }),
    tone('noise', [], [0, 0.06], 0.4, { filter: ['bandpass', 700] }),
  ],
  quack: [tone('sawtooth', [600, 420], [0, 0.18], 0.5, { filter: ['bandpass', 1100, 0, 3] })],
  ribbit: [0, 0.07, 0.14].map((start) =>
    tone('square', [180, 140], [start, 0.05], 0.3, { filter: ['lowpass', 1000] })
  ),
  boing: [tone('sine', [180, 520], [0, 0.12], 0.6), tone('sine', [520, 260], [0.12, 0.16], 0.6)],
  laser: [tone('square', [1400, 180], [0, 0.22], 0.18)],
  zap: [tone('sawtooth', [2200, 90], [0, 0.15], 0.2), tone('noise', [], [0, 0.08], 0.15)],
  coin: [
    tone('square', [988], [0, 0.07], 0.18),
    tone('square', [1319], [0.07, 0.25], 0.18, { hold: 0.2 }),
  ],
  splash: [tone('noise', [], [0, 0.35], 0.6, { hold: 0, filter: ['lowpass', 4000, 500] })],
  honk: [
    tone('square', [330, 315], [0, 0.25], 0.25, { hold: 0.7, filter: ['bandpass', 900] }),
    tone('square', [415, 400], [0, 0.25], 0.2, { hold: 0.7, filter: ['bandpass', 900] }),
  ],
  bell: [
    tone('sine', [1568], [0, 0.4], 0.45, { hold: 0 }),
    tone('sine', [3136], [0, 0.2], 0.15, { hold: 0 }),
  ],
}

/** A noise's natural length in seconds (before it is squeezed to fit one beat). */
export function noiseSeconds(name) {
  return layersSeconds(NOISES[name] ?? [])
}

const layersSeconds = (layers) => Math.max(0, ...layers.map(({ t }) => t[0] + t[1]))

// One noise. Squeezed to last at most one beat (`beat` seconds), which keeps long noises short at
// a fast tempo; hits closer together than one beat (4 steps) still overlap.
function scheduleNoise(ctx, out, layers, when, level, beat) {
  const squeeze = Math.min(1, beat / layersSeconds(layers))
  for (const { w, f, t, v, hold, filter: shape } of layers) {
    const start = when + t[0] * squeeze
    const length = t[1] * squeeze
    const end = start + length
    const peak = v * level
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.01, length / 4))
    if (hold > 0) gain.gain.setValueAtTime(peak, start + length * hold)
    gain.gain.exponentialRampToValueAtTime(0.0001, end)
    gain.connect(out)
    let into = gain
    if (shape) {
      const [type, frequency, to, q] = shape
      const node = filter(ctx, type, frequency, q ?? 1)
      if (to) {
        node.frequency.setValueAtTime(frequency, start)
        node.frequency.exponentialRampToValueAtTime(to, end)
      }
      node.connect(gain)
      into = node
    }
    if (w === 'noise') {
      noise(ctx, start, length).connect(into)
      continue
    }
    const osc = ctx.createOscillator()
    osc.type = w
    osc.frequency.setValueAtTime(f[0], start)
    if (f[1]) osc.frequency.exponentialRampToValueAtTime(f[1], end)
    osc.connect(into)
    osc.start(start)
    osc.stop(end + 0.02)
  }
}

/**
 * Plays one drum hit or noise on `ctx` at `when` (its clock), into `out`. X (accent) is louder.
 * `beat` is one beat's seconds at the part's tempo: a noise never lasts longer.
 */
export function scheduleDrum(ctx, out, name, when, { accent = false, beat = 0.6 } = {}) {
  const level = accent ? 1 : 0.7
  if (VOICES[name]) VOICES[name](ctx, out, Math.max(0, when), level)
  else if (NOISES[name]) scheduleNoise(ctx, out, NOISES[name], Math.max(0, when), level, beat)
}

/**
 * The kit's output chain on `ctx`: a gain (the student's volume) into a limiter, so a loud
 * stack of hits can't clip or blast. Returns `{ input, gain }`.
 */
export function createDrumOutput(ctx, volume) {
  const gain = ctx.createGain()
  gain.gain.value = volume
  const limiter = ctx.createDynamicsCompressor?.()
  if (limiter) {
    limiter.threshold.value = -6
    limiter.knee.value = 6
    limiter.ratio.value = 12
    limiter.attack.value = 0.003
    limiter.release.value = 0.15
    gain.connect(limiter)
    limiter.connect(ctx.destination)
  } else {
    gain.connect(ctx.destination)
  }
  return { input: gain, gain }
}
