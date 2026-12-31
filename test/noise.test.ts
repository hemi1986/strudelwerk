import { describe, expect, it } from 'vitest'
import { compile } from '../src/engine/compile'
import { codeFor, hear, ROLE, ROLES } from '../src/noise/ear'

const RATE = 48000
let seed = 1
const hiss = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
/** Two seconds of a room in which something happens at `at`. */
const room = (sound: (t: number) => number, at = 0.5) =>
  new Float32Array(2 * RATE).map((_, i) => hiss() * 0.0008 + (i / RATE >= at ? sound(i / RATE - at) : 0))
const sine = (hz: number, t: number) => Math.sin(2 * Math.PI * hz * t)
const start = (x: Float32Array) => x.findIndex((v) => Math.abs(v) > 0.3) / RATE

const glass = (t: number) => 0.2 * Math.exp(-t * 18) * (sine(5200, t) + sine(7900, t) * 0.7)
let old = 0
const clap = (t: number) => 0.4 * Math.exp(-t * 45) * (old = old * 0.7 + hiss() * 0.3)
const table = (t: number) => 0.3 * Math.exp(-t * 25) * sine(85, t)
const sung = (hz: number) => (t: number) => (t < 0.7 ? 0.1 * Math.min(1, t / 0.03) * (sine(hz, t) + 0.5 * sine(2 * hz, t) + 0.3 * sine(3 * hz, t)) : 0)
const laugh = (t: number) => (t < 1.2 && t % 0.2 < 0.13 ? 0.15 * hiss() * sine(300 + 400 * (t % 0.2), t) : 0)

describe('a noise', () => {
  it.each([['hats', glass], ['clap', clap], ['thump', table], ['stab', sung(220)], ['shout', laugh]] as const)('finds its job: %s', (role, sound) => {
    expect(hear(room(sound), RATE)?.role).toBe(role)
  })

  it('begins at once and ends without a click', () => {
    for (const sound of [glass, clap, table]) {
      const { audio } = hear(room(sound, 0.731), RATE)!
      expect(start(audio)).toBeLessThan(0.012)
      expect(audio.length / RATE).toBeLessThan(0.65)
      expect(Math.abs(audio.at(-1)!)).toBeLessThan(0.01)
      expect(Math.max(...audio.slice(0, RATE / 10))).toBeGreaterThan(0.5)
    }
  })

  it('takes the loudest of two', () => {
    const { audio } = hear(room((t) => glass(t) * 0.4 + (t > 0.6 ? table(t - 0.6) : 0)), RATE)!
    expect(audio.length / RATE).toBeLessThan(0.6)
    expect(hear(room((t) => glass(t) * 0.4 + (t > 0.6 ? table(t - 0.6) : 0)), RATE)!.role).toBe('thump')
  })

  it('is nothing in a quiet room', () => {
    expect(hear(room(() => 0), RATE)).toBeNull()
    expect(hear(new Float32Array(RATE), RATE)).toBeNull()
  })

  it('is tuned to the nearest note', () => {
    const { audio, midi } = hear(room(sung(228)), RATE)!
    expect(midi).toBe(58)
    const crossings = audio.slice(4800, 24000).reduce((n, v, i, a) => n + (i && a[i - 1] < 0 && v >= 0 ? 1 : 0), 0)
    // 228 Hz becomes the b flat at 233.
    expect(crossings / 0.4).toBeGreaterThan(230)
    expect(crossings / 0.4).toBeLessThan(236)
  })
})

it('writes code that plays, for every job and key', async () => {
  for (const role of ROLES) for (const midi of [null, 57]) for (const key of ['a', 'eb']) {
    const { pattern } = await compile(ROLE[role].layer, codeFor('noise1', role, midi, key))
    const haps = pattern.queryArc(0, 4)
    expect(haps.length).toBeGreaterThan(role === 'shout' ? 4 : 7)
  }
})

it('stays close to the recorded pitch and in the key', () => {
  expect(codeFor('noise1', 'stab', 57, 'a')).toContain('<a3 a3 e3 a3>')
  expect(codeFor('noise1', 'stab', 57, 'eb')).toContain('<eb3 eb3 bb3 eb3>')
})
