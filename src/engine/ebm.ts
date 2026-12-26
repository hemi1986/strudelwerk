// Electronic body music. One sequencer, one drummer, one voice that shouts.
// The rules: the riff is one bar long and stays on its root, it is moved as a whole or not at
// all. No chords, no pads, no tune, no risers, no sidechain, hardly any room.
import type { StyleSpec } from './styles'
import type { Dice, Harmony } from './theory'
import { VOICE_OF, type Scene, type Slot, type Track } from './track'
import type { Part } from './types'

/** One bar of sixteenths in semitones above the root. Written by hand: dice do not groove. */
const ROLLING = [
  '0 0 12 0 0 12 0 0 12 0 0 12 0 0 10 12',
  '0 0 0 12 0 0 0 12 0 0 0 12 0 0 10 0',
  '0 0 12 0 0 0 12 0 0 0 12 0 3 0 12 0',
  '0 12 0 0 12 0 0 12 0 12 0 0 10 0 12 0',
  '0 0 0 0 12 0 0 0 0 0 12 0 0 1 0 0',
  '0 0 7 0 0 0 12 0 0 0 7 0 0 10 12 0',
]
const STOMPING = [
  '0 ~ 0 0 ~ 0 12 ~ 0 ~ 0 0 ~ 0 10 ~',
  '0 ~ 0 12 ~ 0 0 ~ 0 ~ 0 12 ~ 0 3 0',
  '0 0 ~ 0 ~ 0 12 ~ 0 0 ~ 0 ~ 12 10 ~',
  '0 ~ ~ 0 0 ~ 12 ~ 0 ~ ~ 0 3 ~ 0 ~',
  '0 0 ~ 12 0 ~ 0 0 ~ 0 12 ~ 0 ~ 1 0',
  '~ 0 0 12 ~ 0 0 12 ~ 0 0 12 ~ 0 10 12',
]
const WALKING = [
  '0 ~ 0 ~ 3 ~ 0 ~ 5 ~ 3 ~ 0 ~ 10 ~',
  '0 0 ~ 3 ~ 0 5 ~ 0 0 ~ 3 ~ 5 3 ~',
  '0 ~ 12 ~ 0 ~ 10 0 ~ 0 12 ~ 7 ~ 10 ~',
  '0 0 3 0 0 0 5 0 0 0 3 0 6 5 3 0',
  '0 ~ 0 3 ~ 0 ~ 5 0 ~ 0 3 ~ 6 5 3',
]
/** How the last bar of four may end. */
const ENDINGS = ['0 0 3 0', '12 10 12 0', '0 3 5 3', '12 ~ 10 ~', '0 1 0 1', '10 ~ 12 12']
/** Where the whole riff goes for the second half, in semitones per bar. */
const MOVES = [[3, 3, 3, 0], [5, 5, 3, 3], [-2, -2, 0, 0], [3, 3, 5, 5], [0, 0, 3, 5], [1, 1, 0, 0]]

const lift = (bar: string, by: number) => bar.split(' ').map((s) => (s === '~' ? s : String(Number(s) + by))).join(' ')

function sequence(d: Dice, h: Harmony, riffs: string[]) {
  const riff = d.pick(riffs)
  const turn = [...riff.split(' ').slice(0, 12), ...d.pick(ENDINGS).split(' ')].join(' ')
  // The machine's accents: the first step and every note that leaves the root.
  const accents = riff.split(' ').map((s, i) => (i === 0 || (s !== '0' && s !== '~') ? 1 : i % 4 === 0 ? 0.85 : 0.6)).join(' ')
  const moved = d.pick(MOVES).map((by) => lift(riff, by))
  return { main: h.riff([riff, riff, riff, turn], 2), moved: h.riff(moved, 2), accents }
}

/** One recorded bass machine. Accents are louder and open the filter, the way a sequencer row does. */
const machine = (name: string, dirt: string) => (N: string, a: string, sweep: string) =>
  `${N}.s("${name}").velocity("${a}").clip(.75).release(.015).lpf(${sweep}).lpq(2).lpenv("${a}".mul(2)).lpd(.09).lps(.2).distort("${dirt}").postgain(1.5)`
