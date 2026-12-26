// What makes a style: tempo, harmony, rhythm, sounds and form. Two or more per genre, so a
// long set in one genre still moves. The composer turns one of these into a track.
import { EBM } from './ebm'
import type { Lead } from './leads'
import type { Scene, Slot, Track } from './track'
import type { Dice, Harmony, Mode } from './theory'
import type { GenreId, Part } from './types'
import { VOICE_OF } from './track'

export interface StyleSpec {
  genre: GenreId
  bpm: [slowest: number, fastest: number]
  modes: Mode[]
  chords: number[][]
  /** Bars as note lengths in sixteenths, negative is a rest. */
  rhythms: number[][]
  hook: Lead[]
  riff: Lead[]
  soft: Lead[]
  words: string[]
  /** Everything but the three leads, which come from the lists above unless given here. */
  parts: (d: Dice, h: Harmony) => Track['parts']
  form: (d: Dice) => Scene[]
}

const scene = (section: Part, play: string, end?: Scene['end'], riser = false): Scene => ({
  section, end, riser,
  layers: Object.fromEntries((play.split(' ') as Slot[]).map((slot) => [VOICE_OF[slot], slot])),
})

const duck = (seconds: number, depth = 1, targets = '2:3:6') => `.duck("${targets}").duckattack(${seconds}).duckdepth(${depth})`
const FILLS = ['x x x*2 x*4', 'x x*2 x*2 x*4', 'x x x*3 x*3', 'x ~ x*2 x*4', '[x ~ ~ x] [~ ~ x ~] x*2 x*4', 'x*3 x*3 x*3 x*4']
const STEADY = ['<x*4!3 [x x x [x ~ ~ x]]>', '<x*4!7 [x x x ~]>', '<x*4!3 [x x x x*2]>', '<x*4!7 [x x x*2 x*2]>']
const snareRoll = (sound = 'sd:3') => `s("<[${sound}*4]!4 [${sound}*8]!2 [${sound}*16] [${sound}*32]>").gain(saw.range(.35, 1).slow(8)).hpf(saw.range(150, 1200).slow(8))`

// ---- hardstyle

const TOP = duck(0.17, 1, '3:6')
const hardKick = (h: Harmony, voice: number, struct: string, clip = 0.96, sidechain = TOP) =>
  `note("${h.tails()}").struct("${struct}").s("hardkick:${voice}").clip(${clip})${sidechain}`

const hardDrums = (d: Dice): Track['parts'] => {
  const hit = d.pick(['[cp,sd:1]', '[cp,sd:3]', '[sd:3,gsnare]', 'cp', '[cp:1,sd:2]'])
  const extra = d.pick(['metal:3(3,8,2)', 'clang:2(5,16,3)', 'rim(3,8,1)', 'tb*8'])
  return {
    clap: d.pick([
      `s("~ ${hit} ~ ${hit}")`,
      `s("<[~ ${hit} ~ ${hit}]!3 [~ ${hit} ~ [${hit} sd:3 sd:3 ~]]>")`,
      `stack(s("~ ${hit} ~ ${hit}"), s("${extra}").gain(.3).pan(sine.range(.25, .75)))`,
    ]),
    roll: snareRoll(),
    hats: d.pick([
      `stack(s("[~ oh:1]*4").decay(.2), s("hh:2*16").gain("[.15 .35 .2 .4]*4"))`,
      `s("[~ oh:${d.pick([0, 1, 3])}]*4").decay(.17)`,
      `stack(s("[~ oh:3]*4").decay(.15), s("sh*16").gain("[.25 .5 .35 .6]*4").pan(.65))`,
      `s("hh:${d.pick([1, 3])}*16").gain("[.2 .5 .9 .4]*4").decay(.06)`,
    ]),
    ride: d.pick([
      `stack(s("[~ oh:3]*4").decay(.2), s("rd*8").decay(.25).gain("[.4 .7]*4"), s("sh*16").gain("[.3 .6]*8").pan(.65))`,
      `stack(s("[~ oh:1]*4").decay(.25), s("rd*4").decay(.3).gain(.7))`,
      `stack(s("[~ [oh:1,rd]]*4").decay(.22), s("hh:2*16").gain("[.2 .5 .3 .6]*4"))`,
    ]),
  }
}
const brightChords = (d: Dice, h: Harmony) => {
  const N = h.chords(d.pick([[0, 2, 4, 7], [0, 4, 7, 9], [0, 2, 4, 6]]))
  return d.pick([
    `${N}.pad(saw.range(700, 4500).slow(16)).attack(.06).release(.5)`,
    `${N}.anthem(saw.range(500, 4000).slow(16)).attack(.05).sustain(.8).tremolosync(8).tremolodepth(.75)`,
    `${N}.struct("<[x ~ x x ~ x x ~] [x ~ x x ~ x ~ x]>").stab(saw.range(600, 3500).slow(16)).delay(.4)`,
    `${N}.layer(x=>x.pad(saw.range(600, 3000).slow(16)), x=>x.add(note(12)).s("triangle").fmi(1).fmh(2).decay(.8).sustain(.2).release(.6).gain(.5))`,
  ])
}
const darkChords = (d: Dice, h: Harmony) => {
  const N = h.chords([0, 2, 4])
  return d.pick([
    `${N}.pad(saw.range(400, 2600).slow(16)).attack(.2).release(.8).phaser(.2)`,
    `${N}.s("reese:1").loop(1).attack(.4).release(.8).lpf(saw.range(300, 2400).slow(16)).postgain(.35)`,
    `${N}.s("hoover:0").attack(.1).clip(1).lpf(saw.range(500, 3500).slow(16)).postgain(.3)`,
  ])
}

/** Break, build, drop, twice. Around 112 bars, never quite the same road. */
const danceForm = (d: Dice, daring = 0): Scene[] => {
  const intro = d.pick([
    [scene('intro', 'kick bass riff clap', 'fill'), scene('groove', 'kick bass clap hats riff', 'hole')],
    [scene('intro', 'kick bass hats'), scene('groove', 'kick2 bass riff hats clap', 'fill')],
    [scene('intro', 'kick bass hook clap', 'fill'), scene('groove', 'kick2 bass ride clap', 'hole')],
  ])
  const pause = d.pick([
    [scene('break', 'chords'), scene('break', 'chords soft')],
    [scene('break', 'soft'), scene('break', 'chords soft')],
    [scene('break', 'chords soft')],
  ])
  const build = scene('build', 'chords soft roll', 'hole', true)
  const first = [scene('drop', 'kick bass hook clap', 'fill'), scene('drop', 'kick bass hook clap hats', 'hole')]
  // The part without the tune: kick and riff alone, so the tune is missed.
  const middle = d.pick([
    [scene('groove', 'kick2 bass riff clap', 'fill'), scene('groove', 'kick2 bass riff hats clap', 'hole')],
    [scene('groove', 'kick2 bass clap ride', 'fill'), scene('groove', 'kick2 bass riff clap ride', 'hole')],
  ])
  const last = [scene('drop', 'kick bass hook2 clap hats', 'fill'), scene('drop', 'kick2 bass hook2 clap ride', 'fill')]
  const out = scene('groove', 'kick2 bass hats clap', 'hole', true)
  // Some tracks throw the first drop without asking.
  return d.chance(daring)
    ? [...intro, ...first, ...middle, ...pause, build, ...last, out]
    : [...intro, ...pause, build, ...first, ...middle, scene('break', d.pick(['chords soft', 'chords hook'])), build, ...last, out]
}

