import type { Genre, GenreId } from './types'

// Everything sits in F minor, so any two genres can overlap during a transition.
// One cycle is one 4/4 bar. Sidechain targets: 2 bass, 3 lead, 6 atmos.
// Drums without a bank are the strudel.cc kit. Our own sounds (hardkick, revbass, growl,
// screech ...) come from dsp.ts, instruments (.anthem .stab .pluck .pad .roll .acid) from compile.ts.
// Space comes from the mixing desk, so patterns only add room or delay as an effect.

const DUCK = (seconds: number, depth = 1) => `.duck("2:3:6").duckattack(${seconds}).duckdepth(${depth})`

const techno: Genre = {
  id: 'techno',
  bpm: 134,
  form: {
    intro: ['kick', 'bass', 'hats'],
    groove: ['kick', 'bass', 'hats', 'perc'],
    peak: ['kick', 'bass', 'hats', 'perc', 'lead'],
    break: ['atmos', 'lead', 'hats'],
    build: ['atmos', 'hats', 'perc'],
    drop: ['kick', 'bass', 'hats', 'perc', 'lead'],
  },
  mix: { bass: 2, lead: -5, hats: 2 },
  hall: 0.8,
  layers: {
    kick: [
      `s("bd:5*4")${DUCK(0.17, 0.9)}`,
      `s("<[bd:3 bd:3 bd:3 bd:3]!3 [bd:3 bd:3 bd:3 [bd:3 ~ ~ bd:3]]>").distort("1:.8")${DUCK(0.18, 0.95)}`,
      `s("hardkick:4*4").clip(.95)${DUCK(0.18, 0.95)}`,
    ],
    bass: [
      `stack(
  s("rumble*4").clip(1),
  note("[~ f1 f1 f1]*4").roll(sine.range(160, 420).slow(16)).gain(.5)
)`,
      `note("<[~ f1 f1 f2]*4 [~ f1 f1 f2]*4 [~ f1 f1 ab1]*4 [~ eb1 eb1 f1]*4>").roll(sine.range(220, 900).slow(16))`,
      `stack(
  s("rumble:1*4").clip(1),
  note("f1(<5 7 5 11>,16,2)").s("wt_digital:1").wt(sine.range(0, .6).slow(8)).decay(.14).sustain(0)
    .lpf(900).lpenv(2).lpd(.09).gain(.7)
)`,
    ],
    lead: [
      `note("[f3,ab3,c4,eb4]").struct("<[~ x ~ ~ ~ ~ ~ ~] [~ ~ ~ ~ x ~ ~ ~]>").stab(sine.range(300, 1500).slow(32))
  .delay(.6).delaytime(.336).delayfeedback(.7)`,
      `note("f3(3,16,<2 5>)").s("wt_digital:2").wt(tri.range(0, 1).slow(16)).decay(.1).sustain(0).lpf(sine.range(500, 2500).slow(24))
  .delay(.5).delaytime(.224).delayfeedback(.65)`,
    ],
    hats: [
      `stack(
  s("[~ oh:2]*4").decay(.16),
  s("hh:2*16").gain("[.25 .5 .15 .55]*4").pan(sine.range(.35, .65).fast(3))
)`,
      `stack(
  s("[~ oh:3]*4").decay(.2),
  s("hh:4*16").decay(perlin.range(.03, .09)).gain("[.4 .6 .9 .5]*4"),
  s("sh*16").gain("[.2 .5 .3 .6]*4").pan(.7)
)`,
      `stack(
  s("rd*8").gain("[.35 .7]*4").decay(.3),
  s("[~ oh]*4").bank("RolandTR909").decay(.12).gain(.7),
  s("hh:1*16").degradeBy(.2).gain("[.5 .9]*8")
)`,
    ],
    perc: [
      `s("~ cp ~ cp")`,
      `stack(
  s("~ [cp,sd:2] ~ [cp,sd:2]"),
  s("rim:1(5,16,2)").pan(sine.range(.2, .8)).delay(.3).delaytime(.168).delayfeedback(.4).gain(.6)
)`,
      `stack(
  s("~ cp ~ cp").gain(.9),
  s("<misc:0 misc:1>(<7 9>,16,<1 3>)").speed("<1 .84 1.2>").pan(rand.range(.15, .85)).gain(.5),
  s("[~ ~ ~ lt ~ ~ mt ~]").gain("<0 .6>")
)`,
    ],
    atmos: [
      `note("<[f3,c4,eb4,g4] [db3,ab3,c4,f4]>/2").pad(sine.range(400, 2400).slow(16))`,
      `note("f2,c3").s("reese:0").loop(1).attack(1).release(1).lpf(sine.range(300, 1600).slow(16)).phaser(.12)`,
      `s("clang:1(<1 2 3>,8)").speed("<.5 .75 .667>").room(.8).roomsize(6).delay(.5).delaytime(.336).lpf(3500).gain(2.5)`,
    ],
  },
}

