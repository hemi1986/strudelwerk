// Writes whole tracks instead of loops. The same seed always gives the same track, and the
// agent can replace any part of it.
import { composeFromCore, CORES } from './core'
import { composeFromKit, type Kit } from './kits'
import { LEADS, type Lead } from './leads'
import { hire, STYLE_NAMES, STYLES, keysFor, type Style, type StyleSpec } from './styles'
import { dice, harmony, keyOf, type Mode, MODES } from './theory'
import { season, VOICE_OF, type Slot, type Track } from './track'
import { GENRES, type GenreId, type Part } from './types'

/** What the agent sends. In one of our own styles everything but the style may be missing. */
export interface Brief extends Partial<Pick<Track, 'title' | 'style' | 'key' | 'mode' | 'bpm' | 'parts' | 'mix' | 'hall'>> {
  form?: { section: Part; play: Slot[]; end?: 'fill' | 'hole' }[]
}

const isStyle = (name?: string): name is Style => STYLE_NAMES.includes(name as Style)
/** What else people and small models call our styles. */
const ALSO: Record<string, Style | GenreId> = {
  'drum & bass': 'drum and bass', 'drum n bass': 'drum and bass', "drum'n'bass": 'drum and bass', dnb: 'drum and bass', 'liquid drum and bass': 'liquid', neuro: 'neurofunk',
  garage: 'uk garage', '2-step': 'uk garage', '2 step': 'uk garage', 'two step': 'uk garage', 'hip hop': 'hiphop', 'hip-hop': 'hiphop', 'lofi': 'lo-fi', 'lo-fi hip hop': 'lo-fi', 'lofi hip hop': 'lo-fi', 'trip-hop': 'trip hop',
  'uplifting': 'uplifting trance', 'progressive': 'progressive trance', psytrance: 'psy', reggae: 'roots dub', italo: 'italo disco', 'nu-disco': 'nu disco', rave: 'early rave', hardcore: 'gabber', 'hard techno': 'hardtechno', techhouse: 'tech house',
  darkwave: 'dark wave', coldwave: 'cold wave', gothic: 'velvet gothic', goth: 'gothic rock', postpunk: 'post punk', 'post-punk': 'post punk', 'dark-electro': 'dark electro', darkelectro: 'dark electro', hellektro: 'aggrotech',
  'euro dance': 'eurodance', eurobeat: 'eurodance', handsup: 'hands up', 'hands-up': 'hands up', 'happy-hardcore': 'happy hardcore', happycore: 'happy hardcore', 'hard tek': 'hardtek', hardtekno: 'hardtek', tekno: 'hardtek', tribe: 'free party', 'ragga tek': 'raggatek',
}
const isGenre = (name?: string): name is GenreId => GENRES.includes(name as GenreId)
export const stylesOf = (genre: GenreId) => STYLE_NAMES.filter((s) => STYLES[s].genre === genre)

/** The genre of one of our own styles, by any name people use for it. */
export function genreOf(name: string): GenreId | null {
  const said = name.toLowerCase().trim()
  const style = Object.hasOwn(ALSO, said) ? ALSO[said] : said
  return isStyle(style) ? STYLES[style].genre : isGenre(style) ? style : null
}

/** Turns the agent's brief into a track, or throws with everything that is missing. */
export function arrange(seed: number, brief: Brief, recent: Track[] = [], kits: Kit[] = []): Track {
  const { form, mix, hall } = brief
  const said = brief.style?.toLowerCase().trim() ?? ''
  const style = Object.hasOwn(ALSO, said) ? ALSO[said] : said
  let track: Track
  if (isStyle(style)) track = write(seed, STYLES[style].genre, { ...brief, style }, recent, kits)
  else if (isGenre(style)) track = write(seed, style, { ...brief, style }, recent, kits)
  else {
    const parts = brief.parts ?? {}
    if (!brief.style || !brief.title || !brief.bpm) throw new Error(`A free style needs style, title and bpm. Styles that need nothing: ${STYLE_NAMES.join(', ')}`)
    if (Object.keys(parts).length < 3) throw new Error('A free style needs at least three parts, nothing is filled in for you')
    track = {
      title: brief.title, genre: null, style: brief.style, key: brief.key ?? 'f', mode: brief.mode ?? 'minor', bpm: brief.bpm,
      chords: [], parts, scenes: STYLES.euphoric.form(dice(seed)),
    }
  }
  if (form?.length) {
    const missing = form.flatMap((s) => s.play).filter((slot) => !track.parts[slot])
    if (missing.length) throw new Error(`The form plays parts that do not exist: ${[...new Set(missing)].join(', ')}`)
    track.scenes = form.map(({ play, ...scene }) => ({ ...scene, layers: Object.fromEntries(play.map((slot) => [VOICE_OF[slot], slot])) }))
  }
  return { ...track, scenes: audible(track), mix, hall: hall ?? track.hall }
}

