// Hardtek, eurodance, hands up and happy hardcore: fast, bright and made for raised arms.
// Written from general knowledge, the ear has the last word.
import { brightChords, CLOSED, danceForm, darkChords, duck, FILLS, snareRoll, STEADY, STABS, SYNCOPATED } from './bricks'
import { LEADS } from './leads'
import type { StyleSpec } from './styles'
import type { Dice, Harmony } from './theory'
import type { Track } from './track'

/** A short hard kick on one note. What comes between the kicks belongs to the bass. */
const shortKick = (h: Harmony, voice: number, length: number) => (struct: string) =>
  `note("${h.tonic()}").struct("${struct}").s("hardkick:${voice}").clip(${length})${duck(0.13, 0.9)}`
const kicks = (beat: (struct: string) => string, d: Dice, extra = STEADY): Track['parts'] => ({ kick: beat('x*4'), kick2: beat(d.pick(extra)), fill: beat(d.pick(FILLS)) })

const euroDrums = (d: Dice, box: string): Track['parts'] => ({
  clap: d.pick([`s("~ [cp,sd:1] ~ [cp,sd:1]")`, `s("~ cp ~ cp").bank("${box}")`, `s("<[~ [cp,sd:1] ~ [cp,sd:1]]!3 [~ [cp,sd:1] ~ [[cp,sd:1] ~ ~ sd:1]]>")`]),
  roll: snareRoll('sd:1'),
  hats: d.pick([`stack(s("[~ oh]*4").bank("${box}").decay(.16), ${CLOSED(d, `s("hh*16").bank("${box}").decay(.05)`)})`, `s("[~ oh:1]*4").decay(.2)`]),
  ride: `stack(s("[~ oh:1]*4").decay(.22), s("rd*8").decay(.25).gain("[.3 .6]*4"), ${CLOSED(d, 's("sh*16")')})`,
})
/** The bass of half the nineties: between the kicks, sometimes with its octave. */
const offbeat = (h: Harmony, sound: string, struct: string, top = 2600, octave = 2) =>
  `note("${h.roots(octave)}").struct("${struct}").s("${sound}").clip(.9).release(.02).lpf(${top}).postgain(1.7)`