const acid: Genre = {
  id: 'acid',
  bpm: 138,
  form: {
    intro: ['kick', 'bass'],
    groove: ['kick', 'bass', 'hats'],
    peak: ['kick', 'bass', 'hats', 'perc'],
    break: ['bass', 'hats'],
    build: ['bass', 'hats', 'perc'],
    drop: ['kick', 'bass', 'hats', 'perc', 'lead'],
  },
  mix: { bass: 3, lead: -5, kick: -1 },
  hall: 0.35,
  layers: {
    kick: [
      `s("bd*4").bank("RolandTR909").distort("1:.8").duck("3:6").duckattack(.12).duckdepth(.7)`,
      `s("bd:5*4").duck("2:3:6").duckattack(.1).duckdepth(.6)`,
    ],
    bass: [
      `note("<[f1 f1 f2 f1 ~ f1 ab1 f2 f1 ~ f1 eb2 f1 f2 ~ c2] [f1 f1 f2 f1 ~ f1 ab1 f2 bb1 ~ b1 c2 f1 f2 eb1 eb2]>")
  .add(note(12)).acid(sine.range(180, 1100).slow(16), "0 0 1 0 0 0 0 1 0 0 1 0 0 1 0 1", "0 0 -12 0 0 0 0 -9 0 0 0 -10 0 0 0 0")
  .distort("1.5:.6")`,
      `stack(
  note("f1 f1 f2 f1 ab1 f1 f1 eb2 f1 f2 f1 f1 c2 f1 b1 bb1")
    .add(note(12)).acid(tri.range(200, 1800).slow(24), "1 0 0 1 0 0 1 0 0 1 0 0 1 0 0 1", "0 0 -12 0 0 0 0 -10 0 -12 0 0 0 0 0 1")
    .distort("2:.5"),
  note("[~ f1]*4").s("sine").decay(.18).sustain(0).gain(.8)
)`,
      `note("f1*16").add(note("<0 0 0 [0 0 3 -2]>")).add(note(12)).acid(perlin.range(160, 1500).slow(4), "1(<5 7 3>,16)", "0 0 0 <-12 12>")
  .distort("1.5:.6")`,
    ],
    lead: [
      `n("0 ~ 7 0 ~ 4 0 <9 6> ~ 7 0 ~ 2 0 4 ~").scale("f4:minor")
  .acid(sine.range(600, 3500).slow(12), "1(5,16)", "0 0 0 <-12 -5>").delay(.4).delaytime(.326).delayfeedback(.5)`,
      `note("f4(3,8,<0 2>)").acid(tri.range(900, 4000).slow(8), "<1 0 1>", "<0 -12>").delay(.45).delaytime(.217).delayfeedback(.55)`,
    ],
    hats: [
      `stack(
  s("[~ oh]*4").bank("RolandTR909").decay(.13).gain(.8),
  s("hh*16").bank("RolandTR909").decay(.05).gain("[.3 .15 .5 .25]*4"),
  s("hh:1*16").gain("[.4 .7]*8").pan(.35)
)`,
      `stack(
  s("[~ oh:1]*4").decay(.18),
  s("sh*16").gain("[.3 .5 .9 .5]*4"),
  s("tb(3,8,2)").gain(.7).pan(.65)
)`,
    ],
    perc: [
      `stack(
  s("~ cp ~ cp").bank("RolandTR909"),
  s("rim(3,16,6)").bank("RolandTR909").gain(.5).pan(.3)
)`,
      `stack(
  s("~ [cp,sd:3] ~ <[cp,sd:3] [[cp,sd:3] ~ sd:3 sd:3]>"),
  s("cb(3,16,6)").bank("RolandTR808").gain(.18).pan(.7),
  s("<~ [~ ~ ~ ~ ht mt lt ~]>").gain(.6)
)`,
    ],
    atmos: [
      `note("<[f3,ab3,c4,g4] [eb3,g3,bb3,f4]>/2").pad(sine.range(500, 2600).slow(16)).phaser(.2)`,
      `note("<[f3,c4] [ab3,eb4] [db3,ab3] [eb3,bb3]>/2").s("wt_digital:4").unison(5).detune(.2).spread(.4)
  .attack(.8).release(1).lpf(1800)`,
    ],
  },
}