/** Leaves out what does not exist, and scenes in which nothing would sound. */
const audible = ({ scenes, parts }: Pick<Track, 'scenes' | 'parts'>) =>
  scenes
    .map((s) => ({ ...s, layers: Object.fromEntries(Object.entries(s.layers).filter(([, slot]) => parts[slot])) }))
    .filter((s) => Object.keys(s.layers).length)

/** Off until the recipes of every genre are researched. */
const GROW: boolean = false

/**
 * One core per track where a style knows how, then studio kits, then the synthesisers.
 * The first two need the instruments from scripts/, so without kits there is only compose().
 */
export function write(seed: number, genre: GenreId, brief: Brief = {}, recent: Track[] = [], kits: Kit[] = []): Track {
  const grown = stylesOf(genre).filter((s) => CORES[s])
  if (GROW && kits.length && grown.length) {
    const last = recent.filter((t) => t.genre === genre).slice(-2).map((t) => t.style)
    const rested = grown.filter((s) => !last.includes(s))
    const style = isStyle(brief.style) ? brief.style : dice(seed ^ 0x5bd1).pick(rested.length ? rested : grown)
    const track = composeFromCore(seed, style, brief, recent)
    if (track) return track
  }
  return composeFromKit(seed, genre, kits, brief, recent) ?? compose(seed, genre, brief, recent)
}

/** Writes one track note by note. Whatever the brief contains is taken as it is. */
export function compose(seed: number, genre: GenreId, brief: Brief = {}, recent: Track[] = []): Track {
  const d = dice(seed)
  const mine = recent.filter((t) => t.genre === genre)
  const fresh = <T>(list: readonly T[], used: (t: Track) => T, memory: number) => {
    const old = mine.slice(-Math.min(memory, list.length - 1) || mine.length).map(used)
    const left = list.filter((x) => !old.includes(x))
    return d.pick(left.length ? left : list)
  }
  const style = isStyle(brief.style) ? brief.style : fresh(stylesOf(genre), (t) => t.style as Style, 2)
  const spec: StyleSpec = STYLES[style]
  const key = keyOf(brief.key) ?? fresh(keysFor(genre), (t) => t.key, 3)
  const mode = brief.mode && brief.mode in MODES ? (brief.mode as Mode) : d.pick(spec.modes)
  const [slow, fast] = spec.bpm
  const h = harmony(d, key, mode, spec.rhythms, d.pick(spec.chords))

  // The bare recipe at the end of the code tells which voice an earlier track used.
  const sang = (t: Track, v: Lead) => Boolean(t.parts.hook?.endsWith(LEADS[v]('')))
  const cast = (voices: Lead[], not: Lead[]) => {
    const free = voices.filter((v) => !not.includes(v))
    const rested = free.filter((v) => !mine.slice(-2).some((t) => sang(t, v)))
    return d.pick(rested.length ? rested : free.length ? free : voices)
  }
  const hook = cast(spec.hook, [])
  const parts: Track['parts'] = {
    hook: LEADS[hook](h.tune()),
    // The last drop keeps the tune and changes who sings it, or lifts it.
    hook2: LEADS[d.chance(0.5) ? cast(spec.hook, [hook]) : hook](h.bigger()),
    riff: LEADS[cast(spec.riff, [hook])](h.answer()),
    soft: LEADS[d.pick(spec.soft)](h.tune()),
    ...hire(d, genre, spec.parts(d, h)),
    ...brief.parts,
  }
  return {
    title: brief.title ?? fresh(spec.words, (t) => t.title, 8), genre, style, key, mode,
    bpm: brief.bpm ?? slow + Math.floor(d.next() * (fast - slow + 1)),
    chords: h.names, parts, scenes: audible({ scenes: season(spec.form(d), parts), parts }),
  }
}
