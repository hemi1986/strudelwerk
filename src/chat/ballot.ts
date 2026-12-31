import { GENRES, type GenreId } from '../engine/types'
import { PLANETS } from '../visuals/voyage'

export const planetOf = (genre: GenreId) => PLANETS.findIndex((p) => p.name === genre)
/** Longer messages are talk, not votes. */
const LONGEST = 40

/**
 * What a chat message votes for: "2", "!2", "!dub" or a style that belongs there, "!jungle".
 * The text goes nowhere else. All that ever leaves this function is one of the choices.
 */
export function readVote(text: string, choices: readonly GenreId[]): GenreId | null {
  // Chat programs hang invisible characters on a message to be able to send it twice.
  const said = text.replace(/[^\x20-\x7e]/g, '').trim().toLowerCase()
  if (said.length > LONGEST) return null
  const number = /^!?(\d)$/.exec(said)
  if (number) return choices[Number(number[1]) - 1] ?? null
  if (!said.startsWith('!')) return null
  const planet = PLANETS.find((p) => p.words.test(said.slice(1)))
  return choices.find((g) => g === planet?.name) ?? null
}

/** Three neighbours of where we are and one from far away, without what was just played. */
export function nominate(planet: number, played: readonly GenreId[], random = Math.random): GenreId[] {
  const draw = <T,>(list: T[]) => list.splice(Math.floor(random() * list.length), 1)[0]
  const away = (g: GenreId) => Math.hypot(...PLANETS[planetOf(g)].at.map((v, i) => v - PLANETS[planet].at[i]))
  const open = GENRES.filter((g) => planetOf(g) !== planet && !played.includes(g)).sort((a, b) => away(a) - away(b))
  const near = open.splice(0, 6)
  const picked = [draw(near), draw(near), draw(near), draw(open)]
  // Shuffled, or the far one would always be number four.
  return Array.from({ length: 4 }, () => draw(picked))
}

/** One round. Everybody has one vote, the last one counts. */
export class Ballot {
  private votes = new Map<string, GenreId>()

  constructor(readonly choices: readonly GenreId[]) {}

  hear(who: string, text: string) {
    const vote = readVote(text, this.choices)
    if (!vote) return false
    this.votes.set(who, vote)
    return true
  }

  count(genre: GenreId) {
    let sum = 0
    for (const vote of this.votes.values()) if (vote === genre) sum++
    return sum
  }

  /** The most votes win. Chance decides a tie, and also when nobody voted: the set has to go on. */
  winner(random = Math.random) {
    const most = Math.max(...this.choices.map((g) => this.count(g)))
    const leaders = this.choices.filter((g) => this.count(g) === most)
    return leaders[Math.floor(random() * leaders.length)]
  }
}