const hardstyle: Genre = {
  id: 'hardstyle',
  bpm: 152,
  // The kick is the bass here. The bass layer stays free for the DJ.
  form: {
    intro: ['kick', 'lead'],
    groove: ['kick', 'perc', 'hats'],
    peak: ['kick', 'lead', 'perc'],
    break: ['lead', 'atmos'],
    build: ['lead', 'atmos', 'perc'],
    drop: ['kick', 'lead', 'perc', 'hats'],
  },
  mix: { kick: 5, lead: 0, hats: -4, perc: -1, atmos: -1 },
  hall: 0.35,
  layers: {
    kick: [
      // Short kicks leave the offbeat to the reverse bass. Both sit here so they never overlap.
      `stack(
  s("hardkick*4").clip(.5).duck("3:6").duckattack(.17).duckdepth(1),
  note("<[~ f2]*4 [~ f2]*4 [~ ab2]*4 [~ g2]*4>").s("revbass:1").clip(1).gain(.8)
)`,
      `note("<[f1 f1 f1 f1] [f1 f1 f1 f1] [ab1 ab1 ab1 ab1] [g1 g1 [g1 g1] [g1 bb1 c2]]>").s("hardkick:1").clip(.96)
  .duck("3:6").duckattack(.17).duckdepth(1)`,
      `s("<[hardkick:2*4]!3 [hardkick:2 hardkick:2 [hardkick:2 hardkick:2] [hardkick:1*4]]>").clip(.96).duck("3:6").duckattack(.17).duckdepth(1)`,
    ],
    bass: [
      `note("<[~ f2]*4 [~ f2]*4 [~ ab2]*4 [~ g2]*4>").s("revbass:2").clip(1)`,
      `note("<[~ f2]*4 [~ f2]*4 [~ ab2]*4 [~ [g2 bb2]]*4>").s("revbass:1").clip(1)`,
    ],
    lead: [
      `note("<[f4 ~ f4 ab4 ~ g4 ~ eb4] [db4 ~ db4 f4 ~ eb4 ~ c4] [ab4 ~ ab4 c5 ~ bb4 ~ g4] [eb4 ~ eb4 g4 ~ f4 g4 ab4]>")
  .layer(x=>x.anthem(3200), x=>x.add(note(12)).anthem(5000).hpf(900).gain(.6), x=>x.sub(note(12)).anthem(1400).gain(.6))
  .delay(.3).delaytime(.296).delayfeedback(.4)`,
      `note("<[f3,c4,f4,ab4,c5] [db3,ab3,db4,f4,ab4] [ab3,eb4,ab4,c5,eb5] [eb3,bb3,eb4,g4,bb4]>").struct("<[x ~ x x ~ x x ~] [x ~ x x ~ x ~ x]>")
  .anthem(sine.range(2000, 5000).slow(8)).sustain(.35)`,
      `s("<[screech ~ ~ screech ~ ~ screech:1 ~] [screech ~ screech ~ ~ screech:2 ~ ~]>").note("<f4 f4 db4 eb4>")
  .clip(.9).delay(.3).delaytime(.197).delayfeedback(.4)`,
      `n("<0 2 4 7 4 2 9 7 4 7 11 9 7 4 2 4>*16").scale("<f4:minor f4:minor db4:major eb4:major>").pluck(sine.range(900, 5000).slow(8))
  .delay(.35).delaytime(.296).delayfeedback(.45)`,
    ],
    hats: [
      `stack(
  s("[~ oh:1]*4").decay(.2),
  s("hh:2*16").gain("[.15 .35 .2 .4]*4")
)`,
      `stack(
  s("[~ oh:3]*4").decay(.2),
  s("rd*8").decay(.25).gain("[.4 .7]*4"),
  s("sh*16").gain("[.3 .6]*8").pan(.65)
)`,
    ],
    perc: [
      `s("~ [cp,sd:1] ~ [cp,sd:1]")`,
      `s("<[~ [cp,sd:3] ~ [cp,sd:3]]!3 [~ [cp,sd:3] ~ [sd:3 sd:3 sd:3 sd:3]]>")`,
      `stack(s("~ [cp,sd:1] ~ [cp,sd:1]"), s("metal:3(3,8,2)").gain(.35).pan(sine.range(.2, .8)))`,
    ],
    atmos: [
      `note("<[f3,ab3,c4,g4] [db3,f3,ab3,eb4] [ab2,c3,eb3,bb3] [eb3,g3,bb3,f4]>").pad(sine.range(900, 4200).slow(16)).attack(.08).release(.5)`,
      `note("<[f4,c5] [db4,ab4] [ab3,eb4] [eb4,bb4]>").anthem(1800).attack(.2).release(.9).sustain(.8).vib(5).vibmod(.08)`,
    ],
  },
}

