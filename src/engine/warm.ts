// Disco, funk, synthwave and hip hop: music that sounds like a band or like a sampler that found one.
// Sources in docs/styles-research.md.
import { danceForm, duck, grooveForm, HALF_TIME, played, songForm, swing, SYNCOPATED } from './bricks'
import { LEADS } from './leads'
import type { StyleSpec } from './styles'
import type { Dice } from './theory'
import type { Track } from './track'

/** Octaves, with a walk into the next chord. */
const DISCO_BASS = [
  ['0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~', '0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~ 7 ~ 10 12'],
  ['0 ~ 12 0 ~ 0 12 ~ 0 ~ 12 0 ~ 7 10 ~'],
  ['0 ~ ~ 12 ~ ~ 0 ~ 0 ~ ~ 12 ~ 10 7 ~', '0 ~ ~ 12 ~ ~ 0 ~ 7 ~ 10 ~ 12 ~ 0 ~'],
]
const FUNK_BASS = [
  ['0 ~ ~ 0 ~ ~ 12 ~ ~ ~ 0 ~ 10 ~ 12 ~', '0 ~ ~ 0 ~ ~ 12 ~ ~ 5 ~ 6 7 ~ 10 ~'],
  ['0 ~ 0 ~ ~ ~ ~ 12 ~ 10 ~ 7 ~ ~ 3 5', '0 ~ 0 ~ ~ ~ ~ 12 ~ ~ ~ ~ ~ ~ ~ ~'],
  ['0 ~ ~ ~ ~ 0 ~ 3 ~ 5 ~ ~ 7 ~ 12 ~', '0 ~ ~ ~ ~ 0 ~ 3 ~ 5 ~ 10 ~ 12 ~ ~'],
]
/** Sixteenths on muted strings, some of them ring. */
const SCRATCHES = ['x ~ x x ~ x x ~ x ~ x x ~ x ~ x', '~ ~ x ~ x x ~ x ~ ~ x ~ x x ~ ~', 'x x ~ x ~ ~ x x ~ x ~ x x ~ x ~']

const slouch = (d: Dice, box: string, lean: number, kicks: string[], snare: string): Track['parts'] => {
  const beat = (struct: string) => `s("bd").bank("${box}").struct("${struct}")${duck(0.12, 0.4)}${swing(lean)}`
  return {
    kick: beat(d.pick(kicks)), kick2: beat(d.pick(kicks)), fill: beat('[x ~ ~ x] ~ [~ x x ~] [~ ~ x x]'),
    clap: `s("~ ${snare} ~ ${snare}")`, roll: `s("<~!6 [~ ~ ${snare} ~] [${snare} ~ ${snare} ${snare}]>")`,
    hats: `s("hh*8").bank("${box}").gain("[.8 .5]*4").decay(.07)${swing(lean / 2)}`,
    ride: `s("${d.pick(['hh*16', '[hh hh hh oh]*4'])}").bank("${box}").gain("[.7 .2 .5 .3]*4").decay(.07)${swing(lean)}`,
  }
}
const BOOM = [
  '<[x ~ ~ ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~] [x ~ ~ ~ ~ ~ ~ x ~ x x ~ ~ ~ ~ ~]>', '<[x ~ x ~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~] [x ~ ~ ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ x]>',
  '<[x ~ ~ x ~ ~ ~ ~ ~ x x ~ ~ ~ ~ ~] [x ~ ~ x ~ ~ ~ ~ x ~ ~ ~ ~ ~ x ~]>', 'x ~ ~ ~ ~ ~ x ~ ~ ~ x ~ ~ ~ ~ ~',
]
const BOOM_BASS = [
  ['0 ~ ~ ~ ~ ~ ~ 0 ~ ~ 0 ~ ~ ~ 7 ~', '0 ~ ~ ~ ~ ~ ~ 0 ~ ~ 3 ~ 5 ~ ~ ~'], ['0 ~ ~ 0 ~ ~ ~ ~ ~ ~ 12 ~ 10 ~ 7 ~', '0 ~ ~ 0 ~ ~ ~ ~ ~ ~ 0 ~ ~ ~ ~ ~'], ['0 ~ ~ ~ ~ ~ 7 ~ ~ ~ 0 ~ ~ ~ ~ ~'],
]

