// Tracks grown from one core. A single synth, a single rhythm gate and a single road of chords
// carry bass, tune, answer and bed, so everything belongs together. What moves is the filter,
// and that lies in the human's hand: hand(low, high).
// The way of working is learned from Switch Angel's "Coding Trance Music".
import type { Brief } from './composer'
import { STYLES, type Style } from './styles'
import { type Dice, dice, KEYS, keyOf, type Mode, MODES } from './theory'
import type { Track } from './track'

interface Core {
  modes: Mode[]
  /** Chord roots as scale steps, one per bar. */
  roads: number[][]
  /** Synths that can carry a whole track. */
  synths: string[]
  /** Tuned kicks. Their tail is the bass, so they walk the road too. */
  kicks: string[]
  /** Bass between the kicks. */
  basses: string[]
  /** What the bass does while the kick is short. */
  gaps: string[]
  /** How far the filter reaches, in Hz. */
  filter: [low: number, high: number]
  /** Extra bite for the drop. */
  bite: string[]
}

const ROADS = [[0, 5, 2, 6], [0, 0, 5, 6], [5, 6, 0, 0], [0, 2, 5, 6], [0, 5, 3, 6], [0, 6, 5, 6]]
const DARK_ROADS = [[0, 0, 0, 1], [0, 0, 5, 1], [0, 1, 0, 6], [0, 0, 1, 1], [0, 0, 5, 4]]
const OFFBEAT = ['[~ x]*4', '[~ x]*3 [~ [x x]]', '<[~ x]*4!3 [[~ x]*2 [~ x] [x x]]>']
const GALLOP = ['[~ x x x]*4', '[~ ~ x x]*4', '[~ x x x]*3 [~ x x*2 x]']

export const CORES: Partial<Record<Style, Core>> = {
  euphoric: {
    modes: ['minor'], roads: ROADS, synths: ['supersaw', 'supersawed', 'virus', 'widesaw', 'polysaw'],
    kicks: ['kickdist', 'kickcolor', 'kickclimax'], basses: ['distbass', 'reversebass'], gaps: OFFBEAT, filter: [450, 9000], bite: [''],
  },
  raw: {
    modes: ['phrygian', 'harmonic minor'], roads: DARK_ROADS, synths: ['hooverlead', 'masslead', 'roughpro', 'nastymoog', 'supersawed'],
    kicks: ['kickzaag', 'kickgated', 'kickdist', 'kickpvc'], basses: ['zaagbass', 'distbass'], gaps: [...OFFBEAT, ...GALLOP], filter: [350, 7000], bite: ['.distort("1.6:.5")', '.distort("2:.4")'],
  },
  reverse: {
    modes: ['minor', 'harmonic minor'], roads: ROADS, synths: ['ravesaw', 'hooverlead', 'jupiterlead', 'supersaw', 'softsaws'],
    kicks: ['kickdist', 'kickcolor'], basses: ['reversebass'], gaps: OFFBEAT, filter: [400, 8000], bite: ['', '.distort("1:.6")'],
  },
  psy: {
    modes: ['phrygian dominant', 'phrygian'], roads: DARK_ROADS, synths: ['dirtyacid', 'moogacid', 'ms20rez', 'virus'],
    kicks: ['kickpsy', 'kickbounce', 'kicklaser'], basses: ['moogbass', 'analogbass', 'novabass'], gaps: GALLOP, filter: [300, 6000], bite: ['.distort("1.4:.5")'],
  },
}

/** One bar of sixteenths. Everything melodic breathes through the same one. */
const GATES = [
  'x ~ x x ~ x x ~ x x ~ x ~ x x x', 'x x ~ x x ~ x x ~ x x ~ x ~ x ~', 'x ~ x ~ x x ~ x ~ x x ~ x x ~ x', 'x ~ ~ x x ~ x ~ x x ~ x x ~ x x',
  'x x x ~ x x x ~ x ~ x x ~ x x ~', 'x ~ x x x ~ x x ~ x ~ x x x ~ x',
]
/**
 * A tune in three or four held notes. The first stays, one of the others changes from bar to
 * bar: enough to remember, enough to stay awake. Steps above the chord.
 */
const TUNES = [
  '0@2 <-3 [-2 1]>@3 <4 2 1 -1>@3', '4@3 <2 1>@3 <0 0 4 [2 1]>@2', '<0 2>@3 4@3 <7 4 2 1>@2', '0@3 2@3 <4 1 7 [4 2]>@2',
  '7@2 <4 5>@2 2@2 <0 1 -1 2>@2', '<4 4 2 [2 4]>@4 <0 1>@2 <2 -1>@2', '0 0 <4 7>@2 2@2 <1 -1 0 [4 2]>@2', '4@2 7@3 <4 2 1 [5 4]>@3',
]
const FILLS = ['x x x*2 x*4', 'x x*2 x*2 x*4', 'x x x*3 x*3', 'x ~ x*2 x*4', 'x*3 x*3 x*3 x*4']
const GROOVES = ['<x*4!3 [x x x [x ~ ~ x]]>', '<x*4!3 [x x x*2 x]>', '<x*4!7 [x x x ~]>']

const LOWEST = 29
/** Root of a chord as a kick can play it: f1 to e2. */
const low = (key: string, mode: Mode, step: number) => {
  const midi = KEYS.indexOf(key) + MODES[mode][((step % 7) + 7) % 7]
  const note = LOWEST + ((((midi - LOWEST) % 12) + 12) % 12)
  return KEYS[note % 12] + (Math.floor(note / 12) - 1)
}

const isMode = (mode?: string): mode is Mode => Boolean(mode && mode in MODES)

