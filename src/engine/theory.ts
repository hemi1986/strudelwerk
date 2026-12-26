// Notes, chords and tunes. Knows nothing about sounds.

/** Repeatable randomness (mulberry32). */
export function dice(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return { next, pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)], chance: (p: number) => next() < p }
}
export type Dice = ReturnType<typeof dice>

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  'harmonic minor': [0, 2, 3, 5, 7, 8, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  'phrygian dominant': [0, 1, 4, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
}
export type Mode = keyof typeof MODES

const NAMES = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b']
const SHARPS: Record<string, string> = { 'c#': 'db', 'd#': 'eb', 'f#': 'gb', 'g#': 'ab', 'a#': 'bb' }
export const KEYS: readonly string[] = NAMES
export const keyOf = (name?: string) => {
  const key = name?.toLowerCase().trim() ?? ''
  return KEYS.includes(key) ? key : SHARPS[key]
}
const nameOf = (midi: number) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1)

/** One bar: [scale degree or rest, length in sixteenths]. */
type Bar = [number | null, number][]

/** Height over the course of a bar, in scale steps above the chord. */
const CONTOURS: ((u: number, i: number) => number)[] = [
  (u) => 7 * Math.sin(Math.PI * u),
  (u) => 7 - 7 * u,
  (u) => 7 * u,
  (_, i) => (i % 2 ? 0 : 7),
  (u, i) => (i % 2 ? 4 : 7 - 4 * u),
  (u) => 4 + 3 * Math.cos(2 * Math.PI * u),
  (_, i) => [0, 2, 4, 7, 4, 2][i % 6],
  (_, i) => [4, 4, 7, 4, 2, 0][i % 6],
]

/**
 * Two bars of idea, repeated over the moving chords, with a turn at the end. That
 * repetition is what makes a tune stick; free random notes never do.
 */
function writeMelody(d: Dice, rhythms: number[][], chords: number[]): Bar[] {
  const [ra, rb] = [d.pick(rhythms), d.pick(rhythms)]
  const [ca, cb] = [d.pick(CONTOURS), d.pick(CONTOURS)]
  const sing = (rhythm: number[], contour: (u: number, i: number) => number): Bar => {
    let at = 0
    return rhythm.map((len, i) => {
      const u = at / 16
      const strong = at % 4 === 0
      at += Math.abs(len)
      if (len < 0) return [null, -len]
      const want = Math.round(contour(u, i))
      // Strong beats sit on the chord, the notes between may pass through the scale.
      const chordal = [0, 2, 4, 7].reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a))
      return [strong || len > 2 ? chordal : want + (d.chance(0.3) ? 1 : 0), len]
    })
  }
  const a = sing(ra, ca), b = sing(rb, cb)
  const turn = sing(d.chance(0.6) ? ra : d.pick(rhythms), d.pick(CONTOURS))
  const b2 = b.map(([deg, len], i): Bar[number] => [deg !== null && i >= b.length - 2 ? deg + d.pick([-1, 1, 2]) : deg, len])
  return [a, b, a, b2, a, b, a, turn].map((bar, i) => {
    const c = chords[i % chords.length]
    return bar.map(([deg, len]) => [deg === null ? null : deg + (c > 3 ? c - 7 : c), len])
  })
}

const vary = (d: Dice, melody: Bar[]) => {
  const lift = d.pick([1, 3])
  return melody.map((bar, i): Bar => (i % 4 === lift ? bar.map(([deg, len], k) => [deg !== null && k % 2 === 0 ? deg + 7 : deg, len]) : bar))
}

export interface LineSpec {
  /** Scale steps above the chord to choose from. Repeat one to make it likelier. */
  pool: number[]
  /** Share of steps that sound. */
  density: number
  octave: number
  steps?: 8 | 16
  /** Follow the chords, or stay on the root like a machine. */
  move?: boolean
}

