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
