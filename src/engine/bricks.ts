// What several styles are built from: forms, fills, rhythms, drums and beds.
import type { Scene, Slot, Track } from './track'
import type { Dice, Harmony } from './theory'
import type { Part } from './types'
import { VOICE_OF } from './track'

export const scene = (section: Part, play: string, end?: Scene['end']): Scene => ({
  section, end,
  layers: Object.fromEntries((play.split(' ') as Slot[]).map((slot) => [VOICE_OF[slot], slot])),
})

export const duck = (seconds: number, depth = 1, targets = '2:3:6') => `.duck("${targets}").duckattack(${seconds}).duckdepth(${depth})`
export const FILLS = ['x x x*2 x*4', 'x x*2 x*2 x*4', 'x x x*3 x*3', 'x ~ x*2 x*4', '[x ~ ~ x] [~ ~ x ~] x*2 x*4', 'x*3 x*3 x*3 x*4']
export const STEADY = ['<x*4!3 [x x x [x ~ ~ x]]>', '<x*4!7 [x x x ~]>', '<x*4!3 [x x x x*2]>', '<x*4!7 [x x x*2 x*2]>']
export const snareRoll = (sound = 'sd:3') => `s("<[${sound}*4]!4 [${sound}*8]!2 [${sound}*16] [${sound}*32]>").gain(saw.range(.35, 1).slow(8)).hpf(saw.range(150, 1200).slow(8))`

export const brightChords = (d: Dice, h: Harmony) => {
  const N = h.chords(d.pick([[0, 2, 4, 7], [0, 4, 7, 9], [0, 2, 4, 6]]))
  return d.pick([
    `${N}.pad(saw.range(700, 4500).slow(16)).attack(.06).release(.5)`,
    `${N}.anthem(saw.range(500, 4000).slow(16)).attack(.05).sustain(.8).tremolosync(8).tremolodepth(.75)`,
    `${N}.struct("<[x ~ x x ~ x x ~] [x ~ x x ~ x ~ x]>").stab(saw.range(600, 3500).slow(16)).delay(.4)`,
    `${N}.layer(x=>x.pad(saw.range(600, 3000).slow(16)), x=>x.add(note(12)).s("triangle").fmi(1).fmh(2).decay(.8).sustain(.2).release(.6).gain(.5))`,
  ])
}
export const darkChords = (d: Dice, h: Harmony) => {
  const N = h.chords([0, 2, 4])
  return d.pick([
    `${N}.pad(saw.range(400, 2600).slow(16)).attack(.2).release(.8).phaser(.2)`,
    `${N}.s("reese:1").loop(1).attack(.4).release(.8).lpf(saw.range(300, 2400).slow(16)).postgain(.35)`,
    `${N}.s("hoover:0").attack(.1).clip(1).lpf(saw.range(500, 3500).slow(16)).postgain(.3)`,
  ])
}

/** Break, build, drop, twice. Around 112 bars, never quite the same road. */
export const danceForm = (d: Dice, daring = 0): Scene[] => {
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
  const build = scene('build', 'chords soft roll', 'hole')
  const first = [scene('drop', 'kick bass hook clap', 'fill'), scene('drop', 'kick bass hook clap hats', 'hole')]
  // The part without the tune: kick and riff alone, so the tune is missed.
  const middle = d.pick([
    [scene('groove', 'kick2 bass riff clap', 'fill'), scene('groove', 'kick2 bass riff hats clap', 'hole')],
    [scene('groove', 'kick2 bass clap ride', 'fill'), scene('groove', 'kick2 bass riff clap ride', 'hole')],
  ])
  const last = [scene('drop', 'kick bass hook2 clap hats', 'fill'), scene('drop', 'kick2 bass hook2 clap ride', 'fill')]
  const out = scene('groove', 'kick2 bass hats clap', 'hole')
  // Some tracks throw the first drop without asking.
  return d.chance(daring)
    ? [...intro, ...first, ...middle, ...pause, build, ...last, out]
    : [...intro, ...pause, build, ...first, ...middle, scene('break', d.pick(['chords soft', 'chords hook'])), build, ...last, out]
}

