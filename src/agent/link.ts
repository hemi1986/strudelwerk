import { player } from '../engine/player'
import { LAYERS, type LayerName } from '../engine/types'
import { onUserAction, receive } from './surfaces'

/** The agent is asked for new material when this many bars are left. */
const NOTICE = 8
/** Below the usual tool timeouts, so waiting never looks like a hang. */
const WAIT_MS = 45_000
const PRESENT_MS = 90_000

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
  private askedFor = -1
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
    const { openFrom } = player.conductor
    return openFrom !== this.askedFor && openFrom - player.position <= NOTICE
  }

  private async handle(method: string, params: Record<string, unknown>) {
    this.lastSeen = performance.now()
    if (!player.running) return { status: 'No set is running. The human has to click a genre in the web app.' }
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
          bpm: bpm && Math.max(90, Math.min(200, bpm)),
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
    if (!player.running) return { status: 'Set stopped.' }
    const due = this.isDue()
    if (due) this.askedFor = player.conductor.openFrom
    return this.state(due ? 'phrase is running out, new material please' : this.events.length ? 'the human did something' : 'nothing new, keep waiting')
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
      bar,
      bpm: Math.round(player.bpm * 10) / 10,
      section: conductor.section,
      genre: conductor.genre === conductor.target ? conductor.genre : `${conductor.genre} → ${conductor.target}`,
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
