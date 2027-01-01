// Dark wave, post punk and dark electro: black clothes, real strings, a bass that carries the tune.
// Written from general knowledge, the ear has the last word.
import { danceForm, darkChords, duck, HALF_TIME, played, snareRoll, songForm, SYNCOPATED } from './bricks'
import { LEADS } from './leads'
import type { StyleSpec } from './styles'
import type { Dice, Harmony } from './theory'
import type { Track } from './track'

const drums = (d: Dice, box: string, snare: string): Track['parts'] => ({
  clap: d.pick([`s("~ ${snare} ~ ${snare}")`, `s("<[~ ${snare} ~ ${snare}]!3 [~ ${snare} ~ [${snare} ~ ${snare} ~]]>")`]),
  roll: `s("<~!4 [~ ~ ~ lt*2]!2 [mt*4 lt*4] [ht*4 mt*4 lt*4 lt*4]>").gain(.8)`,
  hats: `s("${d.pick(['hh*8', 'hh*16', '[hh hh oh hh]*2'])}").bank("${box}").gain("[.7 .4]*4").decay(.08)`,
  ride: `stack(s("[~ oh]*4").bank("${box}").decay(.14), s("hh*16").bank("${box}").gain("[.5 .25 .4 .25]*4").decay(.06))`,
})
/** A bass guitar through a chorus, up where everybody can hear it. */
const PICKED = [
  ['0 ~ 0 ~ 0 ~ 0 ~ 0 ~ 0 ~ 7 ~ 7 ~', '0 ~ 0 ~ 0 ~ 0 ~ 3 ~ 3 ~ 5 ~ 7 ~'],
  ['0 ~ 0 ~ 12 ~ 0 ~ 7 ~ 0 ~ 10 ~ 7 ~'],
  ['0 ~ 0 0 ~ 0 7 ~ 0 ~ 0 0 ~ 0 10 ~', '0 ~ 0 0 ~ 0 7 ~ 12 ~ 10 ~ 7 ~ 3 ~'],
  ['0 ~ 7 ~ 12 ~ 7 ~ 0 ~ 7 ~ 10 ~ 7 ~'],
]
const picked = (h: Harmony, bars: string[], sound: string, top = 1800) => `${played(h.roots(2), bars)}.s("${sound}").clip(1.5).release(.04).lpf(${top}).phaser(.3).postgain(1.6)`
/** Single notes of a clean guitar that swim in chorus and echo. */
const strum = (d: Dice, h: Harmony) => `${h.arp(d.pick([[0, 4, 7, 9, 7, 4, 2, 4], [0, 2, 4, 7, 4, 2, 0, 4], [7, 4, 2, 4, 0, 4, 2, 4]]), 4)}.s("cleanguitar").clip(2).release(.2).phaser(.25).delay(.35).delaytime(.36).delayfeedback(.45).postgain(1.5)`
/** Short bow strokes, the way a horror film runs. */
const bows = (d: Dice, h: Harmony, sound: string, octave: number) =>
  `${h.arp(d.pick([[0, 0, 4, 0, 2, 0, 4, 0], [0, 4, 2, 4, 0, 4, 2, 7], [0, 0, 0, 2, 0, 0, 4, 2]]), octave)}.s("${sound}").clip(1).velocity("[1 .6 .8 .6]*4").release(.05).postgain(1.8).delay(.2).delaytime(.24)`

/** A sequencer row that dares a second note. Semitones above the root. */
const ROWS = [
  '0 0 12 0 0 12 0 0 3 0 12 0 0 12 1 0', '0 ~ 0 12 0 ~ 0 12 0 ~ 0 12 3 ~ 1 12', '0 0 0 12 0 0 0 10 0 0 0 12 0 8 7 3',
  '0 12 0 0 12 0 0 12 0 12 0 0 8 0 7 0', '0 ~ 0 0 ~ 0 12 ~ 0 ~ 0 0 ~ 8 7 ~',
]
const MOVES = [[0, 0, 0, 0], [0, 0, 3, 3], [0, 0, 8, 7], [0, 0, -2, 1]]
const shift = (bar: string, by: number) => bar.split(' ').map((s) => (s === '~' ? s : String(Number(s) + by))).join(' ')
const row = (d: Dice, h: Harmony, teeth: string) => {
  const bar = d.pick(ROWS)
  const sound = (bars: string[]) => `${h.riff(bars, 2)}.velocity("[1 .65 .8 .65]*4").layer(
  x=>x.s("boog").clip(.75).lpf(900),
  x=>x.s("${teeth}").clip(.6).hpf(160).lpf(sine.range(900, 4200).slow(16)).lpq(3).lpenv(2).lpd(.08).lps(.15).distort("1.4:.6").gain(.7)
).release(.015).postgain(1.5)`
  return { bass: sound([bar]), bass2: sound(d.pick(MOVES).map((by) => shift(bar, by))) }
}