export const WARM = {
  'nu disco': {
    genre: 'disco', bpm: [114, 122], modes: ['minor', 'dorian', 'major', 'mixolydian'], rhythms: [...SYNCOPATED, [-2, 2, 4, 2, 2, 4], [6, 2, 4, 4]],
    chords: [[0, 3, 5, 4], [5, 3, 0, 4], [0, 5, 3, 4], [3, 4, 2, 5], [0, 0, 3, 4]],
    hook: ['violin', 'brass', 'softsaw', 'trumpet'], riff: ['clav', 'twang'], soft: ['epiano', 'violin', 'vibes', 'singer'],
    words: ['Mirrorball', 'Roller Rink', 'Satin Jacket', 'Studio Nights', 'Gold Lame', 'Dance Card', 'Velour', 'Second Champagne', 'High Heels', 'Star Machine'],
    parts: (d, h) => {
      const box = d.pick(['LinnDrum', 'RolandTR909', 'OberheimDMX'])
      const beat = (struct: string) => `s("bd").bank("${box}").struct("${struct}")${duck(0.13, 0.5)}`
      const low = d.pick(['lately', 'moog', 'indie']), bass = (bars: string[]) => `${played(h.roots(), bars)}.s("${low}").clip(1.1).release(.03).lpf(sine.range(1200, 3500).slow(16)).postgain(1.7)`
      const guitar = `${h.chords([2, 4, 6], 4)}.struct("${d.pick(SCRATCHES)}").s("cleanguitar").clip("<.35 .35 .9 .35 .35 .7>*16").hpf(350).release(.03).postgain(1.6).gain("[.9 .5 .7 .6]*4")`
      const tune = d.pick(['violin', 'brass', 'softsaw', 'trumpet'] as const)
      return {
        kick: beat('x*4'), kick2: beat('<x*4!3 [x x x [x ~ ~ x]]>'), fill: beat('x x x [x x]'), bass: bass(d.pick(DISCO_BASS)), bass2: bass(d.pick(DISCO_BASS)),
        clap: d.pick(['s("~ [cp,sd:1] ~ [cp,sd:1]")', `s("~ [cp,sd] ~ [cp,sd]").bank("${box}")`]), roll: 's("<cp*4 cp*4 cp*4 cp*4 cp*8 cp*8 [ht*4 mt*4] [mt*4 lt*4]>").gain(saw.range(.3, .9).slow(8))',
        hats: `stack(s("[~ oh]*4").bank("${box}").decay(.18), s("hh*16").bank("${box}").gain("[.5 .25 0 .3]*4"))`, ride: `stack(s("[~ oh]*4").bank("${box}").decay(.2), s("tb*16").gain("[.3 .2 .6 .25]*4").pan(.65))`,
        riff: guitar, hook: `stack(${LEADS[tune](h.tune())},\n  ${guitar}.gain(.45))`, hook2: `stack(${LEADS[tune](h.answer())},\n  ${guitar}.gain(.45))`,
        chords: `${h.chords([0, 2, 4, 7], 4)}.pad('junostrings', saw.range(900, 5000).slow(16)).attack(.15)`,
      }
    },
    form: (d) => danceForm(d, 0.3),
  },
  'italo disco': {
    genre: 'disco', bpm: [120, 128], modes: ['minor'], rhythms: [...SYNCOPATED, [4, 4, 4, 4], [6, 2, 4, 4], [3, 1, 4, 4, 4]],
    chords: [[0, 5, 6, 0], [0, 5, 2, 6], [0, 3, 6, 2], [5, 6, 0, 0], [0, 6, 5, 4]],
    hook: ['retro', 'pwm', 'whistle', 'jupiter', 'buzz'], riff: ['pluck', 'buzz'], soft: ['singer', 'robot', 'glass', 'jupiter'],
    words: ['Notte Al Neon', 'Riviera Laser', 'Capri Computer', 'Amore Digitale', 'Radio Rimini', 'Vespa Galattica', 'Spaghetti Robot', 'Milano Midnight', 'Cosmic Gelato', 'Ciao Satellite'],
    parts: (d, h) => {
      const box = d.pick(['LinnDrum', 'OberheimDMX', 'RolandTR707'])
      const beat = (struct: string) => `s("bd").bank("${box}").struct("${struct}")${duck(0.12, 0.4)}`
      const low = d.pick(['moog', 'juno', 'boog'])
      const bass = (bar: string) => `${played(h.roots(), [bar])}.s("${low}").clip(.8).release(.02).lpf(sine.range(1200, 3200).slow(16)).lpenv(1).lpd(.1).postgain(1.7)`
      return {
        kick: beat('x*4'), kick2: beat('<x*4!3 [x x x [x x]]>'), fill: beat('x x x*2 x*2'),
        bass: bass(d.pick(['0 ~ 0 12 0 ~ 0 12 0 ~ 0 12 0 ~ 0 12', '0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~ 0 ~ 12 ~', '0 0 12 0 0 12 0 0 12 0 0 12 0 0 12 0'])), bass2: bass('0 0 12 12 0 0 12 12 0 0 12 12 0 0 12 12'),
        clap: `stack(s("~ [sd,cp] ~ [sd,cp]").bank("${box}"), s("<~!3 [~ ~ ht*2 [mt lt]]>").bank("${box}").gain(.7))`, roll: 's("<cp*4 cp*4 cp*4 cp*4 cp*8 cp*8 [ht*4 mt*4] [mt*4 lt*4]>").gain(saw.range(.3, .9).slow(8))',
        hats: `s("${d.pick(['[~ oh]*4', '[hh hh oh hh]*4', 'hh*8'])}").bank("${box}").decay(.12).gain("[.8 .5]*4")`, ride: `stack(s("[~ oh]*4").bank("${box}").decay(.15), s("hh*16").bank("${box}").gain("[.6 .3]*8"))`,
        riff: `${h.arp(d.pick([[0, 4, 7, 4], [0, 2, 4, 7], [7, 4, 2, 4], [0, 7, 4, 7]]), 4)}.s("${d.pick(['manmachine', 'fmpluck', 'syncpluck', 'daft'])}").clip(.7).release(.05).postgain(1.7).delay(.25).delaytime(.36)`,
        chords: `${h.chords([0, 2, 4, 7])}.pad('${d.pick(['junostrings', 'choir', 'polymoog'])}', sine.range(900, 3800).slow(16)).attack(.1)`,
      }
    },
    form: songForm,
  },
  funk: {
    genre: 'disco', bpm: [100, 112], modes: ['dorian', 'mixolydian'], rhythms: [[2, 1, -1, 2, -2, 2, -6], [3, 3, 2, -8], [-4, 2, 2, 1, 1, -2, 4], [1, 1, -2, 4, -4, 4]], chords: [[0, 0, 0, 0], [0, 0, 3, 3], [0, 0, 0, 3], [0, 3, 0, 4]],
    hook: ['trumpet'], riff: ['clav'], soft: ['organ', 'epiano', 'sax'],
    words: ['Hot Sauce', 'Greasy Spoon', 'Platform Soul', 'Strut', 'Loose Change', 'Chicken Wire', 'Back Seat', 'Big Collar', 'On The One', 'Sweat Equity'],
    parts: (d, h) => {
      const lean = d.pick([0.08, 0.14]), low = d.pick(['lately', 'indie', 'cabinet'])
      const beat = (struct: string) => `s("${d.pick(['bd:0', 'bd:1'])}").struct("${struct}")${duck(0.1, 0.35)}${swing(lean)}`
      const bass = (bars: string[]) => `${played(h.roots(), bars)}.s("${low}").clip(1).release(.02).lpf(3000).lpenv(1.2).lpd(.08).postgain(1.8)${swing(lean)}`
      const clav = `${h.chords([0, 4, 6], 3)}.struct("${d.pick(SCRATCHES)}").s("clav").clip("<.5 .9 .4 .5 1>*16").release(.02).postgain(1.7).lpf(sine.range(1500, 6000).slow(8)).gain("[.9 .6 .8 .5]*4")${swing(lean)}`
      const guitar = `${h.chords([2, 4, 6], 4)}.struct("${d.pick(['~ ~ ~ ~ ~ ~ x x ~ ~ ~ ~ ~ ~ x ~', '~ ~ x ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~'])}").s("cleanguitar").clip(.6).hpf(350).postgain(1.6)${swing(lean)}`
      const horns = `${h.tune()}.layer(x=>x.s("trumpet"), x=>x.sub(note(12)).s("tenorsax").gain(.8)).clip(.9).release(.04).postgain(1.7).delay(.12).delaytime(.15)`
      return {
        kick: beat(d.pick(['<[x ~ x ~ ~ ~ ~ ~ ~ ~ x ~ ~ x ~ ~] [x ~ x ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~]>', '[x ~ ~ x] ~ [~ ~ x ~] [~ x ~ ~]', '[x ~ ~ ~] [~ ~ x ~] [~ ~ x ~] ~'])), kick2: beat('[x ~ x ~] [~ ~ ~ x] [~ x x ~] ~'), fill: beat('x ~ [x ~ x x] ~'),
        bass: bass(d.pick(FUNK_BASS)), bass2: bass(d.pick(FUNK_BASS)),
        clap: `stack(s("~ sd:1 ~ sd:1"), s("sd:0").struct("${d.pick(['~ ~ ~ ~ ~ ~ ~ x ~ x ~ x ~ ~ ~ ~', '~ ~ ~ ~ ~ ~ ~ x ~ x ~ ~ ~ ~ ~ x'])}").gain(.2))${swing(lean)}`, roll: 's("<[sd:1*4]!6 [sd:1*8] [ht*2 ht*2 mt*2 lt*4]>").gain(saw.range(.3, .9).slow(8))',
        hats: `s("${d.pick(['hh*16', '[hh hh hh hh hh hh oh hh]*2'])}").gain("[.8 .3 .6 .4]*4").decay(.07)${swing(lean)}`, ride: `s("[hh hh oh hh]*4").gain("[.8 .3 .6 .4]*4").decay(.09)${swing(lean)}`,
        riff: clav, hook: `stack(${horns},\n  ${guitar}.gain(.5))`, hook2: `stack(${horns},\n  ${clav}.gain(.55))`,
        chords: `${h.chords([0, 2, 4, 6])}.s("drawbar").clip(1).attack(.02).release(.1).lpf(4000).vib(6).vibmod(.05)`,
      }
    },
    form: grooveForm,
  },
  synthwave: {
    genre: 'electropop', bpm: [96, 114], modes: ['minor', 'dorian'], rhythms: [...HALF_TIME, [6, 2, 8], [3, 3, 2, 8], [6, 6, 4]],
    chords: [[0, 5, 2, 6], [0, 0, 5, 6], [5, 6, 0, 0], [0, 2, 6, 5], [0, 3, 5, 6]],
    hook: ['laserharp', 'crockett', 'sax', 'softsaw', 'wall'], riff: ['crockett'], soft: ['crockett', 'glass', 'dxpiano', 'sax'],
    words: ['Ocean Drive', 'Neon Rain', 'Night Pursuit', 'Chrome Sunset', 'Turbo Heart', 'Palm Shadow', 'Pager Love', 'Grid Runner', 'Midnight Convertible', 'VHS Dreams'],
    parts: (d, h) => {
      const beat = (struct: string) => `s("bd").bank("LinnDrum").struct("${struct}")${duck(0.15, 0.6)}`
      const low = d.pick(['juno', 'moog', 'boog'])
      const bass = (bar: string) => `${played(h.roots(), [bar])}.s("${low}").clip(.85).release(.02).lpf(sine.range(900, 2800).slow(16)).lpenv(1).lpd(.12).postgain(1.7)`
      return {
        kick: beat(d.pick(['x*4', 'x ~ x ~', '[x ~] ~ [x x] ~'])), kick2: beat('x*4'), fill: beat('x x x [x x]'), bass: bass(d.pick(['0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0', '0 ~ 0 0 0 ~ 0 0 0 ~ 0 0 0 ~ 0 0'])), bass2: bass('0 0 12 0 0 0 12 0 0 0 12 0 0 0 12 0'),
        clap: 's("~ [gsnare,sd:1] ~ [gsnare,sd:1]")', roll: 's("<[ht*4]!2 [ht*4]!2 [mt*4]!2 [mt*8] [lt*16]>").bank("LinnDrum").gain(saw.range(.4, .9).slow(8))',
        hats: 's("hh*8").bank("LinnDrum").gain("[.8 .5]*4")', ride: 's("hh*16").bank("LinnDrum").gain("[.8 .3 .5 .35]*4")',
        riff: `${h.arp(d.pick([[0, 2, 4, 7, 9, 7, 4, 2], [0, 4, 7, 4], [7, 4, 2, 4]]), 4)}.s("${d.pick(['crockett', 'syncpluck', 'fmpluck'])}").clip(.8).release(.1).postgain(1.6).lpf(sine.range(1500, 7000).slow(16)).delay(.3).delaytime(.4).delayfeedback(.4)`,
        chords: `${h.chords([0, 2, 4, 7])}.pad(sine.range(800, 3600).slow(16)).attack(.15)`,
      }
    },
    form: songForm,
  },

  'boom bap': {
    genre: 'hiphop', bpm: [86, 94], modes: ['minor', 'dorian'], rhythms: [[3, 3, 2, 8], [2, 2, 4, 8], [-2, 2, 4, 2, 6], [4, 2, 2, 4, 4]], chords: [[0, 0, 3, 3], [0, 5, 0, 4], [0, 0, 5, 4], [0, 3, 0, 3]],
    hook: ['vibes'], riff: ['epiano'], soft: ['vibes', 'piano', 'sax'],
    words: ['Corner Store', 'Subway Sleep', 'Cold Pizza', 'Stoop Talk', 'Fire Escape', 'Record Fair', 'Brown Paper', 'Block Party', 'Two Turntables', 'Winter Coat'],
    parts: (d, h) => {
      const lean = d.pick([0.2, 0.26, 0.3])
      const keys = d.pick(['epiano', 'grandpiano', 'vibes', 'drawbar'])
      // One chopped phrase that never stops coming round: the sampler is the band.
      const sample = (rhythm: string) => `${h.chords([0, 2, 4, 6])}.struct("${rhythm}").s("${keys}").clip(1.8).release(.08).lpf(3200).hpf(150).postgain(1.6)${swing(lean)}`
      const rhythm = d.pick(['<[x ~ ~ x ~ ~ x ~ ~ ~ ~ ~ x ~ ~ ~] [x ~ ~ x ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~]>', '<[x ~ ~ ~ ~ ~ x ~ ~ x ~ ~ ~ ~ ~ ~] [~ ~ x ~ ~ ~ x ~ ~ ~ ~ ~ x ~ ~ ~]>'])
      const horn = d.pick(['trumpet', 'tenorsax', 'vibes'])
      const bass = (bars: string[]) => `${played(h.roots(), bars)}.layer(x=>x.s("sine").gain(.9), x=>x.s("cabinet").hpf(110).lpf(1200).gain(.6)).clip(2).release(.05).postgain(1.6)${swing(lean)}`
      return {
        ...slouch(d, d.pick(['EmuSP12', 'AkaiMPC60']), lean, BOOM, d.pick(['sd:1', '[sd:1,rim]', 'sd:2'])), bass: bass(d.pick(BOOM_BASS)), bass2: bass(d.pick(BOOM_BASS)),
        hook: `stack(${sample(rhythm)}, ${h.tune(3)}.s("${horn}").clip(.9).release(.08).lpf(3500).gain(.7).postgain(1.6))`, hook2: `stack(${sample(rhythm)}, ${h.answer(3)}.s("${horn}").clip(.9).release(.08).lpf(3500).gain(.7).postgain(1.6))`,
        riff: sample(rhythm), chords: `${h.chords([0, 2, 4, 6])}.pad('junostrings', sine.range(700, 2200).slow(16)).attack(.2)`,
      }
    },
    form: grooveForm,
  },
  'lo-fi': {
    genre: 'hiphop', bpm: [80, 88], modes: ['dorian', 'major', 'minor'], rhythms: [[4, 4, 8], [6, 2, 8], [-4, 4, 2, 6], [3, 3, 10]], chords: [[3, 4, 2, 5], [1, 4, 0, 0], [0, 5, 1, 4], [3, 2, 1, 0]],
    hook: ['nylon'], riff: ['epiano'], soft: ['musicbox', 'epiano', 'nylon'],
    words: ['Homework', 'Tea Gone Cold', 'Rainy Window', 'Cat On Keyboard', 'Half Asleep', 'Desk Lamp', 'Sunday Slippers', 'Page Forty', 'Quiet Kitchen', 'Snooze'],
    parts: (d, h) => {
      const lean = d.pick([0.26, 0.32])
      const keys = d.pick(['epiano', 'dxpiano', 'grandpiano'])
      const tired = '.lpf(2600).hpf(140).vib(.7).vibmod(.12)'
      const comp = `${h.chords([0, 2, 4, 6, 8])}.struct("${d.pick(['<[x ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~ ~] [x ~ ~ ~ ~ ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~]>', '<[x ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~] [~ ~ x ~ ~ ~ ~ ~ x ~ ~ ~ ~ ~ ~ ~]>'])}").s("${keys}").clip(5).release(.25)${tired}.postgain(1.6)`
      const bass = (bars: string[]) => `${played(h.roots(), bars)}.layer(x=>x.s("sine").gain(.9), x=>x.s("juno").hpf(110).lpf(900).gain(.5)).clip(2.6).release(.06).postgain(1.6)`
      const tune = d.pick(['nylonguitar', 'vibes', 'musicbox', 'clarinet'])
      const sing = (N: string) => `stack(${comp}.gain(.8),\n  ${N}.s("${tune}").clip(1).release(.3)${tired}.gain(.7).postgain(1.7).delay(.2).delaytime(.35))`
      return {
        ...slouch(d, d.pick(['EmuSP12', 'AkaiMPC60', 'RolandTR808']), lean, BOOM, d.pick(['rim', '[rim,sd:1]', 'sd:1'])), bass: bass(d.pick(BOOM_BASS)), bass2: bass(d.pick(BOOM_BASS)),
        hook: sing(h.tune(3)), hook2: sing(h.answer(3)), riff: comp, chords: `${h.chords([0, 2, 4, 6])}.pad(sine.range(600, 1800).slow(16)).attack(.5)`,
      }
    },
    form: grooveForm,
  },
  'trip hop': {
    genre: 'hiphop', bpm: [82, 92], modes: ['minor', 'harmonic minor', 'phrygian'], rhythms: [[8, 8], [6, 10], [-4, 4, 8], [4, 4, 4, 4]], chords: [[0, 0, 5, 4], [0, 0, 1, 0], [0, 3, 5, 4], [0, 0, 6, 5]],
    hook: ['twang', 'violin'], riff: ['epiano'], soft: ['singer', 'violin', 'epiano', 'vibes'],
    words: ['Cigarette Dawn', 'Harbourside', 'Slow Poison', 'Black Umbrella', 'Glass Eye', 'Hotel Corridor', 'Drowned City', 'Paper Moon', 'Cold Spoon', 'Undertow'],
    parts: (d, h) => {
      const lean = d.pick([0.14, 0.2])
      const low = (bars: string[]) => `${played(h.roots(), bars)}.layer(x=>x.s("sine").gain(.9), x=>x.s("${d.pick(['moog', 'cabinet'])}").hpf(110).lpf(1100).gain(.6)).clip(2.4).release(.06).postgain(1.6)`
      const rhodes = `${h.chords([0, 2, 4, 6])}.struct("${d.pick(['<[x ~ ~ ~] [~ ~ x ~]>', '<[x ~ ~ x ~ ~ ~ ~] ~>', '[x ~ ~ ~ ~ ~ x ~]'])}").s("epiano").clip(3).release(.3).tremolosync(4).tremolodepth(.35).lpf(3000).postgain(1.6).delay(.3).delaytime(.5).delayfeedback(.4)`
      const voice = LEADS[d.pick(['twang', 'violin', 'laserharp'] as const)]
      return {
        ...slouch(d, 'EmuSP12', lean, BOOM, d.pick(['[sd:3,sd:1]', 'sd:2', '[sd:1,gsnare]'])),
        bass: low(d.pick(BOOM_BASS)), bass2: low(['0 ~ ~ ~ ~ ~ 0 ~ ~ ~ 3 ~ 5 ~ ~ ~', '0 ~ ~ ~ ~ ~ ~ ~ ~ ~ 1 ~ 0 ~ ~ ~']),
        hook: `stack(${voice(h.tune(3))}.room(.4),\n  ${rhodes}.gain(.6))`, hook2: `stack(${voice(h.answer(3))}.room(.4),\n  ${rhodes}.gain(.6))`, riff: rhodes,
        chords: `${h.chords([0, 2, 4])}.pad('junostrings', sine.range(600, 2400).slow(16)).attack(.6).room(.4)`,
      }
    },
    form: grooveForm,
  },
} satisfies Record<string, StyleSpec>
