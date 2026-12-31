// Tracks from studio recordings. A kit is a band that fits together: drums, bass, tune and bed
// in one key and tempo, prepared by scripts/kits.py. What happens with it is plain Strudel code:
// loops are cut, filtered, thrown into echoes and rearranged like any other pattern.
import type { Brief } from './composer'
import { GENRE_BOOK } from './genres'
import { STYLES, type Style } from './styles'
import { type Dice, dice, KEYS } from './theory'
import { season, type Slot, type Track } from './track'
import type { GenreId } from './types'

export interface Kit {
  id: string
  genre: GenreId
  style: Style
  bpm: number
  key: string
  /** Length of every loop. */
  bars: Partial<Record<Slot, number>>
  /** The recorded kicks that are installed. They are not part of the loops, everybody brings their own. */
  kicks?: string[]
}

/** Genres whose kick is a note of its own. Everybody else gets it with the beat. */
const HARD: Partial<Record<string, string[]>> = {
  euphoric: ['kickdist', 'kickcolor', 'kickclimax', 'harha00', 'harha04', 'harha08', 'harha09', 'harha12'],
  raw: ['kickzaag', 'kickgated', 'kickdist', 'kickpvc', 'harha03', 'harha06', 'harha07', 'harha13'],
  reverse: ['kickreverse', 'harhareverse', 'harha06', 'harha13'],
  psy: ['kickpsy', 'kickbounce', 'kicklaser', 'harha13'],
  'hard rave': ['trancekick', 'kickbounce', 'kickpsy', 'kickcolor'],
  schranz: ['trancekick', 'classickick', 'kickpsy', 'kickbounce'],
  'early rave': ['kickdist', 'kickclimax', 'kickgated', 'harha03', 'harha07'],
  terror: ['kickzaag', 'kickpvc', 'kicklaser', 'harha07', 'harha13'],
}
/** Names that start with "kick" are the human's own files and may be missing, the others ship with the repo. */
export const kicksFor = (style: string, installed?: string[]) =>
  HARD[style]?.filter((name) => !installed || !name.startsWith('kick') || installed.includes(name))
/** Basses for between the kicks, and when they play. The kick gets short to make room. */
const BETWEEN: Partial<Record<string, { chance: number; basses: string[]; gaps: string[] }>> = {
  reverse: { chance: 0.6, basses: ['harharev1', 'harharev2', 'harharev3', 'harharev4', 'harharev5'], gaps: ['[~ x]*4', '[~ x]*3 [~ [x x]]'] },
  euphoric: { chance: 0.25, basses: ['harharev1', 'harharev2', 'harharev4'], gaps: ['[~ x]*4'] },
  raw: { chance: 0.4, basses: ['harhadist1', 'harhadist2', 'harhadist3', 'harhadist4', 'harhadist5'], gaps: ['[~ [x x]]*4', '[~ [x x]]*3 [~ [x x x]]'] },
}
const GROOVES = ['x*4', '<x*4!3 [x x x [x ~ ~ x]]>', '<x*4!7 [x x x ~]>', '<x*4!3 [x x x*2 x]>', '<x*4!3 [x x x*2 x*2]>']
const FILLS = ['x x x*2 x*4', 'x x*2 x*2 x*4', 'x x x*3 x*3', 'x ~ x*2 x*4', 'x*3 x*3 x*3 x*4']
const STUTTERS = ['0 1 [2 2] [3 3 3 3]', '0 [0 0] 2 [2 2 2 2]', '0 1 [0 0] [0 0 0 0]', '0 [~ 1] [2 2] [~ 3]', '0 1 0 [1 1 1 1]']
/** How hard the beat pushes everybody else away: attack in seconds, depth. */
const PUMP: Partial<Record<GenreId, [number, number]>> = { techno: [0.16, 0.7], acid: [0.12, 0.5], electropop: [0.13, 0.4], chiptune: [0.08, 0.25], industrial: [0.12, 0.35], hardstyle: [0.17, 1], gabber: [0.13, 1], hardtechno: [0.15, 0.9] }
const SHOUTS = ['<[~ ~ ~ ~ x ~ ~ ~] [~ ~ x ~ x ~ ~ ~]>', '<[x ~ ~ ~ ~ ~ ~ ~] [~ ~ ~ ~ x ~ x ~]>', '<~ [~ ~ x ~ ~ ~ x ~]>']

