import { player } from '../engine/player'
import type { Track } from '../engine/track'
import type { GenreId } from '../engine/types'
import { placeOf } from '../visuals/voyage'
import { Ballot, nominate, planetOf } from './ballot'
import { crowd, type Source } from './crowd'
import { Tug } from './tug'

/** This many bars before the end the winner has to be found: the autopilot still composes and loads it. */
const CLOSE = 18
/** A DJ needs longer. It gets this part of the round, but no more than these bars. */
const DJ_SHARE = 0.4
const DJ_BARS = 56
/** A round shorter than this is none. */
const SHORTEST = 8
/** The planets are on the screen for this long at the beginning of a round, and before it closes. */
const SHOWN = 12

/** What the screen shows of a round. */
export interface Vote {
  choices: { name: string; planet: number; votes: number }[]
  /** Until it closes. */
  seconds: number
  winner: number | null
  /** Now is a moment to look at the map. */
  hot: boolean
}

export const VIEWS = { turns: 'code and pictures in turns', code: 'always the code', pictures: 'always the pictures' } as const
export interface Rules {
  /** A vote on every track, on every second one and so on. */
  every: number
  /** The chat may pull the leash. */
  leash: boolean
  /** What the stream window shows. */
  view: keyof typeof VIEWS
}
const RULES: Rules = { every: 2, leash: true, view: 'turns' }

/** What we need of the DJ. */
interface Dj {
  readonly present: boolean
  leash: number
  tell(event: string): void
}

/** Where the DJ hears a difference. */
const moodAt = (leash: number) => (leash < 0.34 ? 0 : leash < 0.67 ? 1 : 2)

/** Lets a chat choose the genre of the next track, and pull the leash. */
class ChatVote {
  on = false
  rules = RULES
  private dj: Dj = { present: false, leash: 0.6, tell: () => {} }
  private ballot: Ballot | null = null
  private winner: GenreId | null = null
  private track: Track | null = null
  /** Tracks since the chat came, the running one not counted. */
  private count = -1
  private opened = 0
  /** Bars before the end of the track at which this round closes. */
  private closing = CLOSE
  /** The autopilot's track for the winner. The DJ's own takes its place. */
  private spare: Track | null = null
  private composing = false
  private played: GenreId[] = []
  private tug = new Tug()
  private ticked = 0
  private leave = () => {}
  private timer: ReturnType<typeof setInterval> | undefined

  constructor() {
    if (typeof localStorage === 'undefined') return
    try {
      this.rules = { ...RULES, ...JSON.parse(localStorage.getItem('chat') ?? '{}') }
    } catch {
      // Unreadable rules are no rules.
    }
  }

  meet(dj: Dj) {
    this.dj = dj
  }

  rule(change: Partial<Rules>) {
    this.rules = { ...this.rules, ...change }
    localStorage.setItem('chat', JSON.stringify(this.rules))
  }

  start(source: Source = crowd) {
    if (this.on) return
    this.on = true
    this.ticked = performance.now()
    this.leave = source((who, text) => this.hear(who, text), () => (this.open ? this.ballot!.choices : []))
    // Not requestAnimationFrame: it sleeps as soon as the window is covered.
    this.timer = setInterval(() => this.tick(), 250)
  }

  stop() {
    this.on = false
    this.leave()
    clearInterval(this.timer)
    this.tug = new Tug()
    this.reset()
  }

  private reset() {
    this.ballot = this.winner = this.track = this.spare = null
    this.count = -1
  }

  /** The chat is choosing right now, so nobody can know what comes next. */
  get open() {
    return Boolean(this.ballot && !this.winner)
  }

  hear(who: string, text: string) {
    if (this.rules.leash && this.tug.hear(who, text, performance.now() / 1000)) return true
    return this.open && this.ballot!.hear(who, text)
  }

  /** Bars until the track ends. */
  private get left() {
    return player.conductor.openFrom + player.conductor.left - player.position
  }

  private tick() {
    const now = performance.now()
    const passed = (now - this.ticked) / 1000
    this.ticked = now
    if (!player.running) return this.reset()
    if (this.rules.leash) this.pull(now / 1000, passed)
    const { track } = player.conductor
    if (track !== this.track) {
      this.track = track
      this.count++
      this.ballot = this.winner = this.spare = null
    }
    const { left } = this
    if (!this.ballot && this.count % this.rules.every === 0) {
      this.closing = this.dj.present ? Math.max(CLOSE, Math.min(DJ_BARS, left * DJ_SHARE)) : CLOSE
      if (left - this.closing < SHORTEST) return
      this.ballot = new Ballot(nominate(placeOf(track).planet, this.played))
      this.opened = player.position
    }
    if (this.open && left <= this.closing) this.close()
    if (this.winner && !this.spare && !player.queue.length && (left <= CLOSE || !this.dj.present)) this.compose()
    // The DJ was only just too late: its own track is the better one.
    if (this.spare && player.queue.length > 1 && player.queue.includes(this.spare)) player.queue.splice(player.queue.indexOf(this.spare), 1)
  }

  private pull(now: number, passed: number) {
    const before = this.dj.leash
    this.dj.leash = this.tug.pull(before, now, passed)
    if (moodAt(this.dj.leash) !== moodAt(before)) this.dj.tell('Leine changed')
  }

  /** Counts, and asks the DJ for the winner's track. */
  private close() {
    this.elect()
    if (this.dj.present) this.dj.tell(`The chat voted: after this track comes ${this.winner}. Send your own now, in that genre, with start: "next". If it comes too late, the autopilot plays one`)
  }

  private elect() {
    this.winner = this.ballot!.winner()
    this.played = [...this.played, this.winner].slice(-3)
    player.queue.length = 0
  }

  /** Counts early, and puts the winner on right away. */
  async closeNow() {
    if (!this.open) return
    this.elect()
    await this.compose(true)
  }

  private async compose(soon = false) {
    if (this.composing) return
    this.composing = true
    const { track, winner } = this
    const result = await player.playTrack({ style: winner! }, soon).finally(() => (this.composing = false))
    if ('errors' in result) {
      console.error('[vote]', winner, result.errors)
      // The set carries on by itself, and the chat gets another round.
      if (this.track === track) this.ballot = this.winner = null
      return
    }
    if (soon) return
    // The human went somewhere else in the meantime. Then this vote is history.
    if (player.conductor.track !== track) player.queue.length = 0
    else this.spare = player.queue.at(-1) ?? null
  }

  get vote(): Vote | null {
    const { ballot, winner } = this
    if (!ballot || !player.running) return null
    const left = Math.max(0, this.left - this.closing)
    return {
      choices: ballot.choices.map((name) => ({ name, planet: planetOf(name), votes: ballot.count(name) })),
      seconds: winner ? 0 : (left * 240) / player.bpm,
      winner: winner && planetOf(winner),
      // A DJ takes its time. The map does not wait for it, it comes back for the end of the track.
      hot: winner ? this.left < CLOSE || this.left > this.closing - SHOWN / 2 : left < SHOWN || player.position - this.opened < SHOWN,
    }
  }

  /** What the stream window has to know apart from the round. */
  get desk() {
    const { every } = this.rules
    return {
      view: this.rules.view,
      /** Tracks until the next vote, if the chat votes at all. */
      wait: this.on ? every - (Math.max(0, this.count) % every) : null,
      hands: this.on && this.rules.leash ? this.tug.hands(performance.now() / 1000) : null,
    }
  }
}

export const chat = new ChatVote()
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { chat })
