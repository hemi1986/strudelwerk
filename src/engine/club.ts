// House, trance and melodic techno: four on the floor, but the groove lives between the kicks.
// Numbers and sources are in docs/styles-research.md.
import { brightChords, CLOSED, clubForm, danceForm, duck, FILLS, grooveForm, HALF_TIME, played, snareRoll, STEADY, swing, SYNCOPATED, technoDrums } from './bricks'
import type { StyleSpec } from './styles'
import type { Dice, Harmony } from './theory'
import type { Track } from './track'

const four = (d: Dice, sound: string, pump: string, extra = STEADY): Track['parts'] => {
  const beat = (struct: string) => `${sound}.struct("${struct}")${pump}`
  return { kick: beat('x*4'), kick2: beat(d.pick(extra)), fill: beat(d.pick(['x x x [x ~ ~ x]', 'x x [x ~ ~ x] [~ x]', 'x x x ~'])) }
}
/** Offbeat open hat, quiet sixteenths that lean back. */
const houseDrums = (d: Dice, box: string, lean: number): Track['parts'] => ({
  clap: d.pick([`s("~ cp ~ cp").bank("${box}")`, `s("~ [cp,sd:1] ~ [cp,sd:1]")`, `s("<[~ cp ~ cp]!3 [~ cp ~ [cp ~ ~ cp]]>").bank("${box}")`]),
  perc: `stack(s("~ cp ~ cp").bank("${box}"), s("${d.pick(['rim', 'cb', 'lt'])}(${d.pick([3, 5])},16,${d.pick([2, 3, 6])})").bank("RolandTR707").gain(.4).pan(.3))`,
  roll: `s("<cp*4 cp*4 cp*4 cp*4 cp*8 cp*8 cp*8 cp*16>").bank("${box}").gain(saw.range(.25, .8).slow(8))`,
  hats: `stack(s("[~ oh]*4").bank("${box}").decay(.14), s("hh*16").bank("${box}").decay(.05).gain("[${d.pick(['.45 .15 .3 .25', '.2 .4 .15 .35', '.5 .2 .2 .4'])}]*4"))${swing(lean)}`,
  ride: `stack(s("[~ oh]*4").bank("${box}").decay(.2), s("sh*16").gain("[.4 .2 .6 .3]*4").pan(.6), s("rd*4").decay(.25).gain(.35))${swing(lean)}`,
})
/** Chords somebody plays with one hand: short, off the beat, a little late. */
const comp = (N: string, rhythm: string, sound: string, lean: number, length = 2) =>
  `${N}.struct("${rhythm}").s("${sound}").clip(${length}).release(.12).postgain(1.6)${swing(lean)}`

const HOUSE_COMPS = [
  '<[x ~ ~ x ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~] [~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~ ~ ~ x ~]>',
  '<[~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ x ~ ~ x ~] [~ ~ ~ x ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~]>',
  '[~ ~ x ~ ~ ~ x ~ ~ ~ x ~ ~ x ~ ~]',
  '<[x ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ ~ ~] [x ~ ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~ ~]>',
]
const HOUSE_BASS = [
  ['0 ~ ~ 0 ~ ~ 12 ~ ~ 0 ~ ~ 10 ~ 12 ~', '0 ~ ~ 0 ~ ~ 12 ~ ~ 0 ~ 7 ~ ~ 10 ~'],
  ['~ ~ 0 ~ ~ 0 ~ ~ 0 ~ 12 ~ ~ 7 ~ ~', '~ ~ 0 ~ ~ 0 ~ ~ 0 ~ 12 ~ 10 ~ 7 ~'],
  ['0 ~ ~ ~ ~ ~ 0 ~ ~ 12 ~ ~ 7 ~ ~ ~', '0 ~ ~ ~ ~ ~ 0 ~ ~ 7 ~ ~ ~ ~ 10 12'],
  ['0 ~ 0 ~ ~ 12 ~ ~ 0 ~ ~ 7 ~ ~ 10 ~'],
]
/** Tech house: the bass line is the tune. Semitones above the root, it hardly moves. */
const TECH_BASS = [
  ['~ ~ 0 ~ ~ 0 0 ~ ~ ~ 0 ~ ~ 3 ~ 0', '~ ~ 0 ~ ~ 0 0 ~ ~ ~ 0 ~ 10 ~ 12 ~'],
  ['0 ~ ~ 0 ~ ~ 0 ~ 12 ~ ~ 0 ~ 10 ~ ~', '0 ~ ~ 0 ~ ~ 0 ~ 12 ~ ~ 0 ~ 3 5 ~'],
  ['~ 0 ~ 0 ~ ~ 12 ~ ~ 0 ~ 0 ~ ~ 10 ~'],
  ['~ ~ 0 0 ~ ~ 0 ~ ~ ~ 0 0 ~ 7 ~ 5', '~ ~ 0 0 ~ ~ 0 ~ ~ ~ 0 0 ~ 3 ~ ~'],
]
const HOOKS = ['~ ~ ~ 0 ~ ~ 12 ~ ~ ~ ~ 0 ~ ~ ~ ~', '0 ~ ~ 0 ~ ~ 0 ~ ~ ~ 3 ~ ~ ~ ~ ~', '~ ~ 0 ~ ~ ~ 0 ~ ~ 10 ~ ~ 12 ~ ~ ~', '~ ~ ~ ~ 0 ~ 0 ~ ~ ~ ~ ~ 7 ~ 0 ~']
const RIDDIMS = ['x ~ ~ x ~ ~ x ~ ~ ~ x ~ x ~ ~ ~', 'x ~ ~ x ~ ~ ~ x ~ ~ x ~ ~ x ~ ~', '~ ~ x ~ ~ x ~ ~ x ~ ~ x ~ ~ x ~']

