import * as core from '@strudel/core'
import { getAudioContext, registerSynthSounds, samples, webaudioOutput } from '@strudel/webaudio'
import { getSound, getSuperdoughAudioController, initAudio, loadBuffer, soundMap, tables } from 'superdough'
import { compile, knobs, orbitOf } from './compile'
import { Conductor, type Step } from './conductor'
import { RECIPES, toWav } from './dsp'
import { blend, PAD_BOOK, type EffectId, type Sector } from './effects'
import { CRASH, GENRE_BOOK, RISERS } from './genres'
import { Master } from './master'
import { Timeline } from './timeline'
import { GENRES, LAYERS, type Clip, type GenreId, type Hap, type LayerName, type Pattern } from './types'

const DRUM_MACHINES = '/samples/felixroos/dough-samples/main/tidal-drum-machines.json'
// The default kit of strudel.cc, public domain, partly made by Switch Angel.
const KIT = '/samples/tidalcycles/uzu-drumkit/main/strudel.json'
const WAVETABLES = '/samples/tidalcycles/uzu-wavetables/main/strudel.json'

/** A note as the UI sees it: where in the code it came from and when it sounds. */
export interface Note {
  layer: LayerName
  code: string
  locations: { start: number; end: number }[]
  from: number
  to: number
}

const hasSound = (name: string) => Boolean(getSound(name))
/** Sync part of the clock hap: carries tempo into the scheduler and bar starts to us. */
const clock: Pattern & { withValue?: unknown } = core.pure(0)

export class Player {
  readonly timeline = new Timeline()
  readonly notes: Note[] = []
  readonly log: { bar: number; text: string }[] = []
  conductor!: Conductor
  master!: Master
  running = false
  private ctx!: AudioContext
  private cyclist: any
  private clips = new Map<string, Clip>()
  private lastBar = -1
  private clipOptions = { hasSound }
  /** Effects the hand is holding right now. */
  amounts: Partial<Record<EffectId, number>> = {}
  sectors: Sector[] = PAD_BOOK.techno
  readonly focus = new Set<LayerName>()
  charge = 0
  /** What the hand did since the agent last looked: "echo on lead" -> seconds, strongest amount. */
  private handLog = new Map<string, { seconds: number; peak: number }>()
  private handTime = 0
  onBar: (bar: number) => void = () => {}

  /** Needs a user gesture, browsers block audio otherwise. */
  async load(onProgress: (text: string) => void) {
    this.ctx = getAudioContext()
    await this.ctx.resume()
    onProgress('audio worklets')
    await initAudio()
    await registerSynthSounds()
    onProgress('drum machines')
    await Promise.all([samples(DRUM_MACHINES), samples(KIT), tables(WAVETABLES)])

    onProgress('synthesis')
    const map: Record<string, Record<string, string[]>> = {}
    for (const [name, [note, variants]] of Object.entries(RECIPES)) {
      // One sound per turn of the event loop keeps the page responsive.
      await new Promise((resolve) => setTimeout(resolve))
      map[name] = { [note]: variants.map((make) => URL.createObjectURL(new Blob([toWav(make())], { type: 'audio/wav' }))) }
    }
    await samples(map)
    await Promise.all(Object.values(map).flatMap((m) => Object.values(m).flat()).map((url) => loadBuffer(url, this.ctx)))

    const controller = getSuperdoughAudioController()
    // Opening every orbit up front also gives sidechains a target before it first plays.
    const outputs = new Map(LAYERS.map((l) => [l, controller.getOrbit(orbitOf(l), [0, 1]).output as AudioNode]))
    this.master ??= await Master.create(this.ctx, outputs)

    onProgress('patterns')
    const book = GENRES.flatMap((g) => Object.entries(GENRE_BOOK[g].layers) as [LayerName, string[]][])
    book.push(['fx', [CRASH, ...RISERS]])
    for (const [layer, codes] of book)
      for (const code of codes) this.clips.set(code, await compile(layer, code, this.clipOptions))
    onProgress('samples')
    await this.preload([...this.clips.values()])
  }

