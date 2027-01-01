import type { LayerName, Voice } from '../engine/types'
import { DrumEar } from '../ui/beat'
import type { Rules, Vote } from '../chat/session'
import type { Place } from './voyage'

/** The screen asks here, every open app answers. */
export const CHANNEL = 'strudelwerk-visuals'
export const VOICES = ['kick', 'bass', 'lead', 'hats', 'perc', 'atmos'] as const satisfies readonly Voice[]
export const BANDS = 128
export const WAVE = 512

/** The code of one voice, and which letters of it sound right now: from, to. */
export interface Voiced {
  layer: LayerName
  code: string
  lit: [number, number][]
}

/** What the app tells the screen about one moment. */
export interface Frame {
  /** Which app is talking, in case several are open. */
  page: string
  running: boolean
  /** Silent because the set was brought to its end. */
  over?: boolean
  /** In bars. */
  position: number
  bpm: number
  section: string
  title: string
  /** The planet of the genre that plays, and of the track after this one if the DJ has sent it. */
  place: Place
  next: Place | null
  /** Where a chat may choose, the round that is open. */
  vote: Vote | null
  /** What only the stream window shows. */
  stage: {
    style: string
    tonic: string
    form: string[]
    scene: number
    /** Null if nobody but the autopilot plays. */
    dj: string | null
    /** The DJ wrote the running track itself. */
    own: boolean
    /** Seconds it has been writing, 0 while it listens. */
    writing: number
    thought: string
    leash: number
    view: Rules['view']
    calm: boolean
    wait: number | null
    hands: { short: number; long: number } | null
  }
  /** Bars until this track ends. */
  left: number
  /** The code that is playing. */
  code: Voiced[]
  /** The hand winding up a drop, 0 to 1. */
  charge: number
  levels: Record<Voice, number>
  /** When the last single hit of a drum began, on the audio clock. 0: only loops. */
  hits: { kick: number; perc: number }
  spectrum: Uint8Array<ArrayBuffer>
  wave: Uint8Array<ArrayBuffer>
}

const decay = (rate: number, passed: number) => Math.exp(-rate * passed)

/** Turns frames into smooth movements. Every level is measured against its own recent peak, so quiet styles move as much as loud ones. */
export class Senses {
  /** Each jumps to 1 with a hit and falls. */
  kick = 0
  clap = 0
  drop = 0
  /** These follow the sound, 0 to 1. */
  readonly loud: Record<Voice, number> = { kick: 0, bass: 0, lead: 0, hats: 0, perc: 0, atmos: 0 }
  /** How much is going on, over seconds. */
  energy = 0
  /** Winding up, by the hand or by a build. */
  tension = 0
  /** Distance travelled. Never jumps, so everything that flies hangs on it. */
  flow = 0
  /** Kicks so far. */
  steps = 0
  private peaks = new Map<Voice, number>()
  private kicks = new DrumEar()
  private claps = new DrumEar()
  private before = ''

  constructor(public calm = false) {}

  /** @param now, passed in seconds */
  feel(frame: Frame | null, now: number, passed: number) {
    this.kick *= decay(7, passed)
    this.clap *= decay(6, passed)
    this.drop *= decay(1.3, passed)
    const live = frame?.running ? frame : null
    for (const voice of VOICES) {
      const level = live?.levels[voice] ?? 0
      const peak = Math.max(level, 0.01, (this.peaks.get(voice) ?? 0) * decay(0.05, passed))
      this.peaks.set(voice, peak)
      this.loud[voice] = Math.max(level / peak, this.loud[voice] * decay(8, passed))
    }
    const wild = live && ['drop', 'peak'].includes(live.section)
    if (live) {
      if (this.kicks.hear(live.levels.kick, live.hits.kick, now)) {
        this.kick = this.calm ? 0.25 : 1
        this.steps++
      }
      if (this.claps.hear(live.levels.perc, live.hits.perc, now)) this.clap = this.calm ? 0.25 : 1
      if (this.before && this.before !== 'drop' && live.section === 'drop' && !this.calm) this.drop = 1
    }
    this.before = live?.section ?? ''
    const { bass, lead, hats, kick } = this.loud
    const busy = live ? Math.min(1, (bass + lead + hats + kick) / 4 + (wild ? 0.35 : 0)) : 0
    this.energy += (busy - this.energy) * (1 - decay(0.8, passed))
    const wound = live ? Math.max(live.charge, live.section === 'build' ? 0.8 : 0) : 0
    // Winds up slowly and lets go at once.
    this.tension += (wound - this.tension) * (1 - decay(wound > this.tension ? 0.35 + (live?.charge ?? 0) * 6 : 9, passed))
    this.flow += passed * (this.calm ? 0.12 : 0.15 + this.energy * 0.6 + this.kick * 1.1 + this.drop * 2)
  }
}
