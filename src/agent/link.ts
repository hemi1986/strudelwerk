import type { Brief } from '../engine/composer'
import { player } from '../engine/player'
import { moved } from '../engine/shape'
import { moments } from '../engine/moments'
import { chat } from '../chat/session'
import { hum } from '../hum/session'
import { noises } from '../noise/session'
import { LAYERS, type LayerName } from '../engine/types'
import { notePair } from './pairs'
import { onUserAction, receive } from './surfaces'

/** Below the usual tool timeouts, so waiting never looks like a hang. */
const WAIT_MS = 45_000
/** Small local models think for minutes about one track. That is not absence, but the human should see it. */
const PRESENT_MS = 720_000
/** With a track running, the next one is wanted this many bars before its end. */
const TRACK_NOTICE = 56

const OVER = 'The human has ended the set. Play nothing until they ask for something. Keep calling next, or say goodbye.'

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
  /** What the DJ calls itself. Any agent can be one. */
  name = hum.dj
  thought = ''
  leash = 0.6
  connected = false
  /** Waiting for us at this very moment. */
  private listening = false
  private lastSeen = -Infinity
  /** The last Zuruf, until the DJ has answered it with music. */
  wish: { text: string; heard: boolean } | null = null
  private events: string[] = []
  /** Titles of the tracks the DJ wrote itself, unlike those of the autopilot. */
  private wrote = new Set<string>()
  /** What the DJ has heard since its last track, for the notebook. */
  private asked: string[] = []
  private askedFor: unknown = null
  private known = new Map<LayerName, string>()
  private wake: (() => void) | null = null
  /** Buttons outside the page, see deck.ts. They are the human, not the DJ. */
  onDeck: (command: string, query: Record<string, string>) => string = () => ''

  get present() {
    return this.listening || performance.now() - this.lastSeen < PRESENT_MS
  }

  /** Seconds since the DJ last did anything, 0 while it listens. */
  get quiet() {
    return this.listening ? 0 : Math.floor((performance.now() - this.lastSeen) / 1000)
  }

  /** Is the running track the DJ's own? */
  get plays() {
    return player.running && this.wrote.has(player.conductor.track.title)
  }

  connect() {
    // A reload does not change who is playing, and in the shell the DJ says its name only once.
    this.name = hum.dj = sessionStorage.getItem('dj') ?? this.name
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/dj`)
    socket.onopen = () => (this.connected = true)
    socket.onclose = () => {
      this.connected = false
      setTimeout(() => this.connect(), 1500)
    }
    socket.onmessage = async ({ data }) => {
      const { id, method, params, name, deck } = JSON.parse(data)
      if (deck) {
        let reply: object
        try {
          reply = { id, result: { ok: this.onDeck(deck, params) } }
        } catch (e) {
          reply = { id, error: e instanceof Error ? e.message : String(e) }
        }
        return socket.send(JSON.stringify(reply))
      }
      if (name) {
        this.name = hum.dj = String(name).slice(0, 24)
        sessionStorage.setItem('dj', this.name)
      }
      let reply: object
      try {
        const result: object = await this.handle(method, params ?? {})
        // Whatever the DJ is doing, it hears the human with the next answer it gets.
        reply = { id, result: this.events.length && !('events' in result) ? { ...result, events: this.heard() } : result }
      } catch (e) {
        reply = { id, error: e instanceof Error ? e.message : String(e) }
      }
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(reply))
    }
    player.onBar = () => this.isDue() && this.wake?.()
    chat.meet(this)
    hum.tell = (event) => this.tell(event)
    noises.tell = (event) => this.tell(event)
    moments.tell = (event) => this.tell(event)
    onUserAction((name, context) => this.tell(`Answer to your offer: ${name} ${JSON.stringify(context)}`))
  }

  /** Something the human did that the agent should react to right away. */
  tell(event: string) {
    // Nobody may have listened for a while: only the latest word on the same matter counts.
    const matter = (e: string) => (/hummed/i.test(e) ? 'tune' : e)
    this.events = this.events.filter((e) => matter(e) !== matter(event))
    this.events.push(event)
    this.wake?.()
  }

  shout(text: string) {
    this.wish = { text, heard: false }
    // Whoever wants something wants it to go on.
    player.over = false
    this.tell(`Zuruf: ${text}`)
  }

  /** Hands over what happened. From here on the DJ knows. */
  private heard() {
    if (this.wish) this.wish.heard = true
    this.asked = [...this.asked, ...this.events].slice(-12)
    return this.events.splice(0)
  }

  private answered() {
    if (this.wish?.heard) this.wish = null
  }

  private isDue() {
    // While a chat votes, nobody knows what comes next.
    if (!player.running || player.ending || chat.open) return false
    const { track, left } = player.conductor
    return !player.queue.length && left <= TRACK_NOTICE && this.askedFor !== track
  }

  private async handle(method: string, params: Record<string, unknown>) {
    this.lastSeen = performance.now()
    if (method === 'sounds') return { sounds: player.findSounds(String(params.query ?? '')) }
    if (!player.loadedUp) {
      if (method === 'next') await this.pause(params.seconds)
      return { status: 'The page is silent. The human has to type a wish or click a demo first, browsers insist on that.', keep: 'Call next again, they may just have reloaded the page.', events: this.heard() }
    }
    if (method === 'samples') return player.addSamples(params.source as string, params.base as string | undefined)
    if (method === 'loops') return player.addLoops(params)
    if (player.over && (method === 'track' || method === 'play')) return { errors: [OVER] }
    if (method === 'track') {
      const { thought, start, wait = false, ...brief } = params as Brief & { thought?: string; start?: string; wait?: boolean }
      const running = player.running ? player.conductor.track : null
      // What the chat chose holds until it chooses again. Only the human stands above it.
      const wrong = running && start !== 'soon' && chat.mismatch(brief)
      if (wrong) return { errors: [wrong] }
      const result = await player.playTrack(brief, start === 'soon')
      if ('errors' in result) return result
      notePair(this.name, this.leash, this.asked.splice(0), running && { title: running.title, style: running.style, key: running.key, bpm: running.bpm }, result, { thought, start, ...brief })
      // With only a style in the brief, the app has composed it.
      if (Object.keys(brief.parts ?? {}).length) this.wrote.add(result.title)
      if (thought) this.thought = thought
      this.answered()
      return wait ? { ...result, ...(await this.next()) } : result
    }
    if (!player.running && method !== 'next') return { status: 'Loaded but silent. Send a track to start the set.', events: this.heard() }
    if (method === 'tune') return hum.receive(params)
    if (method === 'look') {
      this.known.clear()
      return this.state()
    }
    if (method === 'next') return this.next(params.seconds)
    if (method === 'ui') {
      const errors = receive(params.messages)
      return errors.length ? { errors } : { ok: true }
    }
    if (method === 'play') return this.play(params as PlayRequest)
    throw new Error(`Unknown method ${method}`)
  }

  private async play({ thought, steps = [], start = 'phrase', hold = 16, bpm, wait = true }: PlayRequest) {
    if (player.conductor.endBar !== null) return { errors: ['The last track is over, its echoes are ringing out'] }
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
      this.answered()
      result = { played: `from bar ${played.start}, your phrase lasts until ${played.until}` }
    }
    return wait ? { ...result, ...(await this.next()) } : result
  }

  /** Until something happens, or long enough. */
  private async pause(seconds: unknown = 45) {
    if (!this.events.length && !this.isDue()) {
      this.listening = true
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, Math.min(WAIT_MS, Number(seconds) * 1000 || WAIT_MS))
        this.wake = () => {
          clearTimeout(timer)
          resolve()
        }
      })
      this.wake = null
      this.listening = false
    }
    this.lastSeen = performance.now()
  }

  private async next(seconds?: unknown) {
    await this.pause(seconds)
    if (player.over) return { status: OVER, events: this.heard() }
    if (!player.running) return { status: 'Silent. A track from you starts the set.', events: this.heard() }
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
    const events = this.heard()
    return {
      reason: reason,
      events: events,
      hand: player.takeHandLog(),
      sound_set_by_human: moved(player.shapes),
      hummed: hum.summary,
      noises_by_human: noises.summary,
      bar,
      bpm: Math.round(player.bpm * 10) / 10,
      section: conductor.section,
      track: {
        ...Object.fromEntries((['title', 'style', 'key', 'mode', 'bpm'] as const).map((k) => [k, conductor.track[k]])),
        chords: conductor.track.chords.join(' '),
        bars_left: conductor.left,
        next: player.ending ? 'nothing, this is the last track of the set' : (player.queue[0]?.title ?? 'nothing from you yet'),
        ...(chat.choice && { chat_chose: `${chat.choice}, until the next vote` }),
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
