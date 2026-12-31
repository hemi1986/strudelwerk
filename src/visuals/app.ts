import { CHANNEL, type Frame } from './signal'

/** What the app said last. An answer that never comes must not stop the picture. */
export class AppLine {
  private frame: Frame | null = null
  heard = -Infinity
  private asked = -Infinity
  private waiting = false
  private channel = new BroadcastChannel(CHANNEL)

  constructor() {
    this.channel.onmessage = ({ data }: MessageEvent<Frame>) => {
      if (typeof data !== 'object') return
      const now = performance.now()
      // With several apps open, the one that plays wins.
      if (!data.running && this.frame?.running && data.page !== this.frame.page && now - this.heard < 1000) return
      this.frame = data
      this.heard = now
      this.waiting = false
    }
  }

  /** Asks for the next moment and returns the last one, or null if the app has fallen silent. */
  ask(now: number) {
    if (!this.waiting || now - this.asked >= 250) {
      this.waiting = true
      this.asked = now
      this.channel.postMessage('now?')
    }
    return now - this.heard < 1500 ? this.frame : null
  }
}