/** Two machines on one sequence: weight from the first, teeth from the second. */
const pair = (weight: string, teeth: string) => (N: string, a: string, sweep: string) => `${N}.velocity("${a}").layer(
  x=>x.s("${weight}").clip(.7).lpf(900).gain(.9),
  x=>x.s("${teeth}").clip(.6).hpf(160).lpf(${sweep}).lpq(3).lpenv(2).lpd(.07).lps(.1).distort("1.4:.6").gain(.7)
).release(.015).postgain(1.5)`
const VOICES = {
  /** One small grey synth doubled with a hard FM sound. */
  grey: [pair('boog', 'ancient'), pair('boog', 'steel'), pair('staccato', 'grit'), machine('boog', '1.6:.6')],
  /** Semi-modular: nasal, resonant, close to breaking. */
  patchbay: [machine('drill', '1.8:.5'), machine('grit', '1.4:.6'), machine('xox', '1.6:.5'), pair('moog', 'drill')],
  /** Digital: harder edge. */
  steel: [pair('body', 'steel'), pair('lately', 'fmdirt'), machine('shock', '1.4:.6'), pair('staccato', 'hate')],
}
const SWEEPS = ['sine.range(900, 3500).slow(16)', 'tri.range(700, 5000).slow(32)', '1800', 'saw.range(800, 4500).slow(32)']

const scene = (section: Part, play: string, end?: Scene['end']): Scene => ({
  section, end, layers: Object.fromEntries((play.split(' ') as Slot[]).map((slot) => [VOICE_OF[slot], slot])),
})
/** The sequencer runs, the drummer comes in. Breaks take something away, nothing ever builds up. */
const bodyForm = (d: Dice): Scene[] => [
  ...d.pick([
    [scene('intro', 'bass'), scene('groove', 'kick bass clap')],
    [scene('intro', 'kick bass'), scene('groove', 'kick bass clap hats')],
    [scene('intro', 'perc kick'), scene('groove', 'kick bass perc')],
  ]),
  scene('drop', 'kick bass clap hats hook'), scene('drop', 'kick bass perc hats hook', 'hole'),
  scene('peak', 'kick2 bass2 perc hats'), scene('groove', 'kick bass clap hats riff', 'fill'),
  ...d.pick([
    [scene('break', 'perc hook')], [scene('break', 'bass clap')], [scene('break', 'bass'), scene('break', 'bass perc hook')], [scene('break', 'kick perc')],
  ]),
  scene('drop', 'kick bass perc ride hook'), scene('drop', 'kick2 bass perc ride hook2', 'hole'),
  scene('peak', 'kick2 bass2 perc ride riff'), scene('drop', 'kick2 bass perc ride hook2 ', 'fill'),
  d.pick([scene('groove', 'kick bass'), scene('groove', 'kick perc'), scene('groove', 'bass clap')]),
]

/** Short commands with plenty of room around them. */
const chant = (d: Dice, busy = false) => {
  const calls = busy
    ? ['<[x ~ ~ x ~ ~ x ~] [~ ~ x ~ x ~ ~ ~]>', '<[~ ~ ~ ~ x ~ x ~] [x ~ x ~ x ~ ~ ~]>', '[~ x]*4']
    : ['<[~ ~ ~ ~ ~ ~ x ~] [~ ~ x ~ ~ ~ ~ ~]>', '<[x ~ ~ ~ ~ ~ ~ ~] [~ ~ ~ ~ x ~ x ~]>', '<[~ ~ x ~ ~ ~ x ~]!3 [~ ~ x x ~ ~ x ~]>', '<[x ~ ~ ~ x ~ ~ ~] ~>']
  return `s("${d.pick(['shout:0', 'shout:<0 1>', 'shout:<0 2 0 1>', 'shout:<2 1>', 'shout:1'])}").struct("${d.pick(calls)}").delay(.22).delaytime(.12).delayfeedback(.15)`
}

const TOMS = ['<[~ ~ ~ ~ ~ ~ ht mt]!3 [ht ht mt mt lt lt lt lt]>', '[~ ~ lt ~ ~ lt mt ~]', '[lt ~ ~ lt ~ ~ lt ~] [~ ~ mt ~ ~ mt ~ ht]', '<[~ lt]*4 [lt lt mt lt ht lt mt lt]>', '[~ ~ ~ lt] [~ ~ ~ lt] [~ ~ mt lt] [~ ht ~ lt]']
const IRON = ['metal(3,16,6)', 'metal:1(3,8,1)', 'clang:2(5,16,2)', '<~ metal>', 'metal:<0 1>(5,16,3)', 'cb(3,16,4)']

