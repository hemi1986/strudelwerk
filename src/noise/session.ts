// "Give me a noise": the music holds its breath, records whatever you do and makes it part of the band.
import { toWav } from '../engine/dsp'
import { player } from '../engine/player'
import { SCENE } from '../engine/track'
import { keyOf } from '../engine/theory'
import { hum } from '../hum/session'
import { openMic, type Mic } from '../hum/mic'
import { codeFor, hear, noteName, ROLE, ROLES, type Role } from './ear'

/** More would crowd the track. The oldest makes room. */
const MOST = 3
/** The room and the cables need this long until the music is really gone. */
const SETTLE = 0.35
/** Then so long for a look at how quiet the room is. */
const ROOM = 0.2
const PATIENCE = 5
const LONGEST = 1.8

export interface Noise {
  id: number
  sound: string
  role: Role
  midi: number | null
  code: string
  /** First bar it plays in, while music runs. */
  from: number
  gone?: boolean
}

export class Noises {
  list: Noise[] = []
  busy = false
  /** Now is the moment to make a noise. */
  open = false
  /** How loud it is right now, 0 to 1. */
  level = 0
  message = ''
  failed = false
  tell: (event: string) => void = () => {}
  private count = 0

  constructor() {
    // Whatever has a pitch follows the key of the next track.
    player.onTrack = () => {
      // A new set: everybody is there from the start.
      if (player.position < 2) for (const n of this.list) n.from = 0
      for (const n of this.list) if (n.role === 'stab') this.place(n, Math.max(Math.ceil(player.position + 0.3), player.conductor.openFrom - SCENE)).catch(console.error)
    }
  }

  async record() {
    if (this.busy || hum.busy) return
    this.busy = true
    this.say('')
    let mic: Mic | undefined
    try {
      mic = await openMic(player.context, hum.device)
      hum.inputs = mic.inputs
      const recorded = await this.wait(mic)
      const heard = recorded && hear(recorded, player.context.sampleRate)
      if (!heard) return this.say('I heard nothing. Closer to the microphone, or a little louder.', true)
      await this.add(heard)
    } catch (e) {
      const denied = e instanceof DOMException && e.name === 'NotAllowedError'
      this.say(denied ? 'The browser may not use the microphone. Allow it in the address bar and in the macOS privacy settings.' : `That did not work: ${e instanceof Error ? e.message : e}`, true)
    } finally {
      mic?.close()
      if (player.running) player.master.fade(1, 0.1)
      this.busy = this.open = false
      this.level = 0
    }
  }

  /** Silence, then listen until the noise is over. Null if nobody made one. */
  private async wait(mic: Mic) {
    const { context: ctx, running } = player
    // Otherwise the microphone hears the kick from the speakers.
    if (running) player.master.fade(0, 0.1)
    const begin = ctx.currentTime + (running ? SETTLE + (ctx.outputLatency || 0) : 0.1)
    let room = 0
    let peak = 0
    let hit = 0
    let last = 0
    for (;;) {
      // Not requestAnimationFrame: it sleeps as soon as the window is covered.
      await new Promise((resolve) => setTimeout(resolve, 20))
      const now = ctx.currentTime
      if (now < begin + 0.04) continue
      const level = Math.sqrt(mic.cut(now - 0.04, now).reduce((sum, v) => sum + v * v, 0) / (0.04 * ctx.sampleRate))
      if (now < begin + ROOM) {
        // The quietest look counts, somebody may be too early.
        room = room ? Math.min(room, level) : level
        continue
      }
      this.open = true
      this.level = Math.min(1, level * 6)
      if (!hit) {
        if (level > Math.max(0.01, room * 4)) hit = last = now
        else if (now > begin + ROOM + PATIENCE) return null
        else continue
      }
      peak = Math.max(peak, level)
      if (level > Math.max(peak * 0.08, room * 2.5)) last = now
      if (now - last > 0.3 || now - hit > LONGEST) return mic.cut(Math.max(begin, hit - 0.25), now)
    }
  }

  private async add({ audio, role, midi }: NonNullable<ReturnType<typeof hear>>) {
    const id = ++this.count
    const sound = `noise${id}`
    const url = URL.createObjectURL(new Blob([toWav([audio], player.context.sampleRate)], { type: 'audio/wav' }))
    await player.addOwn(sound, url, midi === null ? null : noteName(midi))
    this.message = ''
    const n: Noise = { id, sound, role, midi, code: '', from: 0 }
    await this.place(n, Math.ceil((player.position + 0.3) / 4) * 4)
    this.list = [...this.list, n]
    for (const old of this.list.slice(0, -MOST)) this.drop(old)
    if (!player.running) this.say('Kept. It joins in as soon as music plays.')
    this.tell(`The human GAVE A NOISE. It plays as ${role} on ${ROLE[role].layer}, next to your code: ${n.code}`)
  }

  private async place(n: Noise, from: number) {
    const { role } = n
    const { layer, rests } = ROLE[role]
    const key = (player.running && keyOf(player.conductor.track.key)) || 'a'
    const code = codeFor(n.sound, n.role, n.midi, key)
    if (code === n.code) return
    const clip = await player.clip(layer, code)
    // Meanwhile it may have been removed or turned again.
    if (n.gone || n.role !== role) return
    n.code = code
    n.from = from
    player.invite(n.id, { layer, clip, from, rests })
  }

  /** Another job for the same noise, from the next bar. */
  async turn(n: Noise) {
    n.role = ROLES[(ROLES.indexOf(n.role) + 1) % ROLES.length]
    await this.place(n, Math.ceil(player.position + 0.3))
    this.tell(`The human's noise ${n.sound} now plays as ${n.role}: ${n.code}`)
  }

  drop(n: Noise) {
    n.gone = true
    this.list = this.list.filter((o) => o !== n)
    player.uninvite(n.id)
  }

  /** For the DJ's view of the set. */
  get summary() {
    return this.list.length ? this.list.map(({ role, code }) => ({ role, layer: ROLE[role].layer, code })) : undefined
  }

  private say(text: string, failed = false) {
    this.message = text
    this.failed = failed
  }
}

export const noises = new Noises()
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { noises })
