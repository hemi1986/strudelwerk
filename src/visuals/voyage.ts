import type { Track } from '../engine/track'
import type { Vote } from '../chat/session'
import type { Frame, Senses } from './signal'

type Vec = [number, number, number]

/** How the ground looks. The order is known to the shader. */
const GROUNDS = ['gas', 'craters', 'lava', 'pixels', 'mirrors', 'liquid'] as const

export interface Planet {
  name: string
  /** What a style has to say to belong here. */
  words: RegExp
  bpm: number
  at: Vec
  radius: number
  ground: (typeof GROUNDS)[number]
  colours: [string, string]
  ring?: boolean
}

/**
 * The map: slow on the left, fast on the right, friendly above, grim below. Neighbours are related.
 * Special names come before general ones, "hard techno" is not techno.
 */
export const PLANETS: Planet[] = [
  { name: 'hardtek', words: /hard ?tek|tekno|raggatek|free ?party|tribe(core)?\b/, bpm: 175, at: [31, -17, -4], radius: 1.7, ground: 'lava', colours: ['#a4ff2e', '#2a3a08'] },
  { name: 'happy hardcore', words: /happy ?(hard ?core|core|rave)|uk ?hard ?core|happy hard/, bpm: 171, at: [37, 6, 4], radius: 1.7, ground: 'pixels', colours: ['#ffe83d', '#ff4fb0'], ring: true },
  { name: 'hands up', words: /hands? ?-?up|dream dance|club bounce/, bpm: 144, at: [21, 5, 8], radius: 1.7, ground: 'mirrors', colours: ['#3dd6ff', '#0b2f8c'] },
  { name: 'eurodance', words: /euro ?-?(dance|rave|beat)|italo ?dance/, bpm: 141, at: [3, 14, 1], radius: 1.8, ground: 'gas', colours: ['#ffcf3d', '#1f3fd0'], ring: true },
  { name: 'dark electro', words: /dark ?-?electro|aggro ?tech|hellektro|occult electro/, bpm: 127, at: [4, -15, 6], radius: 1.7, ground: 'lava', colours: ['#39ff88', '#08170f'] },
  { name: 'dark wave', words: /(dark|cold) ?-?wave|velvet gothic|ethereal/, bpm: 113, at: [-11, -4, 9], radius: 1.8, ground: 'liquid', colours: ['#a08cff', '#150b2e'], ring: true },
  { name: 'post punk', words: /post ?-?punk|motorik|goth(ic)?( rock)?\b/, bpm: 148, at: [-15, -3, -14], radius: 1.6, ground: 'craters', colours: ['#d8dde6', '#2b2f3a'] },
  { name: 'hardtechno', words: /schranz|hard ?(techno|rave|groove)/, bpm: 152, at: [17, -8, 4], radius: 1.8, ground: 'lava', colours: ['#ff3b14', '#3a0a0a'] },
  { name: 'hardstyle', words: /hard ?(style|dance|trance)|rawstyle|euphoric|jumpstyle/, bpm: 155, at: [26, 3, -4], radius: 2.1, ground: 'lava', colours: ['#ffb000', '#5a1500'], ring: true },
  { name: 'gabber', words: /gabb?er|hardcore|terror|frenchcore|speedcore|early rave/, bpm: 180, at: [34, -7, 7], radius: 1.6, ground: 'lava', colours: ['#ff1f5a', '#26000f'] },
  { name: 'electropop', words: /electro ?(pop|clash)|synth ?(pop|wave)|new wave|electro\b|retro ?wave|80s|pop\b/, bpm: 120, at: [-6, 9, 5], radius: 1.7, ground: 'gas', colours: ['#ff5ad1', '#3b1fa8'], ring: true },
  { name: 'ebm', words: /\bebm\b|body music|sequencer punk|command control|new beat/, bpm: 126, at: [-3, -9, -5], radius: 1.6, ground: 'craters', colours: ['#c9ced6', '#5b0d12'] },
  { name: 'industrial', words: /industrial|rhythmic noise|noise\b/, bpm: 120, at: [-15, -12, 4], radius: 1.9, ground: 'craters', colours: ['#b0532a', '#1d1a18'] },
  { name: 'acid', words: /\bacid\b|303/, bpm: 130, at: [10, 2, 9], radius: 1.7, ground: 'liquid', colours: ['#c8ff00', '#0f5a1e'] },
  { name: 'chiptune', words: /chip ?tune|8 ?bit|platformer|boss fight|video ?game|\bchip\b/, bpm: 150, at: [18, 13, 3], radius: 1.5, ground: 'pixels', colours: ['#41e0ff', '#ff3da5'] },
  { name: 'trance', words: /trance|\bpsy\b|goa\b/, bpm: 138, at: [13, 8, -9], radius: 2.2, ground: 'liquid', colours: ['#4fb4ff', '#6a1fd0'], ring: true },
  { name: 'drum and bass', words: /jungle|drum ?(and|&|n|'n'?) ?bass|\bdnb\b|liquid|neuro|break ?(beat|core|s\b)|footwork/, bpm: 172, at: [30, 13, -8], radius: 1.8, ground: 'gas', colours: ['#38c96b', '#4a2c0c'] },
  { name: 'uk bass', words: /dubstep|garage|\buk\b|(2|two)[ -]?step|grime/, bpm: 136, at: [22, 21, -2], radius: 1.6, ground: 'mirrors', colours: ['#b06bff', '#12203f'] },
  { name: 'dub', words: /\bdub\b|reggae|dance ?hall/, bpm: 124, at: [-34, -5, 5], radius: 1.9, ground: 'liquid', colours: ['#3fae5a', '#3a1c0a'], ring: true },
  { name: 'disco', words: /disco|funk|boogie|italo|soul/, bpm: 116, at: [-15, 12, -5], radius: 1.7, ground: 'mirrors', colours: ['#ffe9b8', '#c0389a'] },
  { name: 'techno', words: /techno|minimal|detroit|hypnotic|peak time/, bpm: 134, at: [6, -5, 0], radius: 2, ground: 'craters', colours: ['#8fa3b8', '#10151f'] },
  { name: 'house', words: /house|\bdeep\b|balearic/, bpm: 124, at: [-5, 3, -9], radius: 2, ground: 'gas', colours: ['#ff8a3c', '#7a1f4a'] },
  { name: 'hiphop', words: /hip ?hop|\brap\b|boom ?bap|trap\b|\br ?(&|n|and) ?b\b|lo-?fi|trip ?hop/, bpm: 92, at: [-24, 3, 5], radius: 1.7, ground: 'gas', colours: ['#e2b04a', '#4b2a6b'] },
  { name: 'rock', words: /rock|metal|punk|grunge|guitar|blues/, bpm: 138, at: [-22, -7, -7], radius: 1.8, ground: 'craters', colours: ['#e0402a', '#3c2a22'] },
  { name: 'ambient', words: /ambient|drone|down ?tempo|chill|new age/, bpm: 80, at: [-32, 10, -3], radius: 2.4, ground: 'gas', colours: ['#a8f0e0', '#27488f'], ring: true },
]

