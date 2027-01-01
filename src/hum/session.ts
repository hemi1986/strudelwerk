// Humming in the app: count in, record, turn the voice into the lead of the running track.
import { LEADS, type Lead } from '../engine/leads'
import { player } from '../engine/player'
import { keyOf, MODES, type Mode } from '../engine/theory'
import type { Track } from '../engine/track'
import {
  DELAYS, detune, findDelay, findScale, fromCode, harmonise, listen, listenGently, moveInto, notesOf, onGrid, remember, taught, timingOf, toCode,
  type Frame, type Scale, type Step, type Sung,
} from './ear'
import { openMic, type Mic } from './mic'

export const LENGTHS = [2, 4, 8] as const
export const VOICES: Lead[] = ['jupiter', 'swarm', 'pluck', 'anjuna', 'softsaw', 'wall', 'singer', 'bell', 'shout', 'hoover', 'whistle', 'retro', 'guitar', 'power', 'twang', 'nylon',
  'epiano', 'dxpiano', 'piano', 'organ', 'church', 'clav', 'harpsi', 'musette', 'marimba', 'kalimba', 'musicbox', 'vibes', 'santoor', 'koto',
  'violin', 'violinist', 'cellist', 'psaltery', 'oboe', 'muted', 'ney', 'clarinet', 'sax', 'trumpet', 'bagpipes', 'munchkin', 'robot', 'laserharp', 'crockett']
/** The microphone runs this much longer than the take, for late voices and slow cables. */
const TAIL = 0.35
const PRE = 0.15
/** What to hum over when nothing plays. */
const DRUMS = {
  kick: 'note("f1*4").s("trancekick").clip(1).gain(.9).duck("2:3:6").duckattack(.16).duckdepth(.7)',
  hats: 's("[~ hh]*4").gain("[.4 .6]*2")',
  clap: 's("~ cp ~ cp").gain(.6)',
}
const DRUMS_STYLE = 'only drums'

/**
 * The tune's own leash, from the shortest to the longest. The one the dancer is on is for the set.
 * `keep` is the share of notes that has to survive.
 */
export const LEASH = [
  { upTo: 0.05, name: 'hands off', keep: 1, tune: 'Do not touch the notes.' },
  { upTo: 0.34, name: 'only slips', keep: 0.8, tune: 'SHORT leash: repair slips only. Wrong or wobbly notes, a stumble in the rhythm, a last note that does not land. Everything else stays note for note. Leave no note out, that tears holes into their tune.' },
  { upTo: 0.67, name: 'smooth it', keep: 0.55, tune: 'MEDIUM leash: same tune, better told. Tighten the rhythm, let repeats match, give the end a landing. They must recognise it at once.' },
  { upTo: 1, name: 'make it big', keep: 0.25, tune: 'LONG leash: take their idea and write the hook it wants to be. Keep the motif that makes it theirs, the rest is yours.' },
] as const

/** What stands on the lead: the recording, its notes, the DJ's notes, or the track's own lead. */
export type Version = 'voice' | 'mine' | 'dj' | 'off'

interface Take {
  id: number
  bar: number
  bars: number
  bpm: number
  frames: Frame[]
  audio: AudioBuffer
  /** Nothing to sing along to but drums: the tune decides the key. */
  bare: boolean
  scale: Scale
  notes: Sung[]
  sung: Step[]
  /** From the pitch in the frames to the notes on the grid, for drawing. */
  lift: number
  polished: Step[] | null
  /** The human set notes by hand, so the DJ leaves them alone. */
  edited: boolean
  past: { sung: Step[]; version: Version; edited: boolean }[]
}