const gabber: Genre = {
  id: 'gabber',
  bpm: 175,
  form: {
    intro: ['kick', 'lead'],
    groove: ['kick', 'bass', 'perc'],
    peak: ['kick', 'lead', 'hats', 'perc'],
    break: ['lead', 'atmos'],
    build: ['lead', 'perc'],
    drop: ['kick', 'lead', 'hats', 'perc'],
  },
  mix: { kick: 5, lead: 1, bass: -3, hats: -3 },
  hall: 0.3,
  layers: {
    kick: [
      `s("hardkick:3*4").clip(1).duck("3:6").duckattack(.18).duckdepth(1)`,
      `s("<[hardkick:3*4]!3 [hardkick:3 hardkick:3 hardkick:3*2 hardkick:3*4]>").clip(1).duck("3:6").duckattack(.18).duckdepth(1)`,
    ],
    bass: [
      `note("<[~ f1]*4 [~ f1]*4 [~ ab1]*4 [~ [eb1 db1]]*4>").layer(
  x=>x.s("reese:2").clip(.9).lpf(1400), x=>x.s("donk").gain(.6))`,
      `note("<[~ f2]*4 [~ f2]*4 [~ ab2]*4 [~ [eb2 db2]]*4>").s("revbass:3").clip(1)`,
    ],
    lead: [
      `note("<[f3 ~ f3 ~ ab3 ~ f3 bb3] [f3 ~ f3 ~ eb3 ~ c3 eb3]>").s("hoover").clip(.9).delay(.25).delaytime(.257)`,
      `s("<[hoover:1 ~ hoover:1 hoover:1 ~ hoover:1 ~ ~] [hoover:1 ~ hoover:1 ~ hoover:2 ~ ~ ~]>")
  .note("<f3 f3 ab3 eb3>").clip(.8).delay(.25).delaytime(.257)`,
      `note("<[f4,ab4,c5] [f4,ab4,c5] [db4,f4,ab4] [eb4,g4,bb4]>").struct("<[x ~ x ~ x x ~ x] [x x ~ x ~ x x ~]>").stab(3500)
  .delay(.3).delaytime(.257).delayfeedback(.4)`,
      `n("<0 7 4 7 2 7 4 9>*8").scale("f4:minor").anthem(3000).sustain(.2).release(.08).delay(.3).delaytime(.257)`,
    ],
    hats: [
      `stack(s("[~ oh]*4").bank("RolandTR909").decay(.12), s("sh*16").gain("[.3 .6]*8"))`,
      `stack(s("rd*8").decay(.2).gain("[.5 .9]*4"), s("[~ oh:1]*4").decay(.14))`,
    ],
    perc: [
      `s("~ [cp,sd:3] ~ [cp,sd:3]").distort("1:.7")`,
      `s("<[~ sd:3 ~ sd:3] [~ sd:3 ~ [sd:3 sd:3 sd:3 sd:3]]>").distort("1:.7")`,
      `s("brk").loopAt(2).chop(8).hpf(180).clip(1)`,
    ],
    atmos: [
      `note("<[f3,ab3,c4] [f3,ab3,c4] [ab3,c4,eb4] [eb3,g3,bb3]>").s("hoover:2").attack(.15).release(.4).clip(1).lpf(1800)`,
      `note("<[f3,c4,ab4] [db3,ab3,f4]>/2").pad(1800)`,
    ],
  },
}

