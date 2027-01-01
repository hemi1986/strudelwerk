import { player } from '../engine/player'
import { genreOf } from '../engine/composer'
import type { Track } from '../engine/track'
import type { GenreId } from '../engine/types'
import { placeOf } from '../visuals/voyage'
import { Ballot, nominate, planetOf } from './ballot'
import { crowd, type Source } from './crowd'
import { CHANNEL_AT_START } from '../mode'
import { Tug } from './tug'
import { channelOf, twitch, type Line } from './twitch'

/** This many bars before the end the winner has to be found: the autopilot still composes and loads it. */
const CLOSE = 18
/** A DJ needs longer. It gets this part of the round, but no more than these bars. */
const DJ_SHARE = 0.4
const DJ_BARS = 56
/** A round shorter than this is none. */
const SHORTEST = 8
/** The planets are on the screen for this long at the beginning of a round, and before it closes. */
const SHOWN = 12
/** A stream reaches its viewers this many seconds late. The clock they see runs out earlier, so that the last votes still count. */
const LATE = 10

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
  /** Quieter pictures in the stream window: they move less, and the restless ones stay away. */
  calm: boolean
  /** On Twitch. */
  channel: string
}
const RULES: Rules = { every: 2, leash: true, view: 'turns', calm: true, channel: '' }

/** What we need of the DJ. */
interface Dj {
  readonly present: boolean
  leash: number
  tell(event: string): void
}

/** Where the DJ hears a difference. */
const moodAt = (leash: number) => (leash < 0.34 ? 0 : leash < 0.67 ? 1 : 2)

/** Does a style belong to a genre? Our own styles know it, others say it with their name. */
function fits(genre: GenreId, style: string, bpm: number) {
  const own = genreOf(style)
  return own ? own === genre : placeOf({ genre: null, style, bpm }).planet === planetOf(genre)
}

/** Lets a chat choose the genre of the next track, and pull the leash. */
class ChatVote {
  on = false
  rules = RULES
  /** Null: the chat is invented. */
  line: Line | null = null
  private dj: Dj = { present: false, leash: 0.6, tell: () => {} }
  private ballot: Ballot | null = null
  private winner: GenreId | null = null
  /** What the chat chose last. It holds for every track until the next round is decided. */
  private chosen: GenreId | null = null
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
    if (CHANNEL_AT_START) this.rules.channel = CHANNEL_AT_START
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

  /** Lets the chat of the channel in the rules take part. @returns false if that is no name */
  startTwitch() {
    const channel = channelOf(this.rules.channel)
    if (!channel) return false
    this.rule({ channel })
    this.start(twitch(channel, (line) => (this.line = line)))
    return true
  }

  stop() {
    this.on = false
    this.line = null
    this.leave()
    clearInterval(this.timer)
    this.tug = new Tug()
    this.reset()
  }

  private reset() {
    this.ballot = this.winner = this.chosen = this.track = this.spare = null
    this.count = -1
  }

  /** The chat is choosing right now, so nobody can know what comes next. */
  get open() {
    return Boolean(this.ballot && !this.winner)
  }

  /** The genre the tracks have to stay in, null while the chat has chosen nothing or is choosing. */
  get choice() {
    return this.on && !this.open ? (this.winner ?? this.chosen) : null
  }

  /** What is wrong with a track the DJ wants to play next, or null if it belongs to the chat's genre. */
  mismatch({ style = '', bpm = 120 }: { style?: string; bpm?: number }) {
    const { choice } = this
    return choice && !fits(choice, style, bpm) ? `The chat chose ${choice}, and that holds until it votes again. Send a track of that genre and name it in style. Only if the human asked for something else, use start: "soon"` : null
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
      // The human or the DJ went somewhere else: then this choice is history.
      if (this.chosen && placeOf(track).planet !== planetOf(this.chosen)) this.chosen = null
    }
    // Nobody has to choose what comes after the last track.
    if (player.ending) {
      this.ballot = this.winner = this.spare = null
      return
    }
    const { left } = this
    if (!this.ballot && !this.winner && this.count % this.rules.every === 0) {
      this.closing = this.dj.present ? Math.max(CLOSE, Math.min(DJ_BARS, left * DJ_SHARE)) : CLOSE
      if (left - this.closing >= SHORTEST) {
        this.ballot = new Ballot(nominate(placeOf(track).planet, this.played))
        this.opened = player.position
      }
    }
    // No round in this track: the next one stays in the genre the chat chose.
    if (!this.ballot && !this.winner && this.chosen) {
      this.winner = this.chosen
      if (this.dj.present) this.dj.tell(`The chat's choice holds: after this track comes ${this.winner} again, another style of it or another mood. Send it with start: "next" when you are asked for the next track`)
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
    this.winner = this.chosen = this.ballot!.winner()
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
      if (this.track === track) this.ballot = this.winner = this.chosen = null
      return
    }
    if (soon) return
    // The human went somewhere else in the meantime. Then this vote is history.
    if (player.conductor.track !== track || player.ending) player.queue.length = 0
    else this.spare = player.queue.at(-1) ?? null
  }

  get vote(): Vote | null {
    const { ballot, winner } = this
    if (!ballot || !player.running) return null
    const left = Math.max(0, this.left - this.closing)
    return {
      choices: ballot.choices.map((name) => ({ name, planet: planetOf(name), votes: ballot.count(name) })),
      seconds: winner ? 0 : Math.max(0, (left * 240) / player.bpm - (this.line ? LATE : 0)),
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
      calm: this.rules.calm,
      /** Tracks until the next vote, if the chat votes at all. */
      wait: this.on ? every - (Math.max(0, this.count) % every) : null,
      hands: this.on && this.rules.leash ? this.tug.hands(performance.now() / 1000) : null,
    }
  }
}

export const chat = new ChatVote()
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { chat })
