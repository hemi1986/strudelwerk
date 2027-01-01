// Buttons outside the page, such as a Stream Deck: GET /deck/<command>, see server/bridge.ts.
import { agent } from './agent/link'
import { noteVerdict } from './agent/pairs'
import { showGenrePad } from './agent/surfaces'
import { chat, VIEWS, type Rules } from './chat/session'
import { EFFECTS, type EffectId } from './engine/effects'
import { moments } from './engine/moments'
import { player } from './engine/player'
import { GENRES, type GenreId } from './engine/types'
import { hum } from './hum/session'
import { noises } from './noise/session'

/** A button next to others is pressed by accident. Silence needs a second press within this time. */
const TWICE_MS = 2000
let stopAsked = -Infinity

export function nextTrack() {
  if (player.conductor.track) noteVerdict(player.conductor.track.title, 'skipped')
  // With a vote open, the button counts early.
  if (chat.open) return void chat.closeNow()
  if (!player.skip()) agent.tell(`The human wants the next track now. Send one with start: "soon"${chat.choice ? `, the chat chose ${chat.choice}` : ''}`)
}

/** The running track becomes the last one, a second press takes it back. */
export function endSet() {
  const ends = player.end()
  agent.tell(ends ? 'LAST TRACK: the human ends the set after this one. Send no other, say goodbye to the audience in your thought' : 'The set goes on after all')
  return ends
}

/** Starts the set or travels. The sounds have to be loaded. */
export function playGenre(genre: GenreId) {
  agent.wish = null
  if (!player.running) {
    player.start(genre)
    agent.tell(`Set started with ${genre}`)
  } else {
    const journey = player.travelTo(genre)
    if (!journey) return
    agent.tell(`Travelling to ${genre}: the rebuild runs by itself from bar ${journey[0]} to ${journey[1]}, help shape it`)
  }
  showGenrePad(genre)
}

function pullLeash(to: number) {
  agent.leash = Math.max(0, Math.min(1, to))
  agent.tell('Leine changed')
  return `leash ${Math.round(agent.leash * 100)}%`
}

function choose<T extends string>(value: string, from: readonly T[]): T {
  const found = from.find((x) => x === value)
  if (!found) throw new Error(`"${value}" is not one of: ${from.join(', ')}`)
  return found
}

/** What works while nothing plays. */
const ALWAYS: Record<string, (q: Record<string, string>) => string> = {
  wish: ({ text = '' }) => {
    const wish = text.trim().slice(0, 300)
    if (!wish) throw new Error('A wish needs ?text=')
    agent.shout(wish)
    return `shouted: ${wish}`
  },
  genre: ({ name = '' }) => {
    const genre = choose(name, GENRES)
    playGenre(genre)
    return genre
  },
  shows: ({ view = '' }) => {
    chat.rule({ view: choose(view, Object.keys(VIEWS) as Rules['view'][]) })
    return `stream shows ${view}`
  },
  leash: ({ by, to }) => {
    const value = to === undefined ? agent.leash + Number(by) : Number(to)
    if (!Number.isFinite(value)) throw new Error('The leash needs ?by= or ?to=')
    return pullLeash(value)
  },
  hum: () => {
    if (!noises.busy) void hum.start()
    return 'hum'
  },
  noise: () => {
    void noises.record()
    return 'noise'
  },
}

const PLAYING: typeof ALWAYS = {
  next: () => {
    nextTrack()
    return 'next track'
  },
  keep: () => {
    void moments.keep()
    return 'keeping'
  },
  drop: () => {
    const bar = player.dropNow()
    if (bar === null) return 'a drop is already on its way'
    agent.tell(`DROP fired, lands on bar ${bar}`)
    return `drop on bar ${bar + 1}`
  },
  effect: ({ name = '', bars = '2' }) => {
    const effect = choose(name, Object.keys(EFFECTS) as EffectId[])
    const length = Number(bars)
    if (!(length > 0 && length <= 16)) throw new Error('bars has to be between 0 and 16')
    return player.fling(effect, length) ? `${effect} for ${length} bars` : 'not during a drop'
  },
  end: () => (endSet() ? 'this is the last track' : 'the set goes on'),
  stop: () => {
    const now = performance.now()
    if (now - stopAsked > TWICE_MS) {
      stopAsked = now
      return 'press again to stop'
    }
    stopAsked = -Infinity
    player.stop()
    return 'silence'
  },
}

agent.onDeck = (command, query) => {
  if (!player.loadedUp) throw new Error('Click a genre in the page once, browsers allow no sound without that.')
  if (Object.hasOwn(ALWAYS, command)) return ALWAYS[command](query)
  if (!Object.hasOwn(PLAYING, command)) throw new Error(`Unknown command. Available: ${[...Object.keys(PLAYING), ...Object.keys(ALWAYS)].join(', ')}`)
  if (!player.running) throw new Error('Nothing is playing.')
  return PLAYING[command](query)
}