/** Machines come in one by one, one hole in the middle, no big theatre. */
const clubForm = (d: Dice): Scene[] => [
  ...d.pick([
    [scene('intro', 'kick bass'), scene('groove', 'kick bass hats'), scene('groove', 'kick bass hats clap', 'hole')],
    [scene('intro', 'kick bass hats'), scene('groove', 'kick bass hats clap'), scene('groove', 'kick bass hats perc', 'fill')],
    [scene('intro', 'kick bass perc'), scene('groove', 'kick bass perc hats', 'fill')],
  ]),
  scene('peak', 'kick bass hats clap riff'), scene('peak', 'kick2 bass hats perc riff', 'hole'),
  ...d.pick([
    [scene('break', 'chords soft hats'), scene('build', 'chords soft hats perc', 'hole', true)],
    [scene('break', 'texture soft'), scene('build', 'texture soft roll', 'hole', true)],
    [scene('build', 'bass soft perc', 'hole', true)],
  ]),
  scene('drop', 'kick bass hook perc ride'), scene('drop', 'kick2 bass hook perc ride texture', 'fill'),
  ...d.pick([
    [scene('groove', 'kick bass2 perc ride'), scene('groove', 'kick2 bass2 perc ride riff', 'hole')],
    [scene('groove', 'kick2 bass2 clap hats texture', 'fill'), scene('peak', 'kick2 bass2 perc hats hook', 'hole')],
  ]),
  scene('drop', 'kick2 bass hook2 perc ride chords'), scene('drop', 'kick2 bass2 hook2 perc ride', 'fill'),
  scene('groove', 'kick bass perc hats', 'hole'),
]

/** Verse, chorus, bridge. */
const songForm = (d: Dice): Scene[] => {
  const verse = [scene('groove', 'kick bass soft clap', 'hole'), scene('groove', 'kick bass soft clap hats', 'fill')]
  const chorus = (tune: string) => [scene('drop', `kick2 bass2 ${tune} clap hats chords`, 'fill'), scene('drop', `kick2 bass2 ${tune} clap ride chords`, 'hole')]
  return [
    d.pick([scene('intro', 'kick bass riff'), scene('intro', 'kick riff hats chords'), scene('intro', 'kick bass hook clap')]),
    ...verse,
    scene('build', 'chords riff roll', 'hole', true),
    ...chorus('hook'),
    scene('groove', 'kick bass riff clap', 'fill'),
    ...(d.chance(0.6) ? [verse[1]] : []),
    ...d.pick([[scene('break', 'chords soft')], [scene('break', 'chords'), scene('break', 'chords soft hats')]]),
    scene('build', 'chords riff roll', 'hole', true),
    ...chorus('hook2'),
    scene('groove', 'kick bass riff hats', 'hole'),
  ]
}

// ---- rhythm and harmony shared by several styles

const HALF_TIME = [[4, 4, 4, 4], [6, 6, 4], [3, 3, 2, 4, 4], [8, 4, 4], [6, 2, 4, 4], [-4, 4, 4, 4]]
const SYNCOPATED = [[3, 3, 2, 3, 3, 2], [2, 2, 2, 2, 2, 2, 2, 2], [4, 2, 2, 4, 4], [3, 3, 2, 4, 4], [3, 3, 3, 3, 4], [4, 4, 2, 2, 2, 2], [3, 1, 2, 2, 3, 1, 2, 2], [-2, 2, 2, 2, 4, 2, 2]]
const STABS = [[3, -3, 2, -8], [-4, 2, -2, 3, -5], [2, -4, 2, -8], [-6, 2, -4, 2, -2], [3, 3, -10], [-2, 2, -4, 2, 2, -4]]
const PEDAL = [[0, 0, 0, 0], [0, 0, 0, 1], [0, 0, 0, 6], [0, 0, 5, 6], [0, 0, 2, 0]]

const RIDE_909 = 's("rd*8").bank("RolandTR909").decay(.25).gain("[.3 .6]*4")'
const CLOSED = (d: Dice, sound: string) => `${sound}.gain("[${d.pick(['.25 .5 .15 .55', '.4 .2 .7 .3', '.3 .6 .9 .5', '.2 .4 .8 .3'])}]*4").pan(sine.range(.35, .65).fast(3))`

const technoDrums = (d: Dice): Track['parts'] => {
  const clap = d.pick(['cp', '[cp,sd:2]', 'cp:1', 'rim'])
  const toy = d.pick(['rim:1', 'misc:0', 'misc:1', 'misc:3', 'lt', 'cb', 'tb'])
  return {
    clap: d.pick([`s("~ ${clap} ~ ${clap}")`, `s("<[~ ${clap} ~ ${clap}]!3 [~ ${clap} ~ [${clap} ~ ~ ${clap}]]>")`]),
    perc: `stack(
  s("~ ${clap} ~ ${clap}").gain(.9),
  s("${toy}(${d.pick([5, 7, 9, 11])},16,${d.pick([1, 2, 3])})").speed("<1 ${d.pick(['.84', '1.2', '.75'])}>").pan(sine.range(.2, .8)).delay(.3).delaytime(.168).delayfeedback(.4).gain(.55)${d.pick(['', `,
  s("${d.pick(['lt', 'mt', 'ht'])}(3,16,${d.pick([4, 6, 7])})").gain("<.6 .4>").pan(.35)`])}
)`,
    roll: snareRoll('sd:2'),
    hats: d.pick([
      `stack(s("[~ oh:2]*4").decay(.16), ${CLOSED(d, 's("hh:2*16")')})`,
      `stack(s("[~ oh]*4").bank("RolandTR909").decay(.12).gain(.7), ${CLOSED(d, 's("hh:1*16").degradeBy(.2)')})`,
      `s("[~ oh:3]*4").decay(${d.pick(['.1', '.16', '.24'])})`,
      CLOSED(d, 's("hh*16").bank("RolandTR909").decay(perlin.range(.03, .09))'),
    ]),
    ride: d.pick([
      `stack(${RIDE_909}, s("[~ oh:2]*4").decay(.15), ${CLOSED(d, 's("hh:4*16")')})`,
      `stack(s("[~ oh:3]*4").decay(.2), ${CLOSED(d, 's("sh*16")')}, s("rd*4").decay(.3).gain(.5))`,
    ]),
  }
}

const acidLine = (d: Dice, h: Harmony, octave: number) => {
  const steps = (p: number, yes: () => string) => Array.from({ length: 16 }, () => (d.chance(p) ? yes() : '0')).join(' ')
  const pool = d.pick([[0, 0, 0, 7, 7, 2], [0, 0, 7, 4, 6], [0, 0, 0, 7, 1, 6], [0, 7, 0, 7, 3, 4]])
  const sweep = d.pick(['sine.range(180, 1200).slow(16)', 'tri.range(200, 1800).slow(24)', 'saw.range(200, 2200).slow(16)', 'perlin.range(160, 1600).slow(4)'])
  return `${h.line({ pool, density: d.pick([0.7, 0.85, 1]), octave })}
  .acid(${sweep}, "${steps(0.35, () => '1')}", "${steps(0.2, () => d.pick(['-12', '12', '-5']))}").distort("${d.pick(['1.5:.6', '2:.5', '1.2:.7'])}").postgain(2)`
}

