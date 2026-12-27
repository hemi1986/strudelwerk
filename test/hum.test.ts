import { expect, it } from 'vitest'
import { findDelay, findScale, fromCode, harmonise, listen, moveInto, notesOf, onGrid, remember, taught, timingOf, toCode } from '../src/hum/ear'

const RATE = 48000
type Tune = [at: number, len: number, midi: number, loud?: number][]

/** A clumsy human: out of tune, late, with vibrato, slides, breath noise and overtones. */
function hum(tune: Tune, { bpm = 138, off = 0.3, late = 0.03, legato = false, vibrato = 0.3, seconds = 4 } = {}) {
  const step = 60 / bpm / 4
  const out = new Float32Array(seconds * RATE)
  let phase = 0, last = tune[0][2]
  let seed = 1
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (const [i, [at, len, midi, loud = 1]] of tune.entries()) {
    const from = at * step + late + (i % 3 - 1) * 0.012
    const to = (at + len) * step + late - (legato ? 0 : 0.035)
    for (let n = Math.floor(from * RATE); n < Math.min(to * RATE, out.length); n++) {
      const t = n / RATE - from
      const glide = (legato ? last - midi : -1.5) * Math.exp(-t / 0.02)
      phase += (2 * Math.PI * 440 * 2 ** ((midi + off + glide + vibrato * Math.sin(2 * Math.PI * 5.5 * t) - 69) / 12)) / RATE
      const env = Math.min(1, t / 0.02) * Math.min(1, (to - from - t) / 0.02)
      out[n] = 0.1 * loud * (legato ? 1 : env) * (Math.sin(phase) + 0.6 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase))
    }
    last = midi
  }
  return out.map((v) => v + noise() * 0.003)
}

const write = (tune: Tune, options = {}) => {
  const sung = notesOf(listen(hum(tune, options), RATE))
  const delay = findDelay(timingOf(sung, 138), null) / 1000
  const notes = sung.map((n) => ({ ...n, from: n.from - delay, to: n.to - delay }))
  const scale = findScale(notes)
  return { scale, ...onGrid(notes, { bpm: 138, bars: 2, grid: 1, scale }) }
}
/** Octaves do not matter, the tune does. */
const shape = (tune: Tune) => tune.map(([at, , midi]) => [at, midi - tune[0][2]])

const RIFF: Tune = [[0, 3, 57], [3, 3, 60], [6, 2, 59], [8, 4, 57], [12, 4, 52], [16, 3, 57], [19, 3, 60], [22, 2, 64], [24, 6, 62]]

it.each([
  ['da da da', {}],
  // Wider vibrato hides where a semitone step begins, then a note may land one step off.
  ['a hum without a break', { legato: true, vibrato: 0.15 }],
  ['wide vibrato', { vibrato: 0.6 }],
  ['flat and early', { off: -0.4, late: -0.01 }],
  ['slow headphones', { late: 0.12 }],
  ['very slow headphones', { late: 0.19 }],
])('finds the tune in %s', (_, options) => {
  const { steps } = write(RIFF, options)
  expect(steps.map((s) => [s.at, s.midi - steps[0].midi])).toEqual(shape(RIFF))
})

it('swallows neither short nor quiet notes', () => {
  const fast: Tune = [[0, 1, 57], [1, 1, 60], [2, 1, 59], [3, 1, 57], [4, 2, 52], [6, 1, 57], [7, 1, 60], [8, 4, 64], [12, 1, 62], [13, 1, 60], [14, 2, 57], [16, 8, 55]]
  const quiet = RIFF.map(([at, len, midi], i): Tune[number] => [at, len, midi, i % 2 ? 0.1 : 1])
  for (const tune of [fast, quiet]) {
    const { steps } = write(tune)
    expect(steps.map((s) => [s.at, s.midi - steps[0].midi])).toEqual(shape(tune))
  }
})

it('finds a place for two notes that fall on the same step', () => {
  const at = (step: number) => (step * 60) / 138 / 4
  const notes = [[0, 4, 60], [3.8, 4.2, 62], [4.2, 8, 64]].map(([from, to, midi]) => ({ from: at(from), to: at(to), midi }))
  expect(onGrid(notes, { bpm: 138, bars: 1, grid: 1, scale: null }).steps.map((s) => [s.at, s.len])).toEqual([[0, 3], [3, 1], [4, 4]])
})