  start(genre: GenreId) {
    if (this.running) return
    this.timeline.clearFrom(0)
    this.log.length = this.notes.length = 0
    this.lastBar = -1
    this.conductor = new Conductor(
      this.timeline,
      (code) => this.clips.get(code)!,
      genre,
      Math.random,
      (bar, text) => this.log.push({ bar, text }),
    )
    this.cyclist = new core.Cyclist({
      getTime: () => this.ctx.currentTime,
      onSchedule: this.onSchedule,
      latency: 0.15,
    })
    this.cyclist.setCps(this.conductor.bpmAt(0) / 240)
    core.setTime(() => this.cyclist.now())
    this.charge = 0
    this.relax()
    this.master.fade(1, 0.05)
    this.cyclist.setPattern({ queryArc: this.queryArc }, true)
    this.running = true
  }

  /** Panic: silence now, whatever is ringing. */
  stop() {
    if (!this.running) return
    this.running = false
    this.master.fade(0, 0.08)
    this.cyclist.stop()
  }

  get position() {
    return this.running ? Math.max(0, this.cyclist.now()) : 0
  }
  get bpm() {
    return this.running ? this.conductor.bpmAt(this.position) : 0
  }
  get time() {
    return this.ctx?.currentTime ?? 0
  }

  travelTo(genre: GenreId) {
    return this.conductor.travelTo(genre, this.position)
  }

  /**
   * The hand on the pad, x and y from -1 to 1. Inside the ring it plays effects;
   * leaning on the rim winds up a drop.
   */
  hold(x: number, y: number) {
    const now = this.time
    const passed = this.handTime ? Math.min(0.1, now - this.handTime) : 0
    this.handTime = now
    if (this.conductor.dropBar !== null) return
    this.amounts = blend(this.sectors, x, y)
    const onRim = Math.hypot(x, y) > 0.97
    // Two bars at the rim load the drop completely, slipping off unloads faster.
    const perSecond = this.bpm / 240 / 2
    this.charge = Math.max(0, Math.min(1, this.charge + passed * (onRim ? perSecond : -perSecond * 2)))
    this.master.apply(this.amounts)
    this.master.tension(this.charge)
    const where = this.focus.size ? [...this.focus].join('+') : 'everything'
    for (const [effect, amount] of Object.entries(this.amounts)) {
      const entry = this.handLog.get(`${effect} on ${where}`) ?? { seconds: 0, peak: 0 }
      entry.seconds += passed
      entry.peak = Math.max(entry.peak, amount)
      this.handLog.set(`${effect} on ${where}`, entry)
    }
  }

  get loaded() {
    return this.charge > 0.2
  }

  /** Letting go: a loaded drop fires on the next 4-bar line, otherwise the sound springs back. */
  letGo(): number | null {
    this.handTime = 0
    const { conductor } = this
    if (conductor.dropBar !== null) return null
    const bar = this.loaded ? conductor.drop(this.position + 0.15) : null
    this.charge = 0
    if (bar === null) this.relax()
    return bar
  }

  private relax() {
    this.amounts = {}
    this.master.apply({})
    this.master.tension(0)
  }

  toggleFocus(layer: LayerName) {
    if (!this.focus.delete(layer)) this.focus.add(layer)
    this.master.focus(this.focus)
  }

  /** Agent music: checks every clip first, then schedules all of it or nothing. */
  async perform(steps: { bar: number; layers: Partial<Record<LayerName, string | null>> }[], options: {
    start?: number
    hold: number
    bpm?: number
    name?: string
  }) {
    const errors: string[] = []
    const ready: Step[] = []
    for (const { bar, layers } of steps) {
      const step: Step = { bar, layers: {} }
      for (const [layer, code] of Object.entries(layers) as [LayerName, string | null][]) {
        try {
          step.layers[layer] = code ? (this.clips.get(code) ?? (await compile(layer, code, this.clipOptions))) : null
        } catch (e) {
          errors.push(`bar +${bar} ${e instanceof Error ? e.message : e}`)
        }
      }
      ready.push(step)
    }
    if (errors.length) return { errors }
    const clips = ready.flatMap((s) => Object.values(s.layers)).filter((c): c is Clip => Boolean(c))
    for (const clip of clips) this.clips.set(clip.code, clip)
    await this.preload(clips)
    const next = (from: number, of: number) => Math.ceil(from / of) * of
    const soonest = next(this.position + 0.75, 4)
    const start = options.start !== undefined ? Math.max(soonest, options.start) : soonest
    this.conductor.perform(start, ready, options.hold, options.bpm, options.name)
    return { start, until: start + options.hold }
  }

