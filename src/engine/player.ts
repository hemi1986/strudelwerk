import * as core from '@strudel/core'
import { getAudioContext, registerSynthSounds, samples, webaudioOutput } from '@strudel/webaudio'
import { getSound, getSuperdoughAudioController, initAudio, loadBuffer, soundMap, tables } from 'superdough'
import { arrange, write, type Brief } from './composer'
import { compile, knobs, openness, orbitOf } from './compile'
import { Conductor, type Step } from './conductor'
import { RECIPES, toWav } from './dsp'
import { blend, PAD_BOOK, type EffectId, type Sector } from './effects'
import { GENRE_BOOK, HIT } from './genres'
import { Master } from './master'
import { cleanShapes, limit, shapeNote, type Shape } from './shape'
import { Tape } from './tape'
import { Timeline } from './timeline'
import { VOICE_OF, type Slot, type Track } from './track'
import type { Kit } from './kits'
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
  /** A piece of a loop: its start says nothing about where a drum hits. */
  slice: boolean
}

/** Something the human brought along. It plays next to the code of its layer, over all tracks. */
interface Guest {
  id: number
  layer: LayerName
  clip: Clip
  from: number
  to: number
  /** Silent in bars without a kick. */
  rests: boolean
}
/** Bars the echoes of the last track may ring. */
const RING = 3
const LAST_TRACK = 'The human ends the set after the running track. No other track will play'
/** Orbits of the guests: apart from the layers, so the automatic levels do not hear them. */
const guestOrbit = (layer: LayerName) => orbitOf(layer) + 20

const hasSound = (name: string) => Boolean(getSound(name))
/** Sync part of the clock hap: carries tempo into the scheduler and bar starts to us. */
const clock: Pattern & { withValue?: unknown } = core.pure(0)

export class Player {
  readonly timeline = new Timeline()
  readonly notes: Note[] = []
  readonly log: { bar: number; text: string }[] = []
  conductor!: Conductor
  master!: Master
  tape!: Tape
  /** When the last bars began, on the audio clock. */
  readonly barTimes = new Map<number, number>()
  running = false
  private ctx!: AudioContext
  private outputs = new Map<LayerName, AudioNode>()
  private cyclist: any
  private clips = new Map<string, Clip>()
  private lastBar = -1
  private clipOptions = { hasSound }
  /** Effects the hand is holding right now. */
  amounts: Partial<Record<EffectId, number>> = {}
  sectors: Sector[] = PAD_BOOK.techno
  /** The voices that pad and body act on. Empty means all of them. */
  readonly focus = new Set<LayerName>()
  /** The human's sound for every voice. Survives track changes. */
  readonly shapes = cleanShapes()
  charge = 0
  /** What the hand did since the agent last looked: "echo on lead" -> seconds, strongest amount. */
  private handLog = new Map<string, { seconds: number; peak: number }>()
  private handTime = 0
  onBar: (bar: number) => void = () => {}
  /** Every bar a little before it sounds, with its exact audio time. */
  /** Another track has been taken up. Its music may begin a few bars later. */
  onTrack: () => void = () => {}
  private lastTrack: Track | null = null
  private guests: Guest[] = []
  onClock: (bar: number, time: number, cps: number) => void = () => {}
  loadedUp = false
  /** The running track is the last one. */
  ending = false
  /** The set was brought to its end, not just stopped. */
  over = false
  /** Tracks the agent has sent and nobody has heard yet. */
  readonly queue: Track[] = []
  private ready = new Map<GenreId, Track>()
  /** Samples the last track asked for and did not get. */
  private lost = 0
  private recent: Track[] = []
  /** Loops the agent has already been given. */
  private heard: string[] = []
  private kits: (Kit & { files: Record<string, string> })[] = []

