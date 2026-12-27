// Turns a hummed recording into notes. Pure maths: no browser, no Strudel.
import { KEYS, keyOf, MODES, type Mode } from '../engine/theory'

/** One look at the voice every 10 ms. `midi` is null when there is no clear pitch. */
export interface Frame { t: number; midi: number | null; level: number }
/** A note as it was sung: seconds and a pitch between the keys. */
export interface Sung { from: number; to: number; midi: number }
/** A note on the grid, in sixteenths. */
export interface Step { at: number; len: number; midi: number }
export interface Scale { key: string; mode: Mode }

const HOP = 0.01
const WINDOW = 512
/** At 16 kHz: 70 Hz for a low hum, 2300 Hz for whistling. */
const LAGS = [7, 230]
const SPAN = WINDOW + LAGS[1]

const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

/** Down to about 16 kHz, which is plenty for a voice and three times faster. */
function thin(audio: Float32Array, rate: number) {
  const by = Math.max(1, Math.round(rate / 16000))
  const x = new Float32Array(Math.floor(audio.length / by))
  for (let i = 0; i < x.length; i++) {
    let sum = 0
    for (let k = 0; k < by; k++) sum += audio[i * by + k]
    x[i] = sum / by
  }
  return { x, rate: rate / by }
}

/** YIN: the shortest shift at which the wave looks like itself again. */
function pitch(x: Float32Array, start: number, rate: number): number | null {
  const d = new Float32Array(LAGS[1] + 1)
  let sum = 0
  d[0] = 1
  for (let lag = 1; lag <= LAGS[1]; lag++) {
    let diff = 0
    for (let i = start; i < start + WINDOW; i++) diff += (x[i] - x[i + lag]) ** 2
    sum += diff
    d[lag] = sum ? (diff * lag) / sum : 1
  }
  let best = 0
  for (let lag = LAGS[0]; lag < LAGS[1]; lag++) {
    if (d[lag] > 0.18 || d[lag + 1] < d[lag]) continue
    best = lag
    break
  }
  if (!best) {
    // A breathy or creaky voice is never that clear, but it still stands out from noise.
    for (let lag = LAGS[0]; lag < LAGS[1]; lag++) if (d[lag] < 0.35 && d[lag] < d[lag - 1] && d[lag] <= d[lag + 1] && (!best || d[lag] < d[best])) best = lag
    if (!best) return null
  }
  const [a, b, c] = [d[best - 1], d[best], d[best + 1]]
  const bend = a - 2 * b + c
  const lag = best + (bend > 0 ? (a - c) / (2 * bend) : 0)
  return 69 + 12 * Math.log2(rate / lag / 440)
}

function* frames(audio: Float32Array, sampleRate: number, offset: number): Generator<Frame> {
  const { x, rate } = thin(audio, sampleRate)
  const hop = Math.round(HOP * rate)
  for (let i = 0; i + SPAN < x.length; i += hop) {
    // Loudness close around the middle, so short gaps between notes stay visible.
    const mid = i + SPAN / 2
    let mean = 0, power = 0
    for (let k = mid - 160; k < mid + 160; k++) mean += x[k] / 320
    for (let k = mid - 160; k < mid + 160; k++) power += (x[k] - mean) ** 2 / 320
    const level = Math.sqrt(power)
    yield { t: offset + mid / rate, level, midi: level > 0.001 ? pitch(x, i, rate) : null }
  }
}

/** `offset` is the time of the first sample. */
export const listen = (audio: Float32Array, sampleRate: number, offset = 0): Frame[] => [...frames(audio, sampleRate, offset)]

/** The same in small bites: eight bars at once would make the running music stumble. */
export async function listenGently(audio: Float32Array, sampleRate: number, offset = 0) {
  const out: Frame[] = []
  for (const frame of frames(audio, sampleRate, offset)) {
    out.push(frame)
    if (out.length % 40 === 0) await new Promise((resolve) => setTimeout(resolve))
  }
  return out
}