/** Null if the style has no core. */
export function composeFromCore(seed: number, style: Style, brief: Brief = {}, recent: Track[] = []): Track | null {
  const core = CORES[style]
  if (!core) return null
  const d: Dice = dice(seed)
  const spec = STYLES[style]
  const mine = recent.filter((t) => t.genre === spec.genre)
  /** Whatever the last tracks did not use. */
  const fresh = <T>(list: readonly T[], used: (t: Track, x: T) => boolean, memory: number) => {
    const left = list.filter((x) => !mine.slice(-memory).some((t) => used(t, x)))
    return d.pick(left.length ? left : list)
  }
  const plays = (t: Track, name: string) => Object.values(t.parts).some((code) => code.includes(`"${name}"`))

  const key = keyOf(brief.key) ?? fresh(['f', 'gb', 'g', 'ab', 'a'], (t, k) => t.key === k, 3)
  const mode = isMode(brief.mode) ? brief.mode : d.pick(core.modes)
  const road = d.pick(core.roads)
  const synth = fresh(core.synths, plays, 2)
  const gate = fresh(GATES, (t, g) => Boolean(t.parts.hook?.includes(g)), 3)
  const tune = fresh(TUNES, (t, x) => Boolean(t.parts.hook?.includes(x)), 5)
  const reply = d.pick(TUNES.filter((t) => t !== tune))
  const bass = d.pick(core.basses)
  const kick = fresh(core.kicks, plays, 1)
  const [from, to] = core.filter
  const bite = d.pick(core.bite)

  // Chords above the fourth come from below, so the tune does not jump about.
  const steps = `<${road.map((c) => (c > 3 ? c - 7 : c)).join(' ')}>`
  const roots = `<${road.map((c) => low(key, mode, c)).join(' ')}>`
  const scale = (octave: number) => `.scale("${key}${octave}:${mode.replace(' ', ':')}")`
  const wave = `${d.pick(['sine', 'tri'])}.range(.7, 1.4).slow(16)`
  const filter = (a = from, b = to, env = 2) => `.lpf(hand(${a}, ${b}).mul(${wave})).lpenv(${env}).lpd(.15).lps(.3)`
  const echo = '.delay(.45).delaytime(.3).delayfeedback(.45)'
  const gated = `.struct("${gate}").clip(.75)`
  const sing = (notes: string, octave = 4) => `n("${steps}".add("${notes}"))${scale(octave)}`

  const push = '.duck("3:6").duckattack(.17).duckdepth(1)'
  const hit = (struct: string, length = 1, name = kick) => `note("${roots}").struct("${struct}").s("${name}").clip(${length})${push}`
  // A short kick leaves room for the bass, both on one layer so they never overlap.
  const both = (gap: string) => `stack(\n  ${hit('x*4', 0.5)},\n  note("${roots}").struct("${gap}").s("${bass}").clip(1).release(.02)\n)`
  const gap = d.pick(core.gaps)
  const offbeat = style === 'reverse' || style === 'psy'
  const clap = d.pick(['[cp,sd:1]', '[cp,sd:3]', 'cp'])

  const parts: Track['parts'] = {
    kick: offbeat ? both(gap) : hit('x*4'),
    kick2: offbeat ? both(d.pick(core.gaps)) : d.chance(0.5) ? both(gap) : hit(d.pick(GROOVES)),
    fill: hit(d.pick(FILLS)),
    clap: `s("~ ${clap} ~ ${clap}")`,
    roll: 's("<[sd:3*4]!4 [sd:3*8]!2 [sd:3*16] [sd:3*32]>").gain(saw.range(.35, 1).slow(8)).hpf(saw.range(150, 1200).slow(8))',
    hats: 's("[~ oh:1]*4").decay(.18)',
    ride: 'stack(s("[~ oh:1]*4").decay(.2), s("rd*8").decay(.25).gain("[.4 .7]*4"))',

    hook: `${sing(tune)}\n  .s("${synth}")${gated}\n  ${filter()}${bite}${echo}.pan(rand.range(.25, .75))`,
    // The same tune with its octave on top.
    hook2: `${sing(tune)}.layer(x=>x, x=>x.add(note(12)).gain(.5))\n  .s("${synth}")${gated}\n  ${filter(from * 1.5, to, 3)}${bite}${echo}.pan(rand.range(.2, .8))`,
    // The synth an octave down, snapping like a 303.
    riff: `${sing(d.chance(0.5) ? '0' : reply, 3)}\n  .s("${synth}")${gated}\n  .lpf(hand(${from / 2}, ${to / 3}).mul(${wave})).lpenv(4).lpd(.12).lps(.15).lpq(${d.pick([4, 7, 10])})${bite}`,
    // The break holds the notes the gate has been chopping.
    soft: `${sing(tune)}\n  .s("${synth}").clip(1).attack(.02).release(.3)\n  .lpf(saw.range(${from * 1.5}, ${to * 0.7}).slow(16))${echo}.room(.5)`,
    chords: `n("${steps}".add("[0,2,4]"))${scale(3)}\n  .s("${synth}")${d.chance(0.5) ? gated : '.clip(1).attack(.1).release(.4)'}\n  .lpf(hand(${from}, ${to / 2}).mul(${wave})).room(.4)`,
    ...brief.parts,
  }
  const [slow, fast] = spec.bpm
  return {
    title: brief.title ?? fresh(spec.words, (t, w) => t.title === w, 8), genre: spec.genre, style, key, mode,
    bpm: brief.bpm ?? slow + Math.floor(d.next() * (fast - slow + 1)),
    chords: road.map((c) => low(key, mode, c).replace(/\d/, '')), parts,
    scenes: spec.form(d).map((s) => ({ ...s, layers: Object.fromEntries(Object.entries(s.layers).filter(([, slot]) => parts[slot])) })),
  }
}