  /** Needs a user gesture, browsers block audio otherwise. */
  async load(onProgress: (text: string) => void) {
    this.ctx = getAudioContext()
    await this.ctx.resume()
    onProgress('audio worklets')
    await initAudio()
    await registerSynthSounds()
    onProgress('drum machines')
    await Promise.all([samples(DRUM_MACHINES), samples(KIT), tables(WAVETABLES)])

    onProgress('instruments')
    await samples(await (await fetch('/instruments/index.json')).json(), '/instruments/')

    await this.loadKits()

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
    this.outputs = outputs
    this.master ??= await Master.create(this.ctx, outputs)
    this.tape ??= await Tape.create(this.ctx, this.master.out)
    for (const layer of LAYERS) {
      const { output } = controller.getOrbit(guestOrbit(layer), [0, 1])
      output.disconnect()
      output.connect(this.master.doors.get(layer)!)
    }
    for (const layer of LAYERS) this.master.shape(layer, this.shapes[layer])
    this.master.focus(this.focus)

    this.clips.set(HIT, await compile('fx', HIT, this.clipOptions))
    await this.preload([...this.clips.values()])
    // Every genre has its first track in the drawer, so any of them can start at once.
    for (const [i, genre] of GENRES.entries()) {
      onProgress(`tracks ${i + 1} of ${GENRES.length}`)
      await this.prepare(genre)
    }
    this.loadedUp = true
  }

  /** Studio loops, if scripts/kits.py has prepared any. */
  private async loadKits() {
    const res = await fetch('/kits/kits.json')
    if (!res.headers.get('content-type')?.includes('json')) return
    const sounds = await (await fetch('/kits/sounds.json')).json()
    const kicks = Object.keys(sounds).filter((name) => name.startsWith('kick'))
    this.kits = (await res.json()).map((kit: Kit) => ({ ...kit, kicks }))
    const loops = this.kits.flatMap(({ id, files }) => Object.entries(files).map(([part, file]) => [`${id}_${part}`, [file]]))
    await samples(Object.fromEntries(loops), '/kits/')
    await samples(sounds, '/kits/')
    await samples(await (await fetch('/kits/instruments.json')).json(), '/kits/')
  }

  /** Has the next track of a genre finished before anyone needs it. */
  private async prepare(genre: GenreId) {
    const track = write(Math.floor(Math.random() * 2 ** 31), genre, {}, this.recent, this.kits)
    const errors = await this.learn(track)
    if (errors.length) console.error(track.style, errors)
    else this.ready.set(genre, track)
  }

  /** Compiles and loads every part. Collects all errors instead of stopping at the first. */
  private async learn(track: Track) {
    const errors: string[] = []
    const clips: Clip[] = []
    for (const [slot, code] of Object.entries(track.parts) as [Slot, string][]) {
      // One part per turn of the event loop, the running set needs its share.
      await new Promise((resolve) => setTimeout(resolve))
      try {
        clips.push(await compile(VOICE_OF[slot], code, this.clipOptions))
      } catch (e) {
        errors.push(`${slot}: ${e instanceof Error ? e.message : e}`)
      }
    }
    if (errors.length) return errors
    for (const clip of clips) this.clips.set(clip.code, clip)
    this.lost = await this.preload(clips)
    return errors
  }

  private takeTrack = (genre: GenreId, travelling = false): Track | null => {
    let track = this.queue.shift() ?? null
    if (!track && (travelling || !this.conductor.free)) {
      track = this.ready.get(genre) ?? null
      if (track) this.ready.delete(genre)
      setTimeout(() => this.ready.has(genre) || this.prepare(genre).catch(console.error), 2000)
    }
    if (track) this.recent = [...this.recent.slice(-24), track]
    return track
  }