/** Where a track belongs, and the other planet that pulls at it if its style names two. */
export interface Place {
  planet: number
  second: number
}

export function placeOf({ genre, style, bpm }: Pick<Track, 'genre' | 'style' | 'bpm'>): Place {
  let rest = style.toLowerCase()
  const found: { planet: number; index: number }[] = []
  PLANETS.forEach(({ words }, planet) => {
    const match = words.exec(rest)
    if (!match) return
    found.push({ planet, index: match.index })
    rest = rest.replace(match[0], ' '.repeat(match[0].length))
  })
  // The last word is the noun: acid house is a kind of house.
  const near = found.sort((a, b) => b.index - a.index).map((f) => f.planet)
  const own = PLANETS.findIndex((p) => p.name === genre)
  // A style nobody has heard of lives where its tempo does.
  const planet = own >= 0 ? own : (near[0] ?? PLANETS.reduce((best, p, i) => (Math.abs(p.bpm - bpm) < Math.abs(PLANETS[best].bpm - bpm) ? i : best), 0))
  return { planet, second: near.find((p) => p !== planet) ?? planet }
}

const mix = (a: Vec, b: Vec, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Vec
const add = (a: Vec, b: Vec, by = 1) => a.map((v, i) => v + b[i] * by) as Vec
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec) => add([0, 0, 0], a, 1 / (Math.hypot(...a) || 1))
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Nobody flies through a planet: whoever comes too close is led around it. */
function around(at: Vec, room: number): Vec {
  for (const { at: centre, radius } of PLANETS) {
    const out = add(at, centre, -1)
    if (Math.hypot(...out) < radius * room) at = add(centre, unit(out), radius * room)
  }
  return at
}

