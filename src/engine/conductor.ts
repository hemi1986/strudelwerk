import { CRASH, RISERS } from './genres'
import { Timeline } from './timeline'
import { SCENE, type Scene, type Slot, type Track } from './track'
import type { Clip, GenreId, LayerName, Voice } from './types'

export type Section = 'intro' | 'groove' | 'peak' | 'break' | 'build' | 'drop' | 'transition' | 'agent'
const VOICES: Voice[] = ['kick', 'bass', 'lead', 'hats', 'perc', 'atmos']

/** Changes are planned this many bars early, well ahead of the audio scheduler. */
const LOOKAHEAD = 2

/** What the agent wants to happen, in bars relative to the start. */
export interface Step {
  bar: number
  layers: Partial<Record<LayerName, Clip | null>>
}

const nextMultiple = (from: number, of: number) => Math.ceil(from / of) * of

/**
 * Plays tracks scene by scene, changes genre, drops on demand. Pure bookkeeping on bar numbers, so it can be tested without audio.
 */
export class Conductor {
  genre: GenreId
  /** Genre we are travelling to, or the current one. */
  target: GenreId
  section: Section = 'intro'
  dropBar: number | null = null
  track!: Track
  private scene = 0
  /** Where the running section began. Its patterns count from there. */
  private origin = 0
  /** What the agent wrote over the running track. */
  private rewritten: Partial<Record<Voice, string>> = {}
  private nextPhrase = 0
  private pendingSections: { bar: number; section: Section; genre?: GenreId; scene?: number }[] = []
  private ramp: { from: number; to: number; a: number; b: number }

  constructor(
    readonly timeline: Timeline,
    private clipFor: (code: string) => Clip,
    genre: GenreId,
    /** Hands over the next finished track, or null if there is none. */
    private nextTrack: (genre: GenreId, travelling?: boolean) => Track | null,
    private log: (bar: number, text: string) => void = () => {},
  ) {
    this.genre = this.target = genre
    this.load(this.arrival(genre))
    const { bpm } = this.track
    this.ramp = { from: 0, to: 0, a: bpm, b: bpm }
    this.planScene(0)
    this.onBar(0)
  }

  /** Playing a style the agent brought along, none of the demo genres. */
  get free() {
    return !this.track.genre
  }

  /** Bars until the running track is over. */
  get left() {
    return (this.track.scenes.length - this.scene) * SCENE
  }

  /** Scene that is sounding now, for display. */
  sceneIndex = 0

  private arrival(genre: GenreId) {
    const track = this.nextTrack(genre, true)
    if (!track) throw new Error(`No track for ${genre}`)
    return track
  }