  /** A whole track from the agent: checked and loaded first, then queued or put on right away. */
  async playTrack(brief: Brief, soon: boolean) {
    let track: Track
    try {
      track = arrange(Math.floor(Math.random() * 2 ** 31), brief, this.recent, this.kits)
    } catch (e) {
      return { errors: [e instanceof Error ? e.message : String(e)] }
    }
    const errors = await this.learn(track)
    if (errors.length) return { errors }
    const about = { title: track.title, minutes: Math.round((track.scenes.length * 8 * 240) / track.bpm / 6) / 10, form: track.scenes.map((s) => s.section).join(' '), ...(this.lost && { warning: `${this.lost} samples could not be loaded and stay silent` }) }
    if (this.ending) return { errors: [LAST_TRACK] }
    this.queue.push(track)
    if (!this.running) {
      this.start('techno')
      return { ...about, starts: 'now' }
    }
    if (!soon) return { ...about, starts: 'after the current track' }
    // What was queued for the old style is no longer wanted.
    this.queue.splice(0, this.queue.length, ...this.queue.slice(0, -1).filter((t) => t.style === track.style))
    this.recent = [...this.recent.slice(-24), track]
    const now = this.position
    const bar = this.conductor.cutTo(track, now)
    return { ...about, starts: `bar ${bar}, in ${Math.round(((bar - now) * 240) / this.bpm)} seconds` }
  }

  /** Where a voice enters the mixer, for sound that does not come from Strudel. */
  input(layer: LayerName) {
    return this.outputs.get(layer)!
  }

  /** One line of code, checked and with its sounds loaded. */
  async clip(layer: LayerName, code: string): Promise<Clip> {
    const clip = this.clips.get(code) ?? (await compile(layer, code, this.clipOptions))
    this.clips.set(code, clip)
    await this.preload([clip])
    return clip
  }

  /** Skips to the next track. False if there is none yet. */
  skip() {
    const track = this.takeTrack(this.conductor.target)
    if (track) this.conductor.cutTo(track, this.position)
    return Boolean(track)
  }

  /** A sound of the human's own. With a note there is a second one, `<name>tone`, that can play others. */
  async addOwn(name: string, url: string, note: string | null) {
    await samples({ [name]: [url], ...(note && { [`${name}tone`]: { [note]: [url] } }) })
  }

  /** Lets a guest play from a bar on, instead of what it played before. */
  invite(id: number, { layer, clip, from, rests }: Omit<Guest, 'id' | 'to'>) {
    const start = this.running ? from : 0
    this.guests = this.guests.filter((g) => g.id !== id || (this.running && g.from < start))
    for (const g of this.guests) if (g.id === id) g.to = Math.min(g.to, start)
    this.guests.push({ id, layer, clip: { code: clip.code, pattern: clip.pattern.orbit(guestOrbit(layer)) }, from: start, to: Infinity, rests })
  }
  guestCode(bar: number) {
    return this.guests.filter((g) => g.from <= bar && bar < g.to).map((g) => g.clip.code)
  }
  uninvite(id: number) {
    this.guests = this.guests.filter((g) => g.id !== id)
  }

  /** Adds a sample pack from GitHub, through the cache of the dev server. */
  async addSamples(source: string | Record<string, string | string[]>, base = '') {
    const local = (address: string) => {
      const m = /^github:([\w.-]+)\/([\w.-]+)(?:\/([\w.-]+))?(\/.*)?$/.exec(address)
      if (!m) throw new Error('Only GitHub works: "github:user/repo/branch"')
      return `/samples/${m[1]}/${m[2]}/${m[3] ?? 'main'}${m[4] ?? ''}`.replace(/\/$/, '')
    }
    const before = new Set(Object.keys(soundMap.get()))
    if (typeof source === 'string') {
      const url = local(source)
      const list = url.endsWith('.json') ? url : `${url}/strudel.json`
      const other = list.replace('/main/', '/master/')
      const found = (await fetch(list)).ok ? list : (await fetch(other)).ok ? other : null
      if (!found) throw new Error(`No strudel.json at ${source}. Send a map of file paths with a base instead`)
      await samples(found)
    } else await samples(source, `${local(base)}/`)
    const added = Object.keys(soundMap.get()).filter((name) => !before.has(name))
    return { added: added.length, sounds: added.slice(0, 200).join(' ') }
  }

