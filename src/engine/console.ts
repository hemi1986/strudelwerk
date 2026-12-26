import type { LayerName } from './types'

interface Strip {
  /** Everything below is cut, so only kick and bass own the low end. */
  low: number
  /** Stereo spread, 0 is mono. Cancels out when summed to mono. */
  width: number
  /** Spread only touches what lies above this. */
  from: number
  eq?: [type: BiquadFilterType, hz: number, db: number, q?: number][]
  /** Sends into the two shared spaces. */
  room?: number
  hall?: number
}

const STRIPS: Record<LayerName, Strip> = {
  kick: { low: 26, width: 0, from: 1000 },
  bass: { low: 28, width: 0.16, from: 260, eq: [['peaking', 300, -2, 1]], room: 0.05 },
  lead: { low: 170, width: 0.08, from: 300, eq: [['peaking', 3200, -2.5, 1.1], ['highshelf', 9000, 2]], room: 0.1, hall: 0.28 },
  hats: { low: 400, width: 0.34, from: 2000, eq: [['highshelf', 9500, 3]], room: 0.2 },
  perc: { low: 110, width: 0.16, from: 500, eq: [['peaking', 450, -2, 1]], room: 0.3, hall: 0.06 },
  atmos: { low: 160, width: 0.14, from: 250, eq: [['peaking', 350, -2, 0.8]], hall: 0.4 },
  fx: { low: 28, width: 0.3, from: 300, hall: 0.3 },
}

/** Dense stereo noise that loses its top end as it fades: a room without metallic ringing. */
function space(ctx: AudioContext, seconds: number, bright: number, dark: number, preDelay: number) {
  const rate = ctx.sampleRate
  const start = Math.round(preDelay * rate)
  const buffer = new AudioBuffer({ length: start + Math.round(seconds * rate), numberOfChannels: 2, sampleRate: rate })
  for (const c of [0, 1]) {
    const data = buffer.getChannelData(c)
    let lp = 0
    for (let i = start; i < data.length; i++) {
      const u = (i - start) / (seconds * rate)
      lp += (Math.random() * 2 - 1 - lp) * (1 - Math.exp((-2 * Math.PI * bright * (dark / bright) ** u) / rate))
      data[i] = lp * Math.exp(-6.9 * u) * Math.min(1, (i - start) / (0.004 * rate))
    }
  }
  return new ConvolverNode(ctx, { buffer })
}

/**
 * The mixing desk. Gives every layer its own place in frequency and width, and puts all of
 * them into the same two rooms, so separate patterns sound like one record.
 */
export class Console {
  /** Reverb returns, already ducked by the kick. */
  readonly returns: GainNode
  private room: GainNode
  private hall: GainNode

  constructor(private ctx: AudioContext) {
    this.returns = new GainNode(ctx)
    this.room = new GainNode(ctx)
    this.hall = new GainNode(ctx)
    this.room.connect(space(ctx, 0.55, 9000, 2500, 0.004)).connect(this.returns)
    this.hall.connect(space(ctx, 2.6, 8000, 1100, 0.024)).connect(this.returns)
  }

  /** How wet the genre is, 0 to 1. */
  size(amount: number, time: number) {
    this.hall.gain.setTargetAtTime(amount * 1.6, time, 0.5)
    this.room.gain.setTargetAtTime(0.4 + amount * 0.8, time, 0.5)
  }

  strip(layer: LayerName, input: AudioNode): AudioNode {
    const { ctx } = this
    const { low, width, from, eq = [], room = 0, hall = 0 } = STRIPS[layer]
    const cut = new BiquadFilterNode(ctx, { type: 'highpass', frequency: low, Q: 0.7 })
    const toned = eq.reduce<AudioNode>(
      (node, [type, frequency, gain, Q = 0.7]) => node.connect(new BiquadFilterNode(ctx, { type, frequency, gain, Q })),
      input.connect(cut),
    )
    const out = new GainNode(ctx, { channelCount: 2, channelCountMode: 'explicit' })
    toned.connect(out)
    if (width) this.spread(toned, out, width, from)
    const send = (amount: number, to: AudioNode) => {
      if (!amount) return
      out
        .connect(new GainNode(ctx, { gain: amount }))
        .connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 280, Q: 0.7 }))
        .connect(to)
    }
    send(room, this.room)
    send(hall, this.hall)
    return out
  }

  /** Two slowly drifting copies, added to one side and subtracted from the other. */
  private spread(input: AudioNode, out: AudioNode, amount: number, from: number) {
    const { ctx } = this
    const mono = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' })
    input.connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: from, Q: 0.7 })).connect(mono)
    const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 })
    for (const [delayTime, rate, sign] of [[0.0113, 0.31, 1], [0.0187, 0.43, -1]]) {
      const delay = new DelayNode(ctx, { delayTime, maxDelayTime: 0.05 })
      const lfo = new OscillatorNode(ctx, { frequency: rate })
      lfo.connect(new GainNode(ctx, { gain: 0.0011 })).connect(delay.delayTime)
      lfo.start()
      mono.connect(delay)
      delay.connect(new GainNode(ctx, { gain: amount * sign })).connect(merge, 0, 0)
      delay.connect(new GainNode(ctx, { gain: -amount * sign })).connect(merge, 0, 1)
    }
    merge.connect(out)
  }

  /** Kick at this audio time: the rooms step back and breathe in again. */
  pump(time: number, beat: number) {
    this.returns.gain.setTargetAtTime(0.25, time, 0.004)
    this.returns.gain.setTargetAtTime(1, time + 0.07, beat * 0.22)
  }
}

/** Keeps everything below the crossover in the middle, where club systems need it. */
export function monoBass(ctx: AudioContext, input: AudioNode, below = 130): AudioNode {
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 })
  const merge = new ChannelMergerNode(ctx, { numberOfInputs: 2 })
  const mid = new GainNode(ctx, { gain: 0.5 })
  const side = new GainNode(ctx, { gain: 0.5 })
  const minus = new GainNode(ctx, { gain: -1 })
  const cut = new BiquadFilterNode(ctx, { type: 'highpass', frequency: below, Q: 0.7 })
  const flip = new GainNode(ctx, { gain: -1 })
  input.connect(split)
  split.connect(mid, 0)
  split.connect(mid, 1)
  split.connect(side, 0)
  split.connect(minus, 1).connect(side)
  side.connect(cut)
  mid.connect(merge, 0, 0)
  mid.connect(merge, 0, 1)
  cut.connect(merge, 0, 0)
  cut.connect(flip).connect(merge, 0, 1)
  return merge
}