export class Hum {
  /** Bar numbers of the take that is being recorded or counted in. */
  live: { bar: number; bars: number; points: Frame[]; voice: number | null } | null = null
  busy = false
  take: Take | null = null
  message = ''
  failed = false
  bars: number = 4
  /** Tempo of the drums from silence. */
  bpm = 132
  sound: Lead = 'jupiter'
  /** How far the DJ may change the tune: 0 not at all, 1 as it likes. */
  leash = 0.25
  version: Version = 'mine'
  /** The human picked a version, so nobody else switches it. */
  private chosen = false
  delay = 0
  device = ''
  inputs: Mic['inputs'] = []
  /** What the DJ calls itself. Set by the link, like `tell`. */
  dj = 'The DJ'
  tell: (event: string) => void = () => {}
  private track: Track | null = null
  /** The take the DJ still owes an answer for. */
  private asked: number | null = null
  private askedAt = 0
  private count = 0
  private later: ReturnType<typeof setTimeout> | undefined
  private barTimes = new Map<number, number>()
  private cancelled = false

  constructor() {
    player.onClock = (bar, time, cps) => {
      if (bar === 0) this.barTimes.clear()
      this.barTimes.set(bar, time)
      this.barTimes.delete(bar - 16)
      if (this.live && bar === this.live.bar - 1) for (let i = 0; i < 4; i++) this.tick(time + i / cps / 4, i === 3)
      this.speak(bar, time, 1 / cps)
    }
  }