/** Cuts the voice into notes: at pauses, at new syllables and where the pitch moves on. */
export function notesOf(raw: Frame[]): Sung[] {
  const levels = raw.map((f) => f.level).sort((a, b) => a - b)
  const loud = levels[Math.floor(levels.length * 0.95)] ?? 0
  // Quiet notes count too, as long as they stand out from the room.
  const room = levels[Math.floor(levels.length * 0.1)] ?? 0
  const gate = Math.max(0.002, Math.min(loud * 0.12, Math.max(room * 3, loud * 0.05)))
  const frames = raw.map((f, i) => {
    const near = raw.slice(Math.max(0, i - 2), i + 3).flatMap((n) => (n.midi === null ? [] : [n.midi]))
    return { ...f, midi: f.midi !== null && f.level > gate ? median(near) : null }
  })
  /** The pitch without its vibrato, for telling whether it has moved on. */
  const calm = frames.map(({ midi }, i) => {
    if (midi === null) return 0
    let from = i, to = i
    while (from > i - 5 && frames[from - 1]?.midi != null) from--
    while (to < i + 5 && frames[to + 1]?.midi != null) to++
    const near = frames.slice(from, to + 1).map((f) => f.midi!)
    return near.reduce((a, b) => a + b) / near.length
  })
  /** A dip in loudness between two louder moments is a new "da". */
  const dips = frames.map(({ level }, i) => {
    const around = (from: number, to: number) => frames.slice(Math.max(0, from), to).map((f) => f.level)
    return level <= Math.min(...around(i - 4, i + 5)) && level < 0.6 * Math.max(0, ...around(i - 12, i)) && level < 0.6 * Math.max(0, ...around(i + 1, i + 13))
  })

  interface Piece { from: number; to: number; midi: number[]; fresh: boolean }
  const pieces: Piece[] = []
  let now: Piece | null = null
  let away: number[] = []
  let silent = 0
  const close = () => {
    if (now) pieces.push(now)
    now = null
    away = []
  }
  for (const [i, { t, midi }] of frames.entries()) {
    if (dips[i]) close()
    if (midi === null) {
      if (++silent > 3) close()
      continue
    }
    if (silent > 3 || dips[i] || !now) {
      close()
      now = { from: t, to: t, midi: [midi], fresh: true }
    } else {
      const home = median(now.midi.slice(-15))
      away = Math.abs(calm[i] - home) > 0.55 ? [...away, midi] : []
      if (away.length >= 5) {
        const list: number[] = away
        const from: number = t - (list.length - 1) * HOP
        now.midi.splice(now.midi.length - (list.length - 1))
        now.to = from
        close()
        now = { from, to: t, midi: list, fresh: false }
      } else {
        now.midi.push(midi)
        now.to = t
      }
    }
    silent = 0
  }
  close()

  const notes: Sung[] = []
  /** Notes that grew out of the one before, without a pause or a syllable. */
  const joined = new Set<Sung>()
  let slide: number | null = null
  for (const [i, p] of pieces.entries()) {
    if (p.fresh) slide = null
    // The way from one note to the next belongs to the next. A short "da" on its own is a note:
    // the ear needs 45 ms of clear voice for one look, so little of it is left here.
    const alone = p.fresh && (pieces[i + 1]?.fresh ?? true)
    if (p.to - p.from < (alone ? 0.015 : 0.07)) {
      slide ??= p.from
      continue
    }
    // Voices slide into a note, its middle and end tell what was meant.
    const midi = median(p.midi.slice(Math.floor(p.midi.length * 0.25)))
    const last = notes.at(-1)
    if (last && !p.fresh && Math.abs(last.midi - midi) < 0.5) last.to = p.to
    else {
      notes.push({ from: slide ?? p.from, to: p.to, midi })
      if (!p.fresh && last) joined.add(notes.at(-1)!)
    }
    slide = null
  }
  // Without a pause, a note begins halfway between the two pitches. By now both are known.
  for (const [i, note] of notes.entries()) {
    const last = notes[i - 1]
    if (!joined.has(note)) continue
    const middle = (last.midi + note.midi) / 2
    let best = Infinity
    const old = note.from
    for (const [k, { t, midi }] of frames.entries()) {
      const miss = Math.abs(calm[k] - middle)
      if (midi === null || dips[k] || Math.abs(t - old) > 0.12 || t <= last.from + 0.03 || miss >= best) continue
      best = miss
      note.from = last.to = t
    }
  }
  // A note lasts as long as the voice does, also where its pitch gets unclear.
  for (const [i, note] of notes.entries()) {
    const next = notes[i + 1]?.from ?? Infinity
    for (const [k, { t, level }] of frames.entries()) {
      if (t <= note.to) continue
      if (t >= next || level <= gate || dips[k]) break
      note.to = t
    }
  }
  return notes
}