const sweep = (d: Dice, low: number, high: number) => `${d.pick(['sine', 'saw', 'tri'])}.range(${low}, ${high}).slow(16)`

/** Lowest comfortable kick note of a key: f1 to e2. */
const kickNote = (key: string) => `${key}${KEYS.indexOf(key) >= 5 ? 1 : 2}`

/** The kit's parts as code. `drummer` may be another kit whose beats fit. */
function score(d: Dice, kit: Kit, drummer: Kit): Track['parts'] {
  const { genre, style } = kit
  /** Cut per bar, so a loop can be left at any bar. Beats are cut per beat, every one moves the sidechain. */
  const loop = (slot: Slot, fx = '', from = kit, cuts = 1) => {
    const bars = from.bars[slot]
    return bars ? `s("${from.id}_${slot}").loopAt(${bars}).chop(${bars * cuts})${fx}` : undefined
  }
  const pump = PUMP[genre]
  const hard = kicksFor(style, kit.kicks)
  const duck = pump ? `.duck("${hard ? '2:3:6' : '3:6'}").duckattack(${pump[0]}).duckdepth(${pump[1]})` : ''
  const parts: Track['parts'] = {}
  let between: (typeof BETWEEN)[string]

  if (hard) {
    const voice = d.pick(hard)
    const room = BETWEEN[style]
    between = room && d.chance(room.chance) ? room : undefined
    const kick = (struct: string, name = voice, length = 1) => `note("${kickNote(kit.key)}").struct("${struct}").s("${name}").clip(${length})${duck}`
    parts.kick = kick('x*4')
    parts.kick2 = kick(d.pick(GROOVES), d.pick(hard))
    if (between) {
      // On the layer of the kick, so the two take turns in every scene.
      const bass = d.pick(between.basses)
      const both = (gap: string) => `stack(\n  ${kick('x*4', voice, 0.5)},\n  note("${kickNote(kit.key)}").struct("${gap}").s("${bass}").clip(1).release(.02)\n)`
      parts.kick = both(between.gaps[0])
      parts.kick2 = both(between.gaps[1] ?? between.gaps[0])
    }
    parts.fill = kick(d.pick(FILLS))
    parts.clap = d.pick(['s("~ [cp,sd:1] ~ [cp,sd:1]")', 's("~ cp ~ cp")', 's("<[~ [cp,sd:3] ~ [cp,sd:3]]!3 [~ [cp,sd:3] ~ [cp sd:3 sd:3 ~]]>")'])
    // These beats bring a kick of their own, only their top is wanted.
    parts.hats = loop('hats', '.hpf(1200)', drummer)
    parts.ride = `stack(${loop('ride', '.hpf(700)', drummer) ?? 's("rd*8").gain(.4)'}, s("[~ oh:1]*4").decay(.2).gain(.7))`
    parts.perc = drummer.bars.perc ? loop('perc', '.hpf(350)', drummer) : `stack(${parts.clap}, ${loop('hats', '.hpf(500)', drummer) ?? 's("hh*16").gain(.3)'})`
  } else {
    const beats = drummer.bars.kick! * 4
    parts.kick = loop('kick', duck, drummer, 4)
    parts.kick2 = loop(drummer.bars.kick2 ? 'kick2' : 'kick', duck, drummer, 4)
    parts.fill = `s("${drummer.id}_kick").slice(${beats}, "${d.pick(STUTTERS)}").clip(1)${duck}`
    parts.hats = loop('hats', '', drummer)
    parts.ride = loop('ride', '', drummer) ?? loop('hats', '.hpf(500)', drummer)
    // Without a percussion loop the beat itself stays on, minus its weight.
    parts.perc = loop('perc', '', drummer) ?? loop(drummer.bars.kick2 ? 'kick2' : 'kick', '.hpf(500)', drummer)
  }
  parts.roll = kit.bars.roll && kit.bars.roll <= 4 ? loop('roll', '.hpf(saw.range(100, 1200).slow(8)).gain(saw.range(.4, 1).slow(8))') : `s("<[sd:3*4]!4 [sd:3*8]!2 [sd:3*16] [sd:3*32]>").gain(saw.range(.35, 1).slow(8)).hpf(saw.range(150, 1200).slow(8))`

  // A track that has a bass between its kicks needs no other.
  if (!between) {
    parts.bass = loop('bass')
    parts.bass2 = loop('bass2') ?? loop('bass', `.lpf(${sweep(d, 500, 6000)}).lpq(4)`)
  }
  parts.hook = loop('hook')
  parts.hook2 = loop('hook2') ?? loop('hook', d.pick(['.delay(.35).delaytime(.36).delayfeedback(.45)', '.phaser(.25).room(.3)', '.distort("1.2:.7").delay(.2).delaytime(.24)']))
  parts.riff = loop('riff', d.pick(['', `.lpf(${sweep(d, 1200, 9000)})`, '.delay(.25).delaytime(.24).delayfeedback(.35)'])) ?? loop('hook', `.lpf(${sweep(d, 400, 2500)}).lpq(3)`)
  // The break plays the tune from far away and lets it come closer.
  parts.soft = loop('soft', '.room(.35)') ?? loop('hook', '.lpf(saw.range(400, 7000).slow(16)).room(.4).delay(.3).delaytime(.36)')
  parts.chords = loop('chords', d.pick(['', '.lpf(saw.range(900, 9000).slow(16))']))
  parts.texture = loop('chords', '.lpf(sine.range(500, 3000).slow(16))')

  if (genre === 'ebm') {
    // Counting and commands out of a vocoder.
    const words = d.pick(['robot:<0 1 2 3>', 'robot:<4 5>', 'robot:<6 7 8 9>', 'robot:<10 4>', 'robot:<11 12>'])
    const shout = `s("${words}").struct("${d.pick(SHOUTS)}").clip(4).delay(.2).delaytime(.12)`
    parts.riff = d.chance(0.5) ? `stack(${parts.riff}, ${shout})` : shout
  }
  return Object.fromEntries(Object.entries(parts).filter(([, code]) => code))
}