const spec = (s: Partial<StyleSpec> & Pick<StyleSpec, 'bpm' | 'words' | 'parts'>): StyleSpec => ({
  genre: 'ebm', modes: ['minor', 'phrygian'], chords: [[0, 0, 0, 0]], rhythms: [[4, 4, 4, 4]], hook: ['buzz'], riff: ['buzz'], soft: ['buzz'], form: bodyForm, ...s,
})
const kit = (bank: string) => (bank ? `.bank("${bank}")` : '')
const kicks = (drum: string, extra: string[]): Track['parts'] => ({
  kick: `${drum}.struct("x*4")`, kick2: `${drum}.struct("${extra[0]}")`, fill: `${drum}.struct("${extra[1]}")`,
})

export const EBM = {
  /** Two men, a sequencer and a real drum kit. */
  'sequencer punk': spec({
    bpm: [126, 142],
    words: ['Tanz', 'Schweiss', 'Kopf Ab', 'Zwei Mann', 'Kein Wort', 'Nackt', 'Faust', 'Knall', 'Lederjacke', 'Links Rechts'],
    parts: (d, h) => {
      const { main, moved, accents } = sequence(d, h, [...WALKING, ...STOMPING])
      const synth = d.pick(VOICES.patchbay)
      const sweep = d.pick(SWEEPS)
      return {
        ...kicks('s("bd:0")', [d.pick(['<x*4!3 [x x x [x x]]>', '[x ~ ~ x] x [x ~ ~ x] x', '[x x] x [x x] x']), 'x x x [x x]']),
        bass: synth(main, accents, sweep), bass2: synth(moved, accents, sweep),
        clap: `s("~ sd ~ sd")`, perc: `stack(s("~ sd ~ <sd sd sd [sd sd]>"), s("${d.pick(TOMS)}").gain(.8))`,
        hats: `s("${d.pick(['hh*8', '[hh hh oh hh]*2', '[~ oh]*4'])}").decay(.09).gain("[.9 .5]*4")`, ride: `s("${d.pick(['hh*16', '[hh hh oh hh]*2'])}").gain("[.9 .4 .6 .4]*4").decay(.1)`,
        hook: chant(d), hook2: chant(d, true), riff: `s("${d.pick(['cp(3,8,2)', 'cp*8', 'rim(5,16,2)'])}").gain(.5).delay(.2).delaytime(.12)`,
      }
    },
  }),
  /** The Essex and Brussels school: rolling bass, toms and scrap metal up front. */
  'body music': spec({
    bpm: [118, 132],
    words: ['Muscle', 'Work Order', 'Steel Toe', 'Discipline', 'Assembly Line', 'Sweat Index', 'Head Cut', 'Marching Boots', 'Obey', 'Iron Will'],
    parts: (d, h) => {
      const { main, moved, accents } = sequence(d, h, [...ROLLING, ...STOMPING])
      const synth = d.pick(VOICES.grey)
      const sweep = d.pick(SWEEPS), bank = d.pick(['LinnDrum', 'RolandTR707', 'OberheimDMX'])
      const iron = d.pick(IRON)
      return {
        ...kicks(`s("bd")${kit(bank)}.distort("1.2:.7")`, [d.pick(['<x*4!3 [x x x [x ~ x ~]]>', '[x ~] [x ~ ~ x] [x ~] [x ~]', 'x*4']), 'x x [x x] [x x x x]']),
        bass: synth(main, accents, sweep), bass2: synth(moved, accents, sweep),
        clap: `s("~ [gsnare,cp] ~ [gsnare,cp]")`, perc: `stack(\n  s("~ [gsnare,cp] ~ [gsnare,cp]"),\n  s("${d.pick(TOMS)}")${kit('LinnDrum')}.gain(.9),\n  s("${iron}").gain(.35).pan(.35)\n)`,
        hats: `s("${d.pick(['hh*8', 'hh*16', '[~ hh]*4'])}")${kit(bank)}.gain("[.8 .4]*4")`, ride: `s("[hh hh oh hh]*4")${kit(bank)}.gain("[.8 .4 .7 .4]*4")`,
        hook: chant(d), hook2: chant(d, true), riff: `s("${d.pick(IRON)}").gain(.8).delay(.25).delaytime(.12)`,
      }
    },
  }),
  /** Belgian: tight, cold, big snare, a second sequence high above the bass and one stab. */
  'command control': spec({
    bpm: [114, 126],
    words: ['Checkpoint', 'Target Zone', 'Operator', 'Helmet', 'Briefing', 'Night Vision', 'Surveillance', 'Code Red', 'Tactical', 'Interrogation'],
    parts: (d, h) => {
      const { main, moved, accents } = sequence(d, h, [...ROLLING, ...WALKING])
      const synth = d.pick(VOICES.steel)
      const sweep = d.pick(SWEEPS)
      const high = h.riff([d.pick(['0 ~ 12 0 ~ 7 0 ~ 12 ~ 0 7 ~ 0 10 ~', '~ ~ 0 ~ ~ 0 ~ 3 ~ ~ 0 ~ ~ 0 ~ 1', '12 0 ~ 12 0 ~ 12 0 ~ 12 0 ~ 10 0 3 0'])], 4)
      return {
        ...kicks('s("[bd:1,bd:5]").distort("1:.8")', [d.pick(['<x*4!3 [x x x [x x]]>', 'x [x ~ ~ x] x x']), 'x x x*2 x*2']),
        bass: synth(main, accents, sweep), bass2: synth(moved, accents, sweep),
        clap: `s("~ gsnare:1 ~ gsnare:1")`, perc: `stack(\n  s("~ gsnare:1 ~ gsnare:1"),\n  s("${d.pick(TOMS)}")${kit('SimmonsSDS5')}.gain(.8),\n  s("${d.pick(IRON)}").gain(.3).pan(.65)\n)`,
        hats: `s("${d.pick(['hh*16', 'hh*8'])}")${kit('RolandTR707')}.gain("[.8 .4]*4")`, ride: `s("[hh hh oh hh]*4")${kit('RolandTR707')}.gain("[.8 .4 .7 .4]*4")`,
        hook: chant(d), hook2: `stack(${chant(d)}, ${h.riff([d.pick(['0 ~ ~ 0 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~', '~ ~ ~ ~ ~ ~ 0 ~ 0 ~ ~ ~ ~ ~ ~ ~'])], 3)}.add(note("0,7,12")).s("${d.pick(['orchhit', 'jump', 'ravekeys'])}").clip(.8).release(.05).distort("1.3:.6"))`,
        riff: `${high}.s("${d.pick(['fmpluck', 'manmachine', 'daft'])}").clip(.6).release(.03).postgain(1.8).delay(.2).delaytime(.12)`,
      }
    },
  }),
  /** The revival: the same rules, harder and faster, two bass sequences locked into each other. */
  'old school': spec({
    bpm: [128, 140],
    words: ['Kommando', 'Sturmlauf', 'Red Brigade', 'Hammer Shift', 'Front Row', 'Boots Only', 'Perfect Body', 'Raw Power', 'Mobilise', 'Hard Labour'],
    parts: (d, h) => {
      const { main, moved, accents } = sequence(d, h, ROLLING)
      const second = h.riff([d.pick(['~ ~ 0 ~ ~ ~ 0 ~ ~ ~ 0 ~ ~ 3 0 ~', '~ 12 ~ ~ 12 ~ ~ 12 ~ ~ 12 ~ ~ 10 ~ 12', '~ ~ ~ 0 ~ ~ ~ 0 ~ ~ ~ 3 ~ ~ ~ 1'])], 3)
      const synth = d.pick(VOICES.grey)
      const sweep = d.pick(SWEEPS)
      const both = (N: string) => `stack(\n${synth(N, accents, sweep)},\n${second}.s("${d.pick(['steel', 'hate', 'ancient'])}").clip(.5).release(.01).hpf(250).distort("1.6:.5").gain(.5))`
      return {
        ...kicks('s("bd:5").distort("1.3:.7")', [d.pick(['<x*4!3 [x x x*2 x]>', '<x*4!3 [x x x [x ~ ~ x]]>']), 'x x x*2 x*4']),
        bass: both(main), bass2: both(moved),
        clap: `s("~ [sd:3,gsnare] ~ [sd:3,gsnare]")`, perc: `stack(\n  s("~ [sd:3,gsnare] ~ [sd:3,gsnare]"),\n  s("${d.pick(TOMS)}").gain(.8),\n  s("${d.pick(IRON)}").gain(.3).pan(.35)\n)`,
        hats: `s("${d.pick(['[~ oh:1]*4', 'hh*16'])}").decay(.09).gain("[.8 .5]*4")`, ride: `stack(s("[~ oh:1]*4").decay(.1), s("hh:1*16").gain("[.5 .25]*8"))`,
        hook: chant(d), hook2: chant(d, true), riff: `s("${d.pick(IRON)}").gain(.8).delay(.25).delaytime(.12)`,
      }
    },
  }),
} satisfies Record<string, StyleSpec>