it('keeps a fast run on the beat when something was sung before the start', () => {
  const at = (step: number) => (step * 60) / 138 / 4
  const sung = (list: number[][]) => list.map(([from, to, midi]) => ({ from: at(from), to: at(to), midi }))
  const grid = (list: number[][]) => onGrid(sung(list), { bpm: 138, bars: 1, grid: 1, scale: null }).steps.map((s) => [s.at, s.midi % 12])
  expect(grid([[-1, 0, 60], [0, 1, 62], [1, 2, 64], [2, 3, 65], [3, 6, 67]])).toEqual([[0, 2], [1, 4], [2, 5], [3, 7]])
  expect(grid([[0, 1, 60], [1, 1.4, 62], [1.4, 2, 64], [2, 3, 65], [3, 6, 67]])).toEqual([[0, 0], [1, 4], [2, 5], [3, 7]])
})

it('hears the same note sung twice', () => {
  const same: Tune = [[0, 2, 60], [2, 2, 60], [4, 4, 60], [8, 4, 63], [12, 4, 60]]
  expect(write(same).steps.map((s) => s.at)).toEqual([0, 2, 4, 8, 12])
})

it('follows a low hum and a whistle', () => {
  for (const by of [-14, 26]) {
    const tune = RIFF.map(([a, l, m]): Tune[number] => [a, l, m + by])
    const { steps } = write(tune)
    expect(steps.map((s) => [s.at, s.midi - steps[0].midi])).toEqual(shape(RIFF))
    expect(steps[0].midi).toBeGreaterThan(62)
    expect(steps[0].midi).toBeLessThan(80)
  }
})

it('finds the key and a bass for it', () => {
  const { scale, steps } = write(RIFF, { off: 0 })
  expect(scale).toEqual({ key: 'a', mode: 'minor' })
  expect(harmonise(steps, 2, scale).roots[0]).toBe('a1')
  expect(harmonise(steps, 2, scale).chords[0]).toEqual(['a3', 'c4', 'e4'])
})

it('writes rests, lengths and notes over the bar line', () => {
  expect(toCode([{ at: 2, len: 1, midi: 69 }, { at: 12, len: 8, midi: 72 }], 2)).toBe('note("[~@2 a4 ~@9 c5@8 ~@12]/2")')
})

it('stays silent for silence and noise', () => {
  expect(notesOf(listen(new Float32Array(RATE), RATE))).toEqual([])
  expect(notesOf(listen(hum([[0, 1, 60]]).slice(RATE), RATE))).toEqual([])
})

it('learns the delay from earlier takes and from the hand', () => {
  // Nothing on the beat: taken alone, this one could just as well be a step early or late.
  const odd = notesOf(listen(hum([[1, 2, 60], [3, 4, 62], [7, 4, 63], [11, 4, 60], [17, 2, 62], [19, 4, 60]], { late: 0.1 }), RATE))
  const plain = timingOf(notesOf(listen(hum(RIFF, { late: 0.1 }), RATE)), 138)
  const near = (ms: number) => expect(Math.abs(ms - 100)).toBeLessThan(35)
  near(findDelay(timingOf(odd, 138), remember(plain, plain)))
  near(findDelay(timingOf(odd, 138), taught(100)))
})

it('reads its own notes back and refuses anything else', () => {
  const steps = [{ at: 2, len: 1, midi: 69 }, { at: 12, len: 8, midi: 70 }]
  expect(fromCode(toCode(steps, 2), 2)).toEqual(steps)
  expect(() => fromCode('note("[a4@3]/2")', 2)).toThrow('3 sixteenths')
  expect(() => fromCode('note("[a4@32]/2").fast(2)', 2)).toThrow('Write it as')
  expect(() => fromCode('note("[a4*4 ~@31]/2")', 2)).toThrow('not a note')
})

it('moves a tune into the key of the track, but leaves one alone that is already there', () => {
  const sung = notesOf(listen(hum(RIFF, { off: 0 }), RATE))
  expect(moveInto(sung, { key: 'a', mode: 'minor' })).toBe(sung)
  expect(findScale(moveInto(sung, { key: 'f', mode: 'minor' }))).toEqual({ key: 'f', mode: 'minor' })
})
