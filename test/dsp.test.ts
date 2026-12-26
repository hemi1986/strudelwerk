import { expect, it } from 'vitest'
import { RATE, RECIPES } from '../src/engine/dsp'

/** Energy share per band, by Goertzel on a log grid. */
function bands(x: Float32Array) {
  const at = (f: number) => {
    const k = 2 * Math.cos((2 * Math.PI * f) / RATE)
    let a = 0, b = 0
    for (const v of x) [a, b] = [v + k * a - b, a]
    return a * a + b * b - k * a * b
  }
  const share = [0, 0, 0, 0]
  for (let f = 35; f < 16000; f *= 1.03) share[f < 120 ? 0 : f < 500 ? 1 : f < 3000 ? 2 : 3] += at(f) * f
  const sum = share.reduce((a, b) => a + b)
  return share.map((v) => Math.round((100 * v) / sum))
}

for (const [name, [, variants]] of Object.entries(RECIPES))
  variants.forEach((make, i) =>
    it(`${name}:${i} is loud, finite and free of clicks at the end`, () => {
      const channels = make()
      const x = channels[0]
      const rms = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
      if (process.env.SHOW) console.log(`${name}:${i}`.padEnd(12), `${(x.length / RATE).toFixed(2)}s rms ${rms.toFixed(2)} sub/low/mid/high %`, bands(x).join(' '))
      expect(channels.flatMap((c) => [...c]).every(Number.isFinite)).toBe(true)
      expect(rms).toBeGreaterThan(0.04)
      expect(Math.abs(x.at(-1)!)).toBeLessThan(0.02)
    }))
