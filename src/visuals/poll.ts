import type { Vote } from '../chat/session'
import { clock } from '../ui/clock'
import { PLANETS, type Voyage } from './voyage'

const make = (tag: string, into: HTMLElement) => into.appendChild(document.createElement(tag))

/** The vote over the pictures: a bar at the bottom, and names on the planets while the map is on the screen. */
export class Poll {
  private names = ''
  private rows: { row: HTMLElement; votes: HTMLElement; fill: HTMLElement; label: HTMLElement }[] = []

  constructor(private bar: HTMLElement, private title: HTMLElement, private time: HTMLElement, private list: HTMLElement, private labels: HTMLElement) {}

  /** @param squeeze how much the picture is scaled at this moment, the names move with it */
  show(vote: Vote | null, voyage: Voyage | null, squeeze: number) {
    document.body.classList.toggle('voting', Boolean(vote))
    this.bar.hidden = !vote
    this.labels.hidden = !vote || !voyage
    if (!vote) return
    const names = vote.choices.map((c) => c.name).join()
    if (names !== this.names) this.build(vote)
    this.names = names
    const all = Math.max(1, vote.choices.reduce((sum, c) => sum + c.votes, 0))
    this.write(this.title, vote.winner === null ? 'Where next? Type 1, 2, 3 or 4 in the chat' : `Next stop: ${PLANETS[vote.winner].name}`)
    this.write(this.time, vote.winner === null && vote.seconds ? clock(vote.seconds) : '')
    vote.choices.forEach(({ planet, votes }, i) => {
      const { row, votes: number, fill, label } = this.rows[i]
      const lost = vote.winner !== null && vote.winner !== planet
      row.classList.toggle('lost', lost)
      label.classList.toggle('lost', lost)
      this.write(number, String(votes))
      fill.style.transform = `scaleX(${votes / all})`
      if (!voyage) return
      const [x, y, z] = voyage.see(PLANETS[planet].at)
      const [wide, high] = [innerWidth, innerHeight]
      label.hidden = z < 1
      // Below the planet, whatever its size on the screen.
      const down = (PLANETS[planet].radius * 1.25 * voyage.lens) / z
      label.style.transform = `translate(${wide / 2 + ((x / squeeze) * high) / 2}px, ${high / 2 - (((y - down) / squeeze) * high) / 2}px) translateX(-50%)`
    })
  }

  private build(vote: Vote) {
    this.list.replaceChildren()
    this.labels.replaceChildren()
    this.rows = vote.choices.map(({ name, planet }, i) => {
      const row = make('li', this.list)
      row.style.setProperty('--own', PLANETS[planet].colours[0])
      make('b', row).textContent = String(i + 1)
      make('span', row).textContent = name
      const votes = make('em', row)
      const fill = make('i', row)
      const label = make('div', this.labels)
      label.style.setProperty('--own', PLANETS[planet].colours[0])
      label.textContent = `${i + 1} ${name}`
      return { row, votes, fill, label }
    })
  }

  private write(where: HTMLElement, text: string) {
    if (where.textContent !== text) where.textContent = text
  }
}