const tranceKick = (h: Harmony) => `note("${h.tonic()}").s("trancekick").clip(1)`
const tranceDrums = (d: Dice): Track['parts'] => ({
  clap: d.pick(['s("~ [cp,sd:1] ~ [cp,sd:1]")', 's("~ cp ~ cp")', 's("<[~ [cp,sd:3] ~ [cp,sd:3]]!3 [~ [cp,sd:3] ~ [[cp,sd:3] ~ ~ sd:3]]>")']),
  roll: snareRoll('sd:1'),
  hats: d.pick([`stack(s("[~ oh:1]*4").decay(.2), ${CLOSED(d, 's("hh:2*16")')})`, 's("[~ oh:1]*4").decay(.22)']),
  ride: `stack(s("[~ oh:1]*4").decay(.24), s("rd*8").decay(.25).gain("[.3 .6]*4"), ${CLOSED(d, 's("sh*16")')})`,
})
/** The gate every trance synth breathes through. */
const GATES = ['x ~ x x ~ x x ~ x x ~ x ~ x x x', 'x x ~ x x ~ x x ~ x x ~ x ~ x ~', 'x ~ x x ~ x x ~ x ~ x x ~ x x ~']

export const CLUB = {
  'deep house': {
    genre: 'house', bpm: [118, 124], modes: ['dorian', 'minor'], rhythms: [...HALF_TIME, [-4, 2, 2, 4, 4], [3, 3, 2, 8]],
    chords: [[0, 0, 3, 3], [0, 3, 0, 4], [0, 5, 3, 4], [0, 0, 5, 6], [3, 4, 0, 0]],
    hook: ['vibes'], riff: ['epiano'], soft: ['epiano', 'vibes', 'sax', 'dxpiano'],
    words: ['Night Swim', 'Velvet Rope', 'Quarter Past Three', 'Slow Elevator', 'Blue Smoke', 'Basement Garden', 'Last Taxi', 'Rooftop', 'Warm Vinyl', 'Two Rooms Down'],
    parts: (d, h) => {
      const box = d.pick(['RolandTR909', 'RolandTR707', 'RolandTR808']), lean = d.pick([0.12, 0.16, 0.2])
      const N = h.chords(d.pick([[0, 2, 4, 6], [2, 4, 6, 8], [0, 4, 6, 9]]))
      const [sound, answer] = d.pick([['epiano', 'polymoog'], ['dxpiano', 'jupiter'], ['drawbar', 'epiano'], ['prophet', 'epiano']])
      const rhythm = d.pick(HOUSE_COMPS)
      const low = d.pick(['juno', 'moog', 'boog', 'cabinet'])
      const bass = (bars: string[]) => `${played(h.roots(), bars)}.s("${low}").clip(1.4).release(.04).lpf(sine.range(700, 1800).slow(16)).postgain(1.7)${swing(lean)}`
      const echo = '.delay(.3).delaytime(.366).delayfeedback(.4)'
      return {
        ...four(d, d.pick([`s("bd").bank("${box}")`, 's("bd:3")', 's("bd:7")']), duck(0.15, 0.6)), ...houseDrums(d, box, lean),
        bass: bass(d.pick(HOUSE_BASS)), bass2: bass(d.pick(HOUSE_BASS)),
        hook: `${comp(N, rhythm, sound, lean)}.lpf(sine.range(1400, 5000).slow(16))${echo}`,
        hook2: `stack(${comp(N, rhythm, sound, lean)}${echo}, ${h.tune()}.s("${d.pick(['vibes', 'tenorsax', 'clarinet'])}").clip(1).release(.2).postgain(1.5).gain(.7).delay(.3).delaytime(.366))`,
        riff: `${comp(N, d.pick(HOUSE_COMPS), answer, lean, 1.2)}.lpf(saw.range(700, 3500).slow(16))${echo}`,
        chords: `${N}.pad(sine.range(700, 2600).slow(16)).attack(.4)`,
      }
    },
    form: grooveForm,
  },
  'tech house': {
    genre: 'house', bpm: [126, 130], modes: ['minor', 'phrygian', 'dorian'], chords: [[0, 0, 0, 0], [0, 0, 0, 6], [0, 0, 3, 0]], rhythms: [[3, 3, 2, -8], [-4, 2, -2, 3, -5]],
    hook: ['buzz'], riff: ['buzz'], soft: ['pluck', 'hollow'],
    words: ['Sunglasses', 'Pool Party', 'Cash Desk', 'Low Rider', 'Terrace', 'Whisper Down', 'Bad Tan', 'Elbow Room', 'Wrong Floor', 'Hips First'],
    parts: (d, h) => {
      const box = d.pick(['RolandTR909', 'RolandTR808', 'RolandTR707']), lean = d.pick([0.1, 0.14, 0.18])
      const line = d.pick(TECH_BASS), low = d.pick(['lately', 'moog', 'shock', 'xox', 'body'])
      const bass = (bars: string[], top: string) => `${h.riff([bars[0], bars[0], bars[0], bars.at(-1)!], 1)}.s("${low}").clip(1.1).release(.02).lpf(${top}).lpenv(1.5).lpd(.1).lps(.3).postgain(1.8)${swing(lean)}`
      const toy = d.pick(['daft', 'chonk', 'manmachine', 'fmpluck']), call = d.pick(HOOKS)
      const hook = (bars: string[]) => `${h.riff(bars, 3)}.s("${toy}").clip(1).release(.04).postgain(1.7).delay(.25).delaytime(.352).delayfeedback(.35)${swing(lean)}`
      return {
        ...four(d, d.pick([`s("bd").bank("RolandTR909")`, 's("bd:5")', 's("bd:1")']), duck(0.12, 0.7)), ...houseDrums(d, box, lean),
        bass: bass(line, 'sine.range(900, 3000).slow(16)'), bass2: bass(d.pick(TECH_BASS), 'saw.range(900, 4500).slow(16)'),
        hook: hook([call, call, call, d.pick(HOOKS)]),
        hook2: `stack(${hook([call, d.pick(HOOKS)])}, s("shout:<0 1>").struct("<[~ ~ ~ ~ ~ ~ x ~] ~ [~ ~ x ~ ~ ~ x ~] ~>").delay(.3).delaytime(.352).gain(.6))`,
        riff: `s("${d.pick(['rim(5,16,2)', 'cb(3,16,3)', 'ht(3,16,6)', 'rim(7,16,1)'])}").bank("${d.pick(['RolandTR707', 'RolandTR808'])}").gain(.6).delay(.3).delaytime(.352).delayfeedback(.4)${swing(lean)}`,
        chords: `${h.chords([0, 4, 6])}.struct("[~ ~ ~ x] ~ ~ ~").stab(saw.range(500, 2600).slow(16)).delay(.6).delaytime(.352).delayfeedback(.6)`,
      }
    },
    form: clubForm,
  },
  'afro house': {
    genre: 'house', bpm: [118, 123], modes: ['minor', 'dorian', 'harmonic minor'], rhythms: [[3, 3, 4, 3, 3], [3, 3, 2, 3, 3, 2], [-2, 2, 4, 2, 2, 4], [6, 6, 4], [3, 5, 3, 5]],
    chords: [[0, 0, 5, 6], [0, 0, 3, 4], [0, 5, 0, 6], [0, 0, 0, 5]],
    hook: ['marimba', 'kalimba', 'ney', 'munchkin'], riff: ['kalimba', 'marimba', 'koto'], soft: ['ney', 'kalimba', 'nylon'],
    words: ['Red Earth', 'Long Shadow', 'River Mouth', 'Sun Council', 'Dust Dance', 'Baobab', 'Night Market', 'Salt Road', 'Two Moons', 'Fire Circle'],
    parts: (d, h) => {
      const lean = d.pick([0.1, 0.15])
      // The drums are the star here, so they sit with the hats instead of behind the kick.
      const drums = (busy: number) => `stack(
  s("sh*16").gain("[.6 .25 .4 .3]*4").pan(.6),
  s("rim").bank("RolandTR707").struct("${d.pick(RIDDIMS)}").gain(.5).pan(.35),
  s("${d.pick(['lt', 'mt'])}").struct("${d.pick(['~ ~ ~ x ~ ~ x ~ ~ ~ ~ x ~ ~ x ~', '~ ~ x ~ ~ ~ ~ x ~ ~ x ~ ~ ~ x x'])}").speed("<1 1.2>*4").gain(${busy}),
  s("ht").struct("${d.pick(['~ x ~ ~ ~ x ~ ~ ~ x ~ ~ ~ ~ ~ x', '~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ x ~ x ~'])}").speed("<1.3 1.1 1.5>*4").gain(${busy}).pan(.7)
)${swing(lean)}`
      /** The log drum: a wooden thump that is bass and drum at once. */
      const log = (bars: string[]) => `${played(h.roots(2), bars)}.s("donk:${d.pick([0, 1])}").clip(1.8)${swing(lean)}`
      const lines = [['0 ~ ~ ~ ~ ~ 0 ~ ~ ~ 12 ~ ~ 7 ~ ~', '0 ~ ~ ~ ~ ~ 0 ~ ~ ~ 7 ~ 10 ~ 12 ~'], ['~ ~ ~ 0 ~ ~ 0 ~ ~ ~ ~ 0 ~ ~ 7 ~'], ['0 ~ ~ 0 ~ ~ ~ ~ 0 ~ ~ 0 ~ 7 ~ ~', '0 ~ ~ 0 ~ ~ ~ ~ 12 ~ 10 ~ 7 ~ ~ ~']]
      return {
        ...four(d, d.pick(['s("bd:3")', 's("bd:7")', 's("bd").bank("RolandTR909")']), duck(0.16, 0.6)), hats: drums(0.5), ride: drums(0.8),
        clap: d.pick(['s("~ cp ~ cp").gain(.7)', 's("<~ [~ ~ ~ cp]>")', 's("~ rim:1 ~ rim:1")']), roll: 's("<lt*4 lt*4 mt*4 mt*4 mt*8 mt*8 ht*8 ht*16>").gain(saw.range(.3, .9).slow(8))',
        bass: log(d.pick(lines)), bass2: `stack(${log(d.pick(lines))}, note("${h.roots()}").s("moog").clip(.95).lpf(700).gain(.5))`,
        chords: `${h.chords([0, 2, 4, 6])}.pad(sine.range(500, 2400).slow(16)).attack(.8).room(.4)`,
      }
    },
    form: grooveForm,
  },
  'piano house': {
    genre: 'house', bpm: [122, 128], modes: ['minor', 'major', 'mixolydian'], rhythms: SYNCOPATED,
    chords: [[0, 5, 2, 6], [5, 3, 0, 4], [0, 4, 5, 3], [5, 6, 0, 0], [0, 3, 5, 4], [3, 4, 5, 5]],
    hook: ['piano'], riff: ['organ'], soft: ['singer', 'piano', 'epiano'],
    words: ['Hands Up Sunday', 'Everybody Knows', 'Good Weather', 'Better Days', 'Ladder To The Roof', 'All Night Diner', 'Gospel Hour', 'Take Me There', 'Summer Ninety', 'Open Windows'],
    parts: (d, h) => {
      const box = d.pick(['RolandTR909', 'RolandTR707']), lean = d.pick([0.06, 0.12])
      const beat = d.pick(['<[x ~ ~ x ~ ~ x ~ ~ ~ x ~ ~ x ~ ~] [x ~ ~ x ~ ~ x ~ ~ x ~ x ~ ~ x ~]>', '[x ~ ~ x ~ ~ x ~ ~ x ~ ~ x ~ x ~]', '<[x ~ x ~ ~ x ~ x ~ ~ x ~ ~ x ~ ~] [~ ~ x ~ ~ x ~ x ~ ~ x ~ x ~ ~ ~]>'])
      const low = d.pick(['lately', 'juno', 'body'])
      const bass = (bars: string[]) => `${played(h.roots(), bars)}.s("${low}").clip(1.2).release(.03).lpf(2200).postgain(1.7)${swing(lean)}`
      const piano = (N: string) => comp(N, beat, 'grandpiano', lean, 1.6)
      return {
        ...four(d, 's("bd").bank("RolandTR909")', duck(0.13, 0.6)), ...houseDrums(d, box, lean),
        bass: bass(d.pick(HOUSE_BASS)), bass2: bass(['0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 12']),
        hook: piano(h.chords([0, 2, 4, 7])), hook2: `stack(${piano(h.chords([0, 2, 4, 7]))}, ${piano(h.chords([4, 7], 4))}.gain(.6), ${h.tune()}.s("vocal").clip(1).release(.1).gain(.6).delay(.25))`,
        riff: `${comp(h.chords([0, 2, 4]), d.pick(HOUSE_COMPS), 'drawbar', lean, 1.2)}.delay(.2).delaytime(.36)`,
        chords: `${h.chords([0, 2, 4, 7])}.pad(saw.range(700, 4500).slow(16)).attack(.1)`,
      }
    },
    form: (d) => danceForm(d, 0.2),
  },

  'uplifting trance': {
    genre: 'trance', bpm: [136, 141], modes: ['minor'], rhythms: [...SYNCOPATED, [6, 2, 4, 4], [6, 6, 4], [3, 3, 3, 3, 4]],
    chords: [[0, 5, 2, 6], [5, 6, 0, 0], [0, 2, 5, 6], [5, 2, 6, 0], [0, 6, 5, 6], [5, 6, 0, 2]],
    hook: ['wall', 'swarm', 'viva', 'fifths'], riff: ['anjuna', 'pluck', 'viva'], soft: ['anjuna', 'piano', 'opening', 'bell', 'violin'],
    words: ['Above The Weather', 'First Light', 'Arctic Sun', 'Coming Home', 'Altitude', 'Glass Ocean', 'Silver Coast', 'Thousand Suns', 'Open Sky', 'Morning Flight'],
    parts: (d, h) => {
      const gate = d.pick(GATES), low = d.pick(['boog', 'staccato', 'moog'])
      const rolling = `note("${h.roots()}").struct("[~ x x x]*4").roll('${low}', sine.range(500, 1600).slow(16))`
      return {
        ...four(d, tranceKick(h), duck(0.17, 0.9)), fill: `${tranceKick(h)}.struct("${d.pick(FILLS)}")${duck(0.17, 0.9)}`, ...tranceDrums(d),
        bass: rolling, bass2: `stack(${rolling}, note("${h.roots(2)}").struct("[~ x]*4").s("${low}").clip(.9).release(.02).lpf(2600).postgain(1.4).gain(.6))`,
        riff: `${h.arp(d.pick([[0, 4, 7, 4], [7, 4, 2, 0], [0, 2, 4, 7, 9, 7, 4, 2]]), 4)}.pluck(sine.range(900, 4500).slow(16)).delay(.4).delaytime(.32).delayfeedback(.45)`,
        chords: d.pick([brightChords(d, h), `${h.chords([0, 2, 4, 7])}.struct("${gate}").s("jp8k").clip(.75).release(.05).lpf(saw.range(600, 6000).slow(16)).postgain(1.4)`]),
      }
    },
    form: (d) => danceForm(d),
  },
  'progressive trance': {
    genre: 'trance', bpm: [126, 132], modes: ['minor', 'dorian'], rhythms: [...HALF_TIME, [3, 3, 2, 4, 4], [6, 4, 6]],
    chords: [[0, 0, 5, 5], [0, 5, 3, 6], [0, 0, 2, 6], [5, 5, 0, 0], [0, 6, 5, 5]],
    hook: ['pluck', 'anjuna', 'softsaw', 'crockett'], riff: ['pluck'], soft: ['opening', 'anjuna', 'singer', 'epiano'],
    words: ['Slow Horizon', 'Harbour Lights', 'Drift', 'Between Stations', 'Low Tide', 'Parallel Lines', 'Quiet Motor', 'Evening Shift', 'Glide Path', 'Far Shore'],
    parts: (d, h) => {
      const gate = d.pick(GATES), synth = d.pick(['jp8k', 'saws96', 'swarm'])
      const breath = (N: string, top: string) => `${N}.struct("${gate}").s("${synth}").clip(.7).release(.04).lpf(${top}).lpenv(1.5).lpd(.15).lps(.3).postgain(1.4)`
      return {
        ...four(d, tranceKick(h), duck(0.18, 0.8)), ...tranceDrums(d),
        bass: `note("${h.roots()}").struct("${d.pick(['[~ ~ x ~]*4', '[~ x x ~]*4', '[~ ~ x x]*4'])}").roll(sine.range(400, 1500).slow(16))`,
        bass2: `note("${h.roots()}").struct("${gate}").roll(sine.range(400, 1800).slow(16))`,
        riff: breath(h.chords([0, 4]), 'sine.range(700, 4000).slow(32)'), chords: breath(h.chords([0, 2, 4, 6]), 'saw.range(500, 5000).slow(16)'),
      }
    },
    form: (d) => danceForm(d),
  },
  'melodic techno': {
    genre: 'techno', bpm: [122, 127], modes: ['minor', 'phrygian', 'harmonic minor'], rhythms: [...HALF_TIME, [3, 3, 2, 8], [6, 6, 4]],
    chords: [[0, 0, 5, 5], [0, 0, 5, 6], [0, 0, 3, 5], [0, 5, 0, 6]],
    hook: ['pluck', 'opening', 'laserharp', 'crockett'], riff: ['pluck'], soft: ['singer', 'opening', 'violin', 'piano'],
    words: ['Afterimage', 'Cathedral Static', 'Eclipse', 'Black Mirror Lake', 'Gravity Well', 'Silent Engine', 'Event Horizon', 'Monolith', 'Orbit Decay', 'Night Signal'],
    parts: (d, h) => {
      const synth = d.pick(['daft', 'syncpluck', 'chonk', 'millennium'])
      const arp = (shape: number[], octave: number, top: string) => `${h.arp(shape, octave)}.s("${synth}").clip(.8).release(.06).lpf(${top}).lpenv(1.5).lpd(.12).lps(.2).postgain(1.6).delay(.35).delaytime(.36).delayfeedback(.45)`
      const shape = d.pick([[0, 4, 7, 4, 2, 4, 7, 9], [0, 0, 7, 0, 4, 0, 2, 0], [0, 7, 4, 7, 2, 7, 4, 2]])
      return {
        ...technoDrums(d), ...four(d, d.pick(['s("bd:3").distort("1:.8")', 's("bd:5")', 's("bd").bank("RolandTR909")']), duck(0.18, 0.85)),
        bass: `note("${h.roots()}").struct("[~ x x x]*4").roll(sine.range(300, 1200).slow(16))`, bass2: `note("${h.roots()}").struct("x*16").s("moog").velocity("[.5 .8 1 .8]*4").clip(.8).release(.02).lpf(saw.range(500, 2400).slow(16)).postgain(1.7)`,
        riff: arp(shape, 3, 'sine.range(600, 4500).slow(16)'), hook2: `stack(${arp(shape, 4, 'saw.range(1200, 7000).slow(16)')}, ${h.tune()}.s("${d.pick(['laserharp', 'saws96', 'vocal'])}").clip(1).release(.15).gain(.8).delay(.3))`,
        chords: `${h.chords([0, 2, 4, 7])}.pad(saw.range(500, 3500).slow(16)).attack(.3)`,
      }
    },
    form: (d) => danceForm(d),
  },
} satisfies Record<string, StyleSpec>
