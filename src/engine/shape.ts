import { LAYERS, type LayerName } from './types'

/** What the human does to one voice. Unlike the pad's effects it stays until they change it. */
export interface Shape {
  /** -1 dark, 0 as written, 1 wide open. */
  tone: number
  /** -1 soft and round, 0 as written, 1 buzz saw. */
  buzz: number
  /** -1 mono, 0 as written, 1 detuned copies left and right. */
  wide: number
  /** -1 clicks, 0 as written, 1 long notes. Only notes, loops are as long as they are. */
  length: number
  echo: number
  /** -1 silent, 0 as mixed, 1 twice as loud. */
  level: number
}
export const NEUTRAL: Shape = { tone: 0, buzz: 0, wide: 0, length: 0, echo: 0, level: 0 }

const LENGTHS = 2
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))

/** The part of a shape that has to happen inside a note, before it is played. */
export function shapeNote(value: Record<string, unknown>, { tone, wide, length }: Shape): Record<string, unknown> {
  const out = { ...value }
  const num = (key: string, fallback: number) => (typeof value[key] === 'number' ? (value[key] as number) : fallback)
  if (tone > 0 && typeof value.cutoff === 'number') out.cutoff = Math.min(18000, value.cutoff * 2 ** (tone * 3))
  if (wide > 0 && value.s === 'supersaw') {
    out.detune = num('detune', 0.18) * (1 + wide * 2)
    out.unison = Math.round(num('unison', 5) + wide * 4)
    out.spread = Math.max(num('spread', 0.6), 0.6 + wide * 0.4)
  }
  const sliced = value.begin !== undefined || value.end !== undefined
  if (length && !sliced && (value.note !== undefined || value.freq !== undefined)) {
    const factor = 2 ** (length * LENGTHS)
    out.clip = num('clip', 1) * factor
    if (typeof value.decay === 'number') out.decay = value.decay * factor
    if (length > 0) {
      out.sustain = Math.max(num('sustain', 0.6), length * 0.7)
      out.release = num('release', 0.01) + length * 0.4
    }
  }
  return out
}

/** Drive before the curve. At the low end it is a straight wire. */
const CLEAN = 0.15
const SAW = 24
const SOFT = 2.5
/** About the level a voice arrives with. Loudness stays put there while the drive rises. */
const TYPICAL = 0.25

/** One voice's channel for everything that works on sound of any origin, instantly. */
export class Channel {
  readonly output: AudioNode
  /** Last in the voice's path, after the desk has spread it: folds left and right together. */
  readonly fold: { input: AudioNode; output: AudioNode }
  private apply: (shape: Shape) => void
  private delay: DelayNode
  /** The finished voice, and only its lows for the kick: what is seen is what is heard. */
  private skin: AnalyserNode
  private beat: AnalyserNode
  private buffer = new Float32Array(2048)

