import { CRASH, GENRE_BOOK, RISERS } from './genres'
import { Timeline } from './timeline'
import { GENRES, type Clip, type GenreId, type LayerName, type Voice } from './types'

export type Section = 'intro' | 'groove' | 'peak' | 'break' | 'build' | 'drop' | 'transition' | 'agent'
const VOICES: Voice[] = ['kick', 'bass', 'lead', 'hats', 'perc', 'atmos']

const NEXT: Record<Section, Section> = {
  intro: 'groove',
  groove: 'peak',
  peak: 'break',
  break: 'build',
  build: 'drop',
  drop: 'groove',
  transition: 'drop',
  agent: 'peak',
}
const PHRASE = 8
/** Changes are planned this many bars early, well ahead of the audio scheduler. */
const LOOKAHEAD = 2

/** The agent's clips per layer that the autopilot keeps recombining. */
const PALETTE = 5

/** What the agent wants to happen, in bars relative to the start. */
export interface Step {
  bar: number
  layers: Partial<Record<LayerName, Clip | null>>
}

const nextMultiple = (from: number, of: number) => Math.ceil(from / of) * of

/**
 * Keeps a set moving without any agent: sections, small mutations, transitions.
 * Pure bookkeeping on bar numbers, so it can be tested without audio.
 */
export class Conductor {
  genre: GenreId
  /** Genre we are travelling to, or the current one. */
  target: GenreId
  section: Section = 'intro'
  dropBar: number | null = null
  private nextPhrase = 0
  private pendingSections: { bar: number; section: Section; genre?: GenreId }[] = []
  private variant: Record<Voice, number> = { kick: 0, bass: 0, lead: 0, hats: 0, perc: 0, atmos: 0 }
  private palette = structuredClone(Object.fromEntries(GENRES.map((g) => [g, GENRE_BOOK[g].layers]))) as Record<GenreId, Record<Voice, string[]>>
  private ramp: { from: number; to: number; a: number; b: number }

  constructor(
    readonly timeline: Timeline,
    private clipFor: (code: string) => Clip,
    genre: GenreId = 'techno',
    private random: () => number = Math.random,
    private log: (bar: number, text: string) => void = () => {},
  ) {
    this.genre = this.target = genre
    const { bpm } = GENRE_BOOK[genre]
    this.ramp = { from: 0, to: 0, a: bpm, b: bpm }
    this.planSection(0, 'intro')
    this.onBar(0)
  }

  bpmAt(bar: number) {
    const { from, to, a, b } = this.ramp
    if (bar >= to) return b
    if (bar <= from) return a
    return a + ((b - a) * (bar - from)) / (to - from)
  }

  /** Call once per bar, in order. */
  onBar(bar: number) {
    while (this.pendingSections[0]?.bar <= bar) {
      const { section, genre } = this.pendingSections.shift()!
      this.section = section
      if (genre) this.genre = genre
    }
    if (this.dropBar !== null && bar >= this.dropBar) this.dropBar = null
    this.timeline.prune(bar)
    if (bar + LOOKAHEAD >= this.nextPhrase) {
      const last = this.pendingSections.at(-1)?.section ?? this.section
      this.planSection(this.nextPhrase, NEXT[last])
    }
  }

  /** Rebuilds the music layer by layer until it is the new genre. Returns [first, last] bar. */
  travelTo(genre: GenreId, position: number): [number, number] | null {
    if (genre === this.target) return null
    const start = nextMultiple(position + 0.5, 4)
    const bpm = this.bpmAt(start)
    const to = GENRE_BOOK[genre]
    // Short enough to feel like an answer, long enough that the tempo never lurches.
    const length = Math.max(8, nextMultiple(Math.abs(to.bpm - bpm) / 2, 4))
    const end = start + length

    const before = this.genre
    this.replan(start)
    this.target = genre
    this.ramp = { from: start, to: end, a: bpm, b: to.bpm }
    this.pendingSections.push({ bar: start, section: 'transition' })

    // Never travel without a floor under your feet.
    for (const v of ['kick', 'bass', 'hats'] as const) {
      if (!this.timeline.at(v, start)) this.place(v, start, before)
    }
    for (const v of VOICES) this.variant[v] = 0
    const arriving = (v: Voice, bar: number) => {
      if (to.form.drop.includes(v)) this.place(v, bar, genre)
      else this.timeline.set(v, bar, null)
    }
    // Old melody out, new top end in, and after four bars the new floor: kick and bass
    // are what people recognise a style by, so they must not come last.
    this.timeline.set('lead', start, null)
    this.timeline.set('atmos', start, null)
    arriving('hats', start)
    arriving('perc', start)
    arriving('bass', start + 4)
    arriving('kick', start + 4)
    if (length > 8) arriving('lead', start + 8)
    this.timeline.set('kick', end - 2, null)
    this.timeline.set('fx', end - 4, this.clipFor(this.pick(RISERS)))
    this.arrive(end)
    this.log(start, `${before} → ${genre}, ${length} bars, ${Math.round(bpm)} → ${to.bpm} BPM`)
    return [start, end]
  }