/** Seconds from one planet to the next. */
const FLIGHT = 14
/** The tail: this many points, this many seconds. */
export const TAIL = 28
const MEMORY = 3.2
/** How far the lens is zoomed in. */
export const LENS_LENGTH = 1.7

/** The set as a comet. It circles the planet of the genre that plays and flies over when that changes. */
export class Voyage {
  here: Place = { planet: PLANETS.findIndex((p) => p.name === 'techno'), second: PLANETS.findIndex((p) => p.name === 'techno') }
  at: Vec
  eye: Vec
  /** Right, up, ahead. */
  camera: [Vec, Vec, Vec] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
  /** 0 in orbit, 1 in the middle of a flight. */
  speed = 0
  private look: Vec
  private heading: Vec = [0, 0, 1]
  private left: Vec = [0, 0, 0]
  private flown = 1
  private started = false
  private pull = 0
  /** What pulls at the comet. */
  private towards: Vec = [0, 0, 0]
  /** The camera stands far back and shows where the vote can lead. */
  private map = false
  private path: { at: Vec; age: number }[] = []

  constructor() {
    this.at = this.look = this.orbit(0)
    this.eye = add(this.at, [0, 2, -8])
  }

  /** On the way around the planet. With a second one in the style, the circle becomes an ellipse towards it. */
  private orbit(angle: number): Vec {
    const { at, radius } = PLANETS[this.here.planet]
    const far = radius * 2.1
    const spot = add(at, [Math.cos(angle) * far, Math.sin(angle) * far * 0.35, Math.sin(angle) * far])
    return mix(spot, PLANETS[this.here.second].at, 0.4 * (0.5 - 0.5 * Math.cos(angle * 0.5)))
  }

  /** @param passed in seconds */
  follow(frame: Frame | null, senses: Pick<Senses, 'flow'>, passed: number) {
    const live = frame?.running ? frame : null
    const angle = senses.flow * 0.5
    if (live && (live.place.planet !== this.here.planet || live.place.second !== this.here.second)) {
      this.here = live.place
      // The first track of a set is where it begins, not where it travels to.
      this.left = this.started ? add(this.at, this.orbit(angle), -1) : [0, 0, 0]
      this.flown = this.started ? 0 : 1
      // Whatever pulled is part of the way already flown.
      this.pull = 0
      if (!this.started) {
        this.at = this.look = this.orbit(angle)
        this.eye = add(this.at, [0, 2, -8])
        this.path = []
      }
    }
    if (live) this.started = true
    this.flown = Math.min(1, this.flown + passed / FLIGHT)
    this.speed = Math.sin(Math.PI * ease(this.flown)) * Math.min(1, Math.hypot(...this.left) / 12)

    // Near its end the track already leans to where the next one will be.
    // In a vote it leans to where the votes are.
    const goal = live?.vote ? this.voted(live.vote) : live?.next && live.left <= 16 && live.next.planet !== this.here.planet ? PLANETS[live.next.planet].at : null
    if (goal) this.towards = this.pull < 0.01 ? goal : mix(this.towards, goal, 1 - Math.exp(-1.2 * passed))
    this.pull += ((goal ? (live?.vote ? 0.45 : 0.3) : 0) - this.pull) * (1 - Math.exp(-0.25 * passed))

    let at = add(this.orbit(angle), this.left, 1 - ease(this.flown))
    at = mix(at, this.towards, this.pull)
    at = around(at, 1.6)
    const moved = add(at, this.at, -1)
    if (Math.hypot(...moved) > 1e-5) this.heading = unit(mix(this.heading, unit(moved), 1 - Math.exp(-2 * passed)))
    this.at = at
    this.remember(passed)
    this.map = Boolean(live?.vote?.hot)
    if (live?.vote?.hot) this.survey(live.vote, passed)
    else this.film(passed)
  }

  /** The middle of all votes, or the winner. */
  private voted({ choices, winner }: Vote): Vec | null {
    if (winner !== null) return PLANETS[winner].at
    const all = choices.reduce((sum, c) => sum + c.votes, 0)
    return all ? choices.reduce<Vec>((sum, c) => add(sum, PLANETS[c.planet].at, c.votes / all), [0, 0, 0]) : null
  }

