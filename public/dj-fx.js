// Time-bending DJ effects that need sample access: beat repeat, gate, tape stop.
const BUFFER_SECONDS = 8

class DjFx extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return ['loop', 'gate', 'tape'].map((name) => ({ name, defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }))
  }

  constructor() {
    super()
    this.size = Math.round(BUFFER_SECONDS * sampleRate)
    this.buf = [new Float32Array(this.size), new Float32Array(this.size)]
    this.w = 0
    this.beat = { time: 0, length: 0.45 }
    this.loop = null
    this.loopMix = 0
    this.lag = 0
    this.gateGain = 1
    this.port.onmessage = (e) => (this.beat = e.data)
  }

  read(ch, pos) {
    const p = ((pos % this.size) + this.size) % this.size
    const i = Math.floor(p)
    const b = this.buf[ch]
    return b[i] + (b[(i + 1) % this.size] - b[i]) * (p - i)
  }

  process([input], [output], { loop: [loop], gate: [gate], tape: [tape] }) {
    const n = output[0].length
    const step = (this.beat.length * sampleRate) / 4
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 2; c++) this.buf[c][this.w] = input[c]?.[i] ?? input[0]?.[i] ?? 0
      const beats = (currentTime + i / sampleRate - this.beat.time) / this.beat.length
      // The bar we were told about may still be ahead of us, so wrap negatives too.
      const sixteenth = (((beats * 4) % 4) + 4) % 4

      // Tape: the read head falls behind, then jumps back when released.
      if (tape > 0.02) this.lag = Math.min(this.size - sampleRate, this.lag + tape * 0.92)
      else if (this.lag > 0) this.lag = this.lag < 1 ? 0 : this.lag * 0.9985
      const head = this.w - this.lag

      // Beat repeat: grabs the last slice on the next sixteenth; more = shorter slices.
      if (loop > 0.04 && !this.loop && sixteenth % 1 < 0.02) this.loop = { start: this.w, t: 0 }
      if (loop <= 0.04 && this.loopMix < 0.001) this.loop = null
      const want = loop > 0.04 && this.loop ? 1 : 0
      this.loopMix += (want - this.loopMix) * 0.004
      let slice = 0
      let edge = 1
      if (this.loop) {
        slice = step * (loop < 0.3 ? 4 : loop < 0.55 ? 2 : loop < 0.8 ? 1 : 0.5)
        const at = this.loop.t++ % slice
        edge = Math.min(1, at / 64, (slice - at) / 64)
        slice = this.loop.start - slice + at
      }

      const open = sixteenth % 1 < 1 - gate * 0.55 && !(gate > 0.6 && Math.floor(sixteenth) === 1)
      this.gateGain += ((open ? 1 : 1 - Math.min(1, gate * 1.6)) - this.gateGain) * 0.012

      for (let c = 0; c < output.length; c++) {
        const live = this.read(c, head)
        const held = this.loop ? this.read(c, slice) * edge : 0
        output[c][i] = (live * (1 - this.loopMix) + held * this.loopMix) * this.gateGain
      }
      this.w = (this.w + 1) % this.size
      if (this.loop && this.w === 0) this.loop.start -= this.size
    }
    return true
  }
}

registerProcessor('dj-fx', DjFx)