  takeHandLog() {
    const list = [...this.handLog]
      .filter(([, { seconds }]) => seconds > 0.4)
      .map(([what, { seconds, peak }]) => `${what}: ${seconds.toFixed(1)}s, up to ${Math.round(peak * 100)}%`)
    this.handLog.clear()
    return list
  }

  get knobs() {
    return knobs
  }

  private queryArc = (begin: number, end: number, controls: object): Hap[] => {
    const state = (_bar: number, b: number, e: number) => new core.State(new core.TimeSpan(b, e), controls)
    const beats: Hap[] = (clock as any)
      .query(state(0, begin, end))
      .map((h: any) => {
        const bar = Number(h.whole.begin)
        return h.withValue(() => ({ bar, cps: this.conductor.bpmAt(bar) / 240 }))
      })
    const music = this.timeline
      .query(begin, end, state)
      .map(({ layer, clip, hap }: any) => hap.setContext({ ...hap.context, layer, code: clip.code }))
    return [...beats, ...music]
  }

  private onSchedule = (hap: any, time: number, cps: number) => {
    const { bar } = hap.value
    if (bar !== undefined) {
      if (bar <= this.lastBar) return
      this.lastBar = bar
      if (this.conductor.dropBar === bar) {
        this.master.release(time)
        this.amounts = {}
      }
      this.master.beat(time, cps * 240)
      this.conductor.onBar(bar)
      const { mix, hall } = GENRE_BOOK[this.conductor.target]
      this.master.engineer.mix = mix
      this.master.console.size(hall, time)
      this.master.engineer.cue((layer) => this.timeline.at(layer, bar)?.code ?? null, time)
      this.onBar(bar)
      const old = this.notes.findIndex((n) => n.to > this.ctx.currentTime)
      this.notes.splice(0, old < 0 ? this.notes.length : old)
      return
    }
    const { layer, code, locations = [] } = hap.context
    if (layer === 'kick') this.master.console.pump(time, 0.25 / cps)
    this.notes.push({ layer, code, locations, from: time, to: time + Math.max(0.09, Number(hap.duration) / cps) })
    Promise.resolve(webaudioOutput(hap, time, cps)).catch((e) => console.error(`[${layer}]`, e))
  }

  /** Strudel loads samples on first use, which would swallow the first hit. */
  private async preload(clips: Clip[]) {
    const jobs = new Map<string, Promise<unknown>>()
    for (const { pattern } of clips) {
      for (const { value } of pattern.queryArc(0, 16)) {
        const { s, bank, n = 0 } = value as { s?: string; bank?: string; n?: number }
        const name = bank ? `${bank}_${s}` : String(s)
        const data = getSound(name)?.data
        if (data?.type === 'wavetable') {
          // Triggering in the past loads the table and then stays silent.
          jobs.set(`${name}:${n}`, Promise.resolve(getSound(name).onTrigger(0, { s: name, n, note: 'f1', duration: 0.1 }, () => {}, 1)))
          continue
        }
        const list = data?.samples
        // Our own sounds are keyed by note and already in memory.
        if (!Array.isArray(list)) continue
        const url = list[Number(n) % list.length]
        if (!jobs.has(url)) jobs.set(url, loadBuffer(url, this.ctx, name, n))
      }
    }
    // One lost sample must never keep the whole set from starting.
    const late = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 90_000))
    late.catch(() => {})
    const failed = (await Promise.allSettled([...jobs.values()].map((job) => Promise.race([job, late])))).filter((r) => r.status === 'rejected')
    if (failed.length) console.warn(`${failed.length} of ${jobs.size} samples failed to load`)
  }

  get soundCount() {
    return Object.keys(soundMap.get()).length
  }
}

export const player = new Player()
if (import.meta.env?.DEV) Object.assign(window, { player })
