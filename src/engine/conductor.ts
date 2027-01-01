import { HIT } from './genres'
import { Timeline } from './timeline'
import { SCENE, type Scene, type Slot, type Track } from './track'
import type { Clip, GenreId, LayerName, Voice } from './types'

export type Section = 'intro' | 'groove' | 'peak' | 'break' | 'build' | 'drop' | 'transition' | 'agent' | 'hum'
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
  /** The human has hummed a tune for this track. */
  private hummed = false
  /** What the agent had put on the lead before that. */
  private leadBefore: string | undefined
  private leadless = false
  private nextPhrase = 0
  /** The running track is the last one. */
  private last = false
  /** First silent bar, once the end is planned. */
  endBar: number | null = null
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

  /** After the running track comes silence, or the next track after all. */
  finish(last: boolean) {
    this.last = last
    // Planned already, but not heard yet: the next scene is planned over it.
    if (!last && this.endBar !== null) {
      this.nextPhrase = this.endBar
      this.endBar = null
    }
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
    this.hummed = this.leadless = false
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
    const far = Math.abs(track.bpm - bpm)
    const length = Math.max(8, Math.min(16, nextMultiple(far / 2, 4)), nextMultiple(far / 5.8, 4))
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
    this.timeline.set('kick', end - 1, null)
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

  /**
   * Clears the stage for a voice: the track's groove without its lead, held until the take is
   * over. The take starts on a 4-bar line, so the tune meets the chords it was sung over.
   */
  makeRoom(position: number, bars: number): { quiet: number; bar: number } | null {
    if (this.genre !== this.target) return null
    const quiet = Math.ceil(position + 0.3)
    let bar = nextMultiple(quiet + 2, 4)
    while (this.bpmAt(bar) !== this.bpmAt(bar + bars)) bar += 4
    const { scenes } = this.track
    const bed = scenes.find((s) => s.section === 'groove' && s.layers.kick && s.layers.bass) ?? scenes[this.dropScene(0)]
    this.replan(quiet)
    for (const v of VOICES) this.timeline.set(v, quiet, v === 'lead' ? null : this.part(v, bed.layers[v], quiet - (quiet % 4)))
    this.pendingSections.push({ bar: quiet, section: 'hum' })
    this.nextPhrase = bar + bars + 4
    return { quiet, bar }
  }

  /**
   * Gives the lead to the human's tune until the track is over. With a take it runs on from
   * where it was sung, twice, before the form carries on; without one it only replaces the last.
   */
  sing(clip: Clip, from: number, take?: { bar: number; bars: number }) {
    if (take) {
      this.origin = take.bar
      this.nextPhrase = take.bar + nextMultiple(from - take.bar + take.bars * 2, 8)
      // A tune that comes at the very end still gets its drop.
      if (this.scene > this.track.scenes.length - 3) this.scene = this.dropScene(0)
      this.log(from, 'your tune')
    }
    if (!this.hummed) this.leadBefore = this.rewritten.lead
    this.rewritten.lead = clip.code
    this.hummed = true
    this.leadless = false
    this.timeline.clearFrom(from, 'lead')
    this.timeline.set('lead', from, { code: clip.code, pattern: clip.pattern.late(this.origin % 16) })
  }

  /** Takes the human's tune out again. The track's own lead returns, unless the tune was all it had. */
  letTuneGo(from: number, silent: boolean) {
    if (!this.hummed && !silent) return
    this.rewritten.lead = this.leadBefore
    this.hummed = false
    this.leadless = silent
    const { scenes } = this.track
    this.timeline.clearFrom(from, 'lead')
    this.timeline.set('lead', from, this.part('lead', scenes[this.sceneIndex]?.layers.lead, this.origin))
    // The next scene may be planned already.
    const planned = this.nextPhrase - SCENE
    if (planned > from) this.timeline.set('lead', planned, this.part('lead', scenes[this.scene - 1]?.layers.lead, this.origin))
  }

  /** The bar a tune on the lead counts from. */
  get tuneFrom() {
    return this.origin % 16
  }

  /** First bar without a plan. */
  get openFrom() {
    return this.endBar ?? this.nextPhrase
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
    if (this.last && this.scene >= this.track.scenes.length) {
      for (const v of VOICES) this.timeline.set(v, bar, null)
      // One deep thump as a full stop, the echoes ring out over it.
      this.hit(bar)
      this.endBar = bar
      this.nextPhrase = Infinity
      return
    }
    if (this.scene >= this.track.scenes.length) this.begin(this.nextTrack(this.target) ?? this.track, bar)
    const { scenes } = this.track
    const { section, layers, end } = scenes[this.scene]
    const opening = scenes[this.scene - 1]?.section !== section || announced
    if (opening) this.origin = bar
    // Some styles know no tune. A hummed one gets its moments all the same.
    const lead = layers.lead ?? (this.hummed && ['peak', 'drop', 'break'].includes(section) ? 'hook' : undefined)
    for (const v of VOICES) this.timeline.set(v, bar, this.part(v, v === 'lead' ? lead : layers[v], this.origin))
    if (end === 'hole') this.timeline.set('kick', bar + SCENE - 1, null)
    if (end === 'fill' && layers.kick) this.timeline.set('kick', bar + SCENE - 1, this.part('kick', 'fill', this.origin))
    if (opening && layers.kick) this.hit(bar)
    this.pendingSections.push({ bar, section, scene: this.scene })
    this.scene++
    this.nextPhrase = bar + SCENE
  }

  /** A part of the track, counted from `origin` so tunes and sweeps begin at their beginning. */
  private part(voice: Voice, slot: Slot | undefined, origin: number): Clip | null {
    if (voice === 'lead' && this.leadless) return null
    const code = slot && slot !== 'fill' && slot !== 'roll' && this.rewritten[voice] || (slot && this.track.parts[slot])
    if (!code) return null
    const { pattern } = this.clipFor(code)
    return { code, pattern: pattern.late(origin % 16) }
  }

  private replan(bar: number) {
    this.endBar = null
    this.timeline.clearFrom(bar)
    this.timeline.set('fx', bar, null)
    this.pendingSections = this.pendingSections.filter((p) => p.bar < bar)
    this.dropBar = null
  }

  private hit(bar: number) {
    this.timeline.set('fx', bar, this.clipFor(HIT))
    this.timeline.set('fx', bar + 1, null)
  }
}