export const RAVE = {
  /** French free parties: a short kick with a bark, a bass that answers it, acid and nonsense on top. */
  'free party': {
    genre: 'hardtek', bpm: [170, 180], modes: ['minor', 'phrygian'], rhythms: [...STABS, [2, 2, 2, 2, 2, 2, 2, 2], [3, 3, 2, 3, 3, 2]],
    chords: [[0, 0, 0, 0], [0, 0, 0, 6], [0, 0, 5, 6], [0, 0, 3, 1]],
    hook: ['acid', 'hoover', 'dirt', 'ironface', 'alpha'], riff: ['acid', 'sting', 'dirt', 'buzz'], soft: ['hollow', 'dantranh', 'opening'],
    words: ['Lost Field', 'Mur De Son', 'Muddy Boots', 'Generator', 'Sunday Noon', 'Secret Quarry', 'Blue Van', 'Hangar Nord', 'No Flyer', 'Dust And Diesel'],
    parts: (d, h) => {
      const beat = shortKick(h, d.pick([4, 0, 7]), 0.45)
      const line = d.pick(['[~ x]*4', '[~ ~ x x]*4', '[~ x x ~]*4', '[~ ~ x ~]*3 [~ x x x]'])
      const low = d.pick(['donk:0', 'donk:1'])
      const bass = (struct: string) => `note("${h.roots(2)}").struct("${struct}").s("${low}").clip(.9).distort("1.3:.6")`
      const toy = d.pick(['rim:1', 'misc:1', 'tb', 'cb', 'lt'])
      return {
        ...kicks(beat, d, ['<x*4!3 [x x x [x x]]>', '<x*4!3 [x x [x ~ ~ x] x]>', '<x*4!7 [x*2 x*2 x*3 x*3]>']),
        bass: bass(line), bass2: bass(d.pick(['[~ x x x]*4', '[~ x x]*4', '[~ x]*3 [~ x x x]'])),
        clap: d.pick(['s("~ [cp,sd:3] ~ [cp,sd:3]")', 's("~ cp ~ <cp cp cp [cp cp]>")']), roll: snareRoll(),
        perc: `stack(s("~ cp ~ cp"), s("${toy}(${d.pick([5, 7, 11])},16,2)").speed("<1 1.2 .8 1.5>").pan(sine.range(.25, .75)).gain(.5))`,
        hats: `stack(s("[~ oh:3]*4").decay(.12), ${CLOSED(d, 's("hh:2*16")')})`, ride: `stack(s("[~ oh:1]*4").decay(.18), s("sh*16").gain("[.3 .6 .4 .7]*4").pan(.6))`,
        chords: darkChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.6),
  },
  /** The same kick under a sound system from Kingston. */
  raggatek: {
    genre: 'hardtek', bpm: [172, 182], modes: ['minor', 'dorian'], rhythms: SYNCOPATED, chords: [[0, 0, 6, 6], [0, 0, 3, 6], [0, 6, 5, 6], [0, 0, 5, 4]],
    hook: ['brass', 'organ', 'trumpet', 'muted'], riff: ['organ', 'clav'], soft: ['musette', 'muted', 'organ'],
    words: ['Bass Court', 'Rude Tractor', 'Lion In The Mud', 'Pull Up', 'Selecta Nord', 'Jungle Juice', 'Big Speaker', 'Sunny Rewind', 'Hot Pepper', 'Roots And Boots'],
    parts: (d, h) => {
      const beat = shortKick(h, d.pick([7, 0, 4]), 0.45)
      const stab = d.pick(['drawbar', 'ravekeys', 'brass80'])
      const skank = `${h.chords([0, 2, 4], 4)}.struct("${d.pick(['[~ x]*4', '[~ x ~ [x x]]*2', '[~ x]*3 [~ [x x]]'])}").s("${stab}").clip(.5).release(.03).hpf(300).postgain(1.6)`
      return {
        ...kicks(beat, d), bass: offbeat(h, d.pick(['boog', 'moog']), '[~ x x ~]*4', 1600), bass2: offbeat(h, 'boog', '[~ x x x]*3 [~ x [x x] x]', 1900),
        clap: d.pick(['s("~ [cp,sd:1] ~ [cp,sd:1]")', 's("brk").loopAt(2).chop(8).hpf(250).clip(1)']), roll: snareRoll('sd:1'),
        hats: `s("[~ oh:1]*4").decay(.15)`, ride: `stack(s("[~ oh:1]*4").decay(.2), s("sh*16").gain("[.3 .6]*8").pan(.6))`,
        riff: `${skank}.delay(.3).delaytime(.254).delayfeedback(.45)`, chords: `${h.chords([0, 2, 4, 6])}.pad(sine.range(600, 2600).slow(16)).attack(.2)`,
      }
    },
    form: (d) => danceForm(d, 0.5),
  },

  /** 1994: a rap could come any moment, the synth says it first. */
  'euro rave': {
    genre: 'eurodance', bpm: [136, 146], modes: ['minor'], rhythms: [...SYNCOPATED, [2, 1, 1, 2, 2, 4, 4], [3, 3, 2, 2, 2, 4]],
    chords: [[0, 5, 2, 6], [0, 5, 6, 0], [0, 6, 5, 6], [0, 3, 5, 6], [5, 6, 0, 0], [0, 5, 3, 4]],
    hook: ['ravekeys', 'softsaw', 'brass', 'swarm', 'retro'], riff: ['piano', 'ravekeys', 'organ'], soft: ['piano', 'singer', 'softsaw', 'pad'],
    words: ['Rhythm Tonight', 'Feel The Fire', 'Dream Machine', 'No Borders', 'Music Is My Key', 'Set Me Higher', 'Cosmic Girl', 'Saturday Forever', 'Radio Summer', 'Two To The Floor'],
    parts: (d, h) => {
      const box = d.pick(['RolandTR909', 'RolandTR707'])
      const beat = (struct: string) => `${kick}.struct("${struct}")${duck(0.14, 0.7)}`
      const kick = d.pick(['s("bd").bank("RolandTR909").distort("1:.8")', 's("bd:5")', 's("bd:3").distort("1:.8")'])
      const low = d.pick(['lately', 'juno', 'body'])
      const stabs = d.pick(['<[x ~ ~ x ~ ~ x ~ ~ ~ x ~ x ~ ~ ~] [x ~ ~ x ~ ~ x ~ x ~ x ~ x ~ ~ ~]>', '[x ~ x ~ ~ x ~ x ~ ~ x ~ x ~ ~ ~]'])
      return {
        ...kicks(beat, d), ...euroDrums(d, box), bass: offbeat(h, low, '[~ x]*4'), bass2: offbeat(h, low, d.pick(['[~ x x x]*4', '[~ ~ x x]*4'])),
        riff: `${h.chords([0, 2, 4, 7])}.struct("${stabs}").s("${d.pick(['grandpiano', 'ravekeys'])}").clip(1.3).release(.08).postgain(1.5)`,
        chords: brightChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.3),
  },
  /** Ten years later and further south: one plucked tune, blunt and impossible to forget. */
  'italo dance': {
    genre: 'eurodance', bpm: [132, 140], modes: ['minor', 'major'], rhythms: [[2, 2, 2, 2, 2, 2, 2, 2], [3, 3, 2, 3, 3, 2], [2, 2, 1, 1, 2, 2, 2, 4], [4, 2, 2, 4, 4], [2, 1, 1, 2, 2, 2, 2, 4]],
    chords: [[0, 5, 2, 6], [0, 4, 5, 3], [5, 3, 0, 4], [0, 3, 6, 2], [0, 6, 5, 4]],
    hook: ['buzz', 'retro', 'whistle', 'pwm', 'hollow'], riff: ['pluck', 'buzz', 'musette'], soft: ['piano', 'pluck', 'bell', 'nylon'],
    words: ['Blu Notte', 'Gelato Girl', 'Autostrada', 'Rimini Radio', 'Ciao Ragazzi', 'La La Lido', 'Vespa Dreams', 'Summer Coupon', 'Neon Beach', 'Ferragosto'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("${drum}").struct("${struct}")${duck(0.14, 0.7)}`
      const drum = d.pick(['bd:5', 'bd:3', 'bd:1'])
      const low = d.pick(['lately', 'moog', 'body'])
      return {
        ...kicks(beat, d), ...euroDrums(d, 'RolandTR909'), bass: offbeat(h, low, '[~ x]*4', 3000),
        bass2: `note("${h.roots(2)}").struct("x*8").add(note("[0 12]*4")).s("${low}").clip(.7).release(.02).lpf(2800).postgain(1.6)`,
        chords: brightChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.2),
  },

  /** A trance tune for people who will not wait for it. */
  'dream dance': {
    genre: 'hands up', bpm: [138, 143], modes: ['minor'], rhythms: [...SYNCOPATED, [6, 2, 4, 4], [3, 3, 3, 3, 4]],
    chords: [[0, 5, 2, 6], [5, 6, 0, 0], [0, 2, 5, 6], [0, 6, 5, 6], [5, 2, 6, 0]],
    hook: ['swarm', 'wall', 'viva', 'softsaw'], riff: ['anjuna', 'pluck', 'viva'], soft: ['piano', 'anjuna', 'singer', 'opening'],
    words: ['Ocean Of Hands', 'Never Alone', 'Starlight Express', 'Written In Neon', 'Heaven Is Loud', 'Last Summer', 'Angel Number', 'Into The Blue', 'Higher Ground', 'You And The Night'],
    parts: (d, h) => {
      const beat = (struct: string) => `note("${h.tonic()}").struct("${struct}").s("trancekick").clip(1)${duck(0.16, 0.95)}`
      const low = d.pick(['boog', 'staccato', 'juno'])
      return {
        ...kicks(beat, d), ...euroDrums(d, 'RolandTR909'), bass: offbeat(h, low, '[~ x]*4', 2200), bass2: offbeat(h, low, '[~ x x x]*4', 1900),
        riff: `${h.arp(d.pick([[0, 4, 7, 4], [7, 4, 2, 0], [0, 7, 4, 7]]), 4)}.pluck(sine.range(1200, 5000).slow(16)).delay(.35).delaytime(.32).delayfeedback(.4)`,
        chords: brightChords(d, h),
      }
    },
    form: (d) => danceForm(d),
  },
  /** The harder end: a bass that jumps and a lead that shouts. */
  'club bounce': {
    genre: 'hands up', bpm: [142, 150], modes: ['minor', 'harmonic minor'], rhythms: [[2, 2, 2, 2, 2, 2, 2, 2], [3, 3, 2, 3, 3, 2], [2, 1, 1, 2, 2, 2, 1, 1, 2, 2], [-2, 2, 2, 2, 4, 2, 2]],
    chords: [[0, 0, 5, 6], [0, 5, 6, 0], [0, 6, 5, 6], [0, 5, 3, 6]],
    hook: ['fifths', 'ravekeys', 'wall', 'hoover', 'swarm'], riff: ['hollow', 'ravekeys', 'acid', 'alpha'], soft: ['viva', 'pluck', 'opening', 'pad'],
    words: ['Jump The Queue', 'Louder Please', 'Bass In Your Face', 'Ladies Free', 'Dorfdisco', 'Hands Or Nothing', 'Kirmes King', 'One More Shot', 'Autoscooter', 'Headrush'],
    parts: (d, h) => {
      const beat = shortKick(h, d.pick([7, 0]), 0.5)
      const low = d.pick(['staccato', 'shock', 'lately'])
      const jump = (struct: string, steps: string) => `note("${h.roots(2)}").struct("${struct}").add(note("${steps}")).s("${low}").clip(.8).release(.02).lpf(2600).postgain(1.7)`
      return {
        ...kicks(beat, d), ...euroDrums(d, 'RolandTR909'), bass: jump('[~ x]*4', '0'), bass2: jump('[~ x ~ x]*4', d.pick(['[0 0 0 12]*4', '<0!3 [0 0 3 5]>'])),
        chords: brightChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.4),
  },

  /** 1995: a piano, a break and nobody who frowns. */
  'happy rave': {
    genre: 'happy hardcore', bpm: [166, 174], modes: ['major', 'minor'], rhythms: [...SYNCOPATED, [3, 3, 2, 2, 2, 4]],
    chords: [[0, 4, 5, 3], [5, 3, 0, 4], [3, 4, 0, 5], [0, 5, 3, 4], [3, 4, 5, 5]],
    hook: ['piano', 'ravekeys', 'whistle', 'bell'], riff: ['ravekeys', 'organ', 'piano'], soft: ['piano', 'singer', 'bell', 'musicbox'],
    words: ['Sunshine Baby', 'Candy Bracelet', 'Smile Machine', 'Forever Young Hearts', 'Fluffy Boots', 'Best Night Ever', 'Sugar Rush', 'White Gloves', 'Rainbow Lasers', 'Toytown Express'],
    parts: (d, h) => {
      const beat = shortKick(h, 7, 0.5)
      const jam = d.pick(['<[x ~ ~ x ~ ~ x ~ ~ ~ x ~ x ~ ~ ~] [x ~ ~ x ~ ~ x ~ x ~ ~ x ~ x ~ ~]>', '[x ~ x ~ ~ x ~ x ~ x ~ ~ x ~ x ~]'])
      const piano = `${h.chords([0, 2, 4, 7], 4)}.struct("${jam}").s("grandpiano").clip(1.4).release(.08).postgain(1.5)`
      return {
        ...kicks(beat, d), bass: offbeat(h, d.pick(['juno', 'lately']), '[~ x]*4'), bass2: offbeat(h, 'lately', '[~ x x ~]*4'),
        clap: d.pick(['s("brk").loopAt(2).chop(8).hpf(250).clip(1)', 'stack(s("~ cp ~ cp"), s("brk").loopAt(2).chop(8).hpf(500).clip(1).gain(.6))']), roll: snareRoll('sd:1'),
        hats: 's("[~ oh:1]*4").decay(.16)', ride: 'stack(s("[~ oh:1]*4").decay(.2), s("rd*8").decay(.2).gain("[.3 .5]*4"))',
        hook2: `stack(${LEADS[d.pick(['whistle', 'ravekeys', 'swarm'] as const)](h.bigger())},\n  ${piano}.gain(.5))`, riff: piano, chords: `${h.chords([0, 2, 4, 7])}.pad(saw.range(800, 5000).slow(16)).attack(.05)`,
      }
    },
    form: (d) => danceForm(d, 0.3),
  },
  /** What it grew into: the same smile with trance synths and a harder kick. */
  'uk hardcore': {
    genre: 'happy hardcore', bpm: [170, 176], modes: ['minor', 'major'], rhythms: [...SYNCOPATED, [6, 2, 4, 4], [3, 3, 3, 3, 4]],
    chords: [[0, 5, 2, 6], [5, 6, 0, 0], [5, 3, 0, 4], [0, 4, 5, 3], [0, 2, 5, 6]],
    hook: ['swarm', 'wall', 'viva', 'fifths'], riff: ['anjuna', 'hoover', 'alpha', 'viva'], soft: ['piano', 'anjuna', 'singer', 'violinist'],
    words: ['Raise Your Heart', 'Falling Upwards', 'Supernova Kids', 'Cloud Runner', 'Hold The Line', 'Electric Sky', 'After The Rain', 'Million Lights', 'Shooting Star', 'Next Generation'],
    parts: (d, h) => {
      const beat = shortKick(h, d.pick([0, 7, 9]), 0.5)
      const low = d.pick(['staccato', 'shock', 'boog'])
      return {
        ...kicks(beat, d), ...euroDrums(d, 'RolandTR909'), bass: offbeat(h, low, '[~ x]*4', 2400), bass2: offbeat(h, low, d.pick(['[~ x x x]*4', '[~ ~ x x]*4']), 2000),
        chords: brightChords(d, h),
      }
    },
    form: (d) => danceForm(d, 0.2),
  },
} satisfies Record<string, StyleSpec>
