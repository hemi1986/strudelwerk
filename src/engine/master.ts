import { Console, monoBass } from './console'
import type { EffectId } from './effects'
import { Engineer } from './engineer'
import { Channel, type Shape } from './shape'
import { LAYERS, type LayerName } from './types'

const OPEN = 20000
const FLOOR = 20
type Amounts = Partial<Record<EffectId, number>>

/**
 * Mixer and effect unit behind Strudel. Every layer can go through the effects or past
 * them, so the hand can grab one instrument. Everything here reacts instantly and works
 * with any code the agent writes.
 */
export class Master {
  readonly analyser: AnalyserNode
  /** Sum of all layers before the limiter, for metering. */
  readonly mix: GainNode
  readonly engineer: Engineer
  readonly console: Console
  private rooms: { wet: GainNode; dry: GainNode }
  private strips = new Map<LayerName, { wet: GainNode; dry: GainNode }>()
  private channels = new Map<LayerName, Channel>()
  /** Into a voice behind the automatic levels: the human's noises are not the DJ's to turn down. */
  readonly doors = new Map<LayerName, AudioNode>()
  private set: Record<EffectId, (amount: number, at?: number) => void>
  private worklet: AudioWorkletNode
  private echoTime: DelayNode
  private charge: { hp: BiquadFilterNode }
  /** The finished sound, as it goes to the speakers. */
  readonly out: GainNode

  static async create(ctx: AudioContext, outputs: Map<LayerName, AudioNode>) {
    await ctx.audioWorklet.addModule('/dj-fx.js')
    return new Master(ctx, outputs)
  }