/** How far the singer is off concert pitch, -0.5 to 0.5. Nobody hums in A = 440. */
export function detune(notes: Sung[]) {
  let x = 0, y = 0
  for (const { from, to, midi } of notes) {
    x += (to - from) * Math.cos(2 * Math.PI * midi)
    y += (to - from) * Math.sin(2 * Math.PI * midi)
  }
  return Math.atan2(y, x) / (2 * Math.PI)
}

// How well each semitone fits a key, after Krumhansl and Kessler.
const FIT = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
}

/** How long each of the twelve notes was sung. */
function weights(notes: Sung[]) {
  const off = detune(notes)
  const weight = new Array<number>(12).fill(0)
  notes.forEach(({ from, to, midi }, i) => {
    // Tunes like to start and even more to end at home.
    const edge = i === notes.length - 1 ? 1.5 : i === 0 ? 1.25 : 1
    weight[((Math.round(midi - off) % 12) + 12) % 12] += (to - from) * edge
  })
  return weight
}
/** -1 to 1: how much the notes sound like this key. */
function likeness(weight: number[], root: number, fit: number[]) {
  const mean = weight.reduce((a, b) => a + b) / 12
  const middle = fit.reduce((a, b) => a + b) / 12
  const size = Math.hypot(...fit.map((f) => f - middle)) * Math.hypot(...weight.map((w) => w - mean))
  return size ? weight.reduce((s, w, i) => s + (w - mean) * (fit[(i - root + 12) % 12] - middle), 0) / size : 0
}

export function findScale(notes: Sung[]): Scale {
  const weight = weights(notes)
  let best: Scale & { score: number } = { key: 'a', mode: 'minor', score: -Infinity }
  for (const mode of ['minor', 'major'] as const)
    for (const [root, key] of KEYS.entries()) {
      const score = likeness(weight, root, FIT[mode])
      if (score > best.score) best = { key, mode, score }
    }
  return { key: best.key, mode: best.mode }
}

/** Moves a tune into the key of the music, but only if it was clearly sung in another one. */
export function moveInto(notes: Sung[], { key, mode }: Scale): Sung[] {
  const weight = weights(notes)
  const fit = MODES[mode].includes(4) ? FIT.major : FIT.minor
  let by = 0, best = -Infinity
  for (let s = -6; s < 6; s++) {
    const score = likeness(weight, (KEYS.indexOf(key) - s + 12) % 12, fit) - 0.02 * Math.abs(s) + (s ? 0 : 0.35)
    if (score > best) [best, by] = [score, s]
  }
  return by ? notes.map((n) => ({ ...n, midi: n.midi + by })) : notes
}

// --- timing ---

/** How late a voice may arrive, in ms: through headphones, microphone and reflexes. */
export const DELAYS = Array.from({ length: 91 }, (_, i) => -150 + i * 5)
const bump = (miss: number, width: number) => Math.exp(-((miss / width) ** 2) / 2)