  /** Everything hits on the next 4-bar line. Mid-transition this jumps straight to the target. */
  drop(position: number): number {
    const bar = nextMultiple(position + 0.25, 4)
    this.replan(bar)
    if (bar - 1 > position + 0.25) this.timeline.set('kick', bar - 1, null)
    const { bpm } = GENRE_BOOK[this.target]
    this.ramp = { from: bar - 1, to: bar, a: this.bpmAt(bar - 1), b: bpm }
    this.dropBar = bar
    this.roll(['lead', 'bass'])
    this.arrive(bar)
    this.log(bar, `DROP ${this.target}`)
    return bar
  }

  /**
   * Puts the agent's music on the timeline. Layers it does not mention carry on, also
   * mid-transition. Its clips join the palette, so the autopilot continues with them
   * if the agent is late.
   */
  perform(start: number, steps: Step[], hold: number, bpm?: number, name = 'agent') {
    const claimed = new Set<LayerName>()
    for (const { bar, layers } of [...steps].sort((a, b) => a.bar - b.bar)) {
      for (const [layer, clip] of Object.entries(layers) as [LayerName, Clip | null][]) {
        if (!claimed.has(layer)) this.timeline.clearFrom(start + bar, layer)
        claimed.add(layer)
        this.timeline.set(layer, start + bar, clip)
        if (clip && layer !== 'fx') this.learn(layer, clip.code)
      }
    }
    if (bpm && this.genre === this.target) {
      const from = this.bpmAt(start)
      this.ramp = { from: start, to: start + Math.max(4, nextMultiple(Math.abs(bpm - from), 4)), a: from, b: bpm }
    }
    const planned = this.pendingSections.filter((p) => p.bar < start || p.section === 'transition' || p.genre)
    this.pendingSections = planned
    if (this.genre === this.target) this.pendingSections.push({ bar: start, section: 'agent' })
    this.pendingSections.sort((a, b) => a.bar - b.bar)
    this.nextPhrase = Math.max(this.genre === this.target ? 0 : this.nextPhrase, start + hold)
    this.log(start, name)
  }

  private learn(voice: Voice, code: string) {
    const list = this.palette[this.target][voice]
    const known = list.indexOf(code)
    if (known >= 0) this.variant[voice] = known
    else this.variant[voice] = list.push(code) - 1
    if (list.length > GENRE_BOOK[this.target].layers[voice].length + PALETTE) {
      list.splice(GENRE_BOOK[this.target].layers[voice].length, 1)
      this.variant[voice]--
    }
  }

  /** First bar without a plan. */
  get openFrom() {
    return this.nextPhrase
  }

  private arrive(bar: number) {
    const { drop } = GENRE_BOOK[this.target].form
    for (const v of VOICES) {
      if (drop.includes(v)) this.place(v, bar, this.target)
      else this.timeline.set(v, bar, null)
    }
    this.crash(bar)
    this.pendingSections.push({ bar, section: 'drop', genre: this.target })
    this.nextPhrase = bar + PHRASE * 2
  }

  private replan(bar: number) {
    this.timeline.clearFrom(bar)
    this.timeline.set('fx', bar, null)
    this.pendingSections = this.pendingSections.filter((p) => p.bar < bar)
    this.dropBar = null
  }

  private planSection(bar: number, section: Section) {
    if (section === 'transition' || section === 'agent') return
    const form = GENRE_BOOK[this.target].form[section]
    const mutated = this.pick(form)
    // The very first phrase plays the first variants: those are the genre's calling card.
    if (bar > 0) this.roll([mutated])
    for (const v of VOICES) {
      if (form.includes(v)) this.place(v, bar, this.target)
      else this.timeline.set(v, bar, null)
    }
    if (section === 'drop' || section === 'groove') this.crash(bar)
    if (section === 'build') {
      this.timeline.set('fx', bar + PHRASE - 4, this.clipFor(this.pick(RISERS)))
      this.timeline.set('fx', bar + PHRASE, null)
    }
    this.pendingSections.push({ bar, section })
    this.nextPhrase = bar + PHRASE * (section === 'drop' ? 2 : 1)
    this.log(bar, `${section}, new: ${mutated}`)
  }

  private crash(bar: number) {
    this.timeline.set('fx', bar, this.clipFor(CRASH))
    this.timeline.set('fx', bar + 1, null)
  }

  private place(voice: Voice, bar: number, genre: GenreId) {
    const variants = this.palette[genre][voice]
    this.timeline.set(voice, bar, this.clipFor(variants[this.variant[voice] % variants.length]))
  }

  private roll(voices: Voice[]) {
    for (const v of voices) this.variant[v] += 1 + Math.floor(this.random() * 2)
  }

  private pick<T>(list: T[]): T {
    return list[Math.floor(this.random() * list.length)]
  }
}