/** Everything a style needs to write in one key. All results are Strudel note patterns. */
export function harmony(d: Dice, key: string, mode: Mode, rhythms: number[][], chords: number[]) {
  // From c1 to b1. f comes out at 29.
  const pitch = KEYS.indexOf(key)
  const root = 24 + pitch
  const scale = MODES[mode]
  const midi = (degree: number, octave = 0) => root + octave * 12 + 12 * Math.floor(degree / 7) + scale[((degree % 7) + 7) % 7]
  /** Folded into f1..e2: below f1 there is nothing left to hear. */
  const low = (degree: number) => 29 + ((((midi(degree) - 29) % 12) + 12) % 12)
  const melody = writeMelody(d, rhythms, chords)
  const counter = writeMelody(d, rhythms, chords)
  const sing = (bars: Bar[], octave: number) =>
    `note("<${bars.map((bar) => `[${bar.map(([deg, len]) => (deg === null ? '~' : nameOf(midi(deg, octave - 1))) + (len > 1 ? `@${len}` : '')).join(' ')}]`).join(' ')}>")`

  return {
    /** The tune, its bigger version and a second one over the same chords. Octave 4 is where a lead sings. */
    tune: (octave = 4) => sing(melody, octave),
    bigger: (octave = 4) => sing(vary(d, melody), octave),
    answer: (octave = 4) => sing(counter, octave),
    /** The root alone. */
    tonic: (octave = 1) => nameOf(low(0) + (octave - 1) * 12),
    /** One bass note per chord. */
    roots: (octave = 1) => `<${chords.map((c) => nameOf(low(c) + (octave - 1) * 12)).join(' ')}>`,
    /** The same for kicks: above c2 they lose their weight and take the fifth of the chord instead. */
    tails: () => `<${chords.map((c) => nameOf(low(c) - 29 > 7 ? low(c + 4) : low(c))).join(' ')}>`,
    /** Chords as `note("<[..] ..>")`, spelled in scale steps. */
    chords: (steps: number[] = [0, 2, 4, 7], octave = 3) =>
      `note("<${chords.map((c) => `[${steps.map((s) => nameOf(midi(c + s - (c > 3 ? 7 : 0), octave - 1))).join(',')}]`).join(' ')}>")`,
    /** Broken chords, one shape per bar. */
    arp: (shape: number[], octave = 4) =>
      `note("<${chords.map((c) => `[${shape.map((s) => nameOf(midi(c + s - (c > 3 ? 7 : 0), octave - 1))).join(' ')}]`).join(' ')}>${shape.length < 16 ? `*${16 / shape.length}` : ''}")`,
    /** A machine line: one bar of steps, moved with the chords, with a different ending in bar four. */
    line: ({ pool, density, octave, steps = 16, move = true }: LineSpec) => {
      const shape = Array.from({ length: steps }, (_, i) => (i === 0 ? 0 : d.chance(density) ? d.pick(pool) : null))
      const end = shape.map((s, i) => (i < steps * 0.7 ? s : d.chance(Math.min(1, density + 0.2)) ? d.pick(pool) : null))
      const bars = chords.map((c, i) => (i === chords.length - 1 ? end : shape).map((s) =>
        s === null ? '~' : nameOf(low(move ? c : 0) + (midi((move ? c : 0) + s) - midi(move ? c : 0)) + (octave - 1) * 12)))
      return `note("<${bars.map((b) => `[${b.join(' ')}]`).join(' ')}>")`
    },
    /** Bars written in semitones above the root, for machines that know no scale. */
    riff: (bars: string[], octave: number) =>
      `note("<${bars.map((bar) => `[${bar.split(' ').map((s) => (s === '~' ? s : nameOf(low(0) + Number(s) + (octave - 1) * 12))).join(' ')}]`).join(' ')}>")`,
    /** Chord roots by name, for display. */
    names: chords.map((c) => nameOf(low(c)).replace(/\d/, '')),
  }
}
export type Harmony = ReturnType<typeof harmony>
