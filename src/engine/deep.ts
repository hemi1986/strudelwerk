// Drum and bass, UK bass and dub: music written from the sub upwards, over broken or half-time beats.
// The backbeat sits in `clap`, so every form here keeps it on. Sources in docs/styles-research.md.
import { danceForm, darkChords, duck, grooveForm, HALF_TIME, played, STABS, swing } from './bricks'
import { LEADS } from './leads'
import type { StyleSpec } from './styles'
import type { Dice, Harmony } from './theory'
import type { Track } from './track'

/** A sine that carries the weight and a recorded synth on top, so small speakers hear the line too. */
const sub = (N: string, name: string, top: string, length = 1) =>
  `${N}.layer(x=>x.s("sine").gain(.9), x=>x.s("${name}").hpf(110).lpf(${top}).gain(.55)).clip(${length}).attack(.004).release(.05).postgain(1.6)`

// ---- drum and bass

/** Kick on one and on the "and" of three, snare on two and four. */
const TWO_STEP = ['[x ~ ~ ~] ~ [~ ~ x ~] ~', '<[x ~ ~ ~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~]!3 [x ~ ~ ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~]>', '<[x ~ ~ ~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~] [x ~ x ~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~]>']
const rollers = (d: Dice, kick: string, snare: string): Track['parts'] => {
  const beat = (struct: string) => `s("${kick}").struct("${struct}")${duck(0.11, 0.7)}`
  const [main, other] = [d.pick(TWO_STEP), d.pick(TWO_STEP)]
  const ghosts = d.pick(['~ ~ ~ ~ ~ ~ ~ x ~ x ~ ~ ~ ~ ~ ~', '~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ x', '~ ~ ~ ~ ~ ~ x x ~ x ~ ~ ~ ~ ~ x'])
  const clap = `stack(s("~ ${snare} ~ ${snare}"), s("sd:1").struct("${ghosts}").gain(.22))`
  return {
    kick: beat(main), kick2: beat(other), fill: beat('[x ~ ~ ~] ~ [x ~ x ~] [~ x x x]'), clap,
    perc: `stack(${clap}, s("rim(5,16,3)").gain(.3).pan(.3))`, roll: `s("<[sd:3*4]!4 [sd:3*8]!3 [sd:3*16]>").gain(saw.range(.3, 1).slow(8)).hpf(saw.range(150, 900).slow(8))`,
    hats: `s("${d.pick(['hh:2*8', 'hh:1*8', '[hh:2 hh:2 oh:2 hh:2]*2'])}").decay(.08).gain("[.8 .45]*4").postgain(2)`,
    ride: d.pick([`stack(s("rd*4").decay(.3).gain(.6), s("sh*16").gain("[.5 .25 .4 .25]*4").pan(.6)).postgain(2)`, `s("hh:2*16").decay(.06).gain("[.8 .3 .55 .35]*4").postgain(2)`]),
  }
}
/** The amen, cut into eighths: 0 to 7 is its first bar. Slices 2, 6, 10 and 14 carry the snare, so they stay where they are. */
const CHOPS = [
  '<[0 1 2 3 4 5 6 7] [8 9 10 11 12 13 14 15]>', '<[0 1 2 3 4 5 6 7] [0 1 2 [3 3] 4 5 6 [7 7]]>', '<[0 1 2 3 0 1 6 7] [8 9 10 11 [12 12] 13 14 15]>',
  '<[0 0 2 3 4 5 6 [5 7]] [0 1 2 3 [4 4 4] 5 14 15]>', '<[8 9 2 3 4 [5 5] 6 7]!3 [0 1 [2 2] 3 4 [5 6] 6 [7 6]]>',
]

// ---- UK bass