  /** The recording, one bar at a time, wherever the tune has its place on the lead. */
  private speak(bar: number, time: number, length: number) {
    const { take } = this
    if (this.version !== 'voice' || !take || !this.playing || Math.abs(take.bpm * length - 240) > 0.01) return
    if (player.timeline.at('lead', bar)?.code !== this.code()) return
    const at = (((bar - player.conductor.tuneFrom) % take.bars) + take.bars) % take.bars
    const { context } = player
    const voice = new AudioBufferSourceNode(context, { buffer: take.audio })
    const even = new DynamicsCompressorNode(context, { threshold: -24, ratio: 4 })
    voice.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 90 })).connect(even).connect(player.input('lead'))
    voice.start(time, Math.max(0, PRE + this.delay / 1000 + at * length), length)
    voice.onended = () => even.disconnect()
  }

  /** The position that is audible right now. The player's own runs a little ahead of it. */
  get heard() {
    const bar = Math.max(-1, ...this.barTimes.keys())
    if (!player.running || bar < 0) return 0
    const { context } = player
    return bar + ((context.currentTime - (context.outputLatency || 0) - this.barTimes.get(bar)!) * player.bpm) / 240
  }

  get steps(): Step[] {
    const { take } = this
    return (this.version === 'dj' && take?.polished) || take?.sung || []
  }
  ruleAt(leash: number) {
    return LEASH.find((l) => leash <= l.upTo) ?? LEASH[3]
  }
  get rule() {
    return this.ruleAt(this.leash)
  }
  private get polish() {
    return this.rule !== LEASH[0]
  }
  /** Is the tune part of what is playing? */
  get playing() {
    return player.running && this.take !== null && player.conductor.track === this.track
  }
  get waiting() {
    return this.playing && this.asked !== null
  }
  /** The DJ usually needs ten seconds. After half a minute nobody is listening. */
  get unanswered() {
    return this.waiting && performance.now() - this.askedAt > 30_000
  }
  /** Where the tune is right now, in sixteenths, or null if it rests. */
  get cursor() {
    const { take, heard } = this
    const clip = take && this.playing && player.timeline.at('lead', Math.floor(heard))
    if (!clip || clip.code !== this.code()) return null
    return (((heard - player.conductor.tuneFrom) % take.bars) + take.bars) % take.bars * 16
  }

  /** Counts in and records. Called again before the take begins it stops. */
  async start() {
    if (this.busy) {
      if (this.live && this.heard < this.live.bar) this.cancelled = true
      return
    }
    this.busy = true
    this.cancelled = false
    this.say('opening the microphone')
    let mic: Mic | undefined
    try {
      if (!player.running) {
        const started = await player.playTrack({ style: DRUMS_STYLE, title: 'Hum something', bpm: this.bpm, parts: DRUMS, form: Array.from({ length: 12 }, () => ({ section: 'groove', play: ['kick', 'hats', 'clap'] })) }, false)
        if ('errors' in started) throw new Error(started.errors!.join(', '))
      }
      mic = await openMic(player.context, this.device)
      this.inputs = mic.inputs
      await this.record(mic)
    } catch (e) {
      const denied = e instanceof DOMException && e.name === 'NotAllowedError'
      this.say(denied ? 'The browser may not use the microphone. Allow it in the address bar and in the macOS privacy settings.' : `That did not work: ${e instanceof Error ? e.message : e}`, true)
    } finally {
      mic?.close()
      this.live = null
      this.busy = false
    }
  }

  private async record(mic: Mic) {
    const { bars } = this
    const { context: ctx, conductor } = player
    const room = conductor.makeRoom(player.position, bars)
    if (!room) return this.say('The music is changing its style right now. Try again in a moment.', true)
    const { bar } = room
    const { track } = conductor
    const tempo = conductor.bpmAt(bar)
    this.live = { bar, bars, points: [], voice: null }
    this.say('')
    let seen = 0
    while (player.running && !this.cancelled) {
      const now = ctx.currentTime
      if (now - seen > 0.04) {
        seen = now
        const last = listen(mic.cut(now - 0.09, now), ctx.sampleRate, ((this.heard - bar) * 240) / tempo - 0.045).at(-1)
        if (last) {
          this.live.voice = last.level > 0.003 ? last.midi : null
          if (last.t > 0) this.live.points.push(last)
        }
      }
      const start = this.barTimes.get(bar)
      const end = start === undefined ? Infinity : start + mic.lag + (bars * 240) / tempo
      if (now > end + TAIL) {
        const recorded = mic.cut(start! + mic.lag - PRE, end + TAIL)
        mic.close()
        // Someone changed the music in the middle of it.
        if (conductor.track !== track || conductor.bpmAt(bar + bars) !== tempo) break
        return this.finish(recorded, { bar, bars, bpm: tempo, bare: track.style === DRUMS_STYLE })
      }
      // Not requestAnimationFrame: it sleeps as soon as the window is covered.
      await new Promise((resolve) => setTimeout(resolve, 16))
    }
    this.say(this.cancelled ? '' : 'The music changed, so I dropped that take.')
  }

  private async finish(recorded: Float32Array, about: Pick<Take, 'bar' | 'bars' | 'bpm' | 'bare'>) {
    const frames = await listenGently(recorded, player.context.sampleRate, -PRE)
    const found = notesOf(frames)
    const peak = recorded.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    if (found.length < 2) {
      return this.say(peak < 0.01 ? 'I heard almost nothing. Is it the right microphone?' : 'I could not make out a tune. Try "da da da", a little louder.', true)
    }
    const timing = timingOf(found, about.bpm)
    const before = this.recall()
    this.delay = findDelay(timing, before)
    this.store(remember(timing, before))
    const audio = new AudioBuffer({ length: recorded.length, numberOfChannels: 1, sampleRate: player.context.sampleRate })
    audio.copyToChannel(recorded.map((v) => (v * 0.6) / peak), 0)
    this.take = { ...about, id: ++this.count, frames, audio, scale: { key: 'a', mode: 'minor' }, notes: [], sung: [], lift: 0, polished: null, edited: false, past: [] }
    this.version = 'mine'
    this.chosen = false
    this.track = player.conductor.track
    this.write()
    await this.play(true)
    if (about.bare) await this.build()
    this.say(`${this.take.sung.length} notes, now playing as ${this.sound}`)
    this.tell(this.report())
  }

  /** From the voice to notes. Again after the delay was corrected by hand. */
  private write() {
    const take = this.take!
    const late = this.delay / 1000
    const sung = notesOf(take.frames).map((n) => ({ ...n, from: n.from - late, to: n.to - late }))
    const { key, mode } = player.conductor.track
    take.scale = take.bare ? findScale(sung) : { key: keyOf(key) ?? 'f', mode: mode in MODES ? (mode as Mode) : /maj|lyd/i.test(mode) ? 'major' : 'minor' }
    take.notes = take.bare ? sung : moveInto(sung, take.scale)
    const { steps, shift } = onGrid(take.notes, { bpm: take.bpm, bars: take.bars, grid: 1, scale: take.scale })
    take.sung = steps
    take.lift = shift + take.notes[0].midi - sung[0].midi
    take.polished = null
    if (this.version === 'dj') this.version = 'mine'
  }

  private code(steps = this.steps) {
    const code = LEADS[this.sound](toCode(steps, this.take!.bars))
    // The synth keeps the place of the voice, unheard.
    return this.version === 'voice' ? `${code}.gain(0)` : code
  }

  private async play(first = false) {
    const { take } = this
    if (!take || !this.playing || this.version === 'off') return
    const clip = await player.clip('lead', this.code())
    // Meanwhile the human may have picked another sound or version.
    if (!this.playing || clip.code !== this.code()) return
    player.conductor.sing(clip, Math.ceil(player.position + 0.3), first ? take : undefined)
  }

  /** There were only drums: writes a small track around the tune. The DJ can do better later. */
  private async build() {
    const { bars, sung, scale, bpm } = this.take!
    const { roots, chords } = harmonise(sung, bars, scale)
    const hook = this.code(sung)
    const result = await player.playTrack({
      style: 'your tune', title: 'You hummed this', key: scale.key, mode: scale.mode, bpm, hall: 0.45,
      parts: {
        ...DRUMS,
        bass: `note("<${roots.join(' ')}>").struct("[~ x x x]*4").roll('boog', hand(300, 1500))`,
        hook,
        soft: LEADS.singer(toCode(sung, bars)),
        chords: `note("<${chords.map((c) => `[${c.join(',')}]`).join(' ')}>").pad('oberheim', hand(700, 6000))`,
      },
      form: [
        { section: 'groove', play: ['kick', 'bass', 'hook', 'hats'] },
        { section: 'peak', play: ['kick', 'bass', 'hook', 'hats', 'clap', 'chords'] },
        { section: 'peak', play: ['kick', 'bass', 'hook', 'hats', 'clap', 'chords'], end: 'hole' },
        { section: 'break', play: ['soft', 'chords'] },
        { section: 'build', play: ['soft', 'chords', 'clap'] },
        { section: 'drop', play: ['kick', 'bass', 'hook', 'hats', 'clap', 'chords'] },
        { section: 'drop', play: ['kick', 'bass', 'hook', 'hats', 'clap', 'chords'], end: 'hole' },
        { section: 'groove', play: ['kick', 'bass', 'hats', 'clap'] },
        { section: 'break', play: ['soft', 'chords'] },
        { section: 'drop', play: ['kick', 'bass', 'hook', 'hats', 'clap', 'chords'] },
        { section: 'drop', play: ['kick', 'bass', 'hook', 'hats', 'clap', 'chords'] },
      ],
    }, true)
    if ('errors' in result) throw new Error(result.errors!.join(', '))
    this.track = player.conductor.track
  }

  // --- the DJ ---

  private report() {
    const { id, bars, scale, notes, sung, bare, bpm } = this.take!
    // Whoever asks again wants an answer, also about notes set by hand.
    clearTimeout(this.later)
    this.take!.edited = false
    this.asked = this.polish ? id : null
    this.askedAt = performance.now()
    const { roots } = harmonise(sung, bars, scale)
    const off = detune(notes)
    const raw = notes.map((n) => `${((n.from * bpm) / 15).toFixed(1)}:${(n.midi - off).toFixed(1)}`).join(' ')
    return [
      `The human HUMMED A TUNE (take ${id}): ${toCode(sung, bars)} in ${scale.key} ${scale.mode}, ${Math.round(bpm)} bpm. It already plays on the lead.`,
      bare && `They started from silence, so a small track with the roots ${roots.join(' ')} was built around it. Send a real one with their tune as hook.`,
      this.polish
        ? `Before anything else answer with the tool "tune", take ${id}. ${this.rule.tune} Really sung, as sixteenth:midi before snapping: ${raw}`
        : 'They want their notes exactly as they are, do not change them.',
    ].filter(Boolean).join(' ')
  }

  /** The DJ's version of the tune. It has to stay the human's tune. */
  async receive({ take: id, notes }: { take?: number; notes?: string }) {
    const { take } = this
    if (!take || take.id !== id) return { errors: [take ? `Take ${id} is gone, the current one is ${take.id}` : 'Nobody has hummed anything yet'] }
    let steps: Step[]
    try {
      steps = fromCode(String(notes), take.bars)
    } catch (e) {
      return { errors: [e instanceof Error ? e.message : String(e)] }
    }
    const { keep } = this.rule
    if (!this.polish) return { errors: ['The human has said hands off'] }
    if (take.edited) return { errors: [`The human has set the notes by hand, leave them as they are: ${toCode(take.sung, take.bars)}`] }
    const kept = take.sung.filter((s) => steps.some((p) => Math.abs(p.at - s.at) <= 1 && Math.abs(p.midi - s.midi) <= 2)).length
    const least = Math.ceil(take.sung.length * keep)
    if (kept < least) return { errors: [`Only ${kept} of their ${take.sung.length} notes are still there, this leash wants ${least}. ${this.rule.tune}`] }
    if (this.rule === LEASH[1] && steps.length < take.sung.length) return { errors: [`They sang ${take.sung.length} notes, you sent ${steps.length}. ${this.rule.tune}`] }
    // A short leash does not mean adding a second tune in the gaps.
    if (steps.length > Math.ceil(take.sung.length * (2 - keep))) return { errors: [`${steps.length} notes are too many for their ${take.sung.length}. ${this.rule.tune}`] }
    take.polished = steps
    this.asked = null
    if (!this.playing) return { ok: 'Kept, but the track it was hummed over has ended. Use it as the hook of the next one' }
    if (this.chosen) {
      this.say(`${this.dj} has a version for you`)
      return { ok: `Ready, but the human is listening to "${this.version}" right now and will switch when they like` }
    }
    this.version = 'dj'
    await this.play()
    this.say(`${this.dj} polished your tune`)
    return { ok: 'Plays from the next bar' }
  }

  /** For the DJ's view of the set. */
  get summary() {
    const { take } = this
    if (!take) return undefined
    return { take: take.id, notes: toCode(this.steps, take.bars), key: `${take.scale.key} ${take.scale.mode}`, version: { voice: 'their recorded voice', mine: take.edited ? 'edited by hand, leave it as it is' : 'as hummed', dj: 'yours', off: 'switched off, do not use it' }[this.version], playing: this.playing }
  }

  // --- controls ---

  /** A new leash is a new question to the DJ. Hands off brings the hummed notes back. */
  async setLeash(leash: number) {
    const before = this.rule
    this.leash = leash
    if (!this.playing || this.rule === before || this.version === 'off') return
    if (this.polish) return this.tell(this.report())
    this.asked = null
    if (this.version === 'dj') await this.choose('mine')
  }
  async choose(version: Version) {
    if (version === 'dj' && !this.take?.polished) return this.ask()
    this.version = version
    this.chosen = true
    if (!this.playing) return
    if (version === 'off') {
      this.asked = null
      player.conductor.letTuneGo(Math.ceil(player.position + 0.3), this.take!.bare)
      this.tell('The human switched their hummed tune OFF. Leave it out, also in the next track.')
    } else await this.play()
    this.say({ voice: 'your voice, as recorded', mine: 'your notes', dj: `${this.dj}'s version`, off: 'tune off' }[version])
  }
  /** Asks the DJ for a version, again if need be. It plays as soon as it is there. */
  private async ask() {
    if (!this.playing) return
    if (!this.polish) return this.say('The leash says hands off. Give it some room first.', true)
    if (this.version === 'off') {
      this.version = 'mine'
      await this.play()
    }
    this.chosen = false
    this.say('')
    this.tell(this.report())
  }
  /** Notes set by hand become the human's own version, whoever wrote them before. */
  async edit(steps: Step[]) {
    const { take } = this
    if (!take) return
    if (!steps.length) return this.say('One note has to stay. "off" silences the tune.', true)
    take.past = [...take.past.slice(-99), { sung: take.sung, version: this.version, edited: take.edited }]
    take.sung = steps
    take.edited = true
    await this.changed('mine', 'changed by hand')
  }
  async undo() {
    const last = this.take?.past.pop()
    if (!last) return
    this.take!.sung = last.sung
    this.take!.edited = last.edited
    await this.changed(last.version, 'one step back')
  }
  private async changed(version: Version, text: string) {
    const wasOff = this.version === 'off'
    this.asked = null
    if (version === 'off' && !wasOff) return this.choose('off')
    this.version = version
    this.chosen = true
    this.say(text)
    // Only once the hand rests, or every note would wake the DJ.
    clearTimeout(this.later)
    this.later = setTimeout(() => {
      const { take } = this
      if (take?.edited && this.playing) this.tell(`The human EDITED their hummed tune by hand, take ${take.id}: ${toCode(take.sung, take.bars)}. Leave these notes exactly as they are and build on them. Do not call "tune" for this.`)
    }, 4000)
    await this.play()
  }

  /** The next or the last synth in the list, round and round. */
  stepSound(by: number) {
    return this.setSound(VOICES.at((VOICES.indexOf(this.sound) + by) % VOICES.length)!)
  }
  async setSound(sound: Lead) {
    this.sound = sound
    // Someone who picks a synth wants to hear it.
    if (this.version === 'voice' || this.version === 'off') await this.choose('mine')
    else await this.play()
    if (this.sound === sound) this.say(`now playing as ${sound}`)
  }
  /** The human moved it, so they are right, also for the next takes. */
  async setDelay(ms: number) {
    this.delay = ms
    this.store(taught(ms))
    if (!this.take || !this.playing) return
    if (this.take.past.length) return this.say('Kept for the next take. Notes you moved by hand stay where they are.')
    this.write()
    await this.play()
    // The version the DJ made belongs to the old notes.
    this.take.id = ++this.count
    if (this.polish && this.version !== 'off') this.tell(this.report())
  }

  private say(text: string, failed = false) {
    this.message = text
    this.failed = failed
  }

  /** Counts in. High and very short, so that it suggests no key. */
  private tick(time: number, last: boolean) {
    const { context: ctx, master } = player
    const tone = new OscillatorNode(ctx, { frequency: last ? 3200 : 2400 })
    const level = new GainNode(ctx, { gain: 0 })
    level.gain.setValueAtTime(0.35, time)
    level.gain.exponentialRampToValueAtTime(0.001, time + 0.05)
    tone.connect(level).connect(master.mix)
    tone.start(time)
    tone.stop(time + 0.06)
  }

  // What earlier takes said about the delay, one memory per microphone.
  private get shelf() {
    return `hum-delay ${this.device}`
  }
  private recall(): number[] | null {
    try {
      const list = JSON.parse(localStorage.getItem(this.shelf) ?? 'null')
      return Array.isArray(list) && list.length === DELAYS.length ? list : null
    } catch {
      return null
    }
  }
  private store(curve: number[]) {
    localStorage.setItem(this.shelf, JSON.stringify(curve.map((v) => +v.toFixed(3))))
  }
}

export const hum = new Hum()
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { hum })