/** For every possible delay, how well this take would sit on the beat. */
export function timingOf(notes: Sung[], bpm: number): number[] {
  const beat = 60000 / bpm
  const weight = notes.map((n) => Math.min(1, Math.sqrt((n.to - n.from) / 0.4)))
  const all = weight.reduce((a, b) => a + b, 0) || 1
  return DELAYS.map((ms) => {
    const near = (n: Sung, unit: number) => {
      const at = n.from * 1000 - ms
      return bump(at - Math.round(at / unit) * unit, 22)
    }
    // Sixteenths alone cannot tell on time from one step late, but tunes lean on the beats.
    const fit = notes.reduce((sum, n, i) => sum + weight[i] * (near(n, beat / 4) + 0.7 * near(n, beat / 2) + 0.7 * near(n, beat)), 0) / all
    // And most of them start with the bar.
    return fit + (notes.length ? 0.5 * bump(notes[0].from * 1000 - ms, 30) : 0)
  })
}

/** The most likely delay. `before` is what earlier takes with the same microphone said. */
export function findDelay(take: number[], before: number[] | null) {
  const score = take.map((v, i) => v + (before ? 3 * before[i] : 0) + 0.8 * bump(DELAYS[i] - 50, 90))
  return DELAYS[score.indexOf(Math.max(...score))]
}
/** Cables stay the same while tunes change, so the real delay stands out more with every take. */
export const remember = (take: number[], before: number[] | null) => take.map((v, i) => (before ? before[i] * 0.75 + v * 0.25 : v))
/** The human moved it by hand: they are right. */
export const taught = (ms: number) => DELAYS.map((d) => 3 * bump(d - ms, 25))

export interface GridOptions {
  bpm: number
  bars: number
  /** Smallest step in sixteenths. */
  grid: 1 | 2
  /** null keeps the semitones that were sung. */
  scale: Scale | null
}

/** Puts the notes on the beat and into the key, an octave or more up where a lead sings. */
export function onGrid(notes: Sung[], { bpm, bars, grid, scale }: GridOptions): { steps: Step[]; shift: number } {
  if (!notes.length) return { steps: [], shift: 0 }
  const off = detune(notes)
  const home = scale && KEYS.indexOf(scale.key)
  const allowed = (m: number) => home === null || MODES[scale!.mode].includes((((m - home) % 12) + 12) % 12)
  const snap = (midi: number) => {
    const near = Math.round(midi)
    return [near - 2, near - 1, near, near + 1, near + 2].filter(allowed).reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a))
  }
  const shift = 12 * Math.round((72 - median(notes.map((n) => n.midi))) / 12)

  const unit = (60 / bpm / 4) * grid
  // The delay is already gone, this evens out the last few milliseconds.
  let lag = 0, least = Infinity
  for (let ms = -24; ms <= 24; ms += 2) {
    const miss = notes.reduce((s, n) => {
      const p = (n.from - ms / 1000) / unit
      return s + (p - Math.round(p)) ** 2
    }, 0) / notes.length + (ms / 200) ** 2
    if (miss < least) [least, lag] = [miss, ms / 1000]
  }
  const end = (bars * 16) / grid
  const at = (t: number) => Math.round((t - lag) / unit)
  const steps: Step[] = []
  /** The first note began before the take, so it has no right to the place it was moved to. */
  let early = false
  for (const [i, n] of notes.entries()) {
    const from = Math.max(0, at(n.from))
    if (from >= end || at(n.to) < 0) continue
    const step = { at: from, len: Math.max(1, Math.min(end, at(n.to)) - from), midi: snap(n.midi - off) + shift }
    const last = steps.at(-1)
    if (!last || step.at > last.at) {
      steps.push(step)
      if (!last) early = at(n.from) < 0
    } else if (early && steps.length === 1) {
      steps[0] = step
      early = at(n.from) < 0
    }
    // Two notes on one step: the first moves forward, or the second back, before one gets lost.
    // But never into a third, that would push the whole run off the beat.
    else if (last.at > (steps.at(-2)?.at ?? -1) + 1 && step.at === last.at) {
      last.at--
      last.len = 1
      steps.push(step)
    } else if (last.at + 1 < end && !(notes[i + 1] && at(notes[i + 1].from) <= last.at + 1)) steps.push({ ...step, at: last.at + 1, len: Math.max(1, step.at + step.len - last.at - 1) })
    else if (step.len >= last.len) steps[steps.length - 1] = { ...step, at: last.at }
  }
  steps.forEach((s, i) => {
    const next = steps[i + 1]?.at ?? end
    // Breathing gaps of one step would only sound chopped.
    if (s.at + s.len >= next - 1) s.len = next - s.at
  })
  return { steps: steps.map((s) => ({ at: s.at * grid, len: s.len * grid, midi: s.midi })), shift: shift - off }
}