const brokenKick = (d: Dice, h: Harmony, voice: number) => {
  const shape = d.pick([
    '<[x ~ ~ x ~ ~ x ~ ~ ~ x ~ ~ x ~ ~] [x ~ ~ x ~ ~ x ~ ~ x ~ ~ x ~ x x]>', '[x ~ x ~] [~ ~ x ~] [~ x ~ ~] [x ~ ~ x]',
    '<[x ~ ~ ~ x ~ ~ x ~ ~ x ~ x ~ ~ ~]!3 [x ~ ~ ~ x ~ x x ~ ~ x ~ x x x x]>', '[x ~ ~ x] [~ ~ x ~] [x ~ ~ ~] [~ x x ~]', '<[x x x x]!3 [x x ~ [x ~ x x]]>',
  ])
  return `note("${h.tonic()}").struct("${shape}").s("hardkick:${voice}").clip(1.1)${duck(0.15)}`
}

const chipDrums = (d: Dice): Track['parts'] => {
  const boom = (struct: string) => `note("c2").struct("${struct}").s("triangle").penv(26).pdecay(.06).decay(.13).sustain(0).postgain(2.4)`
  const noise = (struct: string, seconds: number, cut: number) => `s("white").struct("${struct}").decay(${seconds}).sustain(0).hpf(${cut}).crush(4).postgain(1.8)`
  const beat = d.pick(['x ~ x ~', 'x ~ [x x] ~', '[x ~ ~ x] ~ [x x] ~', 'x*4'])
  return {
    kick: boom(beat), kick2: boom(d.pick(['x*4', '[x ~ ~ x] ~ [x x] [~ x]', '[x x] ~ [x ~ x ~] ~'])), fill: boom('x x x*2 x*4'),
    clap: noise(d.pick(['~ x ~ x', '<[~ x ~ x]!3 [~ x ~ x*4]>', '~ x ~ [x ~ ~ x]']), 0.11, 900),
    roll: `${noise('<x*4 x*4 x*8 x*8 x*8 x*8 x*16 x*16>', 0.07, 1200)}.gain(saw.range(.4, 1).slow(8))`,
    hats: noise(d.pick(['x*8', '[~ x]*4', '[x ~ x x]*4']), 0.025, 6000),
    ride: `${noise('x*16', 0.03, 6000)}.gain("[.4 .3 .9 .3]*4")`,
  }
}
/** Chords the way three voices have to fake them: one note after the other, very fast. */
const chipChords = (d: Dice, h: Harmony) => `${h.arp(d.pick([[0, 2, 4, 7], [0, 4, 2, 7], [7, 4, 2, 0]]), 4)}.fast(${d.pick([1, 2])}).s("pulse").pw(.125).decay(.06).sustain(.3).release(.01)`

const FULL = ['f', 'gb', 'g', 'ab', 'a', 'bb', 'b', 'c']
/** Where the kick carries the key, only roots with weight are allowed. */
export const keysFor = (genre: GenreId): readonly string[] =>
  genre === 'hardstyle' || genre === 'gabber' || genre === 'ebm' ? FULL.slice(0, 5) : genre === 'electropop' || genre === 'chiptune' ? [...FULL, 'db', 'd', 'eb', 'e'] : FULL

