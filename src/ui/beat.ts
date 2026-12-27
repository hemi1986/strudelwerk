import type { Note } from '../engine/player'
import type { LayerName } from '../engine/types'

/** Finds hits in a level that is measured once per frame: a jump up from the last valley. */
export class HitFinder {
  private low = 0
  private peak = 0
  private last = -1

  /** @returns true in the frame a hit begins. Time in seconds. */
  hear(level: number, time: number, rest = 0.13): boolean {
    this.peak = Math.max(level, this.peak * 0.997)
    this.low = Math.min(this.low, level)
    if (level < 0.01 || level - this.low < this.peak * 0.45 || time - this.last < rest) return false
    this.last = time
    this.low = level
    return true
  }
}

/** When the newest single hit of a layer began, on the audio clock. 0 if nothing or only a loop played lately. */
export const newestHit = (notes: readonly Note[], layer: LayerName, time: number) =>
  notes.reduce((last, n) => (n.layer === layer && !n.slice && n.from <= time && time - n.from < 0.5 ? Math.max(last, n.from) : last), 0)

/** Hears a drum. Single hits say exactly when they sound, inside a loop only listening helps. */
export class DrumEar {
  private loop = new HitFinder()
  private note = 0

  /** @param newest from newestHit. @returns true in the frame a hit begins */
  hear(level: number, newest: number, now: number): boolean {
    const heard = this.loop.hear(level, now)
    const struck = newest > this.note + 0.03 && level > 0.01
    if (struck || newest < this.note - 0.03) this.note = newest || this.note
    return newest ? struck : heard
  }
}