export const nameOf = (midi: number) => KEYS[midi % 12] + (Math.floor(midi / 12) - 1)

/** The tune as one line of Strudel. */
export function toCode(steps: Step[], bars: number) {
  const words: string[] = []
  const add = (word: string, len: number) => len > 0 && words.push(len > 1 ? `${word}@${len}` : word)
  let at = 0
  for (const s of steps) {
    add('~', s.at - at)
    add(nameOf(s.midi), s.len)
    at = s.at + s.len
  }
  add('~', bars * 16 - at)
  return `note("[${words.join(' ')}]/${bars}")`
}

/** Reads such a line back. Throws with what is wrong with it. */
export function fromCode(code: string, bars: number): Step[] {
  const inside = /^note\("\[([^\]]+)\]\/(\d+)"\)$/.exec(code.trim())
  if (!inside || Number(inside[2]) !== bars) throw new Error(`Write it as note("[a4@3 c5 ~@2 ...]/${bars}")`)
  const steps: Step[] = []
  let at = 0
  for (const word of inside[1].trim().split(/\s+/)) {
    const m = /^(?:~|([a-g][b#]?)([0-8]))(?:@(\d+))?$/.exec(word)
    if (!m) throw new Error(`"${word}" is not a note, a rest or a whole length such as a4@3`)
    const len = Number(m[3] ?? 1)
    if (m[1]) steps.push({ at, len, midi: KEYS.indexOf(keyOf(m[1])!) + 12 * (Number(m[2]) + 1) })
    at += len
  }
  if (at !== bars * 16) throw new Error(`The lengths add up to ${at} sixteenths, ${bars} bars have ${bars * 16}`)
  return steps
}

/** One chord per bar, the one that holds most of what was sung there: bass notes and triads. */
export function harmonise(steps: Step[], bars: number, { key, mode }: Scale) {
  const scale = MODES[mode]
  const home = KEYS.indexOf(key)
  const triad = (d: number) => [d, d + 2, d + 4].map((k) => home + scale[k % 7] + 12 * Math.floor(k / 7))
  // The diminished chord never helps.
  const degrees = [0, 1, 2, 3, 4, 5, 6].filter((d) => (scale[(d + 4) % 7] - scale[d] + 12) % 12 === 7)
  const chosen = Array.from({ length: bars }, (_, bar) => {
    const score = (d: number) => {
      const chord = triad(d).map((m) => m % 12)
      let sum = d === 0 ? (bar === 0 ? 5 : 2) : d === 3 || d === 4 || d === 5 ? 1 : 0
      for (const s of steps) {
        const share = Math.min(s.at + s.len, bar * 16 + 16) - Math.max(s.at, bar * 16)
        if (share > 0 && chord.includes(s.midi % 12)) sum += share
      }
      return sum
    }
    return triad(degrees.reduce((a, b) => (score(b) > score(a) ? b : a)))
  })
  return {
    // f1 to e2, where a bass has weight.
    roots: chosen.map(([root]) => nameOf(29 + ((root - 5 + 12) % 12))),
    // Every voice within the same octave, so the chords move little.
    chords: chosen.map((chord) => chord.map((m) => 53 + ((m - 5 + 12) % 12)).sort((a, b) => a - b).map(nameOf)),
  }
}
