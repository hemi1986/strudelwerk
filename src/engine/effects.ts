import type { GenreId } from './types'

/** Everything the hand can do to the sound. Amounts run from 0 to 1. */
export const EFFECTS = {
  open: 'the filters of bass and lead open, note by note',
  muffle: 'low-pass closes, everything goes dull',
  thin: 'high-pass, the bass disappears',
  echo: 'dotted echo that feeds on itself',
  hall: 'a huge room swallows the sound',
  loop: 'beat repeat, further out = shorter slices',
  gate: 'chops the sound into sixteenths',
  tape: 'the tape machine brakes, the pitch falls',
  scream: 'narrow, screaming filter with distortion',
  crush: 'bitcrush and hard overdrive',
  swirl: 'a phaser spinning through the sound',
} as const
export type EffectId = keyof typeof EFFECTS

export interface Sector {
  effect: EffectId
  label: string
}
const sectors = (...list: [EffectId, string][]): Sector[] => list.map(([effect, label]) => ({ effect, label }))

/** What the pad offers when the agent has not rearranged it. Clockwise from the top. */
export const PAD_BOOK: Record<GenreId, Sector[]> = {
  techno: sectors(['thin', 'No bass'], ['swirl', 'Strudel'], ['echo', 'Dub Echo'], ['hall', 'Hall'], ['muffle', 'Underwater'], ['loop', 'Loop'], ['gate', 'Chop'], ['scream', 'Acid']),
  acid: sectors(['scream', 'Acid'], ['swirl', 'Strudel'], ['echo', 'Echo'], ['hall', 'Warehouse'], ['muffle', 'Close it'], ['loop', 'Loop'], ['crush', 'Overdrive'], ['thin', 'No bass']),
  hardstyle: sectors(['open', 'Open up'], ['scream', 'Screech'], ['echo', 'Echo'], ['hall', 'Stadium'], ['tape', 'Tape Stop'], ['loop', 'Stutter'], ['crush', 'Raw'], ['thin', 'No bass']),
  gabber: sectors(['crush', 'Destroy'], ['gate', 'Chop'], ['scream', 'Alarm'], ['hall', 'Bunker'], ['tape', 'Tape Stop'], ['loop', 'Salvo'], ['swirl', 'Strudel'], ['thin', 'No bass']),
  electropop: sectors(['thin', 'No bass'], ['swirl', 'Chrome'], ['echo', 'Echo'], ['hall', 'Ballroom'], ['muffle', 'Next door'], ['loop', 'Stutter'], ['gate', 'Chop'], ['tape', 'Rewind']),
  hardtechno: sectors(['scream', 'Drill'], ['gate', 'Chop'], ['echo', 'Echo'], ['hall', 'Hangar'], ['muffle', 'Outside'], ['loop', 'Loop'], ['crush', 'Overheat'], ['thin', 'No bass']),
  chiptune: sectors(['crush', '4 bit'], ['gate', 'Chop'], ['echo', 'Cave'], ['hall', 'Castle'], ['tape', 'Game over'], ['loop', 'Freeze'], ['swirl', 'Warp'], ['thin', 'No bass']),
  ebm: sectors(['thin', 'No bass'], ['swirl', 'Chrome'], ['echo', 'Slapback'], ['hall', 'Basement'], ['muffle', 'Fog'], ['loop', 'March'], ['gate', 'Chop'], ['crush', 'Body']),
  industrial: sectors(['crush', 'Scrap'], ['scream', 'Buzz saw'], ['echo', 'Echo'], ['hall', 'Factory'], ['tape', 'Power cut'], ['loop', 'Press'], ['gate', 'Punch'], ['muffle', 'Behind wall']),
  house: sectors(['open', 'Open up'], ['swirl', 'Phaser'], ['echo', 'Echo'], ['hall', 'Ballroom'], ['muffle', 'Next door'], ['loop', 'Loop'], ['gate', 'Chop'], ['thin', 'No bass']),
  trance: sectors(['open', 'Open up'], ['gate', 'Trance gate'], ['echo', 'Echo'], ['hall', 'Sky'], ['muffle', 'Underwater'], ['loop', 'Stutter'], ['swirl', 'Swirl'], ['thin', 'No bass']),
  'drum and bass': sectors(['open', 'Open up'], ['loop', 'Chop break'], ['echo', 'Echo'], ['hall', 'Tunnel'], ['tape', 'Rewind'], ['crush', 'Overload'], ['muffle', 'Fog'], ['thin', 'No bass']),
  'uk bass': sectors(['scream', 'Growl'], ['gate', 'Wobble'], ['echo', 'Echo'], ['hall', 'Car park'], ['tape', 'Rewind'], ['loop', 'Stutter'], ['muffle', 'Next door'], ['thin', 'No bass']),
  dub: sectors(['echo', 'Echo'], ['swirl', 'Phaser'], ['thin', 'No bass'], ['hall', 'Spring'], ['tape', 'Tape Stop'], ['loop', 'Loop'], ['muffle', 'Underwater'], ['gate', 'Chop']),
  disco: sectors(['open', 'Open up'], ['swirl', 'Phaser'], ['echo', 'Echo'], ['hall', 'Ballroom'], ['muffle', 'Filter'], ['loop', 'Loop'], ['gate', 'Chop'], ['thin', 'No bass']),
  hiphop: sectors(['muffle', 'Next door'], ['swirl', 'Phaser'], ['echo', 'Echo'], ['hall', 'Staircase'], ['tape', 'Rewind'], ['loop', 'Scratch'], ['crush', 'Sampler'], ['thin', 'No bass']),
  'dark wave': sectors(['muffle', 'Fog'], ['swirl', 'Chorus'], ['echo', 'Echo'], ['hall', 'Cathedral'], ['tape', 'Worn tape'], ['loop', 'Stutter'], ['gate', 'Chop'], ['thin', 'No bass']),
  'post punk': sectors(['crush', 'Feedback'], ['swirl', 'Chorus'], ['echo', 'Echo'], ['hall', 'Stairwell'], ['muffle', 'Next door'], ['loop', 'Stutter'], ['gate', 'Chop'], ['thin', 'No bass']),
  'dark electro': sectors(['crush', 'Venom'], ['scream', 'Scream'], ['echo', 'Echo'], ['hall', 'Crypt'], ['tape', 'Power cut'], ['loop', 'Stutter'], ['gate', 'Chop'], ['thin', 'No bass']),
  eurodance: sectors(['open', 'Open up'], ['gate', 'Chop'], ['echo', 'Echo'], ['hall', 'Arena'], ['muffle', 'Next door'], ['loop', 'Stutter'], ['swirl', 'Phaser'], ['thin', 'No bass']),
  'hands up': sectors(['open', 'Hands up'], ['gate', 'Chop'], ['echo', 'Echo'], ['hall', 'Arena'], ['tape', 'Tape Stop'], ['loop', 'Stutter'], ['swirl', 'Swirl'], ['thin', 'No bass']),
  'happy hardcore': sectors(['open', 'Open up'], ['swirl', 'Rainbow'], ['echo', 'Echo'], ['hall', 'Big top'], ['tape', 'Rewind'], ['loop', 'Stutter'], ['gate', 'Chop'], ['thin', 'No bass']),
  hardtek: sectors(['scream', 'Acid'], ['gate', 'Chop'], ['echo', 'Echo'], ['hall', 'Quarry'], ['tape', 'Generator off'], ['loop', 'Loop'], ['crush', 'Destroy'], ['thin', 'No bass']),
}

/** Position of the handle to effect amounts: the two nearest sectors share it. */
export function blend(sectors: Sector[], x: number, y: number): Partial<Record<EffectId, number>> {
  const r = Math.min(1, Math.hypot(x, y))
  if (r < 0.08 || !sectors.length) return {}
  const turn = (Math.atan2(x, -y) / (Math.PI * 2) + 1) % 1
  const at = turn * sectors.length
  const i = Math.floor(at) % sectors.length
  const f = at - Math.floor(at)
  const out: Partial<Record<EffectId, number>> = {}
  // A plateau around each label makes single effects easy to hit.
  const share = Math.min(1, Math.max(0, (f - 0.3) / 0.4))
  for (const [k, w] of [[i, 1 - share], [(i + 1) % sectors.length, share]] as const) {
    if (w > 0) out[sectors[k].effect] = Math.max(out[sectors[k].effect] ?? 0, w * r)
  }
  return out
}