export const NIGHT = {
  /** Cheap machines in a cold flat: a drum box, one bass line, strings from a keyboard and one real violin. */
  'cold wave': {
    genre: 'dark wave', bpm: [112, 128], modes: ['minor', 'phrygian'], rhythms: [...HALF_TIME, [4, 2, 2, 4, 4], [3, 3, 2, 4, 4]],
    chords: [[0, 5, 2, 6], [0, 0, 5, 6], [0, 5, 3, 4], [0, 3, 5, 0], [0, 6, 5, 5]],
    hook: ['violinist', 'pwm', 'glass', 'psaltery', 'oboe'], riff: ['pwm', 'retro', 'buzz'], soft: ['cellist', 'glass', 'psaltery', 'violinist', 'oboe'],
    words: ['Empty Stairwell', 'Novembre', 'Cold Hands', 'Grey Tram', 'Winter Garden', 'Glass Coffin', 'Letter To Nobody', 'Black Curtain', 'Pale Neon', 'Museum Of Us'],
    parts: (d, h) => {
      const box = d.pick(['RolandTR707', 'LinnDrum', 'OberheimDMX'])
      const beat = (struct: string) => `s("bd").bank("${box}").struct("${struct}")${duck(0.12, 0.4)}`
      const low = d.pick(['juno', 'moog', 'indie'])
      return {
        ...drums(d, box, d.pick(['gsnare', '[gsnare,cp]', '[sd:1,gsnare]'])), kick: beat(d.pick(['x*4', '[x ~] ~ [x x] ~', '[x ~ ~ x] ~ [x ~] ~'])), kick2: beat('x*4'), fill: beat('x x x [x x]'),
        bass: picked(h, d.pick(PICKED), low), bass2: picked(h, ['0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~'], low, 2400),
        riff: `${h.arp(d.pick([[0, 4, 7, 4], [0, 2, 4, 7], [7, 4, 2, 4]]), 4)}.pluck(sine.range(900, 3200).slow(16)).delay(.35).delaytime(.36).delayfeedback(.45)`,
        chords: `${h.chords([0, 2, 4, 7])}.pad('${d.pick(['junostrings', 'polymoog', 'choir'])}', sine.range(800, 3000).slow(16)).attack(.2)`,
      }
    },
    form: songForm,
  },
  /** Candles and velvet: slower, a clean guitar, celli below and a harpsichord now and then. */
  'velvet gothic': {
    genre: 'dark wave', bpm: [98, 114], modes: ['minor', 'harmonic minor'], rhythms: [...HALF_TIME, [8, 8], [6, 6, 4]],
    chords: [[0, 5, 3, 4], [0, 0, 5, 4], [0, 3, 0, 4], [0, 6, 5, 4], [0, 2, 5, 4]],
    hook: ['violinist', 'cellist', 'oboe', 'church'], riff: ['harpsi', 'twang', 'psaltery'], soft: ['cellist', 'harpsi', 'bowed', 'violinist'],
    words: ['Velvet Chapel', 'Ashes And Lace', 'Crypt Flowers', 'The Last Candle', 'Raven Hour', 'Marble Saints', 'Widow Waltz', 'Ivy On Stone', 'Requiem For June', 'Moth Ballroom'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("bd:1").struct("${struct}")${duck(0.12, 0.35)}`
      const celli = `${h.chords([0, 4], 3)}.s("celli").clip(1).attack(.08).release(.25).postgain(1.5)`
      return {
        ...drums(d, 'LinnDrum', d.pick(['gsnare:1', '[gsnare:1,sd:1]'])), kick: beat(d.pick(['x ~ [~ x] ~', '[x ~ ~ x] ~ [x ~] ~'])), kick2: beat(d.pick(['x ~ [x x] ~', 'x*4'])), fill: beat('x ~ [x x] [x ~ x x]'),
        bass: picked(h, d.pick(PICKED), d.pick(['moog', 'cabinet'])), bass2: picked(h, d.pick(PICKED), 'moog', 2200),
        riff: d.pick([strum(d, h), bows(d, h, 'cellospic', 3)]), chords: `stack(${celli}, ${h.chords([0, 2, 4, 7])}.pad('choir', sine.range(600, 2400).slow(16)).attack(.3).gain(.7))`,
      }
    },
    form: songForm,
  },

  /** Straight ahead at night: eighths on the bass, a guitar that scratches, a drummer who never fills. */
  motorik: {
    genre: 'post punk', bpm: [144, 160], modes: ['minor', 'dorian', 'phrygian'], rhythms: [...SYNCOPATED, [4, 4, 4, 4], [2, 2, 4, 2, 2, 4]],
    chords: [[0, 0, 5, 5], [0, 0, 6, 6], [0, 5, 3, 3], [0, 0, 3, 6], [0, 6, 5, 6]],
    hook: ['twang', 'guitar', 'retro', 'muted'], riff: ['twang', 'pwm'], soft: ['twang', 'muted', 'pwm', 'cellist'],
    words: ['Ring Road', 'Concrete Youth', 'Shift Change', 'Nervous Hands', 'Dead Channel', 'Waiting Room', 'Plattenbau', 'Second Class', 'Cigarette Break', 'Minor Accident'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("${drum}").struct("${struct}")${duck(0.1, 0.25)}`
      const drum = d.pick(['bd:1', 'bd:0'])
      const scratch = `${h.chords([0, 4, 7], 4)}.struct("${d.pick(['[~ x]*4', '[x x ~ x]*2', '<[x ~ x x ~ x x ~] [x ~ x x ~ x ~ x]>'])}").s("cleanguitar").clip(.6).release(.04).hpf(350).distort("1.2:.6").postgain(.8)`
      const low = d.pick(['cabinet', 'grit', 'body'])
      return {
        ...drums(d, 'LinnDrum', d.pick(['sd:1', 'sd', '[sd:1,gsnare]'])), hats: `s("${d.pick(['hh*8', '[hh hh hh oh]*2'])}").gain("[1 .7]*4").postgain(1.6)`, ride: 's("rd*8").decay(.3).gain("[1 .7]*4").postgain(1.6)',
        kick: beat(d.pick(['x ~ [x x] ~', '[x ~] [~ x] [x x] ~', 'x ~ [~ x] [~ x]'])), kick2: beat(d.pick(['x*4', '[x ~] [~ x] [x x] [~ x]'])), fill: beat('[x x] ~ [x x] x'),
        bass: picked(h, d.pick(PICKED), low), bass2: picked(h, d.pick(PICKED), low, 2600),
        riff: scratch, hook2: `stack(${LEADS[d.pick(['guitar', 'twang', 'retro'] as const)](h.bigger())},\n  ${scratch}.gain(.45))`,
        chords: `${h.chords([0, 4, 7])}.pad('${d.pick(['junostrings', 'polymoog'])}', sine.range(900, 3000).slow(16)).attack(.15)`,
      }
    },
    form: songForm,
  },
  /** Toms instead of cymbals, a guitar that circles, power chords for the chorus. */
  'gothic rock': {
    genre: 'post punk', bpm: [126, 142], modes: ['minor', 'harmonic minor'], rhythms: [...HALF_TIME, [3, 3, 2, 4, 4], [4, 2, 2, 4, 4]],
    chords: [[0, 5, 6, 0], [0, 6, 5, 4], [0, 0, 5, 6], [0, 3, 5, 4], [0, 2, 6, 5]],
    hook: ['guitar', 'twang', 'violinist', 'church'], riff: ['twang', 'harpsi'], soft: ['twang', 'cellist', 'church'],
    words: ['Temple Door', 'Floodland Motel', 'Alice In Leather', 'Dry Ice', 'Black Planet Bar', 'Snakeskin', 'Smoke And Mirrors', 'Nine While Ten', 'Rain On The Hearse', 'Lucretia Road'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("bd:1").struct("${struct}")${duck(0.1, 0.25)}`
      const tribal = d.pick(['<[lt ~ lt mt] [~ lt] [lt ~ mt ~] [ht mt lt ~]>*4', '[lt ~ ~ lt] [~ ~ mt ~] [lt ~ ~ lt] [~ mt ~ ht]', '[lt lt] [~ mt] [lt lt] [mt ht]'])
      const wall = `${h.roots(3).replace(/^/, 'note("')}").struct("${d.pick(['x*8', 'x x [x x] x', '[x ~ x x]*2'])}").s("powerchord").clip(.95).release(.05).lpf(5000).postgain(1.5)`
      return {
        ...drums(d, 'LinnDrum', '[sd:1,gsnare:1]'), perc: `stack(s("~ gsnare:1 ~ gsnare:1"), s("${tribal}").gain(.7))`, hats: `s("${tribal}").gain(.55).pan(sine.range(.3, .7))`, ride: 's("rd*8").decay(.3).gain("[1 .7]*4").postgain(1.6)',
        kick: beat(d.pick(['x*4', '[x ~] [~ x] x ~'])), kick2: beat('x*4'), fill: beat('x x [x x] [x x]'), bass: picked(h, d.pick(PICKED), d.pick(['cabinet', 'grit'])), bass2: picked(h, ['0 ~ 0 ~ 0 ~ 0 ~ 0 ~ 0 ~ 0 ~ 0 ~'], 'grit', 2600),
        riff: strum(d, h), hook2: `stack(${LEADS[d.pick(['guitar', 'violinist'] as const)](h.bigger())},\n  ${wall}.gain(.5))`, chords: `${h.chords([0, 2, 4])}.pad('choir', sine.range(600, 2600).slow(16)).attack(.2)`,
      }
    },
    form: songForm,
  },

  /** The cellar: slow sequences, samples of fear, strings that shiver. */
  'occult electro': {
    genre: 'dark electro', bpm: [112, 126], modes: ['phrygian', 'harmonic minor', 'locrian'], rhythms: [...HALF_TIME, [3, 3, 2, 8], [6, 2, 8]],
    chords: [[0, 0, 1, 0], [0, 0, 5, 4], [0, 0, 0, 1], [0, 5, 0, 1]],
    hook: ['tremolo', 'church', 'cellist', 'glassharp', 'wave'], riff: ['blackheart', 'dirt', 'buzz'], soft: ['shiver', 'church', 'bowed', 'glassharp'],
    words: ['Seance', 'Cellar Door', 'Possession', 'Bone Orchard', 'Nightmare Ward', 'The Ninth Room', 'Exhumed', 'Black Mass Transit', 'Rope And Mirror', 'Dead Language'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("bd:5").distort("1.2:.7").struct("${struct}")${duck(0.11, 0.45)}`
      const iron = d.pick(['metal:1(3,8,1)', 'clang:2(5,16,2)', 'metal:<0 1>(3,16,6)'])
      return {
        ...row(d, h, d.pick(['steel', 'drill', 'ancient'])), kick: beat(d.pick(['x*4', '[x ~] [x ~] [x x] [x ~]'])), kick2: beat('<x*4!3 [x x x [x x]]>'), fill: beat('x x x*2 x*2'),
        clap: 's("~ gsnare:1 ~ gsnare:1")', perc: `stack(s("~ gsnare:1 ~ gsnare:1"), s("${iron}").gain(.3).pan(.65))`, roll: snareRoll('sd:4'),
        hats: 's("hh*16").bank("RolandTR707").gain("[.6 .3 .5 .3]*4")', ride: 's("[hh hh oh hh]*4").bank("RolandTR707").gain("[.6 .3 .6 .3]*4")',
        hook2: `stack(${LEADS[d.pick(['tremolo', 'wave'] as const)](h.bigger())},\n  ${bows(d, h, 'cellospic', 3)}.gain(.6))`, riff: bows(d, h, d.pick(['cellospic', 'violinspic']), 4),
        chords: `stack(${h.chords([0, 4], 3)}.s("cellotrem").clip(1).attack(.15).release(.3).postgain(1.4), ${h.chords([0, 2, 4])}.pad('choir', sine.range(500, 1900).slow(16)).attack(.4).gain(.7))`,
        texture: 's("grind").loop(1).lpf(sine.range(300, 1400).slow(16)).gain(.4)',
      }
    },
    form: songForm,
  },
  /** The dance floor above it: harder, faster, with a trance synth that means harm. */
  aggrotech: {
    genre: 'dark electro', bpm: [128, 142], modes: ['minor', 'phrygian', 'harmonic minor'], rhythms: [...SYNCOPATED, [3, 3, 3, 3, 4], [6, 2, 4, 4]],
    chords: [[0, 5, 6, 0], [0, 0, 5, 4], [0, 0, 1, 0], [0, 5, 3, 4], [0, 0, 5, 6]],
    hook: ['wave', 'harsher', 'alpha', 'ironface', 'swarm'], riff: ['dirt', 'welding', 'spiccato', 'blackheart'], soft: ['tremolo', 'pad', 'church', 'opening'],
    words: ['Venom', 'Skin Trade', 'Nerve Agent', 'Hate Parade', 'Bleeding Edge', 'Infected', 'Gas Mask Romance', 'Cyber Grave', 'Scalpel', 'Strobe Wound'],
    parts: (d, h) => {
      const beat = (struct: string) => `note("${h.tonic()}").struct("${struct}").s("hardkick:${voice}").clip(.5)${duck(0.13, 0.7)}`
      const voice = d.pick([4, 5])
      return {
        ...row(d, h, d.pick(['fmdirt', 'steel', 'hate'])), kick: beat('x*4'), kick2: beat('<x*4!3 [x x x [x ~ x x]]>'), fill: beat('x x x*2 x*4'),
        clap: 's("~ [sd:3,gsnare] ~ [sd:3,gsnare]")', roll: snareRoll(), hats: 's("[~ oh:1]*4").decay(.12)', ride: 'stack(s("[~ oh:1]*4").decay(.15), s("hh:1*16").gain("[.5 .25]*8"))',
        chords: d.pick([darkChords(d, h), `${h.chords([0, 2, 4])}.s("cellotrem").clip(1).attack(.1).release(.3).postgain(1.4)`]),
      }
    },
    form: (d) => danceForm(d, 0.4),
  },
} satisfies Record<string, StyleSpec>