const skippy = (d: Dice, lean: number): Track['parts'] => {
  const beat = (struct: string) => `s("${d.pick(['bd:1', 'bd:5'])}").struct("${struct}")${duck(0.1, 0.5)}`
  const snare = d.pick(['[cp,sd:1]', '[rim,sd:1]', 'sd:2'])
  return {
    kick: beat('[x ~ ~ ~] ~ [~ ~ x ~] ~'), kick2: beat(d.pick(['<[x ~ ~ ~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~] [x ~ ~ ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~]>', '[x ~ ~ ~] [~ ~ ~ x] [~ ~ x ~] ~'])), fill: beat('[x ~ ~ ~] ~ [~ ~ x ~] [~ x ~ x]'),
    clap: `stack(s("~ ${snare} ~ ${snare}"), s("rim").struct("${d.pick(['~ ~ ~ ~ ~ ~ ~ x ~ x ~ ~ ~ ~ ~ x', '~ ~ ~ x ~ ~ ~ x ~ ~ ~ ~ ~ ~ x ~'])}").gain(.35))${swing(lean)}`,
    roll: 's("<cp*4 cp*4 cp*4 cp*4 cp*8 cp*8 cp*8 cp*16>").gain(saw.range(.25, .8).slow(8))',
    hats: `stack(s("[~ oh]*4").bank("RolandTR909").decay(.1).gain(.8), s("hh*16").bank("RolandTR909").decay(.04).gain("[.5 .3 0 .45]*4"))${swing(lean)}`,
    ride: `stack(s("[~ oh]*4").bank("RolandTR909").decay(.13).gain(.8), s("sh*16").gain("[.3 .5 .2 .6]*4").pan(.6))${swing(lean)}`,
  }
}
const GARAGE_BASS = [
  ['0 ~ ~ ~ ~ ~ 0 ~ ~ ~ ~ 12 ~ ~ 10 ~', '0 ~ ~ ~ ~ ~ 0 ~ ~ ~ ~ 7 ~ 10 ~ 12'],
  ['~ ~ ~ 0 ~ ~ 0 ~ ~ 12 ~ ~ ~ ~ 0 ~', '~ ~ ~ 0 ~ ~ 0 ~ ~ 7 ~ ~ 10 ~ ~ ~'],
  ['0 ~ ~ 0 ~ ~ ~ ~ ~ ~ 0 ~ ~ 3 ~ 5', '0 ~ ~ 0 ~ ~ ~ ~ ~ ~ 12 ~ ~ 10 ~ ~'],
]
const GARAGE_STABS = ['<[~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~ ~ x ~ ~] [~ ~ ~ x ~ ~ x ~ ~ x ~ ~ ~ ~ ~ ~]>', '<[x ~ ~ x ~ ~ ~ ~ ~ ~ ~ x ~ ~ x ~] [~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~]>']

// ---- dub

/** One long bass phrase with holes in it. Semitones above the chord. */
const ROOTS_BASS = [
  ['0 ~ ~ ~ 0 ~ 3 ~ 5 ~ ~ ~ 7 ~ ~ ~', '0 ~ ~ ~ ~ ~ ~ ~ 7 ~ 5 ~ 3 ~ ~ ~'],
  ['~ ~ ~ ~ 0 ~ 0 ~ 0 ~ ~ ~ 7 ~ 5 ~', '~ ~ ~ ~ 0 ~ 0 ~ 3 ~ ~ ~ ~ ~ ~ ~'],
  ['0 ~ ~ ~ 7 ~ ~ ~ 12 ~ ~ ~ 7 ~ 10 ~', '0 ~ ~ ~ 7 ~ ~ ~ 0 ~ ~ ~ ~ ~ ~ ~'],
  ['0 ~ 0 ~ ~ ~ 7 ~ ~ ~ 5 ~ 3 ~ ~ ~'],
]
const dubChord = (h: Harmony, d: Dice, sweep: string) =>
  `${h.chords(d.pick([[0, 2, 4, 6], [0, 2, 4], [0, 4, 6, 9]]))}.struct("<${d.pick(['[~ ~ ~ x ~ ~ ~ ~] ~', '[~ ~ x ~ ~ ~ ~ ~] [~ ~ ~ ~ ~ ~ x ~]', '[~ x ~ ~ x ~ ~ ~] [~ ~ ~ ~ x ~ ~ ~]', '[x ~ ~ ~ ~ ~ ~ ~] [~ ~ ~ x ~ ~ ~ ~]'])}>").stab(${sweep}).delay(.65).delaytime(.373).delayfeedback(.68)`

