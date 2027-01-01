// "Give me a noise": records whatever you do while the music plays on and makes it part of the band.
import { toWav } from '../engine/dsp'
import { player } from '../engine/player'
import { SCENE } from '../engine/track'
import { keyOf } from '../engine/theory'
import { hum } from '../hum/session'
import { openMic, type Mic } from '../hum/mic'
import { codeFor, hear, noteName, ROLE, ROLES } from './ear'
import { store, stored, type Stored } from './shelf'

/** More would crowd the track. The oldest makes room. */
const MOST = 3
/** So long for a look at how loud the room is. */
const ROOM = 0.2
/** With music in the room, a whole beat of the slowest track, so that a kick is in it. */
const ROOM_WITH_MUSIC = 1
const PATIENCE = 5
const LONGEST = 1.8

export interface Noise extends Stored {
  sound: string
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
  /** What the last visit left here. */
  private recalled = this.recall()

  constructor() {
    // Whatever has a pitch follows the key of the next track.
    player.onTrack = () => {
      // A new set: everybody is there from the start.
      if (player.position < 2) {
        for (const n of this.list) {
          n.from = 0
          // Except for those still tuned to the last key: better a bar late than wrong.
          if (n.role !== 'stab') continue
          player.uninvite(n.id)
          n.code = ''
        }
      }
      for (const n of this.list) if (n.role === 'stab') this.place(n, Math.max(Math.ceil(player.position + 0.3), player.conductor.openFrom - SCENE)).catch(console.error)
    }
  }

  /** Shows the noises of the last visit. They can only play after wake(). */
  private async recall() {
    // Tests have no browser.
    if (typeof indexedDB === 'undefined') return
    try {
      const old = (await stored()).map((s): Noise => ({ ...s, sound: `noise${s.id}`, code: codeFor(`noise${s.id}`, s.role, s.midi, 'a'), from: 0 }))
      this.count = Math.max(this.count, ...old.map((n) => n.id))
      this.list = [...old, ...this.list]
    } catch (e) {
      console.error(e)
    }
  }

  /** Brings them back into the band, as soon as the player has loaded. */
  async wake() {
    await this.recalled
    for (const n of [...this.list]) {
      try {
        await this.teach(n)
        n.code = ''
        await this.place(n, this.nextFour)
      } catch (e) {
        // One broken recording must not keep the page from starting.
        console.error(e)
        this.drop(n)
      }
    }
  }

  private save() {
    store(this.list.map(({ id, role, midi, wav }) => ({ id, role, midi, wav }))).catch((e) => {
      console.error(e)
      this.say('The browser cannot store your noises. They play, but a reload forgets them.', true)
    })
  }

  private get nextFour() {
    return Math.ceil((player.position + 0.3) / 4) * 4
  }

  private teach({ sound, wav, midi }: Noise) {
    const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }))
    return player.addOwn(sound, url, midi === null ? null : noteName(midi))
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
      this.busy = this.open = false
      this.level = 0
    }
  }

  /** Listens until the noise is over. Null if nobody made one. */
  private async wait(mic: Mic) {
    const { context: ctx, running } = player
    const begin = ctx.currentTime + 0.1
    const look = running ? ROOM_WITH_MUSIC : ROOM
    // The music goes on. What of it the microphone hears must not count as the noise.
    const [louder, over] = running ? [2, 1.3] : [4, 2.5]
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
      if (now < begin + look) {
        // In silence the quietest look counts, somebody may be too early. With music the loudest: that is the kick.
        room = !room ? level : running ? Math.max(room, level) : Math.min(room, level)
        continue
      }
      this.open = true
      this.level = Math.min(1, level * 6)
      if (!hit) {
        if (level > Math.max(0.01, room * louder)) hit = last = now
        else if (now > begin + look + PATIENCE) return null
        else continue
      }
      peak = Math.max(peak, level)
      if (level > Math.max(peak * 0.08, room * over)) last = now
      if (now - last > 0.3 || now - hit > LONGEST) return mic.cut(Math.max(begin, hit - 0.25), now)
    }
  }

  private async add({ audio, role, midi }: NonNullable<ReturnType<typeof hear>>) {
    const id = ++this.count
    const n: Noise = { id, sound: `noise${id}`, role, midi, wav: toWav([audio], player.context.sampleRate), code: '', from: 0 }
    await this.teach(n)
    this.message = ''
    await this.place(n, this.nextFour)
    this.list = [...this.list, n]
    for (const old of this.list.slice(0, -MOST)) this.drop(old)
    this.save()
    if (!player.running) this.say('Kept. It joins in as soon as music plays.')
    this.tell(`The human GAVE A NOISE. It plays as ${role} on ${ROLE[role].layer}, next to your code: ${n.code}`)
  }

  private async place(n: Noise, from: number) {
    const { role } = n
    const { layer, rests } = ROLE[role]
    const key = (player.running && keyOf(player.conductor.track.key)) || 'a'
    const code = codeFor(n.sound, n.role, n.midi, key)
    if (code === n.code) return
    if (!player.loadedUp) {
      n.code = code
      return
    }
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
    this.save()
    await this.place(n, Math.ceil(player.position + 0.3))
    this.tell(`The human's noise ${n.sound} now plays as ${n.role}: ${n.code}`)
  }

  drop(n: Noise) {
    n.gone = true
    this.list = this.list.filter((o) => o !== n)
    player.uninvite(n.id)
    this.save()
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
