// Always runs along, so a moment can be kept after it happened.

/** As long as eight bars of slow music, with room to spare. */
const SECONDS = 45
const BLOCK = 4096
const REEL = `registerProcessor('tape', class extends AudioWorkletProcessor {
  constructor() { super(); this.fresh() }
  fresh() { this.l = new Float32Array(${BLOCK}); this.r = new Float32Array(${BLOCK}); this.n = 0 }
  process([i]) {
    if (!this.n) this.t = currentTime
    if (i[0]) { this.l.set(i[0], this.n); this.r.set(i[1] ?? i[0], this.n) }
    this.n += 128
    if (this.n === ${BLOCK}) {
      this.port.postMessage([this.t, this.l, this.r], [this.l.buffer, this.r.buffer])
      this.fresh()
    }
    return true
  }
})`

export class Tape {
  private blocks: [time: number, left: Float32Array, right: Float32Array][] = []

  constructor(private rate: number) {}

  static async create(ctx: AudioContext, source: AudioNode) {
    await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([REEL], { type: 'text/javascript' })))
    const tape = new Tape(ctx.sampleRate)
    const node = new AudioWorkletNode(ctx, 'tape', { channelCount: 2, channelCountMode: 'explicit' })
    node.port.onmessage = ({ data }) => tape.add(data)
    // It never writes to its output, so this only keeps it running.
    source.connect(node).connect(ctx.destination)
    return tape
  }

  add(block: [number, Float32Array, Float32Array]) {
    this.blocks.push(block)
    while (this.blocks[0][0] < block[0] - SECONDS) this.blocks.shift()
  }

  /** Up to when everything has arrived. */
  get end() {
    const last = this.blocks.at(-1)
    return last ? last[0] + last[1].length / this.rate : 0
  }

  /** Left and right between two moments of the audio clock. */
  cut(from: number, to: number): Float32Array[] {
    const start = Math.max(from, this.blocks[0]?.[0] ?? from)
    const length = Math.max(1, Math.round((to - start) * this.rate))
    const out = [new Float32Array(length), new Float32Array(length)]
    for (const [time, ...sides] of this.blocks) {
      const at = Math.round((time - start) * this.rate)
      if (at >= length || at + sides[0].length <= 0) continue
      sides.forEach((data, c) => out[c].set(data.subarray(Math.max(0, -at), length - at), Math.max(0, at)))
    }
    return out
  }
}
