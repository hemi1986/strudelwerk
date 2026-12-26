import type { Brief } from '../engine/composer'
import { player } from '../engine/player'
import { moved } from '../engine/shape'
import { LAYERS, type LayerName } from '../engine/types'
import { onUserAction, receive } from './surfaces'

/** Below the usual tool timeouts, so waiting never looks like a hang. */
const WAIT_MS = 45_000
/** Research for a new style takes a while, that is not absence. */
const PRESENT_MS = 240_000
/** With a track running, the next one is wanted this many bars before its end. */
const TRACK_NOTICE = 56

interface PlayRequest {
  thought?: string
  steps?: { bar?: number; layers: Partial<Record<LayerName, string | null>> }[]
  start?: 'phrase' | 'soon' | number
  hold?: number
  bpm?: number
  wait?: boolean
}

/** Connects this page to the bridge and answers what the agent asks. */
class AgentLink {
  thought = ''
  leash = 0.6
  connected = false
  private lastSeen = -Infinity
  private events: string[] = []
  private askedFor: unknown = null
  private known = new Map<LayerName, string>()
  private wake: (() => void) | null = null

  get present() {
    return performance.now() - this.lastSeen < PRESENT_MS
  }

  connect() {
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/dj`)
    socket.onopen = () => (this.connected = true)
    socket.onclose = () => {
      this.connected = false
      setTimeout(() => this.connect(), 1500)
    }
    socket.onmessage = async ({ data }) => {
      const { id, method, params } = JSON.parse(data)
      let reply: object
      try {
        reply = { id, result: await this.handle(method, params ?? {}) }
      } catch (e) {
        reply = { id, error: e instanceof Error ? e.message : String(e) }
      }
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(reply))
    }
    player.onBar = () => this.isDue() && this.wake?.()
    onUserAction((name, context) => this.tell(`Answer to your offer: ${name} ${JSON.stringify(context)}`))
  }

  /** Something the human did that the agent should react to right away. */
  tell(event: string) {
    this.events.push(event)
    this.wake?.()
  }

  private isDue() {
    if (!player.running) return false
    const { track, left } = player.conductor
    return !player.queue.length && left <= TRACK_NOTICE && this.askedFor !== track
  }

  private async handle(method: string, params: Record<string, unknown>) {
    this.lastSeen = performance.now()
    if (method === 'sounds') return { sounds: player.findSounds(String(params.query ?? '')) }
    if (!player.loadedUp) {
      if (method === 'next') await new Promise((resolve) => setTimeout(resolve, 5000))
      return { status: 'The page is silent. The human has to type a wish or click a demo first, browsers insist on that.', events: this.events.splice(0) }
    }
    if (method === 'samples') return player.addSamples(params.source as string, params.base as string | undefined)
    if (method === 'loops') return player.addLoops(params)
    if (method === 'track') {
      const { thought, start, wait = false, ...brief } = params as Brief & { thought?: string; start?: string; wait?: boolean }
      const result = await player.playTrack(brief, start === 'soon')
      if ('errors' in result) return result
      if (thought) this.thought = thought
      return wait ? { ...result, ...(await this.next()) } : result
    }
    if (!player.running && method !== 'next') return { status: 'Loaded but silent. Send a track to start the set.', events: this.events.splice(0) }
    if (method === 'look') {
      this.known.clear()
      return this.state()
    }
    if (method === 'next') return this.next()
    if (method === 'ui') {
      const errors = receive(params.messages)
      return errors.length ? { errors } : { ok: true }
    }
    if (method === 'play') return this.play(params as PlayRequest)
    throw new Error(`Unknown method ${method}`)
  }

  private async play({ thought, steps = [], start = 'phrase', hold = 16, bpm, wait = true }: PlayRequest) {
    const unknown = steps.flatMap((s) => Object.keys(s.layers)).find((l) => !LAYERS.includes(l as LayerName))
    if (unknown) return { errors: [`Unknown layer "${unknown}". Available: ${LAYERS.join(', ')}`] }
    if (thought) this.thought = thought
    let result: object = {}
    if (steps.length) {
      const { openFrom } = player.conductor
      const played = await player.perform(
        steps.map(({ bar = 0, layers }) => ({ bar, layers })),
        {
          start: start === 'phrase' ? openFrom : start === 'soon' ? undefined : start,
          hold: Math.max(4, Math.min(64, hold)),
          bpm: bpm && Math.max(60, Math.min(200, bpm)),
          name: `DJ: ${thought ?? 'rebuild'}`,
        },
      )
      if ('errors' in played) return played
      result = { played: `from bar ${played.start}, your phrase lasts until ${played.until}` }
    }
    return wait ? { ...result, ...(await this.next()) } : result
  }

  private async next() {
    if (!this.events.length && !this.isDue()) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, WAIT_MS)
        this.wake = () => {
          clearTimeout(timer)
          resolve()
        }
      })
      this.wake = null
    }
    this.lastSeen = performance.now()
    if (!player.running) return { status: 'Silent. A track from you starts the set.', events: this.events.splice(0) }
    const due = this.isDue()
    if (due) this.askedFor = player.conductor.track
    return this.state(due ? 'send the next track, this one ends soon' : this.events.length ? 'the human did something' : 'nothing new, keep waiting')
  }

  private state(reason?: string) {
    const { conductor, timeline } = player
    const bar = Math.floor(player.position)
    const layers: Partial<Record<LayerName, string>> = {}
    for (const layer of LAYERS) {
      const code = timeline.at(layer, bar)?.code ?? '-'
      layers[layer] = this.known.get(layer) === code ? '=' : code
      this.known.set(layer, code)
    }
    const events = this.events.splice(0)
    return {
      reason: reason,
      events: events,
      hand: player.takeHandLog(),
      sound_set_by_human: moved(player.shapes),
      bar,
      bpm: Math.round(player.bpm * 10) / 10,
      section: conductor.section,
      track: {
        ...Object.fromEntries((['title', 'style', 'key', 'mode', 'bpm'] as const).map((k) => [k, conductor.track[k]])),
        chords: conductor.track.chords.join(' '),
        bars_left: conductor.left,
        next: player.queue[0]?.title ?? 'nothing from you yet',
      },
      genre: conductor.free ? 'yours' : conductor.genre === conductor.target ? conductor.genre : `${conductor.genre} → ${conductor.target}`,
      planned_until: conductor.openFrom,
      leine: this.leash < 0.34 ? 'short: do exactly what they ask' : this.leash < 0.67 ? 'medium: your own ideas within the frame' : 'long: break out, surprise',
      knobs: { ...player.knobs },
      levels_db: player.master.levels(),
      layers,
    }
  }
}

export const agent = new AgentLink()
if (typeof window !== 'undefined') agent.connect()