  /** From the front and far enough away that the comet and everything it can fly to are in the picture. */
  private survey({ choices }: Vote, passed: number) {
    const all = [this.at, PLANETS[this.here.planet].at, ...choices.map((c) => PLANETS[c.planet].at)]
    const middle = [0, 1, 2].map((i) => (Math.min(...all.map((p) => p[i])) + Math.max(...all.map((p) => p[i]))) / 2) as Vec
    const far = Math.max(24, ...all.map((p) => Math.max(Math.abs(p[0] - middle[0]) / 1.3, Math.abs(p[1] - middle[1]) / 0.42) * LENS_LENGTH + Math.abs(p[2] - middle[2])))
    // A little low, the votes cover the bottom.
    const low = add(middle, [0, -0.07 * far, 0])
    this.eye = around(mix(this.eye, add(low, [0, 0, -far]), 1 - Math.exp(-0.9 * passed)), 1.3)
    this.look = mix(this.look, low, 1 - Math.exp(-1.6 * passed))
    this.aim()
  }

  /** On the map everything is small. The comet is drawn bigger, or nobody would find it. */
  get big() {
    return this.map ? Math.max(1, Math.hypot(...add(this.at, this.eye, -1)) / 9) : 1
  }
  readonly lens = LENS_LENGTH

  /** Where something is on the screen, -1 to 1 from bottom to top, and how far away. */
  see(at: Vec): Vec {
    const from = add(at, this.eye, -1)
    const [x, y, z] = this.camera.map((axis) => dot(axis, from))
    return [(x / z) * LENS_LENGTH, (y / z) * LENS_LENGTH, z]
  }

  private remember(passed: number) {
    for (const p of this.path) p.age += passed / MEMORY
    // The first point sticks to the comet, the others stay behind.
    if (!this.path.length || this.path[0].age >= 1 / (TAIL - 2)) this.path.unshift({ at: this.at, age: 0 })
    this.path = this.path.filter((p) => p.age < 1).slice(0, TAIL - 1)
  }

  /** The camera stays behind the comet, on the side away from the planet, so both are in the picture. */
  private film(passed: number) {
    const centre = PLANETS[this.here.planet].at
    const away = unit(add(this.at, centre, -1))
    const eye = around(add(add(add(this.at, this.heading, -3.6), away, 4), [0, 1.5, 0]), 1.5)
    this.eye = around(mix(this.eye, eye, 1 - Math.exp(-1.4 * passed)), 1.3)
    this.look = mix(this.look, mix(this.at, centre, 0.45 * (1 - this.speed)), 1 - Math.exp(-2.5 * passed))
    this.aim()
  }

  private aim() {
    const ahead = unit(add(this.look, this.eye, -1))
    const right = unit(cross([0, 1, 0], ahead))
    this.camera = [right, cross(ahead, right), ahead]
  }

  /** The tail as the camera sees it: x, y, distance and age of each point. Age 1 or more is not there. */
  tail(): number[] {
    const points = [{ at: this.at, age: 0 }, ...this.path]
    return Array.from({ length: TAIL }, (_, i) => {
      const point = points[i]
      if (!point) return [0, 0, 1, 2]
      const [x, y, z] = this.see(point.at)
      return z < 0.2 ? [0, 0, 1, 2] : [x, y, z, point.age]
    }).flat()
  }
}

const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
const list = (type: string, name: string, rows: number[][]) => `const ${type} ${name}[${rows.length}] = ${type}[${rows.length}](${rows.map((r) => `${type}(${r.map((v) => v.toFixed(4)).join(', ')})`).join(', ')});`
/** The map for the shader: place and size, ground and ring, both colours. */
export const MAP = [
  `const int PLANETS = ${PLANETS.length}, TAIL = ${TAIL};`,
  `const float LENS_LENGTH = ${LENS_LENGTH.toFixed(3)};`,
  list('vec4', 'PLACE', PLANETS.map((p) => [...p.at, p.radius])),
  list('vec2', 'KIND', PLANETS.map((p) => [GROUNDS.indexOf(p.ground), p.ring ? 1 : 0])),
  list('vec3', 'BRIGHT', PLANETS.map((p) => linear(p.colours[0]))),
  list('vec3', 'DARK', PLANETS.map((p) => linear(p.colours[1]))),
].join('\n')