/** One track from one kit. Null if there is no kit for what the brief wants. */
export function composeFromKit(seed: number, genre: GenreId, kits: Kit[], brief: Brief = {}, recent: Track[] = []): Track | null {
  const d = dice(seed)
  const mine = kits.filter((k) => k.genre === genre && (!brief.style || brief.style === genre || k.style === brief.style))
  // A brief that asks for another key or a very different tempo is for the synthesisers.
  const fitting = mine.filter((k) => (!brief.key || k.key === brief.key) && (!brief.bpm || Math.abs(brief.bpm / k.bpm - 1) < 0.05) && !brief.mode)
  if (!fitting.length) return null
  const plays = (t: Track, k: Kit) => Boolean(t.parts.hook?.includes(`"${k.id}_hook"`))
  // The kit that rested longest, with some luck.
  const lastHeard = (k: Kit) => recent.findLastIndex((t) => plays(t, k))
  const rested = [...fitting].sort((a, b) => lastHeard(a) - lastHeard(b))
  const never = rested.filter((k) => lastHeard(k) < 0)
  const kit = d.pick(never.length ? never : rested.slice(0, Math.ceil(rested.length / 3)))
  const drummers = mine.filter((k) => k.style === kit.style && Math.abs(k.bpm / kit.bpm - 1) < 0.04 && (k.bars.kick || HARD[kit.style]))
  const drummer = d.chance(0.3) && drummers.length ? d.pick(drummers) : kit

  const spec = STYLES[kit.style]
  const parts = { ...score(d, kit, drummer), ...brief.parts }
  const used = recent.filter((t) => t.genre === genre).slice(-8).map((t) => t.title)
  const words = spec.words.filter((w) => !used.includes(w))
  const scenes = season(spec.form(d), parts)
    .map((s) => ({ ...s, layers: Object.fromEntries(Object.entries(s.layers).filter(([, slot]) => parts[slot])) }))
    .filter((s) => Object.keys(s.layers).length)
  // Studio loops bring their own rooms, a little of ours is enough to glue them together.
  return { title: brief.title ?? d.pick(words), genre, style: kit.style, key: kit.key, mode: '', bpm: brief.bpm ?? kit.bpm, chords: [], parts, scenes, hall: GENRE_BOOK[genre].hall * 0.4 }
}