  private constructor(private ctx: AudioContext, outputs: Map<LayerName, AudioNode>) {
    const gain = (value = 1) => new GainNode(ctx, { gain: value })
    const filter = (options: BiquadFilterOptions) => new BiquadFilterNode(ctx, options)
    const shaper = (fn: (x: number) => number) => {
      const curve = new Float32Array(4097).map((_, i) => fn(i / 2048 - 1))
      return new WaveShaperNode(ctx, { curve, oversample: '4x' })
    }
    /** Smooth move, or an exact snap when a time is given. */
    const ramp = (p: AudioParam, value: number, at?: number) =>
      at === undefined ? p.setTargetAtTime(value, ctx.currentTime, 0.03) : p.setTargetAtTime(value, at - 0.004, 0.001)

    this.engineer = new Engineer(ctx)
    this.console = new Console(ctx)
    const fx = gain()
    this.mix = gain()
    for (const layer of LAYERS) {
      const strip = { wet: gain(1), dry: gain(0) }
      const output = outputs.get(layer)!
      output.disconnect()
      // After the engineer, or the automatic levels would work against the human.
      const door = gain()
      this.engineer.insert(layer, output).connect(door)
      this.doors.set(layer, door)
      const channel = new Channel(ctx, layer, door)
      this.channels.set(layer, channel)
      this.console.strip(layer, channel.output).connect(channel.fold.input)
      const levelled = channel.fold.output
      levelled.connect(strip.wet).connect(fx)
      levelled.connect(strip.dry).connect(this.mix)
      this.strips.set(layer, strip)
    }
    this.rooms = { wet: gain(1), dry: gain(0) }
    this.console.returns.connect(this.rooms.wet).connect(fx)
    this.console.returns.connect(this.rooms.dry).connect(this.mix)

    const thin = filter({ type: 'highpass', frequency: FLOOR, Q: 0.8 })
    const dull = filter({ type: 'lowpass', frequency: OPEN, Q: 0.8 })

    // Parallel branches that fade in while the direct path fades out.
    const branch = (input: AudioNode, chain: AudioNode[], output: AudioNode) => {
      const send = gain(0)
      const last = chain.reduce((a, b) => a.connect(b), input.connect(send) as AudioNode)
      last.connect(output)
      return send
    }
    const afterDrive = gain()
    const direct = gain()
    dull.connect(direct).connect(afterDrive)
    const scream = filter({ type: 'bandpass', frequency: 500, Q: 5 })
    const screamSend = branch(dull, [scream, gain(5), shaper((x) => Math.tanh(x * 4)), gain(0.42)], afterDrive)
    const steps = 10
    const crushSend = branch(
      dull,
      [gain(3.5), shaper((x) => Math.round(Math.max(-1, Math.min(1, x * 1.6)) * steps) / steps), filter({ type: 'highpass', frequency: 45 }), gain(0.42)],
      afterDrive,
    )

    const swirl = gain()
    const swirlWet = gain(0)
    const lfo = new OscillatorNode(ctx, { frequency: 0.25 })
    const stages = Array.from({ length: 6 }, (_, i) => filter({ type: 'allpass', frequency: 300 * 1.6 ** i, Q: 0.8 }))
    const sweep = gain(1800)
    lfo.connect(sweep)
    lfo.start()
    for (const s of stages) sweep.connect(s.detune)
    afterDrive.connect(swirl)
    stages.reduce<AudioNode>((a, b) => a.connect(b), afterDrive).connect(swirlWet).connect(swirl)

    this.worklet = new AudioWorkletNode(ctx, 'dj-fx', { outputChannelCount: [2] })
    fx.connect(thin).connect(dull)
    swirl.connect(this.worklet)

    const spaceDry = gain()
    this.worklet.connect(spaceDry).connect(this.mix)

    const echoSend = gain(0)
    this.echoTime = new DelayNode(ctx, { maxDelayTime: 2, delayTime: 0.33 })
    const feedback = gain(0.45)
    const echoTone = filter({ type: 'bandpass', frequency: 1400, Q: 0.4 })
    this.worklet.connect(echoSend).connect(this.echoTime).connect(echoTone).connect(this.mix)
    echoTone.connect(shaper(Math.tanh)).connect(feedback).connect(this.echoTime)

    const hallSend = gain(0)
    const length = 5 * ctx.sampleRate
    const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: ctx.sampleRate })
    for (const c of [0, 1]) {
      const data = buffer.getChannelData(c)
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-4.5 * i) / length) * Math.min(1, i / 900)
    }
    this.worklet
      .connect(hallSend)
      .connect(filter({ type: 'highpass', frequency: 180 }))
      .connect(new ConvolverNode(ctx, { buffer }))
      .connect(gain(1.3))
      .connect(this.mix)

    const param = (name: string) => this.worklet.parameters.get(name)!
    this.set = {
      // Happens in the notes themselves, see hand() in compile.ts.
      open: () => {},
      thin: (a, at) => ramp(thin.frequency, FLOOR * 60 ** a, at),
      muffle: (a, at) => {
        ramp(dull.frequency, OPEN * (180 / OPEN) ** a, at)
        ramp(dull.Q, 0.8 + a * 7, at)
      },
      scream: (a, at) => {
        ramp(screamSend.gain, Math.min(1, a * 1.5), at)
        ramp(scream.frequency, 350 * 12 ** a, at)
      },
      crush: (a, at) => ramp(crushSend.gain, a, at),
      swirl: (a, at) => {
        ramp(swirlWet.gain, a, at)
        ramp(lfo.frequency, 0.15 + a * 1.4, at)
      },
      echo: (a, at) => {
        ramp(echoSend.gain, a * 0.9, at)
        ramp(feedback.gain, 0.4 + a * 0.52, at)
      },
      hall: (a, at) => {
        ramp(hallSend.gain, a * 0.9, at)
        ramp(spaceDry.gain, 1 - a * 0.75, at)
      },
      loop: (a, at) => ramp(param('loop'), a, at),
      gate: (a, at) => ramp(param('gate'), a, at),
      tape: (a, at) => ramp(param('tape'), a, at),
    }
    this.mixDirect = (a, at) => ramp(direct.gain, 1 - a, at)

    // Drop tension sits behind everything, whatever layer the hand is holding.
    const trim = gain(0.5)
    this.charge = {
      hp: filter({ type: 'highpass', frequency: FLOOR, Q: 0.7 }),
    }

    // Mastering: gentle glue, a little air, peaks shaved softly before the limiter.
    const glue = new DynamicsCompressorNode(ctx, { threshold: -16, knee: 10, ratio: 1.8, attack: 0.03, release: 0.16 })
    const mud = filter({ type: 'peaking', frequency: 330, gain: -1.5, Q: 0.8 })
    const air = filter({ type: 'highshelf', frequency: 9000, gain: 3 })
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -3, knee: 2, ratio: 20, attack: 0.001, release: 0.08 })
    this.out = gain()
    this.analyser = new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: 0.75, minDecibels: -80, maxDecibels: -12 })
    this.mix.connect(this.charge.hp).connect(trim)
    monoBass(ctx, trim).connect(mud).connect(air).connect(glue)
    // Straight up to 0.7, then bending: drums keep their edge without audible grit.
    const shave = shaper((x) => (Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((Math.abs(x) - 0.7) / 0.25))))
    glue.connect(shave).connect(limiter).connect(shaper((x) => Math.max(-0.95, Math.min(0.95, x)))).connect(this.out)
    this.out.connect(this.analyser).connect(ctx.destination)
  }

  private mixDirect: (amount: number, at?: number) => void

  /** Sets every effect at once. With a time, everything snaps there exactly. */
  apply(amounts: Amounts, at?: number) {
    for (const [id, set] of Object.entries(this.set)) set(amounts[id as EffectId] ?? 0, at)
    this.mixDirect(Math.min(1, (amounts.crush ?? 0) + (amounts.scream ?? 0) * 1.3), at)
  }

  /** The human's own sound for one voice. */
  shape(layer: LayerName, shape: Shape) {
    this.channels.get(layer)!.set(shape)
  }

  /** The last samples of one voice, for drawing. */
  wave(layer: LayerName, into: Float32Array<ArrayBuffer>) {
    this.channels.get(layer)!.wave(into)
  }
  thump(layer: LayerName) {
    return this.channels.get(layer)!.thump()
  }

  /** Which layers run through the effects; none selected means all. */
  focus(layers: Set<LayerName>) {
    for (const [layer, { wet, dry }] of this.strips) {
      const inside = !layers.size || layers.has(layer)
      wet.gain.setTargetAtTime(inside ? 1 : 0, this.ctx.currentTime, 0.02)
      dry.gain.setTargetAtTime(inside ? 0 : 1, this.ctx.currentTime, 0.02)
    }
    // The shared rooms only follow the hand when it holds everything.
    this.rooms.wet.gain.setTargetAtTime(layers.size ? 0 : 1, this.ctx.currentTime, 0.02)
    this.rooms.dry.gain.setTargetAtTime(layers.size ? 1 : 0, this.ctx.currentTime, 0.02)
  }

  /** Winding up for a drop, 0 to 1. */
  tension(amount: number) {
    const t = this.ctx.currentTime
    this.charge.hp.frequency.setTargetAtTime(FLOOR * 35 ** amount, t, 0.04)
    this.charge.hp.Q.setTargetAtTime(0.7 + amount * 5, t, 0.04)
  }

  /** Opens everything at an exact audio time. */
  release(at: number) {
    this.apply({}, at)
    this.charge.hp.frequency.setTargetAtTime(FLOOR, at - 0.004, 0.001)
    this.charge.hp.Q.setTargetAtTime(0.7, at - 0.004, 0.001)
  }

  /** Keeps tempo effects on the grid. */
  beat(time: number, bpm: number) {
    const length = 60 / bpm
    this.worklet.port.postMessage({ time, length })
    this.echoTime.delayTime.setTargetAtTime(length * 0.75, this.ctx.currentTime, 0.05)
    for (const channel of this.channels.values()) channel.tempo(length)
  }

  /** Rough ears for the agent: level in dB of sub, low, mid and high. */
  levels() {
    const bins = new Float32Array(this.analyser.frequencyBinCount)
    this.analyser.getFloatFrequencyData(bins)
    const hz = this.ctx.sampleRate / this.analyser.fftSize
    const band = (from: number, to: number) => {
      const part = bins.slice(Math.max(1, Math.floor(from / hz)), Math.ceil(to / hz))
      const power = part.reduce((s, db) => s + 10 ** (db / 10), 0)
      return Math.round(10 * Math.log10(power + 1e-12))
    }
    return { sub: band(20, 110), low: band(110, 500), mid: band(500, 4000), high: band(4000, 16000) }
  }

  fade(to: number, seconds: number) {
    this.out.gain.setTargetAtTime(to, this.ctx.currentTime, seconds / 4)
  }
}