  private load(track: Track) {
    this.track = track
    this.scene = 0
    this.rewritten = {}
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
      const { section, genre, scene } = this.pendingSections.shift()!
      if (scene !== undefined) this.sceneIndex = scene
      this.section = section
      if (genre) this.genre = genre
    }
    if (this.dropBar !== null && bar >= this.dropBar) this.dropBar = null
    this.timeline.prune(bar)
    if (bar + LOOKAHEAD >= this.nextPhrase) this.planScene(this.nextPhrase)
  }

  /** Rebuilds the music layer by layer until it is the new genre. Returns [first, last] bar. */
  travelTo(genre: GenreId, position: number): [number, number] | null {
    if (genre === this.target && !this.free) return null
    const start = nextMultiple(position + 0.5, 4)
    const bpm = this.bpmAt(start)
    const before = this.track
    const floor = before.scenes[this.dropScene(0)]
    this.load(this.arrival(genre))
    this.target = genre
    const { track } = this
    // Long enough that the tempo never lurches, but half a minute is all an answer may take.
    const length = Math.max(8, Math.min(16, nextMultiple(Math.abs(track.bpm - bpm) / 2, 4)))
    const end = start + length

    this.replan(start)
    this.ramp = { from: start, to: end, a: bpm, b: track.bpm }
    this.pendingSections.push({ bar: start, section: 'transition' })

    // Never travel without a floor under your feet.
    for (const v of ['kick', 'bass'] as const) {
      const code = before.parts[floor.layers[v]!]
      if (!this.timeline.at(v, start) && code) this.timeline.set(v, start, this.clipFor(code))
    }
    const drop = track.scenes[this.dropScene(0)]
    const arriving = (v: Voice, bar: number) => this.timeline.set(v, bar, this.part(v, drop.layers[v], bar))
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
    this.rise(end)
    this.arrive(end)
    this.log(start, `${before.title} → "${track.title}", ${genre}, ${length} bars, ${Math.round(bpm)} → ${track.bpm} BPM`)
    return [start, end]
  }

  /** Everything hits on the next 4-bar line. Mid-transition this jumps straight to the target. */
  drop(position: number): number {
    const bar = nextMultiple(position + 0.25, 4)
    this.replan(bar)
    if (bar - 1 > position + 0.25) this.timeline.set('kick', bar - 1, null)
    const { bpm } = this.track
    this.ramp = { from: bar - 1, to: bar, a: this.bpmAt(bar - 1), b: bpm }
    this.dropBar = bar
    this.arrive(bar)
    this.log(bar, `DROP ${this.target}`)
    return bar
  }

  /**
   * Puts the agent's music on the timeline. Layers it does not mention carry on, also
   * mid-transition. Its clips replace the track's own until the track is over.
   */
  perform(start: number, steps: Step[], hold: number, bpm?: number, name = 'agent') {
    const claimed = new Set<LayerName>()
    for (const { bar, layers } of [...steps].sort((a, b) => a.bar - b.bar)) {
      for (const [layer, clip] of Object.entries(layers) as [LayerName, Clip | null][]) {
        if (!claimed.has(layer)) this.timeline.clearFrom(start + bar, layer)
        claimed.add(layer)
        this.timeline.set(layer, start + bar, clip)
        if (clip && layer !== 'fx') this.rewritten[layer] = clip.code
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

  /** First bar without a plan. */
  get openFrom() {
    return this.nextPhrase
  }

  private arrive(bar: number) {
    this.pendingSections.push({ bar, section: 'drop', genre: this.target })
    this.scene = this.dropScene(this.scene)
    this.planScene(bar, true)
  }

  /** First scene of the next drop, or of the first one. Tracks without a drop have their fullest scene. */
  private dropScene(from: number) {
    const { scenes } = this.track
    const starts = scenes.flatMap((s, i) => (s.section === 'drop' && scenes[i - 1]?.section !== 'drop' ? [i] : []))
    const size = (s: Scene) => Object.keys(s.layers).length
    return starts.find((i) => i >= from) ?? starts[0] ?? scenes.reduce((best, s, i) => (size(s) > size(scenes[best]) ? i : best), 0)
  }

  /** Puts a track on right away, on the next 4-bar line. */
  cutTo(track: Track, position: number) {
    const bar = nextMultiple(position + 1.25, 4)
    this.replan(bar)
    this.timeline.set('kick', bar - 1, null)
    this.begin(track, bar)
    this.planScene(bar)
    return bar
  }

  private begin(track: Track, bar: number) {
    const a = this.bpmAt(bar)
    this.load(track)
    if (track.genre) this.genre = this.target = track.genre
    this.ramp = { from: bar, to: bar + Math.max(4, nextMultiple(Math.abs(track.bpm - a) / 4, 4)), a, b: track.bpm }
    this.log(bar, `"${track.title}", ${track.style}, ${track.key} ${track.mode}, ${track.bpm} BPM`)
  }

  private planScene(bar: number, announced = false) {
    if (this.scene >= this.track.scenes.length) this.begin(this.nextTrack(this.target) ?? this.track, bar)
    const { scenes } = this.track
    const { section, layers, end, riser } = scenes[this.scene]
    const opening = scenes[this.scene - 1]?.section !== section || announced
    if (opening) this.origin = bar
    for (const v of VOICES) this.timeline.set(v, bar, this.part(v, layers[v], this.origin))
    if (end === 'hole') this.timeline.set('kick', bar + SCENE - 1, null)
    if (end === 'fill' && layers.kick) this.timeline.set('kick', bar + SCENE - 1, this.part('kick', 'fill', this.origin))
    if (opening && layers.kick) this.crash(bar)
    if (riser) this.rise(bar + SCENE)
    this.pendingSections.push({ bar, section, scene: this.scene })
    this.scene++
    this.nextPhrase = bar + SCENE
  }

  /** A part of the track, counted from `origin` so tunes and sweeps begin at their beginning. */
  private part(voice: Voice, slot: Slot | undefined, origin: number): Clip | null {
    const code = slot && slot !== 'fill' && slot !== 'roll' && this.rewritten[voice] || (slot && this.track.parts[slot])
    if (!code) return null
    const { pattern } = this.clipFor(code)
    return { code, pattern: pattern.late(origin % 16) }
  }

  private replan(bar: number) {
    this.timeline.clearFrom(bar)
    this.timeline.set('fx', bar, null)
    this.pendingSections = this.pendingSections.filter((p) => p.bar < bar)
    this.dropBar = null
  }

  /** Four bars of build-up that end on this bar. */
  private rise(bar: number) {
    this.timeline.set('fx', bar - 4, this.clipFor(RISERS[bar % 3 ? 0 : 1]))
    this.timeline.set('fx', bar, null)
  }

  private crash(bar: number) {
    this.timeline.set('fx', bar, this.clipFor(CRASH))
    this.timeline.set('fx', bar + 1, null)
  }
}
