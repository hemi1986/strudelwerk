import type { Frame } from './signal'

/** Which mood a picture is good for. The order is the order of the keys and of the shaders. */
export const PICTURES = [
  { name: 'tunnel', calm: false, wild: true, mirrors: [0, 1, 3] },
  { name: 'mandala', calm: true, wild: true, mirrors: [0, 0, 3] },
  { name: 'bodies', calm: true, wild: true, mirrors: [0, 0, 1, 2] },
  { name: 'ridges', calm: true, wild: false, mirrors: [0, 0, 2] },
  { name: 'cathedral', calm: false, wild: true, mirrors: [0, 1, 3, 3] },
  { name: 'scope', calm: true, wild: true, mirrors: [0, 2, 3] },
  { name: 'code', calm: false, wild: true, mirrors: [0] },
  { name: 'crowd', calm: false, wild: true, mirrors: [0] },
  { name: 'smoke', calm: true, wild: false, mirrors: [0, 1, 2, 3] },
  { name: 'lasers', calm: false, wild: true, mirrors: [0, 0, 2] },
  { name: 'planets', calm: true, wild: true, mirrors: [0] },
] as const

const IDLE = PICTURES.findIndex((p) => p.name === 'smoke')
export const VOYAGE = PICTURES.findIndex((p) => p.name === 'planets')

/** These flicker even when they are told to move less: measured, large parts of them change more than three times a second. */
const RESTLESS: readonly string[] = ['tunnel', 'ridges', 'scope', 'code', 'crowd']

/** Decides what is on the screen: a new picture with every new part of the track, and before one gets boring. */
export class Director {
  picture = IDLE
  /** 0 none, 1 left and right, 2 all four corners, 3 kaleidoscope. */
  mirror = 0
  /** The human picked a picture. It stays until they let go. */
  held = false
  /** Leaves out the restless pictures. */
  calm = false
  /** The running code lies over the picture. */
  words = false
  /** The human decided about the words. */
  wordsHeld = false
  private section = ''
  private title = ''
  private since = 0
  private planet = -1
  private map = false
  private seen: number[] = []

  constructor(private random = Math.random) {}

  /** @returns true if the picture changed */
  follow(frame: Frame | null): boolean {
    if (!frame?.running) {
      this.section = this.title = ''
      this.planet = -1
      if (!this.wordsHeld) this.words = false
      return !this.held && this.show(IDLE, 0)
    }
    const { section, title, position } = frame
    const wild = section === 'drop' || section === 'peak'
    // Position starts over with a new set.
    if (position < this.since) this.since = 0
    const map = Boolean(frame.vote?.hot)
    // The section is ahead of the bar line now and then: both changes land together.
    const due = section !== this.section || title !== this.title || position - this.since >= (wild ? 8 : 16) || map !== this.map
    if (!due) return false
    this.section = section
    this.title = title
    this.map = map
    const travels = this.planet >= 0 && frame.place.planet !== this.planet
    this.planet = frame.place.planet
    this.since = Math.floor(position)
    // Every other time, so that the pictures also have the stage to themselves.
    if (!this.wordsHeld) this.words = !map && !this.words
    if (this.held) return false
    // Another genre: that flight is worth seeing. So is a vote that begins or is about to end.
    if (travels || map) return this.show(VOYAGE, 0)
    const calm = section === 'break' || section === 'intro' || section === 'outro'
    const fits = PICTURES.flatMap((p, i) => (calm ? p.calm : wild ? p.wild : true) && !(this.calm && RESTLESS.includes(p.name)) && !this.seen.includes(i) && i !== this.picture ? [i] : [])
    const picture = this.pick(fits)
    return this.show(picture, this.pick(PICTURES[picture].mirrors))
  }

  /** By hand, counted around the ends. */
  choose(picture: number) {
    this.held = true
    const next = (picture + PICTURES.length) % PICTURES.length
    return this.show(next, this.pick(PICTURES[next].mirrors))
  }

  toggleWords() {
    this.wordsHeld = true
    this.words = !this.words
  }

  /** Back to choosing by itself. */
  letGo() {
    this.held = this.wordsHeld = false
  }

  private show(picture: number, mirror: number) {
    if (picture === this.picture) return false
    this.picture = picture
    this.mirror = mirror
    this.seen = [...this.seen, picture].slice(-3)
    return true
  }

  private pick<T>(list: readonly T[]) {
    return list[Math.floor(this.random() * list.length)]
  }
}

/** Three colours that carry a whole track, as hex. */
const PALETTES = [
  ['#c6ff3d', '#ff4d2e', '#1b2bff'],
  ['#ff2e88', '#ffb300', '#3a0ca3'],
  ['#00f0c8', '#ff3d3d', '#141e8c'],
  ['#ff5a1f', '#ffe14d', '#7a0036'],
  ['#36d6ff', '#ff3da5', '#2b0a6e'],
  ['#f2f2e6', '#ff2a1a', '#30302c'],
  ['#8cff66', '#00a2ff', '#4b0082'],
  ['#ffd23f', '#ee4266', '#0e6f5c'],
]
export function paletteOf(title: string) {
  let sum = 7
  for (const c of title) sum = (sum * 31 + c.charCodeAt(0)) >>> 0
  return PALETTES[title ? sum % PALETTES.length : 0].map((hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2))
}