export const STYLES = {
  euphoric: {
    genre: 'hardstyle', bpm: [150, 154], modes: ['minor'],
    chords: [[0, 5, 2, 6], [5, 6, 0, 0], [0, 2, 5, 6], [5, 2, 6, 0], [0, 6, 5, 6], [0, 3, 5, 6], [5, 6, 2, 0], [0, 5, 3, 6], [3, 5, 0, 6]],
    rhythms: [...SYNCOPATED, [6, 2, 4, 4], [6, 6, 4], [2, 1, 1, 2, 2, 2, 1, 1, 2, 2]],
    hook: ['swarm', 'viva', 'wall', 'fifths', 'bell', 'whistle', 'wave'], riff: ['alpha', 'shredder', 'shout', 'hollow', 'sting', 'hoover'], soft: ['anjuna', 'pluck', 'opening', 'bell', 'pad'],
    words: ['Skyline', 'Afterglow', 'Horizon', 'Lighthouse', 'Daybreak', 'Constellation', 'Paper Planes', 'Northern Air', 'Silver Rain', 'Homecoming'],
    parts: (d, h) => {
      const voice = d.pick([1, 7, 9, 0])
      return { ...hardDrums(d), kick: hardKick(h, voice, 'x*4'), kick2: hardKick(h, voice, d.pick(['x*4', ...STEADY.slice(2)])), fill: hardKick(h, voice, d.pick(FILLS)), chords: brightChords(d, h) }
    },
    form: (d) => danceForm(d),
  },
  raw: {
    genre: 'hardstyle', bpm: [155, 161], modes: ['harmonic minor', 'phrygian'],
    chords: [[0, 0, 0, 1], [0, 0, 5, 4], [0, 1, 0, 5], [0, 0, 1, 1], [0, 5, 0, 4]],
    rhythms: [[3, 3, 3, 3, 4], [1, 1, -2, 1, 1, -2, 2, 2, 4], [6, 2, 6, 2], [-4, 4, -4, 2, 2], [3, 3, 2, 2, 2, 4], [8, 2, 2, 2, 2]],
    hook: ['harsher', 'alpha', 'shout', 'siren', 'sting', 'fifths'], riff: ['shredder', 'welding', 'sting', 'siren', 'hoover', 'wave'], soft: ['pad', 'opening', 'whistle'],
    words: ['Concrete', 'Bone Saw', 'Blackout', 'Riot Shield', 'Rust', 'Pressure Drop', 'No Mercy', 'Iron Lung', 'Warhead', 'Wrecking Yard'],
    parts: (d, h) => {
      const voice = d.pick([1, 2, 8, 9])
      const groove = d.pick(['<x*4 x*4 x*4 [x x x*2 x]>', '<x*4 [x x x [~ x]]>', '<x*4 x*4 x*4 [x*2 x x*2 x]>', '<[x x x x] [x [~ x] [~ x] x]>'])
      return {
        ...hardDrums(d), kick: hardKick(h, voice, 'x*4'), kick2: hardKick(h, d.pick([1, 2, 8, 9].filter((v) => v !== voice)), groove),
        fill: hardKick(h, voice, d.pick(FILLS)), chords: darkChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.4),
  },
  reverse: {
    genre: 'hardstyle', bpm: [145, 150], modes: ['minor', 'harmonic minor'],
    chords: [[0, 0, 5, 6], [0, 0, 2, 6], [0, 0, 0, 5], [0, 0, 3, 4]],
    rhythms: [[2, 1, 1, 2, 1, 1, 2, 1, 1, 2, 1, 1], [2, 2, 1, 1, 2, 2, 2, 1, 1, 2], [3, 3, 2, 3, 3, 2], [-2, 1, 1, -2, 2, -2, 1, 1, 2, 2], [4, 4, 3, 3, 2]],
    hook: ['ravekeys', 'hollow', 'hoover', 'whistle', 'wall'], riff: ['alpha', 'hoover', 'acid', 'hollow'], soft: ['pluck', 'opening', 'pad'],
    words: ['Warehouse', 'Turn Table', 'Midnight Shift', 'Old Skool', 'Offbeat', 'Strobe', 'Rewind', 'Speaker Stack', 'Basement', 'Sweatbox'],
    parts: (d, h) => {
      const voice = d.pick([0, 4, 7]), rev = d.pick([0, 1, 2])
      // Both sit on the kick layer, so a short kick and its bass never overlap.
      const both = (struct: string) => `stack(
  ${hardKick(h, voice, 'x*4', 0.5)},
  note("${h.roots(2)}").struct("${struct}").s("revbass:${rev}").clip(1).gain(.8)
)`
      return { ...hardDrums(d), kick: both('[~ x]*4'), kick2: both(d.pick(['[~ x]*4', '[~ x]*3 [~ [x x]]', '[~ x] [~ x] [~ x] [x x]'])), fill: hardKick(h, 1, d.pick(FILLS)), chords: brightChords(d, h) }
    },
    form: (d) => danceForm(d),
  },
  psy: {
    genre: 'hardstyle', bpm: [150, 155], modes: ['phrygian dominant', 'phrygian'],
    chords: [[0, 0, 1, 0], [0, 0, 1, 6], [0, 1, 2, 1], [0, 0, 5, 1]],
    rhythms: [[1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 2, 2], [2, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 2], [3, 1, 3, 1, 2, 2, 2, 2], [-2, 1, 1, 2, 2, -2, 1, 1, 2, 2]],
    hook: ['welding', 'acid', 'hollow', 'wave', 'shout'], riff: ['acid', 'siren', 'wave'], soft: ['anjuna', 'pluck', 'whistle', 'bell'],
    words: ['Serpent', 'Third Eye', 'Desert Engine', 'Mirage', 'Spiral', 'Black Sand', 'Oracle', 'Fever Dream', 'Scarab', 'Vortex'],
    parts: (d, h) => ({
      ...hardDrums(d), kick: hardKick(h, d.pick([0, 7, 4]), 'x*4', 0.42, duck(0.17)), kick2: hardKick(h, 1, 'x*4', 0.45, duck(0.17)), fill: hardKick(h, 1, d.pick(FILLS)), chords: darkChords(d, h),
      bass: `note("${h.roots(2)}").struct("${d.pick(['[~ x x x]*4', '[~ x x]*4', '[~ x x x]*3 [~ x x*2 x]'])}").roll(sine.range(260, ${d.pick([700, 1100])}).slow(16))`,
    }),
    form: (d) => danceForm(d),
  },

  // ---- gabber
  'early rave': {
    genre: 'gabber', bpm: [168, 178], modes: ['minor', 'phrygian'],
    chords: [[0, 0, 0, 6], [0, 0, 5, 6], [0, 2, 0, 6], [0, 0, 3, 2]],
    rhythms: [[2, 2, 2, 2, 2, 2, 2, 2], [3, 3, 2, 3, 3, 2], [2, -2, 2, 2, -2, 2, 2, 2], [4, 2, 2, 4, 4], [3, 1, 2, 2, 4, 4]],
    hook: ['ravekeys', 'alpha', 'hoover', 'hollow', 'wall'], riff: ['ravekeys', 'hoover', 'dirt', 'acid'], soft: ['hollow', 'opening', 'pad'],
    words: ['Tracksuit', 'Rotterdam Rain', 'Air Max', 'Thunder Hall', 'Shaved', 'Hakkuh', 'Harbour Crane', 'Energy Hall', 'Bald Eagle', 'Speed Check'],
    parts: (d, h) => ({
      ...hardDrums(d), kick: hardKick(h, 3, 'x*4'), kick2: hardKick(h, 3, d.pick(STEADY)), fill: hardKick(h, 3, d.pick(FILLS)),
      clap: d.pick([`s("~ [cp,sd:3] ~ [cp,sd:3]").distort("1:.7")`, `s("brk").loopAt(2).chop(8).hpf(220).clip(1)`, `s("<[~ sd:3 ~ sd:3]!3 [~ sd:3 ~ [sd:3 sd:3 sd:3 sd:3]]>").distort("1:.7")`]),
      chords: `${h.chords([0, 2, 4])}.struct("<[x ~ x ~ x x ~ x] [x x ~ x ~ x x ~]>").stab(saw.range(800, 3800).slow(16)).delay(.3).delaytime(.257)`,
    }),
    form: (d) => danceForm(d, 0.5),
  },
  terror: {
    genre: 'gabber', bpm: [180, 192], modes: ['phrygian', 'locrian'],
    chords: [[0, 0, 0, 1], [0, 0, 1, 1], [0, 0, 0, 4]],
    rhythms: [[4, 4, 4, 4], [6, 6, 4], [3, 3, 3, 3, 4], [-4, 4, -4, 4], [2, 2, 4, 2, 2, 4]],
    hook: ['harsher', 'siren', 'shout', 'sting'], riff: ['shredder', 'sting', 'dirt', 'siren'], soft: ['pad', 'wave'],
    words: ['Meat Grinder', 'Kill Switch', 'Tinnitus', 'Jackhammer', 'Out Of Order', 'Broken Jaw', 'Panic Button', 'Zero Sleep', 'Wrecked', 'Red Alert'],
    parts: (d, h) => {
      const voice = d.pick([8, 3, 1])
      return {
        ...hardDrums(d), kick: hardKick(h, voice, 'x*4'), kick2: hardKick(h, d.pick([3, 8]), d.pick(['<x*4 x*4 x*4 x*8>', '<x*4!2 [x x x*2 x*2] x*8>', 'x*4'])), fill: hardKick(h, voice, d.pick(['x*4 x*4', 'x*8 x*8', 'x x*2 x*4 x*8'])),
        clap: `s("~ [sd:3,gsnare:1] ~ [sd:3,gsnare:1]").distort("1.5:.5")`, chords: darkChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.7),
  },

  // ---- techno
  hypnotic: {
    genre: 'techno', bpm: [128, 134], modes: ['minor', 'dorian', 'phrygian'], chords: PEDAL, rhythms: STABS,
    hook: ['pluck'], riff: ['pluck'], soft: ['pluck'],
    words: ['Concourse', 'Tunnel Nine', 'Low Ceiling', 'Night Bus', 'Interval', 'Grey Matter', 'Slow Shutter', 'Ventilation', 'Platform Edge', 'Unlit'],
    parts: (d, h) => {
      const dub = (sweep: string) => `${h.chords(d.pick([[0, 2, 4, 6], [0, 4, 6, 8], [0, 3, 4, 6]]))}.struct("<${d.pick(['[~ x ~ ~ ~ ~ ~ ~] [~ ~ ~ ~ x ~ ~ ~]', '[~ ~ ~ x ~ ~ ~ ~] [~ ~ ~ x ~ ~ x ~]', '[x ~ ~ ~ ~ ~ ~ ~] [~ ~ ~ ~ ~ x ~ ~]'])}>").stab(${sweep}).delay(.6).delaytime(.336).delayfeedback(.65)`
      const pulse = (voice: string) => `${h.line({ pool: [0, 0, 7, 4], density: d.pick([0.3, 0.45]), octave: 3, move: false })}.${voice}.delay(.5).delaytime(.224).delayfeedback(.6)`
      const kick = d.pick(['s("bd:5")', 's("bd:3").distort("1:.8")', 's("hardkick:4").clip(.95)', 's("bd").bank("RolandTR909").distort("1:.7")'])
      const beat = (struct: string) => `${kick}.struct("${struct}")${duck(0.17, 0.9)}`
      const sub = `note("${h.tonic()}*4").s("rumble:${d.pick([0, 1])}").clip(1)`
      return {
        ...technoDrums(d), kick: beat('x*4'), kick2: beat(d.pick(STEADY)), fill: beat(d.pick(['x x x [x ~ ~ x]', 'x x ~ [~ x]', 'x x x ~'])),
        bass: `stack(\n  ${sub},\n  note("${h.roots()}").struct("[~ x x x]*4").roll(sine.range(160, ${d.pick([420, 700])}).slow(16)).gain(.5)\n)`,
        bass2: `stack(\n  ${sub},\n  ${h.line({ pool: [0, 0, 0, 7, 2], density: 0.6, octave: 1 })}.roll(sine.range(220, 900).slow(16)).gain(.7)\n)`,
        hook: dub('sine.range(400, 1900).slow(32)'), hook2: dub('tri.range(600, 2600).slow(16)'),
        riff: pulse(d.pick(['s("daft").clip(.6).release(.05).lpf(sine.range(600, 4000).slow(24))', 'pluck(sine.range(400, 1800).slow(24))', 's("sine").fmi(2).fmh(1.5).decay(.09).sustain(0)'])),
        soft: dub('saw.range(250, 2400).slow(16)'),
        chords: `${h.chords([0, 4, 6, 8])}.pad(sine.range(400, 2200).slow(16)).attack(.8)`,
        texture: d.pick([`s("grind").loop(1).lpf(sine.range(300, 1400).slow(16)).gain(.4)`, `s("pink").lpf(sine.range(500, 3000).slow(16)).tremolosync(4).tremolodepth(.6).gain(.2)`, `note("${h.tonic(2)}").s("reese:0").loop(1).attack(1).release(1).lpf(sine.range(300, 1400).slow(16)).phaser(.12)`]),
      }
    },
    form: clubForm,
  },
  'peak time': {
    genre: 'techno', bpm: [134, 140], modes: ['minor', 'phrygian', 'harmonic minor'],
    chords: [...PEDAL, [0, 5, 0, 6], [0, 0, 3, 5]], rhythms: [...HALF_TIME, [3, 3, 2, 3, 3, 2], [2, 2, 2, 2, 2, 2, 2, 2]],
    hook: ['swarm', 'ravekeys', 'wave', 'brass', 'opening', 'hollow'], riff: ['harsher', 'dirt', 'buzz', 'acid', 'wave'], soft: ['pad', 'opening', 'pluck'],
    words: ['Main Room', 'Overpass', 'Steel Door', 'Three Forty', 'Floodlight', 'Red Exit', 'Turbine', 'Signal Loss', 'Last Train', 'Heat Lamp'],
    parts: (d, h) => {
      const kick = d.pick(['s("hardkick:4").clip(.95)', 's("bd:5").distort("1:.8")', 's("bd:3").distort("1.4:.7")'])
      const beat = (struct: string) => `${kick}.struct("${struct}")${duck(0.18, 0.95)}`
      return {
        ...technoDrums(d), kick: beat('x*4'), kick2: beat(d.pick(STEADY)), fill: beat(d.pick(FILLS)),
        bass: `note("${h.roots()}").struct("[~ x x x]*4").roll(sine.range(220, 900).slow(16))`,
        bass2: `stack(\n  note("${h.tonic()}*4").s("rumble:1").clip(1),\n  ${h.line({ pool: [0, 0, 7], density: 0.5, octave: 1 })}.roll(sine.range(300, 1100).slow(8)).gain(.7)\n)`,
        chords: brightChords(d, h), texture: `note("${h.tonic(2)}").s("reese:1").loop(1).attack(1).release(1).lpf(saw.range(300, 2000).slow(16)).postgain(.4)`,
      }
    },
    form: clubForm,
  },

  // ---- hardtechno
  schranz: {
    genre: 'hardtechno', bpm: [150, 158], modes: ['phrygian', 'minor'], chords: PEDAL, rhythms: STABS,
    hook: ['harsher', 'dirt', 'buzz', 'acid'], riff: ['dirt', 'wave', 'siren'], soft: ['wave', 'pad'],
    words: ['Loop Master', 'Belt Sander', 'Compressor', 'Forklift', 'Sheet Metal', 'Diesel', 'Torque', 'Night Welder', 'Hydraulic', 'Overheat'],
    parts: (d, h) => {
      const voice = d.pick([4, 5, 0])
      const beat = (struct: string) => `note("${h.tonic()}").struct("${struct}").s("hardkick:${voice}").clip(.9)${duck(0.15)}`
      // The heart of it: a dirty percussion loop pushed through one moving filter.
      const loop = (a: number, b: number) => `stack(
  s("rim(${a},16,2)").speed("<1 .84>"), s("${d.pick(['lt', 'mt', 'misc:4', 'misc:1'])}(${b},16,1)").speed(".9"), s("~ cp ~ cp")
).distort("2:.45").lpf(${d.pick(['sine.range(900, 6000).slow(8)', 'saw.range(700, 7000).slow(16)', 'tri.range(1200, 6000).slow(4)'])}).lpq(3)`
      return {
        ...technoDrums(d), kick: beat('x*4'), kick2: beat(d.pick(STEADY)), fill: beat(d.pick(FILLS)),
        perc: loop(d.pick([7, 9, 11]), d.pick([5, 6, 7])),
        bass: `stack(\n  note("${h.tonic()}*4").s("rumble:1").clip(1),\n  note("${h.roots()}").struct("[~ x x x]*4").s("reese:2").begin(rand.range(0, .6)).clip(.6).lpf(900).gain(.6)\n)`,
        bass2: `note("${h.roots()}").struct("[~ x ~ x]*4").s("growl:${d.pick([0, 1, 2])}").begin("<.1 .3 .5 .2>*8").clip(.8).lpf(2400)`,
        hats: `stack(s("[~ oh:3]*4").decay(.14), ${CLOSED(d, 's("hh:4*16")')}).distort("1:.6")`,
        chords: darkChords(d, h), texture: `s("grind:${d.pick([0, 1])}").loop(1).lpf(sine.range(400, 2600).slow(16)).tremolosync(8).tremolodepth(.7)`,
      }
    },
    form: clubForm,
  },
  'hard rave': {
    genre: 'hardtechno', bpm: [148, 156], modes: ['minor', 'harmonic minor'],
    chords: [[0, 5, 2, 6], [0, 0, 5, 6], [0, 5, 0, 6], [5, 6, 0, 0], [0, 2, 5, 4]], rhythms: SYNCOPATED,
    hook: ['ravekeys', 'swarm', 'alpha', 'wall', 'hoover', 'opening', 'shout', 'hollow'], riff: ['acid', 'hoover', 'dirt', 'siren'], soft: ['viva', 'opening', 'pad', 'pluck', 'bell'],
    words: ['Laser Eyes', 'Fog Machine', 'Six A M', 'Whistle Crew', 'Neon Sweat', 'Bass Bins', 'Glow Stick', 'Sunglasses Inside', 'Airhorn', 'Mirror Maze'],
    parts: (d, h) => {
      const voice = d.pick([4, 0, 7])
      const beat = (struct: string) => hardKick(h, voice, struct, 0.6, duck(0.16))
      return {
        ...technoDrums(d), roll: snareRoll(), kick: beat('x*4'), kick2: beat(d.pick(STEADY)), fill: beat(d.pick(FILLS)),
        clap: d.pick([`s("~ [cp,sd:3] ~ [cp,sd:3]")`, `stack(s("~ cp ~ cp"), s("brk").loopAt(2).chop(8).hpf(400).clip(1).gain(.5))`]),
        bass: d.pick([`note("${h.roots()}").struct("[~ x x x]*4").roll(sine.range(300, 1100).slow(16))`, `note("${h.roots(2)}").struct("[~ x]*4").s("donk:${d.pick([0, 1])}")`]),
        chords: brightChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.3),
  },

  // ---- acid
  'acid house': {
    genre: 'acid', bpm: [122, 128], modes: ['minor', 'dorian', 'mixolydian'], chords: [[0, 0, 0, 0], [0, 0, 0, 6], [0, 0, 3, 0]], rhythms: STABS,
    hook: ['brass'], riff: ['buzz'], soft: ['pad'],
    words: ['Smiley', 'Washing Machine', 'Silver Box', 'Jackin', 'Wet Paint', 'Southside', 'Orange Juice', 'Battery Low', 'Bubble Bath', 'Pattern Three'],
    parts: (d, h) => {
      const drum = d.pick(['RolandTR909', 'RolandTR808', 'RolandTR707'])
      const beat = (struct: string) => `s("bd").bank("${drum}").distort("1:.7").struct("${struct}")${duck(0.12, 0.6, '3:6')}`
      const box = d.pick(['RolandTR909', 'RolandTR707', 'RolandTR808'])
      return {
        kick: beat('x*4'), kick2: beat(d.pick(STEADY)), fill: beat('x x x [x ~ ~ x]'), bass: acidLine(d, h, 2), bass2: acidLine(d, h, 2), hook: acidLine(d, h, 3), hook2: acidLine(d, h, 3),
        riff: `${h.chords([0, 2, 4, 6])}.struct("<[~ ~ ~ x ~ ~ x ~] [~ ~ ~ x ~ ~ ~ ~]>").stab(1600)`, soft: acidLine(d, h, 3),
        clap: `s("~ cp ~ cp").bank("${box}")`, perc: `stack(s("~ cp ~ cp").bank("${box}"), s("rim(${d.pick([3, 5, 7])},16,${d.pick([2, 6])})").bank("${box}").gain(.5).pan(.3), s("cb(3,16,6)").bank("RolandTR808").gain(.18).pan(.7))`,
        roll: `s("<sd*4 sd*4 sd*4 sd*4 sd*8 sd*8 sd*16 sd*16>").bank("${box}").gain(saw.range(.3, .9).slow(8))`,
        hats: `stack(s("[~ oh]*4").bank("${box}").decay(.13).gain(.8), ${CLOSED(d, `s("hh*16").bank("${box}").decay(.05)`)})`,
        ride: `stack(s("[~ oh]*4").bank("${box}").decay(.18), ${CLOSED(d, 's("sh*16")')})`,
        chords: `${h.chords([0, 2, 4, 6])}.pad(sine.range(500, 2600).slow(16)).phaser(.2)`, texture: `${h.chords([0, 4])}.s("wt_digital:4").unison(5).detune(.2).attack(.8).release(1).lpf(1800)`,
      }
    },
    form: clubForm,
  },
  'acid techno': {
    genre: 'acid', bpm: [138, 146], modes: ['minor', 'phrygian'], chords: PEDAL, rhythms: STABS,
    hook: ['dirt'], riff: ['dirt'], soft: ['pad'],
    words: ['Squat Party', 'Stay Up', 'Liquid Metal', 'Battery Acid', 'Corroded', 'Under The Arches', 'Red Resonance', 'Drip Feed', 'Ph Zero', 'Solvent'],
    parts: (d, h) => {
      const drum = d.pick(['s("bd:5").distort("1:.8")', 's("bd").bank("RolandTR909").distort("1.4:.7")', 's("hardkick:4").clip(.8)'])
      const beat = (struct: string) => `${drum}.struct("${struct}")${duck(0.12, 0.7, '3:6')}`
      return {
        ...technoDrums(d), kick: beat('x*4'), kick2: beat(d.pick(STEADY)), fill: beat(d.pick(FILLS)), bass: acidLine(d, h, 2), bass2: acidLine(d, h, 2), hook: acidLine(d, h, 3), hook2: acidLine(d, h, 4), riff: acidLine(d, h, 3), soft: acidLine(d, h, 3),
        chords: darkChords(d, h), texture: `s("grind").loop(1).lpf(sine.range(300, 1400).slow(16)).gain(.4)`,
      }
    },
    form: clubForm,
  },

  ...EBM,

  // ---- industrial
  'rhythmic noise': {
    genre: 'industrial', bpm: [130, 145], modes: ['phrygian', 'locrian'], chords: [[0, 0, 0, 1], [0, 0, 1, 0], [0, 0, 0, 4]], rhythms: STABS,
    hook: ['harsher', 'siren', 'dirt', 'sting'], riff: ['welding', 'dirt', 'wave'], soft: ['pad', 'wave'],
    words: ['Scrapyard', 'Power Station', 'Boiler Room', 'Smelter', 'Crane Collapse', 'Emergency Stop', 'Furnace', 'Slag', 'Conveyor', 'Asbestos'],
    parts: (d, h) => {
      const junk = (n: number) => d.pick([`s("clang(${n},16,3)").speed(rand.range(.4, 1)).pan(rand.range(.1, .9)).gain(.4)`, `s("misc:4(${n},16,1)").speed("<.8 .6>").pan(sine.range(.2, .8).fast(2)).gain(.6)`, `s("metal:<0 1 3>(${n},16,2)").speed(".8").pan(rand.range(.2, .8)).gain(.35)`])
      const snare = d.pick(['[gsnare:1,sd:3]', '[sd:3,metal:3]', 'sd:4'])
      return {
        kick: brokenKick(d, h, d.pick([5, 6])), kick2: brokenKick(d, h, d.pick([5, 6])), fill: `note("${h.tonic()}").struct("${d.pick(FILLS)}").s("hardkick:6").clip(.9)`,
        bass: `stack(\n  note("${h.tonic()}*4").s("rumble:1").clip(1),\n  note("${h.roots()}").struct("[~ x x x]*4").s("reese:1").begin(rand.range(0, .6)).clip(.7).lpf(sine.range(300, 1500).slow(16)).gain(.6)\n)`,
        bass2: `note("${h.roots()}").struct("${d.pick(['x*16', '[~ x ~ x]*4', '[x ~ x x]*4'])}").s("growl:${d.pick([1, 2])}").begin(tri.range(0, .7).slow(4)).clip(.8).gain("[.3 .8 .6 .9]*4").lpf(3000)`,
        hook: `${h.chords(d.pick([[0, 1, 4], [0, 4, 8], [0, 3, 4]]))}.struct("<${d.pick(['[x ~ ~ x ~ ~ x ~] [~ ~ x ~ ~ x ~ x]', '[x ~ x ~ ~ ~ x ~] [x ~ x ~ ~ x ~ ~]'])}>").stab(sine.range(400, 2600).slow(8)).distort("1:.6").delay(.4).delaytime(.317).delayfeedback(.55)`,
        clap: `s("~ ${snare} ~ ${snare}").distort("1:.7")`, perc: `stack(\n  s("~ ${snare} ~ ${snare}"),\n  ${junk(d.pick([5, 7, 9]))},\n  ${junk(d.pick([3, 5]))}\n)`, roll: snareRoll('sd:4'),
        hats: `stack(\n  s("white*16").decay("[.02 .02 .08 .02]*4").sustain(0).hpf(6000).gain("[.4 .25 .8 .3]*4"),\n  s("[~ oh:2]*4").decay(.18).gain(.8)\n)`,
        ride: `stack(s("[~ oh:3]*4").decay(.16), ${CLOSED(d, 's("hh:4*16")')}, s("metal:2(5,16,1)").gain(.12).pan(rand))`,
        chords: `${h.chords([0, 1, 4])}.pad(sine.range(300, 1500).slow(16)).distort("1:.5")`, texture: `s("grind:${d.pick([0, 1])}").loop(1).lpf(sine.range(400, 2600).slow(16)).tremolosync(${d.pick([4, 8, 16])}).tremolodepth(.7)`,
      }
    },
    form: clubForm,
  },
  'industrial rock': {
    genre: 'industrial', bpm: [104, 122], modes: ['minor', 'phrygian', 'locrian'], chords: [[0, 0, 5, 1], [0, 0, 3, 5], [0, 1, 0, 6], [0, 0, 6, 5]], rhythms: [...HALF_TIME, [2, 2, -4, 2, 2, -4], [3, 3, 2, 4, 4]],
    hook: ['wave', 'harsher', 'shout', 'dirt', 'siren'], riff: ['dirt', 'shout'], soft: ['glass', 'pad', 'bell'],
    words: ['Rust Belt', 'Static Prayer', 'Teeth', 'Machine Gospel', 'Burnt Wire', 'Hollow Point', 'Wire Mother', 'Grease', 'Black Tooth', 'Broken Idol'],
    parts: (d, h) => {
      const power = (struct: string) => `${h.chords([0, 4], 2)}.struct("${struct}").s("${d.pick(['grit', 'hate', 'drill'])}").clip(.9).release(.03).distort("2.5:.4").lpf(3600).hpf(90)`
      const chug = d.pick(['[x x ~ x] [x ~ x ~] [x x ~ x] [~ x x ~]', '[x ~ x x] [~ x x ~] [x ~ x x] [x ~ ~ ~]', '[x x x ~] [x x x ~] [x ~ x ~] [x x ~ ~]'])
      const drum = (struct: string) => `note("${h.tonic()}").struct("${struct}").s("hardkick:5").clip(.9)${duck(0.12, 0.6)}`
      return {
        kick: drum(d.pick(['[x ~] [~ ~] [x x] [~ ~]', '[x ~ ~ x] ~ [x ~ x ~] ~', 'x ~ [~ x] ~'])), kick2: drum(d.pick(['x*4', '[x ~] [x ~] [x x] [x ~]'])), fill: drum('x x*2 x*2 x*4'),
        bass: power(chug), bass2: power('x*8'), clap: `s("~ [sd:3,gsnare:1] ~ [sd:3,gsnare:1]").distort("1:.6")`, roll: snareRoll('sd:4'),
        hats: `s("${d.pick(['hh:4*8', 'metal:2*8', 'hh:4*16'])}").gain("[.8 .4]*4")`, ride: `stack(s("oh:3*4").decay(.2), s("clang:2(5,16,2)").gain(.3))`,
        chords: `${h.chords([0, 2, 4])}.pad(sine.range(400, 1800).slow(16)).distort("1:.6")`,
      }
    },
    form: songForm,
  },

  // ---- electropop
  synthpop: {
    genre: 'electropop', bpm: [108, 122], modes: ['major', 'minor', 'dorian', 'mixolydian'],
    chords: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 0, 5], [0, 2, 3, 4], [0, 3, 5, 4], [3, 0, 4, 5]], rhythms: [...SYNCOPATED, ...HALF_TIME, [-2, 2, 4, 2, 2, 4], [2, 2, 4, 2, 2, 4]],
    hook: ['retro', 'pwm', 'jupiter', 'softsaw', 'glass', 'singer', 'brass', 'whistle'], riff: ['pwm', 'pluck', 'buzz', 'glass'], soft: ['jupiter', 'glass', 'pluck', 'singer', 'bell'],
    words: ['Telephone', 'Plastic Heart', 'Weekend Robot', 'Polaroid', 'Vacuum Love', 'City Lights Off', 'Hairspray', 'Answering Machine', 'Pink Cassette', 'Your New Number'],
    parts: (d, h) => {
      const box = d.pick(['LinnDrum', 'OberheimDMX', 'RolandTR707', 'EmuSP12'])
      const beat = (struct: string) => `s("bd").bank("${box}").struct("${struct}")${duck(0.14, 0.5)}`
      const low = d.pick(['lately', 'juno', 'moog', 'indie', 'boog'])
      const octaves = d.pick(['[0 7]*8', '[0 0 7 0]*4', '[0 7 0 7 0 7 7 0]*2'])
      const bass = (rhythm: string) => `note("${h.roots()}").struct("${rhythm}")`
      return {
        kick: beat(d.pick(['x*4', 'x ~ [x x] ~', '[x ~ ~ x] ~ [~ x] ~'])), kick2: beat('x*4'), fill: beat('x x x*2 x'),
        bass: `${bass(d.pick(['x*8', '[x ~ x x]*4', '[x ~ ~ x] [~ x x ~] [x ~ ~ x] [~ x x ~]']))}.s("${low}").postgain(1.7).clip(.8).release(.03).lpf(2400)`,
        bass2: `${bass('x*16')}.add(note("${octaves.replaceAll('7', '12')}")).s("${low}").postgain(1.7).clip(.7).release(.02).lpf(3200)`,
        riff: `${h.arp(d.pick([[0, 4, 7, 4], [0, 2, 4, 7, 9, 7, 4, 2], [7, 4, 2, 4], [0, 7, 4, 7]]), 4)}.${d.pick(['pluck(sine.range(900, 3500).slow(16))', 's("manmachine").release(.05).delay(.3).delaytime(.375)', 's("fmpluck").release(.1).delay(.2).delaytime(.375)'])}`,
        chords: d.pick([`${h.chords([0, 2, 4, 7])}.pad(sine.range(900, 3200).slow(16)).attack(.1)`, `${h.chords([0, 2, 4, 6])}.struct("${d.pick(['[~ x]*4', 'x ~ [~ x] ~', '[x ~ ~ x] [~ ~ x ~] [x ~ ~ x] ~'])}").stab(2200).delay(.2)`]),
        clap: d.pick([`s("~ [sd,cp] ~ [sd,cp]").bank("${box === 'EmuSP12' ? 'LinnDrum' : box}")`, `s("~ gsnare ~ gsnare")`, `stack(s("~ sd ~ sd").bank("${box}"), s("<~!3 [~ ~ ht mt]>").gain(.6))`]),
        roll: `s("<cp*4 cp*4 cp*4 cp*4 cp*8 cp*8 cp*8 cp*16>").gain(saw.range(.25, .8).slow(8))`,
        hats: `s("${d.pick(['hh*8', 'hh hh hh oh hh hh hh oh', '[~ hh]*4', 'hh*16'])}").bank("${box}").gain("[.8 .45]*4")`, ride: `stack(s("[~ oh]*4").bank("${box}").decay(.15), s("sh*16").gain("[.3 .5 .8 .5]*4").pan(.6))`,
      }
    },
    form: songForm,
  },
  electroclash: {
    genre: 'electropop', bpm: [122, 130], modes: ['minor', 'dorian', 'phrygian'],
    chords: [[0, 0, 0, 6], [0, 0, 5, 6], [0, 2, 0, 6], [0, 0, 3, 5]], rhythms: [[2, 2, -4, 2, 2, -4], [3, 3, 2, 3, 3, 2], [2, 1, 1, 2, 2, 4, 4], [4, 4, -4, 2, 2], [2, -2, 2, 2, 2, -2, 4]],
    hook: ['retro', 'pwm', 'buzz', 'dirt', 'singer', 'hollow'], riff: ['welding', 'dirt', 'buzz', 'wave'], soft: ['buzz', 'glass', 'singer'],
    words: ['Lipstick Riot', 'Cheap Champagne', 'Guest List', 'Fake Fur', 'Bathroom Mirror', 'Bored Model', 'Platform Shoes', 'Cash Only', 'Flash Photo', 'Rude Boots'],
    parts: (d, h) => {
      const box = d.pick(['RolandTR808', 'RolandTR606', 'OberheimDMX'])
      const drum = d.pick(['bd:1', 'bd:5']), low = d.pick(['indie', 'grit', 'cabinet', 'xox', 'drill'])
      const beat = (struct: string) => `s("${drum}").struct("${struct}")${duck(0.12, 0.5, '3:6')}`
      const line = () => `${h.line({ pool: d.pick([[0, 0, 7], [0, 7, 6], [0, 0, 7, 2]]), density: d.pick([0.6, 0.8]), octave: 2 })}.s("${low}").postgain(1.7).clip(.7).release(.02).lpf(sine.range(900, 4000).slow(16)).distort("1.2:.6")`
      return {
        kick: beat('x*4'), kick2: beat(d.pick(STEADY)), fill: beat('x x x*2 x*2'), bass: line(), bass2: line(),
        clap: `s("~ cp ~ ${d.pick(['cp', '[cp cp]', 'cp'])}").bank("${box === 'RolandTR606' ? 'RolandTR808' : box}")`, roll: `s("<cp*4 cp*4 cp*4 cp*4 cp*8 cp*8 cp*8 cp*16>").gain(saw.range(.25, .8).slow(8))`,
        hats: `s("${d.pick(['hh*16', '[~ oh]*4', 'hh hh oh hh hh hh oh hh'])}").bank("${box}").gain("[.8 .4]*4")`, ride: `stack(s("[~ oh]*4").bank("${box}").decay(.14), ${CLOSED(d, `s("hh*16").bank("${box}")`)})`,
        chords: `${h.chords([0, 2, 4])}.struct("${d.pick(['x*8', '[x ~ ~ x ~ ~ x ~]', '[~ x]*4'])}").stab(sine.range(900, 2600).slow(16))`,
      }
    },
    form: songForm,
  },

  // ---- chiptune
  platformer: {
    genre: 'chiptune', bpm: [130, 156], modes: ['major', 'mixolydian', 'dorian'],
    chords: [[0, 4, 5, 3], [0, 3, 4, 0], [0, 5, 3, 4], [3, 4, 2, 5], [0, 2, 3, 4], [0, 6, 3, 0]], rhythms: [...SYNCOPATED, [2, 2, 2, 2, 4, 4], [1, 1, 2, 2, 2, 1, 1, 2, 2, 2], [2, 1, 1, 2, 2, 4, 4]],
    hook: ['thin', 'twin', 'round', 'cartridge'], riff: ['slide', 'thin', 'cartridge'], soft: ['flute', 'round', 'twin'],
    words: ['Level One', 'Extra Life', 'Coin Rain', 'Cloud Castle', 'Double Jump', 'Warp Pipe', 'Bonus Stage', 'Pixel Picnic', 'High Score', 'Save Point'],
    parts: (d, h) => ({
      ...chipDrums(d), chords: chipChords(d, h),
      bass: `note("${h.roots(2)}").struct("${d.pick(['[x ~ x x]*4', 'x*8', '[x ~ ~ x] [~ x x ~] [x ~ ~ x] [~ x x ~]'])}").add(note("${d.pick(['[0 12]*4', '0', '<0 0 0 12>*8'])}")).s("triangle").decay(.16).sustain(.6).release(.01).postgain(1.8)`,
      bass2: `note("${h.roots(2)}").struct("x*16").add(note("[0 0 12 0]*4")).s("triangle").decay(.1).sustain(.5).release(.01).postgain(1.8)`,
    }),
    form: songForm,
  },
  'boss fight': {
    genre: 'chiptune', bpm: [156, 176], modes: ['harmonic minor', 'phrygian dominant', 'minor'],
    chords: [[0, 5, 6, 4], [0, 0, 1, 4], [0, 6, 5, 4], [0, 3, 5, 4], [0, 0, 5, 6]], rhythms: [[1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 2, 2], [2, 2, 2, 2, 2, 2, 2, 2], [3, 3, 2, 3, 3, 2], [2, 1, 1, 2, 1, 1, 4, 4], [6, 6, 4]],
    hook: ['thin', 'slide', 'twin', 'cartridge'], riff: ['slide', 'cartridge', 'thin'], soft: ['round', 'flute', 'twin'],
    words: ['Final Form', 'Lava Room', 'Dark Castle', 'One Heart Left', 'Rage Mode', 'Spike Pit', 'Dragon Bytes', 'Game Over Man', 'Timer Low', 'Bone Dungeon'],
    parts: (d, h) => ({
      ...chipDrums(d), chords: chipChords(d, h),
      bass: `note("${h.roots(2)}").struct("x*16").add(note("${d.pick(['[0 0 12 0]*4', '[0 12]*8', '0'])}")).s("triangle").decay(.1).sustain(.6).release(.01).postgain(1.8)`,
      bass2: `${h.line({ pool: [0, 0, 7, 4], density: 0.9, octave: 2 })}.s("pulse").pw(.25).decay(.09).sustain(.4).release(.01).lpf(1800)`,
    }),
    form: (d) => danceForm(d, 0.5),
  },
} satisfies Record<string, StyleSpec>
/** Which recordings play the stabs, beds, sequences and rolling basses of a genre. */
type Role = 'stab' | 'pad' | 'pluck' | 'roll' | 'anthem'
const BEDS = ['choir', 'junostrings', 'oberheim', 'polymoog', 'prophet']
const HARD: Record<Role, string[]> = { stab: ['ravekeys', 'jp8k', 'viva', 'orchhit', 'tropics'], pad: BEDS, pluck: ['syncpluck', 'anjuna', 'millennium', 'chonk'], roll: ['boog', 'staccato', 'shock'], anthem: ['jp8k', 'saws96', 'swarm'] }
const CLUB: Record<Role, string[]> = { ...HARD, stab: ['jupiter', 'chonk', 'syncpluck', 'polymoog', 'prophet', 'daft'], pluck: ['syncpluck', 'chonk', 'daft', 'fmpluck'], roll: ['boog', 'moog', 'cabinet', 'shock'] }
const POP: Record<Role, string[]> = { ...HARD, stab: ['jupiter', 'brass80', 'jump', 'ravekeys', 'oberheim'], pluck: ['syncpluck', 'anjuna', 'daft', 'fmpluck'], roll: ['moog', 'juno', 'lately'] }
const BAND: Record<GenreId, Record<Role, string[]>> = { electropop: POP, ebm: CLUB, techno: CLUB, acid: CLUB, industrial: CLUB, hardtechno: HARD, hardstyle: HARD, gabber: HARD, chiptune: POP }
/** Gives every track its own band: one recording per role, the same in all its parts. */
export function hire(d: Dice, genre: GenreId, parts: Track['parts']): Track['parts'] {
  const band = Object.fromEntries(Object.entries(BAND[genre]).map(([role, names]) => [role, d.pick(names)]))
  return Object.fromEntries(Object.entries(parts).map(([slot, code]) => [slot, code.replace(/\.(stab|pad|pluck|roll|anthem)\((?!')/g, (_, role) => `.${role}('${band[role]}', `)]))
}

export type Style = keyof typeof STYLES
export const STYLE_NAMES = Object.keys(STYLES) as Style[]