const ebm: Genre = {
  id: 'ebm',
  bpm: 122,
  form: {
    intro: ['kick', 'bass', 'perc'],
    groove: ['kick', 'bass', 'perc', 'hats'],
    peak: ['kick', 'bass', 'perc', 'hats', 'lead'],
    break: ['bass', 'perc'],
    build: ['bass', 'perc', 'hats'],
    drop: ['kick', 'bass', 'perc', 'hats', 'lead'],
  },
  mix: { bass: 4, perc: 2, lead: -2, hats: -3, kick: -1 },
  hall: 0.12,
  layers: {
    kick: [
      `s("bd:1*4").duck("6").duckattack(.12).duckdepth(.6)`,
      `s("<[bd bd bd bd]!3 [bd bd bd [bd bd]]>").bank("LinnDrum").distort("1:.8").duck("6").duckattack(.12).duckdepth(.6)`,
    ],
    bass: [
      `note("<[f2 f2 f3 f2 f2 f3 f2 eb3]!3 [f2 f2 f3 f2 ab2 ab3 eb2 eb3]>*2").layer(
  x=>x.s("sawtooth").decay(.11).sustain(.05).release(.01).lpf(450).lpq(6).lpenv(3).lpd(.07).lps(0).ftype("24db").distort("1.5:.6"),
  x=>x.s("square").decay(.1).sustain(0).lpf(700).gain(.5))`,
      `note("<[f2 ~ f2 f2 ab2 ~ f2 c3 f2 ~ f2 f2 eb3 ~ c3 ab2]!3 [db2 ~ db2 db2 f2 ~ db2 ab2 eb2 ~ eb2 eb2 g2 ~ bb2 eb3]>")
  .s("square").decay(.12).sustain(.05).release(.01).lpf(600).lpq(5).lpenv(3).lpd(.08).lps(0).ftype("24db").distort("2:.55")`,
      `note("[f2 f2 ~ f2 f3 ~ f2 f2 ~ f2 eb2 ~ f2 ab2 ~ c3]").layer(
  x=>x.s("bodybass:1").clip(.6), x=>x.s("sawtooth").decay(.1).sustain(0).lpf(sine.range(500, 1600).slow(16)).lpq(6).lpenv(2).lpd(.06))`,
    ],
    lead: [
      `note("<[f4 ~ ~ f4 ~ eb4 ~ ~] [~ ~ ~ ~ ab4 g4 eb4 c4]>").s("square").fm(1).fmh(2).decay(.14).sustain(.1).release(.03).lpf(3000)`,
      `note("<[f3,c4] ~ [f3,c4] [eb3,bb3]>").struct("[x ~ ~ x ~ ~ ~ ~]").s("sawtooth").attack(.01).decay(.25).sustain(.2).lpf(1500).lpenv(1.5).lpd(.12)`,
      `s("<[~ ~ ~ ~ clang:1 ~ ~ clang] [~ ~ clang ~ ~ ~ clang:1 ~]>").speed("<1 .84>")`,
    ],
    hats: [
      `s("hh*8").bank("RolandTR707").gain("[.9 .5]*4")`,
      `s("hh hh hh [hh hh] hh hh hh oh").bank("RolandTR707").gain(.8)`,
    ],
    perc: [
      `s("~ gsnare ~ gsnare")`,
      `stack(
  s("~ gsnare ~ <gsnare gsnare gsnare [gsnare gsnare]>"),
  s("<~ [~ ~ ~ ~ ~ ht mt lt]>").gain(.8),
  s("cp(3,16,4)").gain(.25).pan(.3)
)`,
      `stack(s("~ gsnare:1 ~ gsnare:1"), s("clang(3,8,<1 2>)").speed("<1 .84>").gain(.35).pan(sine.range(.25, .75)))`,
    ],
    atmos: [
      `note("<f3 db3>/2").s("sawtooth").attack(.5).release(.6).lpf(700).phaser(.2)`,
    ],
  },
}

