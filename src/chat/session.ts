import { player } from '../engine/player'
import type { Track } from '../engine/track'
import type { GenreId } from '../engine/types'
import { placeOf } from '../visuals/voyage'
import { Ballot, nominate, planetOf } from './ballot'
import { crowd, type Source } from './crowd'

/** The vote closes this many bars before the track ends: the winner still has to be composed and loaded. */
const CLOSE = 18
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

/** Lets a chat choose the genre of the next track, one round per track. */
class ChatVote {
  on = false
  private ballot: Ballot | null = null
  private winner: GenreId | null = null
  private track: Track | null = null
  private opened = 0
  private played: GenreId[] = []
  private leave = () => {}
  private timer: ReturnType<typeof setInterval> | undefined

  start(source: Source = crowd) {
    if (this.on) return
    this.on = true
    this.leave = source((who, text) => this.hear(who, text), () => (this.winner ? [] : (this.ballot?.choices ?? [])))
    // Not requestAnimationFrame: it sleeps as soon as the window is covered.
    this.timer = setInterval(() => this.tick(), 250)
  }

  stop() {
    this.on = false
    this.leave()
    clearInterval(this.timer)
    this.ballot = this.winner = this.track = null
  }

  hear(who: string, text: string) {
    return !this.winner && Boolean(this.ballot?.hear(who, text))
  }

  /** Bars until the vote closes. */
  private get left() {
    return player.conductor.openFrom + player.conductor.left - CLOSE - player.position
  }

  private tick() {
    if (!player.running) {
      this.ballot = this.winner = this.track = null
      return
    }
    const { track } = player.conductor
    if (track !== this.track) {
      this.track = track
      this.ballot = this.winner = null
    }
    if (!this.ballot && this.left >= SHORTEST) {
      this.ballot = new Ballot(nominate(placeOf(track).planet, this.played))
      this.opened = player.position
    }
    if (this.ballot && !this.winner && this.left <= 0) this.close()
  }

  /** Counts, and puts the winner behind the running track, or on right away. */
  async close(soon = false) {
    if (!this.ballot || this.winner) return
    const { track } = this
    const winner = (this.winner = this.ballot.winner())
    player.queue.length = 0
    const result = await player.playTrack({ style: winner }, soon)
    if ('errors' in result) {
      console.error('[vote]', winner, result.errors)
      // The set carries on by itself, and the chat gets another round.
      if (this.track === track) this.ballot = this.winner = null
      return
    }
    this.played = [...this.played, winner].slice(-3)
    // The human went somewhere else in the meantime. Then this vote is history.
    if (!soon && player.conductor.track !== track) player.queue.length = 0
  }

  get vote(): Vote | null {
    const { ballot, winner } = this
    if (!ballot || !player.running) return null
    const left = Math.max(0, this.left)
    return {
      choices: ballot.choices.map((name) => ({ name, planet: planetOf(name), votes: ballot.count(name) })),
      seconds: winner ? 0 : (left * 240) / player.bpm,
      winner: winner && planetOf(winner),
      hot: Boolean(winner) || left < SHOWN || player.position - this.opened < SHOWN,
    }
  }
}

export const chat = new ChatVote()
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { chat })
