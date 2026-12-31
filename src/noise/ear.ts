// Turns two seconds of anything into a drum, a stab or a shout. Pure maths: no browser, no Strudel.
import { listen } from '../hum/ear'
import { KEYS } from '../engine/theory'
import type { Voice } from '../engine/types'

export const ROLES = ['hats', 'clap', 'thump', 'stab', 'shout'] as const
export type Role = (typeof ROLES)[number]

/** The voice a noise joins, and whether it rests while there is no kick. */
export const ROLE: Record<Role, { layer: Voice; rests: boolean }> = {
  hats: { layer: 'hats', rests: true },
  clap: { layer: 'perc', rests: true },
  thump: { layer: 'perc', rests: true },
  stab: { layer: 'lead', rests: true },
  shout: { layer: 'lead', rests: false },
}

export interface Heard {
  audio: Float32Array
  role: Role
  /** The note it sounds at, if it has one. The audio is already in tune with it. */
  midi: number | null
}

const HOP = 0.005
/** A pause this long ends a noise. "Ha ha ha" stays one. */
const PAUSE = 0.12
const LONGEST = 1.6
const LONGEST_HIT = 0.6

const levelsOf = (x: Float32Array, hop: number) =>
  Array.from({ length: Math.floor(x.length / hop) }, (_, i) => {
    let sum = 0
    for (let k = i * hop; k < (i + 1) * hop; k++) sum += x[k] ** 2
    return Math.sqrt(sum / hop)
  })

/** One pole, twice. */
function highpass(x: Float32Array, hz: number, rate: number) {
  const a = 1 / (1 + (2 * Math.PI * hz) / rate)
  let out = x
  for (let pass = 0; pass < 2; pass++) {
    const y = new Float32Array(out.length)
    for (let i = 1; i < y.length; i++) y[i] = a * y[i - 1] + ((1 + a) / 2) * (out[i] - out[i - 1])
    out = y
  }
  return out
}
const energy = (x: Float32Array) => x.reduce((sum, v) => sum + v * v, 0)

/** Cuts the loudest noise out of a recording and says what it is good for. Null if there was none. */
export function hear(recorded: Float32Array, rate: number): Heard | null {
  // Rumble of the room and hum of the cable.
  const x = highpass(recorded, 45, rate)
  const hop = Math.round(HOP * rate)
  const levels = levelsOf(x, hop)
  const loud = Math.max(0, ...levels)
  const room = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.1)] ?? 0
  if (loud < 0.008 || loud < room * 4) return null
  const gate = Math.max(loud * 0.06, room * 2.5)
  const top = levels.indexOf(loud)
  const pause = Math.round(PAUSE / HOP)
  /** Walks away from the loudest moment until it has been quiet for a while. */
  const edge = (step: 1 | -1) => {
    let last = top
    for (let i = top; i >= 0 && i < levels.length && Math.abs(i - last) <= pause; i += step) if (levels[i] > gate) last = i
    return last
  }
  let [first, last] = [edge(-1), edge(1)]
  const strong = levels.slice(first, last + 1).filter((l) => l > loud * 0.25).length * HOP
  const long = strong > 0.32
  // A single hit begins where it hits, whatever rustled before it.
  if (!long) {
    first = top
    while (first > 0 && levels[first - 1] > Math.max(gate, loud * 0.12)) first--
  }

  // To the sample: a drum that comes late is no drum.
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  let start = Math.max(0, (first - 1) * hop)
  while (start < x.length && Math.abs(x[start]) < peak * 0.08) start++
  start = Math.max(0, start - Math.round(0.001 * rate))
  const end = Math.min(x.length, (last + 1) * hop, start + Math.round((long ? LONGEST : LONGEST_HIT) * rate))
  let audio = x.slice(start, Math.max(end, start + Math.round(0.03 * rate)))

  // Pitch: only if it holds still. A little silence behind it, or a short sound ends before the ear has begun.
  const padded = new Float32Array(audio.length + Math.round(0.05 * rate))
  padded.set(audio)
  const frames = listen(padded, rate).filter((f) => f.level > loud * 0.15)
  const sung = frames.flatMap((f) => (f.midi === null ? [] : [f.midi])).sort((a, b) => a - b)
  const middle = sung[Math.floor(sung.length / 2)]
  const steady = sung.filter((m) => Math.abs(m - middle) < 0.8).length
  const tone = steady >= 9 && steady > frames.length * 0.6
  const midi = tone ? Math.round(middle) : null
  // Onto the nearest key of the piano, so that it fits the others.
  if (tone) audio = resample(audio, 2 ** ((Math.round(middle) - middle) / 12))

  const total = energy(audio)
  const bright = energy(highpass(audio, 3500, rate)) / total
  const low = 1 - energy(highpass(audio, 260, rate)) / total
  const role: Role = tone ? 'stab' : long ? 'shout' : low > 0.55 ? 'thump' : bright > 0.5 ? 'hats' : 'clap'
  return { audio: finish(audio, rate), role, midi }
}

function resample(x: Float32Array, speed: number) {
  return new Float32Array(Math.floor((x.length - 1) / speed)).map((_, i) => {
    const at = i * speed
    const k = Math.floor(at)
    return x[k] + (x[k + 1] - x[k]) * (at - k)
  })
}

/** Denser and louder, as a sampler would do it, and without clicks at the ends. */
function finish(x: Float32Array, rate: number) {
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6)
  const tail = Math.min(x.length * 0.4, 0.15 * rate)
  const lead = 0.001 * rate
  return x.map((v, i) => (0.9 * Math.tanh((v / peak) * 2) / Math.tanh(2)) * Math.min(1, i / lead, (x.length - 1 - i) / tail))
}

const NAMES = KEYS
const nameOf = (midi: number) => NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1)

/** What a noise plays. `sound` is as recorded, `sound + 'tone'` can play notes. */
export function codeFor(sound: string, role: Role, midi: number | null, key: string) {
  const s = sound
  if (role === 'hats') return `s("~ ${s} ~ [${s} ${s}] ~ ${s} [~ ${s}] ${s}").gain("[.32 .5]*4")`
  if (role === 'clap') return `s("~ ${s} ~ ${s}").gain(.65)`
  if (role === 'thump') return `s("${s}(3,8,2)").gain(.65)`
  // Every four bars, and a stutter that leads back to it.
  if (role === 'shout') return `s("<${s} ~ ~ [~ ~ ~ ${s}*4]>").clip(1).gain(.55).delay(.3)`
  const rhythm = '~ ~ ~ x ~ ~ x ~ ~ ~ x ~ ~ x ~ ~'
  if (midi === null) return `s("${s}").struct("${rhythm}").clip(.9).gain(.42).delay(.25)`
  // Root and fifth, as close to the recording as they get: far away it sounds like a cartoon.
  const near = (pitch: number) => midi + ((((pitch - midi) % 12) + 18) % 12) - 6
  const root = NAMES.indexOf(key)
  const [one, five] = [nameOf(near(root)), nameOf(near(root + 7))]
  return `note("<${one} ${one} ${five} ${one}>").s("${s}tone").struct("${rhythm}").clip(.9).gain(.42).delay(.25)`
}
export { nameOf as noteName }