/** Machines come in one by one, one hole in the middle, no big theatre. */
export const clubForm = (d: Dice): Scene[] => [
  ...d.pick([
    [scene('intro', 'kick bass'), scene('groove', 'kick bass hats'), scene('groove', 'kick bass hats clap', 'hole')],
    [scene('intro', 'kick bass hats'), scene('groove', 'kick bass hats clap'), scene('groove', 'kick bass hats perc', 'fill')],
    [scene('intro', 'kick bass perc'), scene('groove', 'kick bass perc hats', 'fill')],
  ]),
  scene('peak', 'kick bass hats clap riff'), scene('peak', 'kick2 bass hats perc riff', 'hole'),
  ...d.pick([
    [scene('break', 'chords soft hats'), scene('build', 'chords soft hats perc', 'hole')],
    [scene('break', 'texture soft'), scene('build', 'texture soft roll', 'hole')],
    [scene('build', 'bass soft perc', 'hole')],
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
export const songForm = (d: Dice): Scene[] => {
  const verse = [scene('groove', 'kick bass soft clap', 'hole'), scene('groove', 'kick bass soft clap hats', 'fill')]
  const chorus = (tune: string) => [scene('drop', `kick2 bass2 ${tune} clap hats chords`, 'fill'), scene('drop', `kick2 bass2 ${tune} clap ride chords`, 'hole')]
  return [
    d.pick([scene('intro', 'kick bass riff'), scene('intro', 'kick riff hats chords'), scene('intro', 'kick bass hook clap')]),
    ...verse,
    scene('build', 'chords riff roll', 'hole'),
    ...chorus('hook'),
    scene('groove', 'kick bass riff clap', 'fill'),
    ...(d.chance(0.6) ? [verse[1]] : []),
    ...d.pick([[scene('break', 'chords soft')], [scene('break', 'chords'), scene('break', 'chords soft hats')]]),
    scene('build', 'chords riff roll', 'hole'),
    ...chorus('hook2'),
    scene('groove', 'kick bass riff hats', 'hole'),
  ]
}

// ---- rhythm and harmony shared by several styles

export const HALF_TIME = [[4, 4, 4, 4], [6, 6, 4], [3, 3, 2, 4, 4], [8, 4, 4], [6, 2, 4, 4], [-4, 4, 4, 4]]
export const SYNCOPATED = [[3, 3, 2, 3, 3, 2], [2, 2, 2, 2, 2, 2, 2, 2], [4, 2, 2, 4, 4], [3, 3, 2, 4, 4], [3, 3, 3, 3, 4], [4, 4, 2, 2, 2, 2], [3, 1, 2, 2, 3, 1, 2, 2], [-2, 2, 2, 2, 4, 2, 2]]
export const STABS = [[3, -3, 2, -8], [-4, 2, -2, 3, -5], [2, -4, 2, -8], [-6, 2, -4, 2, -2], [3, 3, -10], [-2, 2, -4, 2, 2, -4]]
export const PEDAL = [[0, 0, 0, 0], [0, 0, 0, 1], [0, 0, 0, 6], [0, 0, 5, 6], [0, 0, 2, 0]]

export const RIDE_909 = 's("rd*8").bank("RolandTR909").decay(.25).gain("[.3 .6]*4")'
export const CLOSED = (d: Dice, sound: string) => `${sound}.gain("[${d.pick(['.25 .5 .15 .55', '.4 .2 .7 .3', '.3 .6 .9 .5', '.2 .4 .8 .3'])}]*4").pan(sine.range(.35, .65).fast(3))`

export const technoDrums = (d: Dice): Track['parts'] => {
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

/** For music that rolls instead of exploding: the band comes in, plays, steps back once and returns. The backbeat is always there. */
export const grooveForm = (d: Dice): Scene[] => [
  ...d.pick([
    [scene('intro', 'kick clap hats'), scene('groove', 'kick bass clap hats')],
    [scene('intro', 'riff hats'), scene('groove', 'kick bass clap riff', 'hole')],
    [scene('intro', 'kick clap riff'), scene('groove', 'kick bass clap riff hats', 'fill')],
  ]),
  scene('drop', 'kick bass clap hats hook'), scene('drop', 'kick2 bass clap hats hook', 'fill'),
  scene('groove', 'kick bass2 clap hats riff', 'hole'),
  ...d.pick([[scene('break', 'chords soft')], [scene('break', 'soft hats'), scene('break', 'chords soft hats')], [scene('break', 'bass clap soft')]]),
  scene('groove', 'kick bass clap ride', 'fill'),
  scene('drop', 'kick bass2 clap hats hook2'), scene('drop', 'kick2 bass2 clap ride hook2 chords', 'fill'),
  scene('groove', 'kick2 bass clap ride riff', 'hole'),
  scene('groove', 'kick bass clap hats'),
]
/** Sixteenths that lean back. 0 is straight, .2 is the MPC at 60 %, .36 is UK garage. For short notes only. */
export const swing = (amount: number) => `.swingBy(${amount}, 8)`
/**
 * A bass line somebody could play: one bar of sixteenths in semitones above the chord, by hand
 * because dice do not groove. More bars take turns.
 */
export const played = (roots: string, bars: string[]) => {
  const all = (turn: (step: string) => string) => `<${bars.map((bar) => `[${bar.split(' ').map(turn).join(' ')}]`).join(' ')}>`
  return `note("${roots}").struct("${all((s) => (s === '~' ? s : 'x'))}").add(note("${all((s) => (s === '~' ? '0' : s))}"))`
}