export const DEEP = {
  liquid: {
    genre: 'drum and bass', bpm: [172, 175], modes: ['minor', 'dorian', 'major'], rhythms: [...HALF_TIME, [8, 8], [6, 10], [4, 4, 8]],
    chords: [[0, 5, 2, 6], [5, 6, 0, 0], [3, 4, 0, 0], [0, 3, 5, 4], [5, 3, 0, 4]],
    hook: ['vibes', 'singer', 'sax', 'glass'], riff: ['epiano', 'piano'], soft: ['epiano', 'piano', 'violin', 'singer'],
    words: ['Rain On Glass', 'River Lines', 'Letters Home', 'Soft Landing', 'Paper Boats', 'After The Storm', 'Blue Hour', 'Long Way Round', 'Still Water', 'Window Seat'],
    parts: (d, h) => {
      const keys = d.pick(['epiano', 'grandpiano', 'dxpiano']), tune = d.pick(['vibes', 'singer', 'sax', 'glass'] as const)
      const comp = `${h.chords([0, 2, 4, 6, 8])}.struct("${d.pick(['<[x ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ ~ ~] [~ ~ ~ x ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~]>', '[x ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ x ~ ~ ~]'])}").s("${keys}").clip(4).release(.2).postgain(1.5)`
      const line = (bars: string[]) => sub(played(h.roots(), bars), d.pick(['moog', 'juno']), 'sine.range(700, 2200).slow(16)', 2.6)
      return {
        ...rollers(d, d.pick(['bd:5', 'bd:1']), d.pick(['[sd:1,cp]', 'sd:2', '[sd:1,sd:3]'])),
        bass: line(['0 ~ ~ ~ ~ ~ ~ ~ ~ ~ 0 ~ ~ ~ 7 ~', '0 ~ ~ ~ ~ ~ 0 ~ ~ ~ 12 ~ ~ ~ ~ ~']), bass2: line(['0 ~ ~ 0 ~ ~ 12 ~ ~ ~ 0 ~ ~ 7 ~ 10']),
        hook: `stack(${LEADS[tune](h.tune())},\n  ${comp}.gain(.55))`, hook2: `stack(${LEADS[tune](h.answer())},\n  ${comp}.gain(.55))`, riff: comp,
        chords: `${h.chords([0, 2, 4, 6])}.pad(sine.range(800, 3200).slow(16)).attack(.3)`,
      }
    },
    form: (d) => danceForm(d, 0.2),
  },
  jungle: {
    genre: 'drum and bass', bpm: [160, 168], modes: ['minor', 'phrygian', 'dorian'], rhythms: STABS, chords: [[0, 0, 5, 5], [0, 0, 0, 6], [0, 0, 3, 3], [0, 0, 2, 6]],
    hook: ['ravekeys'], riff: ['hoover', 'hollow'], soft: ['pad', 'opening', 'piano'],
    words: ['Concrete Vines', 'Pirate Signal', 'Tower Block', 'Night Bus North', 'Dubplate', 'Wild Pitch', 'Canopy', 'Leopard Skin', 'Tape Pack', 'Lost Frequency'],
    parts: (d, h) => {
      const chop = (order: string) => `stack(s("brk").splice(16, "${order}").clip(1), s("bd:5").struct("${d.pick(['x ~ ~ ~', '[x ~] ~ [~ x] ~'])}").gain(.7)${duck(0.12, 0.5)})`
      const low = (bars: string[]) => `${played(h.roots(), bars)}.layer(x=>x.s("sine").gain(1), x=>x.s("${d.pick(['juno', 'moog'])}").hpf(110).lpf(900).gain(.4)).clip(3).attack(.004).release(.08).penv(5).pdecay(.05).postgain(1.6)`
      const stab = (rhythm: string) => `${h.chords([0, 2, 4, 6])}.struct("${rhythm}").s("${d.pick(['ravekeys', 'polymoog', 'orchhit'])}").clip(1.6).release(.08).postgain(1.6).lpf(sine.range(1500, 6000).slow(16)).delay(.4).delaytime(.273).delayfeedback(.5)`
      return {
        kick: chop(d.pick(CHOPS)), kick2: chop(d.pick(CHOPS)), fill: chop('[0 1 2 [3 3] [6 6] [6 6 6] [14 14] [14 14 14 14]]'),
        clap: 's("~ sd:1 ~ sd:1").hpf(300).gain(.5)', roll: 's("<[sd:3*4]!4 [sd:3*8]!3 [sd:3*16]>").gain(saw.range(.3, 1).slow(8))',
        hats: 's("sh*16").gain("[.9 .4 .65 .45]*4").pan(.6).postgain(3)', ride: 's("rd*4").decay(.3).postgain(2)',
        bass: low(d.pick([['0 ~ ~ ~ ~ ~ 0 ~ ~ ~ ~ ~ ~ ~ ~ ~', '~ ~ 0 ~ ~ ~ 0 ~ ~ ~ 3 ~ ~ ~ ~ ~'], ['0 ~ ~ 0 ~ ~ ~ ~ ~ ~ 0 ~ ~ ~ 7 ~', '0 ~ ~ 0 ~ ~ ~ ~ 5 ~ ~ 3 ~ ~ ~ ~']])), bass2: low(['0 ~ ~ 0 ~ ~ 12 ~ ~ ~ 0 ~ 10 ~ 7 ~', '0 ~ ~ 0 ~ ~ 12 ~ ~ ~ ~ ~ ~ ~ ~ ~']),
        hook: stab(d.pick(['<[x ~ ~ x ~ ~ ~ ~] [~ ~ ~ ~ x ~ ~ ~]>', '<[~ ~ x ~ ~ x ~ ~] ~>', '<[x ~ ~ ~ ~ ~ x ~] [~ ~ ~ x ~ ~ ~ ~]>'])), hook2: stab('<[x ~ ~ x ~ ~ x ~] [~ ~ x ~ x ~ ~ ~]>'),
        chords: `${h.chords([0, 2, 4, 6, 8])}.pad(sine.range(700, 3000).slow(16)).attack(.5).room(.4)`,
      }
    },
    form: (d) => danceForm(d, 0.4),
  },
  neurofunk: {
    genre: 'drum and bass', bpm: [172, 176], modes: ['phrygian', 'locrian', 'minor'], rhythms: [[8, 8], [6, 6, 4], [4, -4, 4, -4]], chords: [[0, 0, 0, 1], [0, 0, 0, 0], [0, 0, 1, 0]],
    hook: ['sting', 'welding', 'wave'], riff: ['welding', 'dirt'], soft: ['pad', 'wave', 'opening'],
    words: ['Synapse', 'Cold Boot', 'Exoskeleton', 'Black Ice', 'Servo', 'Reactor Four', 'Nerve Agent', 'Titanium', 'Blind Spot', 'Hostile Takeover'],
    parts: (d, h) => {
      const beast = (rhythm: string) => `stack(
  note("${h.roots()}").struct("${rhythm}").s("sine").clip(1).release(.03).gain(.8),
  note("${h.roots()}").struct("${rhythm}").s("${d.pick(['growl:<0 1 2 1>', 'reese:<2 1>', 'growl:<2 0>'])}").begin("${d.pick(['<.1 .3 .5 .2>*8', '<0 .4 .2 .6>*4', '<.5 .1 .35>*8'])}").clip(1).release(.02).hpf(120).lpf("<1400 3200 2200 4800>*4").lpq(3).distort("1.3:.6")
)`
      return {
        ...rollers(d, 'bd:5', d.pick(['[sd:3,sd:1]', '[sd:3,cp]', 'sd:4'])),
        bass: beast(d.pick(['[x ~ ~ x] ~ [~ x ~ x] [~ ~ x ~]', '<[x ~ x ~ ~ ~ x ~] [x ~ ~ x ~ x ~ ~]>', '[x ~ ~ ~] [~ ~ x x] ~ [x ~ x ~]'])), bass2: beast('<[x x ~ x x ~ x x ~ x x ~ x ~ x x]!3 [x*8 x*16]>'),
        riff: `${h.riff([d.pick(['0 ~ ~ ~ ~ ~ 0 ~ ~ ~ ~ 1 ~ ~ ~ ~', '~ ~ ~ 0 ~ ~ ~ ~ ~ ~ 12 ~ ~ ~ 1 ~'])], 3)}.s("${d.pick(['daft', 'fmpluck', 'manmachine'])}").clip(1).release(.03).postgain(1.7).delay(.4).delaytime(.258).delayfeedback(.5)`,
        chords: darkChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.5),
  },

  'uk garage': {
    genre: 'uk bass', bpm: [130, 134], modes: ['minor', 'dorian'], rhythms: [[3, 3, 2, -4, 4], [-2, 2, 4, 3, 5], [3, 3, 4, 6], [-4, 3, 3, 2, 4]],
    chords: [[0, 5, 3, 4], [0, 0, 5, 6], [5, 6, 0, 0], [0, 3, 0, 4]],
    hook: ['organ'], riff: ['munchkin', 'singer'], soft: ['singer', 'epiano', 'munchkin'],
    words: ['Champagne Dance', 'Postcode', 'Ring Road', 'Gold Teeth', 'Phone Credit', 'Sunday Session', 'Side Street', 'Wind Up', 'Fresh Trainers', 'Late Licence'],
    parts: (d, h) => {
      const lean = d.pick([0.28, 0.32, 0.36]), low = d.pick(['lately', 'body', 'moog'])
      const bass = (bars: string[]) => `${sub(played(h.roots(), bars), low, 'sine.range(800, 2600).slow(16)', 1.8)}${swing(lean)}`
      const stab = (sound: string) => `${h.chords([0, 2, 4, 6])}.struct("${d.pick(GARAGE_STABS)}").s("${sound}").clip(1.3).release(.06).postgain(1.6).delay(.25).delaytime(.34).delayfeedback(.35)${swing(lean)}`
      const keys = d.pick(['drawbar', 'epiano', 'polymoog'])
      const voice = LEADS[d.pick(['munchkin', 'singer'] as const)]
      return {
        ...skippy(d, lean), bass: bass(d.pick(GARAGE_BASS)), bass2: bass(d.pick(GARAGE_BASS)),
        hook: stab(keys), hook2: `stack(${stab(keys)},\n  ${voice(h.tune())}.gain(.7))`, chords: `${h.chords([0, 2, 4, 6])}.pad(sine.range(700, 2800).slow(16)).attack(.2)`,
      }
    },
    form: grooveForm,
  },
  dubstep: {
    genre: 'uk bass', bpm: [138, 142], modes: ['phrygian', 'minor', 'harmonic minor'], rhythms: [[8, 8], [6, 10], [4, 4, 8], [-4, 4, 8]], chords: [[0, 0, 0, 1], [0, 0, 5, 1], [0, 0, 0, 6]],
    hook: ['hollow', 'ney', 'wave'], riff: ['hollow', 'santoor'], soft: ['ney', 'pad', 'bell', 'violin'],
    words: ['Plumstead Fog', 'Weight', 'Night Watch', 'Subway Ghost', 'Low End Theory Test', 'Croydon Rain', 'Half Empty', 'Black Cab', 'Pressure Room', 'Under The Flyover'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("${d.pick(['bd:5', 'bd:3'])}").struct("${struct}")${duck(0.14, 0.6)}`
      const snare = d.pick(['[sd:3,cp]', '[sd:3,gsnare]', '[sd:1,cp:1]'])
      // The wobble is a filter that swings in time with the beat, at another speed in every bar.
      const wobble = (speeds: string) => `stack(
  note("${h.roots()}").s("sine").clip(1).release(.05).gain(.9),
  note("${h.roots()}").struct("${d.pick(['x', '<x [x ~ x ~]>', '[x@3 x]'])}").s("${d.pick(['reese:1', 'reese:0'])}").loop(1).clip(1).release(.04).hpf(100).lpf(700).lpsync("${speeds}").lpdepth(2.2).lpq(4).gain(.8)
)`
      return {
        kick: beat(d.pick(['<[x ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~] [x ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ x ~]>', '[x ~ ~ ~] [~ ~ ~ x] ~ [~ ~ x ~]'])), kick2: beat('<[x ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~ ~ ~ ~ x ~ ~ x ~]>'), fill: beat('x ~ ~ [~ x x x]'),
        clap: `s("~ ~ ${snare} ~")`, perc: `stack(s("~ ~ ${snare} ~"), s("rim(3,16,5)").gain(.4).delay(.4).delaytime(.321))`, roll: 's("<[sd:3*2]!4 [sd:3*4]!2 [sd:3*8] [sd:3*16]>").gain(saw.range(.3, 1).slow(8))',
        hats: `s("${d.pick(['[hh:2 ~ hh:2]*4', '[hh:2 hh:2 ~]*4', 'hh:2*8'])}").decay(.06).gain("[.7 .4 .5]*4")`, ride: 's("[hh:2 [~ hh:2] oh:2 hh:2]*2").decay(.12).gain("[.8 .5]*4")',
        bass: wobble(d.pick(['<2 4 2 6>', '<4 2 6 8>', '<3 6 2 4>'])), bass2: wobble(d.pick(['<8 4 6 12>', '<6 6 8 3>'])),
        chords: `${h.chords([0, 2, 4])}.pad(saw.range(400, 2600).slow(16)).attack(.4).room(.4)`,
      }
    },
    form: (d) => danceForm(d, 0.2),
  },

  'dub techno': {
    genre: 'dub', bpm: [118, 125], modes: ['minor', 'dorian'], rhythms: STABS, chords: [[0, 0, 0, 0], [0, 0, 0, 6], [0, 0, 3, 3]],
    hook: ['pluck'], riff: ['pluck'], soft: ['pluck'],
    words: ['Harbour Fog', 'Rust And Rain', 'Tidal', 'Grey Water', 'Wet Concrete', 'Signal Fade', 'Pier Seven', 'Low Cloud', 'Echo Chamber', 'Slow Current'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("${d.pick(['bd:3', 'bd:7'])}").struct("${struct}")${duck(0.2, 0.7)}`
      const bass = (bars: string[]) => sub(played(h.roots(), bars), d.pick(['moog', 'juno']), 'sine.range(500, 1400).slow(16)', 1.6)
      return {
        kick: beat('x*4'), kick2: beat('<x*4!3 [x x x [x ~ ~ x]]>'), fill: beat('x x x ~'),
        clap: 's("~ rim ~ rim").delay(.35).delaytime(.373).delayfeedback(.4)', roll: 's("<~!6 [~ ~ rim rim] rim*4>").delay(.5).delaytime(.373)',
        hats: `stack(s("[~ hh:2]*4").decay(.1), s("sh*16").gain("[.15 .3 .1 .35]*4").pan(sine.range(.3, .7).slow(3))).postgain(2)`, ride: 's("[~ oh:2]*4").decay(.16)',
        bass: bass(d.pick([['0 ~ ~ ~ ~ ~ 0 ~ ~ ~ ~ ~ ~ ~ 0 ~'], ['~ ~ 0 ~ ~ ~ ~ ~ ~ ~ 0 ~ ~ 7 ~ ~', '~ ~ 0 ~ ~ ~ ~ ~ ~ ~ 0 ~ ~ ~ ~ ~'], ['~ ~ ~ 0 ~ ~ 0 ~ ~ ~ ~ ~ 12 ~ 10 ~', '~ ~ ~ 0 ~ ~ 0 ~ ~ ~ ~ ~ ~ ~ ~ ~']])), bass2: bass(['0 ~ ~ 0 ~ ~ 0 ~ ~ ~ 0 ~ ~ 7 ~ ~']),
        hook: dubChord(h, d, 'sine.range(500, 2200).slow(32)'), hook2: dubChord(h, d, 'tri.range(700, 3200).slow(16)'), riff: dubChord(h, d, 'perlin.range(500, 1800).slow(4)'), soft: dubChord(h, d, 'saw.range(400, 3000).slow(16)'),
        chords: `${h.chords([0, 4, 6, 8])}.pad(sine.range(400, 1800).slow(16)).attack(1).phaser(.15)`,
      }
    },
    form: grooveForm,
  },
  'roots dub': {
    genre: 'dub', bpm: [136, 146], modes: ['minor', 'dorian'], rhythms: [[8, 8], [6, 2, 8], [4, 4, 8], [-4, 4, 4, 4], [6, 6, 4]], chords: [[0, 0, 3, 3], [0, 0, 6, 6], [0, 0, 5, 6], [0, 6, 0, 6]],
    hook: ['musette', 'trumpet', 'sax'], riff: ['twang'], soft: ['musette', 'clarinet', 'trumpet'],
    words: ['Zinc Fence', 'Lion Gate', 'Mango Season', 'Version Excursion', 'Hill And Gully', 'Kingston Clouds', 'Heavy Manners', 'Bush Doctor', 'Coal Pot', 'Marcus Lane'],
    parts: (d, h) => {
      // Counted in fast fours: the skank falls on two and four, the one drop on three.
      const snare = d.pick(['rim:1', '[rim,sd:1]'])
      const beat = (struct: string) => `s("${d.pick(['bd:3', 'bd:7'])}").struct("${struct}")${duck(0.12, 0.35, '3:6')}`
      const skank = `${h.chords([0, 2, 4], 4)}.struct("~ x ~ ${d.pick(['x', '[x x]'])}").s("${d.pick(['cleanguitar', 'drawbar', 'grandpiano'])}").clip(.35).release(.04).hpf(300).postgain(1.6).delay("<0 0 0 .5>").delaytime(.321).delayfeedback(.55)`
      const line = (bars: string[]) => sub(played(h.roots(), bars), d.pick(['juno', 'moog']), '900', 1.9)
      const horn = LEADS[d.pick(['musette', 'trumpet', 'sax'] as const)]
      const echo = '.delay(.5).delaytime(.321).delayfeedback(.6)'
      return {
        kick: beat(d.pick(['~ ~ x ~', 'x*4', '~ ~ x ~'])), kick2: beat('x*4'), fill: beat('~ ~ x [x x]'),
        clap: `s("${d.pick([`~ ~ ${snare} ~`, `<[~ ~ ${snare} ~]!3 [~ ~ ${snare} [~ ${snare}]]>`])}").delay("<0 0 0 .5>").delaytime(.321).delayfeedback(.6)`, roll: 's("<[~ ~ rim ~]!6 [rim ~ rim rim] [sd:1*4 sd:1*8]>").delay(.4).delaytime(.321)',
        hats: `s("hh:1*8").decay(.06).gain("[.35 .8]*4").postgain(3)${swing(0.2)}`, ride: `s("[hh:1 hh:1 oh:1 hh:1]*2").decay(.12).gain("[.4 .8]*4").postgain(2.5)`,
        bass: line(d.pick(ROOTS_BASS)), bass2: line(d.pick(ROOTS_BASS)),
        hook: `stack(${skank},\n  ${horn(h.tune(3))}${echo}.gain(.8))`, hook2: `stack(${skank},\n  ${horn(h.answer(3))}${echo}.gain(.8))`, riff: skank,
        chords: `${h.chords([0, 2, 4])}.s("drawbar").clip(1).attack(.05).release(.2).lpf(sine.range(600, 2200).slow(16)).tremolosync(4).tremolodepth(.4)`,
      }
    },
    form: grooveForm,
  },
} satisfies Record<string, StyleSpec>
