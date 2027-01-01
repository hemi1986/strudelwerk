// Who sings the tune. Every entry turns a melody in octave 4 into a finished sound.
// Most are recordings of real synth patches, see scripts/instruments.py.
// `postgain` brings them all to about the same level, so a new track never jumps out.

const ECHO = '.delay(.3).delaytime(.296).delayfeedback(.4)'
const chip = (N: string, rest: string) => `${N}${rest}.attack(.001).release(.01).postgain(1.7)`
/** A recorded instrument, played as long as the note is written. */
const real = (name: string, rest = '') => (N: string) => `${N}.s("${name}").clip(1).release(.08).postgain(1.9)${rest}`

export const LEADS = {
  // Big and trancey
  wall: (N) => `${N}
  .layer(x=>x.s("jp8k"), x=>x.add(note(12)).s("saws96").hpf(900).gain(.5), x=>x.sub(note(12)).s("swarm").gain(.6))
  .clip(1).release(.12).postgain(1.6)${ECHO}`,
  swarm: real('swarm', `.lpf(6500)${ECHO}`),
  fifths: (N) => `${N}.layer(x=>x.s("warehouse"), x=>x.add(note(7)).s("warehouse").gain(.45), x=>x.sub(note(12)).s("jp8k").gain(.4)).clip(1).release(.1).postgain(1.6)`,
  opening: real('saws96', '.release(.2).lpf(saw.range(600, 9000).slow(16)).delay(.3).delaytime(.296).delayfeedback(.45)'),
  viva: real('viva', ECHO),
  pad: (N) => `${N}.pad('choir', saw.range(900, 7000).slow(16)).attack(.03).release(.6)`,
  // Dirty
  shout: real('screamsaw', '.penv(7).pdecay(.05).distort("1.4:.5").hpf(300).lpf(sine.range(3000, 9000).slow(8))'),
  wave: real('syncs', '.distort("1.2:.6").hpf(250)'),
  siren: real('dirtycore', '.penv("<12 -12 5 12>").pdecay(.12).distort("1.5:.5").hpf(400)'),
  sting: (N) => `${N}.s("screech:<0 2>").clip(.9).delay(.3).delaytime(.197).delayfeedback(.4)`,
  hoover: (N) => `${N}.sub(note(12)).s("mentasm").clip(1).postgain(1.9).penv("<-5 0 -7 0>").pdecay(.09).release(.06).delay(.2).delaytime(.197)`,
  alpha: (N) => `${N}.sub(note(12)).s("alpha").clip(1).postgain(1.9).penv("<0 -12 0 -5>").pdecay(.1).release(.06).distort("1:.7").delay(.2).delaytime(.197)`,
  dirt: (N) => `${N}.sub(note(12)).s("wreck").clip(.8).postgain(1.9).release(.03).lpf(3800).lpenv(1.5).lpd(.12)`,
  harsher: real('harsher', '.clip(.85).hpf(250)'),
  shredder: real('shredder', '.hpf(300).delay(.25).delaytime(.197).delayfeedback(.35)'),
  welding: real('welding', '.clip(.8).hpf(250).lpf(7000)'),
  // Machines
  acid: (N) => `${N}.sub(note(24)).acid(sine.range(500, 2600).slow(8), "0 0 1 0 0 1 0 1").distort("1.6:.5").postgain(3)`,
  hollow: real('tropics', '.delay(.3).delaytime(.197).delayfeedback(.4)'),
  ravekeys: real('ravekeys', '.delay(.25).delaytime(.197).delayfeedback(.35)'),
  brass: (N) => `${N}.sub(note(12)).s("jump").clip(1).postgain(1.9).release(.06)`,
  // Half violin, half machine
  blackheart: real('blackheart', '.hpf(150).delay(.25).delaytime(.197).delayfeedback(.35)'),
  ironface: real('ironface', '.clip(.9).hpf(250).lpf(7000)'),
  buzz: real('manmachine', '.delay(.2).delaytime(.12)'),
  // Clean and sweet
  pluck: real('syncpluck', '.lpf(sine.range(1500, 8000).slow(16)).delay(.4).delaytime(.296).delayfeedback(.5)'),
  anjuna: real('anjuna', '.release(.3).delay(.4).delaytime(.296).delayfeedback(.5)'),
  bell: real('fmpluck', '.release(.4).delay(.35).delaytime(.296).delayfeedback(.45)'),
  whistle: (N) => `${N}.add(note(12)).s("triangle").fmi(1.1).fmh(2).vib(6).vibmod(.18)
  .attack(.01).decay(.3).sustain(.7).release(.25).distort("1:.6").delay(.4).delaytime(.296).delayfeedback(.5)`,
  glass: real('millennium', '.release(.3).delay(.3).delaytime(.375).delayfeedback(.35)'),
  singer: real('vocal', '.vib(5).vibmod(.1).delay(.25).delaytime(.375).delayfeedback(.35)'),
  softsaw: real('classic', '.lpf(5000).delay(.25).delaytime(.375).delayfeedback(.35)'),
  retro: real('retro', '.delay(.25).delaytime(.375).delayfeedback(.35)'),
  pwm: real('pwm', '.vib(5).vibmod(.08).lpf(6000).delay(.25).delaytime(.375).delayfeedback(.3)'),
  jupiter: real('jupiter', '.release(.15).delay(.25).delaytime(.375).delayfeedback(.3)'),
  // Guitars, see scripts/guitars.py
  guitar: real('leadguitar', `.postgain(1.45).vib(5).vibmod(.06)${ECHO}`),
  power: (N) => `${N}.sub(note(12)).s("powerchord").clip(1).release(.06).postgain(2.25)`,
  twang: real('cleanguitar', '.postgain(1.7).release(.25).delay(.3).delaytime(.296).delayfeedback(.4)'),
  nylon: real('nylonguitar', '.release(.4)'),
  // Keys
  epiano: real('epiano', '.release(.25).delay(.2).delaytime(.375).delayfeedback(.3)'),
  dxpiano: real('dxpiano', '.release(.3).delay(.25).delaytime(.375).delayfeedback(.35)'),
  piano: real('grandpiano', '.release(.3).delay(.2).delaytime(.296).delayfeedback(.35)'),
  organ: real('drawbar', '.vib(6).vibmod(.06)'),
  church: real('pipeorgan', '.release(.2).room(.5)'),
  clav: real('clav', '.release(.03).lpf(sine.range(1800, 7000).slow(8))'),
  harpsi: real('harpsichord', '.release(.12).delay(.2).delaytime(.296).delayfeedback(.3)'),
  musette: real('accordion', '.release(.06)'),
  // Struck and plucked
  marimba: real('marimba', '.release(.4).delay(.3).delaytime(.296).delayfeedback(.45)'),
  kalimba: real('kalimba', '.release(.4).delay(.35).delaytime(.296).delayfeedback(.5)'),
  musicbox: real('musicbox', '.release(.5).delay(.3).delaytime(.375).delayfeedback(.4)'),
  vibes: real('vibes', '.release(.5).delay(.2).delaytime(.375).delayfeedback(.35)'),
  santoor: real('santoor', '.release(.3).delay(.3).delaytime(.197).delayfeedback(.4)'),
  dantranh: real('dantranh', '.release(.3).delay(.3).delaytime(.296).delayfeedback(.4)'),
  glassharp: real('glassharp', '.attack(.04).release(.4).delay(.25).delaytime(.375).delayfeedback(.35)'),
  bowed: real('bowedvibes', '.attack(.03).release(.5).delay(.25).delaytime(.375).delayfeedback(.35)'),
  koto: real('koto', '.release(.3).delay(.3).delaytime(.296).delayfeedback(.4)'),
  // Bowed, blown and sung
  violin: real('violin', '.attack(.03).vib(5.5).vibmod(.12).delay(.25).delaytime(.375).delayfeedback(.35)'),
  violinist: real('soloviolin', '.attack(.02).release(.15).delay(.25).delaytime(.375).delayfeedback(.35)'),
  tremolo: real('violintrem', '.release(.15).delay(.2).delaytime(.375).delayfeedback(.3)'),
  spiccato: real('violinspic', '.delay(.25).delaytime(.197).delayfeedback(.35)'),
  cellist: (N) => `${N}.sub(note(12)).s("celli").clip(1).attack(.03).release(.2).postgain(1.9).delay(.15).delaytime(.375).delayfeedback(.3)`,
  shiver: (N) => `${N}.sub(note(12)).s("cellotrem").clip(1).release(.2).postgain(1.9)`,
  psaltery: real('psaltery', '.release(.3).delay(.3).delaytime(.375).delayfeedback(.4)'),
  oboe: real('oboe', '.attack(.02).release(.1).delay(.25).delaytime(.375).delayfeedback(.35)'),
  muted: real('mutedtrumpet', '.release(.1).delay(.3).delaytime(.296).delayfeedback(.4)'),
  ney: real('ney', '.penv(-1).pdecay(.06).delay(.3).delaytime(.375).delayfeedback(.4)'),
  clarinet: real('clarinet', '.vib(5).vibmod(.06).delay(.2).delaytime(.375).delayfeedback(.3)'),
  sax: real('tenorsax', '.penv(-1).pdecay(.05).delay(.25).delaytime(.375).delayfeedback(.35)'),
  trumpet: real('trumpet', '.vib(5).vibmod(.06).delay(.2).delaytime(.296).delayfeedback(.35)'),
  bagpipes: real('bagpipes', '.release(.04)'),
  munchkin: real('munchkin', '.delay(.2).delaytime(.296).delayfeedback(.35)'),
  robot: real('robot', '.release(.04).delay(.2).delaytime(.197).delayfeedback(.3)'),
  // Neon
  laserharp: real('laserharp', '.release(.15).delay(.3).delaytime(.375).delayfeedback(.4)'),
  crockett: real('crockett', '.release(.3).delay(.35).delaytime(.375).delayfeedback(.45)'),
  // Old consoles
  thin: (N) => chip(N, '.s("pulse").pw(.125).decay(.2).sustain(.5).vib(6).vibmod(.12)'),
  round: (N) => chip(N, '.s("pulse").pw(.5).decay(.25).sustain(.6).vib(5).vibmod(.1)'),
  twin: (N) => `${chip(N, '.layer(x=>x.s("pulse").pw(.25), x=>x.late(3/16).s("pulse").pw(.25).gain(.35)).decay(.18).sustain(.5)')}`,
  slide: (N) => chip(N, '.s("pulse").pw(.25).penv("<-5 -12 -3 -7>").pdecay(.06).decay(.2).sustain(.6)'),
  cartridge: (N) => chip(N, '.s("wt_vgame:<0 3>").decay(.25).sustain(.5)'),
  flute: (N) => chip(N, '.add(note(12)).s("triangle").vib(6).vibmod(.2).decay(.4).sustain(.7)'),
} satisfies Record<string, (N: string) => string>
export type Lead = keyof typeof LEADS
