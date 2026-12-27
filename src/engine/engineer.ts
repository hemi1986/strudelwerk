import { LAYERS, type LayerName } from './types'

/** Loudest each layer may sit, as RMS in dB while it is actually sounding. */
const CEILING: Record<LayerName, number> = { kick: -10, bass: -13, lead: -13, hats: -20, perc: -15, atmos: -18, fx: -13 }
/** Quieter than ceiling minus this gets lifted, anything in between is left alone. */
const WINDOW = 4
/** How loud the composer's parts usually are. A new clip starts from here until it has been heard. */
const USUAL: Record<LayerName, number> = { kick: -10, bass: -14, lead: -16, hats: -26, perc: -17, atmos: -20, fx: -15 }
/** Seasoning: this much further back while a kick plays, in dB. In a break they carry the room and stay. */
const BEHIND: Partial<Record<LayerName, number>> = { perc: -4, atmos: -6 }
const MAX_LIFT = 12
const MAX_CUT = 20
const SILENCE = 1e-5
/** About one second of sound before judging a clip. */
const ENOUGH = 20

/** Trim in dB that brings a measured level into the layer's window. Behind the kick, seasoning is pushed back and never lifted. */
export function trimFor(layer: LayerName, db: number, offset = 0, behind = false) {
  const back = behind ? BEHIND[layer] : undefined
  const top = CEILING[layer] + offset + (back ?? 0)
  if (db > top) return Math.max(-MAX_CUT, top - db)
  if (back !== undefined) return 0
  if (db < top - WINDOW) return Math.min(MAX_LIFT, top - WINDOW - db)
  return 0
}

interface Channel {
  trim: GainNode
  meter: AnalyserNode
  code: string | null
}

/**
 * Keeps the mix balanced while code changes under it. Live-written clips come in at any
 * level; this listens to each one and remembers the fader position it needs.
 */
export class Engineer {
  private channels = new Map<LayerName, Channel>()
  private heard = new Map<string, { power: number; frames: number }>()
  /** Fader offsets of the genre that is playing. */
  mix: Partial<Record<LayerName, number>> = {}
  /** Claps and rolls: they sit on the percussion layer, but the beat needs them. */
  beats: (string | undefined)[] = []
  private kicking = false
  private buffer = new Float32Array(2048)

  constructor(private ctx: AudioContext) {
    setInterval(() => this.listen(), 50)
  }

  /** Returns the node to connect onwards. */
  insert(layer: LayerName, output: AudioNode): AudioNode {
    const trim = new GainNode(this.ctx)
    const meter = new AnalyserNode(this.ctx, { fftSize: 2048 })
    output.connect(meter)
    output.connect(trim)
    this.channels.set(layer, { trim, meter, code: null })
    return trim
  }

  /** Tells which clip each layer plays from this audio time on. */
  cue(codeOf: (layer: LayerName) => string | null, time: number) {
    this.kicking = Boolean(codeOf('kick'))
    for (const layer of LAYERS) {
      const channel = this.channels.get(layer)!
      const code = codeOf(layer)
      const wait = Math.max(0, time - this.ctx.currentTime) * 1000
      if (code !== channel.code) {
        // Do not count the old clip's tail towards the new one.
        channel.code = null
        setTimeout(() => (channel.code = code), wait + 80)
      }
      channel.trim.gain.setTargetAtTime(10 ** (this.trimOf(layer, code) / 20), time, 0.005)
    }
  }

  private trimOf(layer: LayerName, code: string | null) {
    const seen = code ? this.heard.get(`${layer} ${code}`) : undefined
    if (!code) return 0
    const behind = this.kicking && !this.beats.includes(code)
    if (!seen || seen.frames < ENOUGH) return trimFor(layer, USUAL[layer], this.mix[layer], behind)
    return trimFor(layer, 10 * Math.log10(seen.power / seen.frames), this.mix[layer], behind)
  }

  private listen() {
    for (const [layer, { meter, code, trim }] of this.channels) {
      if (!code) continue
      meter.getFloatTimeDomainData(this.buffer)
      let power = 0
      for (const v of this.buffer) power += v * v
      power /= this.buffer.length
      if (power < SILENCE) continue
      const key = `${layer} ${code}`
      const seen = this.heard.get(key) ?? { power: 0, frames: 0 }
      this.heard.set(key, seen)
      seen.power += power
      seen.frames++
      // First verdict right away, a loud newcomer should not wait for the next bar.
      if (seen.frames === ENOUGH) {
        trim.gain.setTargetAtTime(10 ** (this.trimOf(layer, code) / 20), this.ctx.currentTime, 0.15)
      }
    }
  }
}