  /** Studio loops for any style, already in the wanted key and tempo. */
  async addLoops(request: { want?: unknown[] }) {
    const res = await fetch('/kits/find', { method: 'POST', headers: { 'x-dj': '1' }, body: JSON.stringify({ ...request, avoid: this.heard.slice(-60) }) })
    const answer = await res.json()
    if (answer.error) return { errors: [answer.error as string] }
    type Pick = { sound: string; file?: string; from?: string; variation?: Pick }
    const picks: Pick[] = answer.found.flatMap((f: { picks: Pick[] }) => f.picks)
    const all = picks.flatMap((p) => (p.variation ? [p, p.variation] : [p]))
    await samples(Object.fromEntries(all.map((p) => [p.sound, [p.file!]])), '/kits/')
    // The next search brings something else.
    this.heard.push(...picks.map((p) => p.from!))
    for (const p of all) delete p.file
    return answer as object
  }

  findSounds(query: string) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const all = Object.entries(soundMap.get() as Record<string, { data?: { samples?: unknown } }>)
    return all
      .filter(([name]) => words.every((w) => name.toLowerCase().includes(w)))
      .slice(0, 150)
      .map(([name, { data }]) => (Array.isArray(data?.samples) ? `${name}(${data.samples.length})` : name))
      .join(' ')
  }

  start(genre: GenreId) {
    if (this.running) return
    this.timeline.clearFrom(0)
    this.log.length = this.notes.length = 0
    this.lastBar = -1
    this.lastTrack = null
    this.guests = this.guests.filter((g) => g.to === Infinity)
    for (const g of this.guests) g.from = 0
    this.barTimes.clear()
    this.conductor = new Conductor(
      this.timeline,
      (code) => this.clips.get(code)!,
      genre,
      this.takeTrack,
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
    this.ending = this.over = false
    this.running = true
  }

  /** Lets the running track play to its end and then nothing more. Once more takes it back. @returns whether the set ends */
  end() {
    if (!this.running) return false
    // The last echoes are ringing already.
    if (this.conductor.endBar !== null && this.position >= this.conductor.endBar - 0.5) return true
    this.ending = !this.ending
    if (this.ending) this.queue.length = 0
    this.conductor.finish(this.ending)
    return this.ending
  }

  /** Panic: silence now, whatever is ringing. */
  stop() {
    if (!this.running) return
    this.running = this.ending = false
    this.master.fade(0, 0.08)
    this.cyclist.stop()
  }

  get position() {
    return this.running ? Math.max(0, this.cyclist.now()) : 0
  }
  get bpm() {
    return this.running ? this.conductor.bpmAt(this.position) : 0
  }
  get context() {
    return this.ctx
  }
  get time() {
    return this.ctx?.currentTime ?? 0
  }

  travelTo(genre: GenreId) {
    this.queue.length = 0
    if (!this.ready.has(genre)) return null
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
    openness.value = 0.5 + (this.amounts.open ?? 0) / 2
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

  /** A drop from a button, without charging it first. */
  dropNow() {
    if (this.conductor.dropBar !== null) return null
    this.charge = 1
    return this.letGo()
  }

  /** One effect for some bars, then the sound springs back. The hand on the pad always wins. */
  fling(effect: EffectId, bars: number) {
    if (this.conductor.dropBar !== null || this.handTime) return false
    const thrown = { [effect]: 0.9 }
    this.amounts = thrown
    this.master.apply(thrown)
    openness.value = effect === 'open' ? 0.95 : 0.5
    setTimeout(() => {
      if (this.running && this.amounts === thrown && this.conductor.dropBar === null) this.relax()
    }, (bars * 240_000) / this.bpm)
    return true
  }

  private relax() {
    this.amounts = {}
    openness.value = 0.5
    this.master.apply({})
    this.master.tension(0)
  }

  /** Changes some of a voice's knobs, also before anything plays. */
  shape(layer: LayerName, patch: Partial<Shape>) {
    const shape = this.shapes[layer]
    for (const [key, v] of Object.entries(patch) as [keyof Shape, number][]) shape[key] = limit(key, v)
    this.master?.shape(layer, shape)
  }

  toggleFocus(layer: LayerName) {
    if (!this.focus.delete(layer)) this.focus.add(layer)
    this.master?.focus(this.focus)
  }

  /** Back to all voices. */
  clearFocus() {
    this.focus.clear()
    this.master?.focus(this.focus)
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
    const guests: Hap[] = []
    for (let bar = Math.floor(begin); bar < end; bar++) {
      const kick = this.timeline.at('kick', bar)
      for (const { layer, clip, from, to, rests } of this.guests) {
        if (bar >= (this.conductor.endBar ?? Infinity) || bar < from || bar >= to || (rests && !kick)) continue
        for (const hap of clip.pattern.query(state(bar, Math.max(begin, bar), Math.min(end, bar + 1))) as any[]) guests.push(hap.setContext({ ...hap.context, layer, code: clip.code }))
      }
    }
    return [...beats, ...music, ...guests]
  }

  private onSchedule = (hap: any, time: number, cps: number) => {
    const { bar } = hap.value
    if (bar !== undefined) {
      if (bar <= this.lastBar) return
      this.lastBar = bar
      this.barTimes.set(bar, time)
      this.barTimes.delete(bar - 16)
      if (this.conductor.dropBar === bar) {
        this.master.release(time)
        this.amounts = {}
        openness.value = 0.5
      }
      this.master.beat(time, cps * 240)
      this.onClock(bar, time, cps)
      this.conductor.onBar(bar)
      const { endBar } = this.conductor
      if (endBar !== null && bar >= endBar + RING) {
        this.over = true
        return this.stop()
      }
      this.guests = this.guests.filter((g) => g.to > bar)
      if (this.conductor.track !== this.lastTrack) {
        this.lastTrack = this.conductor.track
        this.onTrack()
      }
      const book = GENRE_BOOK[this.conductor.target]
      const { track } = this.conductor
      const mix = track.mix ?? (this.conductor.free ? {} : book.mix)
      const hall = track.hall ?? (this.conductor.free ? 0.5 : book.hall)
      this.master.engineer.mix = mix
      this.master.engineer.beats = [track.parts.clap, track.parts.roll]
      this.master.console.size(hall, time)
      this.master.engineer.cue((layer) => this.timeline.at(layer, bar)?.code ?? null, time)
      this.onBar(bar)
      const old = this.notes.findIndex((n) => n.to > this.ctx.currentTime)
      this.notes.splice(0, old < 0 ? this.notes.length : old)
      return
    }
    const { layer, code, locations = [] } = hap.context
    if (layer === 'kick') this.master.console.pump(time, 0.25 / cps)
    const shaped = hap.withValue((v: Record<string, unknown>) => shapeNote(v, this.shapes[layer as LayerName]))
    this.notes.push({ layer, code, locations, from: time, to: time + Math.max(0.09, Number(shaped.duration) / cps), slice: shaped.value.begin !== undefined })
    Promise.resolve(webaudioOutput(shaped, time, cps)).catch((e) => console.error(`[${layer}]`, e))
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
        let list = data?.samples
        if (list && !Array.isArray(list)) {
          // One recording per note: fetch the one this note will be played with.
          const want = typeof value.note === 'number' ? value.note : core.noteToMidi(value.note ?? 'c2')
          const near = Object.keys(list).reduce((a, b) => (Math.abs(core.noteToMidi(b) - want) < Math.abs(core.noteToMidi(a) - want) ? b : a))
          list = [list[near]].flat()
        }
        if (!list?.length) continue
        const url = list[Number(n) % list.length]
        if (!jobs.has(url)) jobs.set(url, loadBuffer(url, this.ctx, name, n))
      }
    }
    // One lost sample must never keep the whole set from starting.
    const late = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 90_000))
    late.catch(() => {})
    const failed = (await Promise.allSettled([...jobs.values()].map((job) => Promise.race([job, late])))).filter((r) => r.status === 'rejected')
    if (failed.length) console.warn(`${failed.length} of ${jobs.size} samples failed to load`)
    return failed.length
  }

  get soundCount() {
    return Object.keys(soundMap.get()).length
  }
}

export const player = new Player()
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { player })