const industrial: Genre = {
  id: 'industrial',
  bpm: 142,
  form: {
    intro: ['kick', 'perc', 'atmos'],
    groove: ['kick', 'perc', 'bass'],
    peak: ['kick', 'perc', 'bass', 'hats', 'atmos'],
    break: ['atmos', 'perc'],
    build: ['atmos', 'perc', 'hats'],
    drop: ['kick', 'perc', 'bass', 'hats', 'lead'],
  },
  mix: { perc: 4, atmos: 3, lead: -3, bass: -1 },
  hall: 1,
  layers: {
    kick: [
      `s("<[hardkick:5 ~ ~ hardkick:5 ~ ~ hardkick:5 ~ ~ ~ hardkick:5 ~ ~ hardkick:5 ~ ~] [hardkick:5 ~ ~ hardkick:5 ~ ~ hardkick:5 ~ ~ hardkick:5 ~ ~ hardkick:6 ~ hardkick:5 hardkick:5]>")
  .clip(1.2)${DUCK(0.15)}`,
      `s("<[hardkick:6 hardkick:6 hardkick:6 hardkick:6]!3 [hardkick:6 hardkick:6 ~ [hardkick:6 ~ hardkick:6 hardkick:6]]>")
  .clip(.9)${DUCK(0.18)}`,
      `s("[hardkick:5 ~ hardkick:5 ~] [~ ~ hardkick:6 ~] [~ hardkick:5 ~ ~] [hardkick:6 ~ ~ hardkick:5]").clip(1.2)${DUCK(0.15)}`,
    ],
    bass: [
      `stack(
  s("rumble:1*4").clip(1),
  note("[~ f1 f1 f1]*4").s("reese:1").begin(rand.range(0, .6)).clip(.7).lpf(sine.range(300, 1500).slow(16)).gain(.6)
)`,
      `note("f1*16").s("growl:2").begin(tri.range(0, .7).slow(4)).clip(.8).gain("[.3 .8 .6 .9]*4").lpf(3000)`,
      `note("<[~ f1 ~ f1]*4 [~ f1 gb1 f1]*4>").s("growl:1").begin("<.1 .3 .5 .2>*8").clip(.85).lpf(2600)`,
    ],
    lead: [
      `note("<[f3,gb3,c4] [f3,gb3,c4] [eb3,gb3,bb3] [f3,b3,c4]>").struct("<[x ~ ~ x ~ ~ x ~] [~ ~ x ~ ~ x ~ x]>").stab(sine.range(400, 2600).slow(8))
  .distort("1:.6").delay(.4).delaytime(.317).delayfeedback(.55)`,
      `note("<f2 ~ gb2 f2 ~ f2 c3 ~>*8").s("wt_digital").unison(3).detune(.2).wt(sine.slow(6)).decay(.15).sustain(0)
  .lpf(sine.range(500, 3500).slow(12)).lpq(3).distort("1.5:.55").delay(.35).delaytime(.317)`,
      `note("<[f4 ~ ~ f4 ~ ~ gb4 ~] [f4 ~ ~ ~ c5 ~ ~ ~]>").s("screech:1").clip(.7).lpf(3500).delay(.4).delaytime(.317).delayfeedback(.5)`,
    ],
    hats: [
      `stack(
  s("white*16").decay("[.02 .02 .08 .02]*4").sustain(0).hpf(6000).gain("[.4 .25 .8 .3]*4"),
  s("[~ oh:2]*4").decay(.18).gain(.8)
)`,
      `stack(
  s("[~ oh:3]*4").decay(.16),
  s("hh:4*16").gain("[.5 .3 .8 .4]*4").pan(sine.fast(2).range(.25, .75)),
  s("metal:2(5,16,1)").gain(.12).pan(rand)
)`,
    ],
    perc: [
      `stack(
  s("~ [gsnare:1,sd:3] ~ [gsnare:1,sd:3]"),
  s("rim(5,16,2)").speed("<.7 .5>").pan(rand.range(.1, .9)).gain(.6)
)`,
      `stack(
  s("~ sd:3 ~ [sd:3,gsnare:1]"),
  s("clang(7,16,3)").speed(rand.range(.4, 1)).pan(rand.range(.1, .9)).gain(.4)
)`,
      `stack(
  s("[~ sd:4 ~ ~] [~ ~ sd:4 ~] [~ sd:4 ~ ~] [~ ~ sd:4 [sd:4 sd:4]]").distort("1:.7"),
  s("misc:4(9,16,1)").speed("<.8 .6>").pan(sine.range(.2, .8).fast(2)).gain(.6)
)`,
    ],
    atmos: [
      `s("grind").loop(1).lpf(sine.range(400, 2600).slow(16)).tremolosync(8).tremolodepth(.7)`,
      `note("[f2,c3,gb3]").s("reese").loop(1).attack(.8).release(1).lpf(sine.range(300, 1400).slow(12)).phaser(.1)`,
      `note("<[f3,gb3,c4] [eb3,f3,bb3]>/2").pad(sine.range(300, 1500).slow(16)).distort("1:.5")`,
    ],
  },
}

export const GENRE_BOOK: Record<GenreId, Genre> = { techno, acid, hardstyle, gabber, ebm, industrial }

export const CRASH = `stack(s("impact"), s("cr:1").gain(.8))`
/** Four bars of build-up before a section hits. */
export const RISERS = [
  `stack(s("sd:3*16").gain(saw.range(.15, .6)).hpf(saw.range(200, 900)), s("swell").gain(.7))`,
  `s("<sd:1*4 sd:1*8 sd:1*16 sd:1*32>").speed(saw.range(1, 1.5)).gain(saw.range(.3, .7)).room(.3)`,
  `stack(note("<f3 ab3 c4 f4>*16").pluck(saw.range(500, 6000)), s("swell").gain(.6))`,
]