  constructor(private ctx: AudioContext, layer: LayerName, input: AudioNode) {
    const gain = (value = 1) => new GainNode(ctx, { gain: value })
    const filter = (options: BiquadFilterOptions) => new BiquadFilterNode(ctx, options)
    const dark = filter({ type: 'lowpass', frequency: 20000, Q: 0.7 })
    const air = filter({ type: 'highshelf', frequency: 2500, gain: 0 })
    const teeth = filter({ type: 'peaking', frequency: 1800, Q: 0.8, gain: 0 })
    const pre = gain(CLEAN)
    // Every voice runs through one, so they all share the delay of the oversampling.
    const curve = new WaveShaperNode(ctx, { curve: new Float32Array(8193).map((_, i) => Math.tanh((i / 4096 - 1) * 8)), oversample: '2x' })
    const post = gain(1 / CLEAN)
    const round = filter({ type: 'highshelf', frequency: 1800, gain: 0 })
    const level = gain()
    input.connect(dark).connect(air).connect(teeth).connect(pre).connect(gain(1 / 8)).connect(curve).connect(round).connect(post).connect(level)

    const wide = gain(0)
    const mono = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' })
    const sides = new ChannelMergerNode(ctx, { numberOfInputs: 2 })
    post.connect(filter({ type: 'highpass', frequency: layer === 'bass' || layer === 'kick' ? 260 : 150, Q: 0.7 })).connect(mono)
    for (const [side, delayTime, rate] of [[0, 0.013, 0.37], [1, 0.021, 0.53]]) {
      const copy = new DelayNode(ctx, { delayTime, maxDelayTime: 0.05 })
      const lfo = new OscillatorNode(ctx, { frequency: rate })
      lfo.connect(gain(0.0022)).connect(copy.delayTime)
      lfo.start()
      mono.connect(copy).connect(sides, 0, side)
    }
    sides.connect(wide).connect(level)

    const send = gain(0)
    const feedback = gain(0)
    this.delay = new DelayNode(ctx, { delayTime: 0.33, maxDelayTime: 2 })
    level.connect(send).connect(filter({ type: 'highpass', frequency: 250 })).connect(this.delay)
    const tail = filter({ type: 'lowpass', frequency: 4500 })
    this.delay.connect(tail).connect(feedback).connect(this.delay)
    const output = gain()
    level.connect(output)
    tail.connect(output)
    this.output = output
    this.skin = new AnalyserNode(ctx, { fftSize: 1024 })
    this.beat = new AnalyserNode(ctx, { fftSize: 2048 })
    output.connect(this.skin)
    if (layer === 'kick') output.connect(filter({ type: 'lowpass', frequency: 140 })).connect(this.beat)
    else output.connect(this.beat)

    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 })
    const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 })
    const both = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit' })
    both.connect(split)
    const straight = [gain(1), gain(1)]
    const across = [gain(0), gain(0)]
    for (const c of [0, 1]) {
      split.connect(straight[c], c).connect(merge, 0, c)
      split.connect(across[c], c).connect(merge, 0, 1 - c)
    }
    this.fold = { input: both, output: merge }

    const to = (p: AudioParam, value: number) => p.setTargetAtTime(value, ctx.currentTime, 0.025)
    this.apply = (s) => {
      const saw = Math.max(0, s.buzz)
      const soft = Math.max(0, -s.buzz)
      const mono = Math.max(0, -s.wide)
      // Soft leans into the start of the curve: that rounds the peaks off.
      const drive = CLEAN * (SAW / CLEAN) ** saw * (SOFT / CLEAN) ** soft
      to(dark.frequency, s.tone < 0 ? 20000 * (160 / 20000) ** -s.tone : 20000)
      to(dark.Q, 0.7 + Math.max(0, -s.tone) * 3)
      to(air.gain, Math.max(0, s.tone) * 8)
      to(teeth.gain, saw * 7)
      to(round.gain, soft * -16)
      to(pre.gain, drive)
      to(post.gain, TYPICAL / Math.tanh(TYPICAL * drive))
      to(wide.gain, Math.max(0, s.wide) * 0.8)
      for (const g of straight) to(g.gain, 1 - mono / 2)
      for (const g of across) to(g.gain, mono / 2)
      to(send.gain, s.echo * 0.8)
      to(feedback.gain, s.echo ? 0.25 + s.echo * 0.45 : 0)
      to(level.gain, s.level < 0 ? (1 + s.level) ** 2 : 1 + s.level)
    }
  }

  set(shape: Shape) {
    this.apply(shape)
  }

  wave(into: Float32Array<ArrayBuffer>) {
    this.skin.getFloatTimeDomainData(into)
  }

  /** Loudness right now, as RMS. */
  thump() {
    this.beat.getFloatTimeDomainData(this.buffer)
    return Math.sqrt(this.buffer.reduce((sum, v) => sum + v * v, 0) / this.buffer.length)
  }

  /** Dotted eighths, whatever the tempo. */
  tempo(beat: number) {
    this.delay.delayTime.setTargetAtTime(beat * 0.75, this.ctx.currentTime, 0.05)
  }
}

export const cleanShapes = () => Object.fromEntries(LAYERS.map((l) => [l, { ...NEUTRAL }])) as Record<LayerName, Shape>

/** The knobs that are not at rest, for the agent. */
export function moved(shapes: Record<LayerName, Shape>) {
  const out: Partial<Record<LayerName, Partial<Shape>>> = {}
  for (const layer of LAYERS) {
    const touched = Object.entries(shapes[layer]).filter(([, v]) => Math.abs(v) > 0.02)
    if (touched.length) out[layer] = Object.fromEntries(touched.map(([k, v]) => [k, Math.round(v * 100) / 100]))
  }
  return out
}

/** What a group of voices looks like as one: the middle of them all. */
export function average(shapes: Shape[]): Shape {
  const keys = Object.keys(NEUTRAL) as (keyof Shape)[]
  return Object.fromEntries(keys.map((key) => [key, shapes.reduce((sum, s) => sum + s[key], 0) / shapes.length])) as unknown as Shape
}

export const limit = (key: keyof Shape, v: number) => clamp(v, key === 'echo' ? 0 : -1, 1)
