// Offline synthesis of the sounds Strudel's per-note effects cannot reach.
// Hard dance kicks live from several distortion stages with EQ in between, run
// oversampled so the harmonics do not fold back as digital hash.

export const RATE = 44100
const OVERSAMPLE = 4
const FS = RATE * OVERSAMPLE
const TAU = Math.PI * 2

type FilterType = 'lp' | 'hp' | 'bp' | 'peak'

class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0
  constructor(type: FilterType, f: number, q = 0.7, db = 0, private rate = FS) {
    this.set(type, f, q, db)
  }
  set(type: FilterType, f: number, q = 0.7, db = 0) {
    const w = (TAU * Math.min(f, this.rate * 0.45)) / this.rate
    const c = Math.cos(w)
    const al = Math.sin(w) / (2 * q)
    const A = 10 ** (db / 40)
    let b: number[], a: number[]
    if (type === 'lp') [b, a] = [[(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]]
    else if (type === 'hp') [b, a] = [[(1 + c) / 2, -1 - c, (1 + c) / 2], [1 + al, -2 * c, 1 - al]]
    else if (type === 'bp') [b, a] = [[al, 0, -al], [1 + al, -2 * c, 1 - al]]
    else [b, a] = [[1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A]]
    ;[this.b0, this.b1, this.b2] = b.map((v) => v / a[0])
    ;[this.a1, this.a2] = [a[1] / a[0], a[2] / a[0]]
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y
    return y
  }
}

const tanh = Math.tanh
const clip = (x: number) => Math.max(-1, Math.min(1, x))
const fold = (x: number) => Math.sin(x * 1.5708)
const asym = (x: number) => (x > 0 ? tanh(x) : tanh(x * 0.55) * 0.8)
const decay = (t: number, seconds: number) => Math.exp(-t / seconds)
const smooth = (x: number) => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v) }
const saw = (p: number) => 2 * (p - Math.floor(p + 0.5))
const sine = (p: number) => Math.sin(TAU * p)

/** Same noise on every load, so a sound that was tuned stays tuned. */
function noise(seed = 1) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 1073741823.5) - 1
}

/** Runs `sample(t)` oversampled, filters, decimates, removes DC, fades the end, normalises. */
function render(seconds: number, sample: (t: number) => number, fadeOut = 0.012) {
  const out = new Float32Array(Math.round(seconds * RATE))
  const lp = [new Biquad('lp', 17500, 0.54), new Biquad('lp', 17500, 1.31)]
  const dc = new Biquad('hp', 24, 0.7)
  for (let i = 0; i < out.length * OVERSAMPLE; i++) {
    const y = lp[1].run(lp[0].run(dc.run(sample(i / FS))))
    if (i % OVERSAMPLE) continue
    const left = seconds - i / FS
    out[i / OVERSAMPLE] = y * Math.min(1, left / fadeOut)
  }
  return out
}

/**
 * Left and right rendered with the same recipe but different phases and noise. Each side
 * keeps part of the other, otherwise the sound falls apart on a mono system.
 */
function stereo(make: (side: 0 | 1) => Float32Array, shared = 0.45) {
  const [a, b] = [make(0), make(1)]
  return [a.map((v, i) => v + b[i] * shared), b.map((v, i) => v + a[i] * shared)]
}

/** Brings all channels to the same headroom without shifting the image. */
function level(channels: Float32Array[]) {
  const peak = channels.reduce((m, c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0)
  return channels.map((c) => c.map((v) => (v / peak) * 0.94))
}

/**
 * Impulse response of a real-sized room: dense noise that gets darker as it dies.
 * Short feedback combs would be cheaper, but they ring at fixed pitches and sound like a can.
 */
function room(seconds: number, bright: number, dark: number, seed: number) {
  const rnd = noise(seed)
  let lp = 0
  return new Float32Array(Math.round(seconds * RATE)).map((_, i) => {
    const u = i / (seconds * RATE)
    const f = bright * (dark / bright) ** u
    lp += (rnd() - lp) * (1 - Math.exp((-TAU * f) / RATE))
    return lp * Math.exp(-6.9 * u) * smooth(i / 90)
  })
}

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2
    for (let k = 0; k < half; k++) {
      const c = Math.cos((TAU * k) / size), d = -Math.sin((TAU * k) / size)
      for (let a = k; a < n; a += size) {
        const b = a + half
        const r = re[b] * c - im[b] * d, m = re[b] * d + im[b] * c
        re[b] = re[a] - r; im[b] = im[a] - m
        re[a] += r; im[a] += m
      }
    }
  }
}

/** Puts a dry sound into a room and returns `seconds` of the wet signal, peak 1. */
function convolve(dry: Float32Array, ir: Float32Array, seconds: number) {
  const n = 2 ** Math.ceil(Math.log2(dry.length + ir.length))
  const a = [new Float64Array(n), new Float64Array(n)], b = [new Float64Array(n), new Float64Array(n)]
  a[0].set(dry); b[0].set(ir)
  fft(a[0], a[1]); fft(b[0], b[1])
  // Conjugated product: a second forward transform then acts as the inverse.
  const re = a[0].map((v, i) => v * b[0][i] - a[1][i] * b[1][i])
  const im = a[0].map((v, i) => -(v * b[1][i] + a[1][i] * b[0][i]))
  fft(re, im)
  const out = Float32Array.from(re.subarray(0, Math.round(seconds * RATE)))
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9)
  return out.map((v) => v / peak)
}

const phasor = (offset = 0) => {
  let p = offset
  return (f: number) => (p += f / FS)
}

interface Stage { drive: number; shape: (x: number) => number; f: number; q: number; db: number }

interface KickSpec {
  root: number
  seconds: number
  sweep: [number, number][]
  stages: Stage[]
  punch: number
  lowpass: number
}

function hardKick({ root, seconds, sweep, stages, punch, lowpass }: KickSpec) {
  const body = phasor()
  const hit = phasor()
  const eqs = stages.map((s) => new Biquad('peak', s.f, s.q, s.db))
  const hp = new Biquad('hp', 38, 0.8)
  const lp = new Biquad('lp', lowpass, 0.7)
  const click = new Biquad('hp', 2500)
  const rnd = noise(7)
  return render(seconds, (t) => {
    const f = root + sweep.reduce((sum, [hz, s]) => sum + hz * decay(t, s), 0)
    const pure = sine(body(f))
    let x = pure * (0.75 + 0.25 * decay(t, 0.2))
    stages.forEach((s, i) => { x = eqs[i].run(s.shape(x * s.drive)) })
    x = lp.run(hp.run(x))
    // The tail makes room for the punch, then takes over.
    const tail = tanh(x * 0.9) * (0.35 + 0.65 * smooth(t / 0.07))
    const p = tanh(sine(hit(52 + 190 * decay(t, 0.024) + 1900 * decay(t, 0.0035))) * 3.2) * decay(t, 0.055)
    return tail + p * punch + click.run(rnd()) * decay(t, 0.003) * 0.35
  })
}

interface SlamSpec {
  root: number
  seconds: number
  /** Extra Hz during the punch and how long it stays up there before falling. */
  top: number
  knee: number
  drive: number
  /** Level of the wrecked mids, and where they shout. */
  grit: number
  shout: number
  /** Second formant target: the shout slides there through the tail. */
  to?: number
}

/**
 * Hard dance kick, shaped after measured originals: the pitch first stays in the chest
 * range (80 to 200 Hz) for about 50 ms, then drops into a distorted tail, and the whole
 * thing is clipped until it is one dense block.
 */
function slamKick({ root, seconds, top, knee, drive, grit, shout, to = shout }: SlamSpec) {
  const p = phasor()
  const peak = new Biquad('peak', shout, 0.9, 10)
  const hp = [new Biquad('hp', 230, 0.8), new Biquad('hp', 180, 0.7)]
  const lp = new Biquad('lp', 6500, 0.7)
  const tick = new Biquad('hp', 2200)
  const rnd = noise(7)
  let step = 0
  return render(seconds, (t) => {
    if (step++ % 64 === 0) peak.set('peak', shout * (to / shout) ** (t / seconds), 0.9, 10)
    const src = sine(p(root + top * Math.exp(-((t / knee) ** 2)) + 1500 * decay(t, 0.0035)))
    const body = tanh(src * drive + 0.35) - tanh(0.35)
    const dirt = lp.run(hp[1].run(clip(peak.run(hp[0].run(tanh(src * drive * 4 + 0.5))) * 2.5)))
    // A breath between punch and tail keeps both readable.
    const dip = 1 - 0.35 * Math.exp(-(((t - knee * 1.75) / 0.014) ** 2))
    const x = (body + dirt * grit * (0.6 + 0.4 * decay(t, 0.12))) * dip + tick.run(rnd()) * 0.9 * decay(t, 0.0025)
    return clip(tanh(x * 1.5) * 1.12)
  }, 0.02)
}

const F1 = 43.654
const F2 = F1 * 2
const F3 = F1 * 4
const F4 = F1 * 8

/** Offbeat bass that swells into the next kick. */
function reverseBass(root: number, shape: (x: number) => number, drive: number, open: number, talk: number, side: number) {
  const seconds = 0.26
  const a = phasor(), b = phasor(0.3 + side * 0.08), sub = phasor()
  const lp = new Biquad('lp', 300, 1.2)
  const eq = new Biquad('peak', 220, 1, 8)
  const mid = new Biquad('peak', 700, 2.2, talk)
  const shove = new Biquad('peak', 650, 0.7, 5)
  let step = 0
  return render(seconds, (t) => {
    const u = t / seconds
    if (step++ % 64 === 0) {
      lp.set('lp', 250 * (open / 250) ** u, 1.4)
      mid.set('peak', 450 * 4 ** u, 2.2, talk)
    }
    let x = saw(a(root * 1.004)) * 0.6 + saw(b(root * 0.996)) * 0.5
    x = shape(lp.run(x) * drive)
    x = tanh(shove.run(mid.run(eq.run(x))) * 2.6)
    // Clipped after the swell, so it slams shut against the next kick.
    return tanh((x + sine(sub(root)) * 0.4) * (0.1 + 0.9 * u) * 1.9) * smooth(t / 0.006)
  }, 0.008)
}

function reese(root: number, drive: number, spread: number, side: number) {
  const osc = [-1, -0.33, 0.4, 1].map((d, i) => [phasor(i * 0.27 + side * (0.13 + i * 0.19)), root * (1 + d * spread)] as const)
  const sub = phasor()
  const notch = new Biquad('peak', 500, 3, -18)
  const lp = new Biquad('peak', 900, 0.6, 5)
  let step = 0
  return render(1.4, (t) => {
    if (step++ % 64 === 0) notch.set('peak', 600 + 420 * sine(t * 1.7 + side * 0.2), 2, -14)
    const x = osc.reduce((sum, [p, f]) => sum + saw(p(f)), 0) * 0.3
    return tanh(lp.run(notch.run(tanh(x * drive))) * 1.6) * 0.8 + sine(sub(root)) * 0.5
  })
}

/** Bass that talks: a distorted saw through three moving vowel formants. */
function growl(root: number, from: number[], to: number[], rate: number, side: number, fm = 0) {
  const p = phasor(), p2 = phasor(0.2 + side * 0.4), m = phasor(), sub = phasor()
  const bands = from.map((f) => new Biquad('bp', f, 5))
  let step = 0
  return render(1.1, (t) => {
    const u = 0.5 - 0.5 * Math.cos(TAU * rate * t)
    if (step++ % 64 === 0) bands.forEach((b, i) => b.set('bp', from[i] * (to[i] / from[i]) ** u, 4.5))
    const f = root * (1 + fm * sine(m(root)))
    const src = tanh((saw(p(f)) + saw(p2(f * (side ? 1.006 : 0.994))) * 0.7) * 2)
    const x = bands.reduce((sum, b, i) => sum + b.run(src) * [2.2, 1.8, 1.3][i], src * 0.12)
    return tanh(x * 2.6) * 0.8 + sine(sub(root)) * 0.38
  })
}

function screech(root: number, from: number, to: number, drive: number, side: number) {
  const seconds = 0.7
  const p = phasor(side * 0.3), q = phasor(0.5 + side * 0.21), v = phasor()
  const bp = new Biquad('bp', from, 3)
  const eq = new Biquad('peak', 1500, 0.8, 4)
  let step = 0
  return render(seconds, (t) => {
    const u = smooth(t / 0.22)
    const f = root * (1 + 0.012 * sine(v(7)) * u) * (1 + 0.5 * decay(t, 0.02))
    if (step++ % 32 === 0) bp.set('bp', from * (to / from) ** u, 2.6)
    const x = saw(p(f)) + saw(q(f * (side ? 1.011 : 0.99))) * 0.8
    return tanh(eq.run(tanh(bp.run(tanh(x * 2)) * drive)) * 1.7) * decay(t, 0.5)
  }, 0.05)
}

/** Alpha Juno style hoover: detuned pulses and saws falling into pitch. */
function hoover(root: number, chord: number[], bend: number, side: number) {
  const voices = chord.flatMap((ratio) =>
    [-0.011, 0, 0.009].map((d, i) => [phasor(i * 0.31 + side * 0.09 * i), phasor(i * 0.13), ratio * (1 + d * (side ? 1.04 : 0.97))] as const))
  const lfo = phasor()
  const lp = new Biquad('lp', 6500)
  const hp = new Biquad('hp', 110)
  return render(0.9, (t) => {
    const f = root * 2 ** ((bend * decay(t, 0.07)) / 12)
    const width = 0.5 + 0.35 * sine(lfo(4.7) + side * 0.06)
    let x = 0
    for (const [a, b, r] of voices) {
      const ph = a(f * r)
      x += saw(ph) - saw(ph + width) * 0.8 + saw(b((f * r) / 2)) * 0.5
    }
    return tanh(hp.run(lp.run(x / voices.length)) * 1.8) * decay(t, 0.7) * smooth(t / 0.004)
  }, 0.08)
}

/** Struck metal standing in a hall; the hall does most of the talking. */
function metal(partials: number[], ring: number, grit: number, seed: number, side: number) {
  const osc = partials.map((f, i) => [phasor(i * 0.17), f, ring / (1 + i * 0.8)] as const)
  const rnd = noise(seed)
  const scrape = new Biquad('bp', partials[2], 0.8)
  const dry = render(ring * 2 + 0.05, (t) => {
    let x = 0
    for (const [p, f, d] of osc) x += sine(p(f * (1 + 0.05 * decay(t, 0.012)))) * decay(t, d)
    return x / 3 + scrape.run(rnd()) * grit * decay(t, ring * 0.4) * 2 + rnd() * decay(t, 0.003) * 0.7
  }, 0.03)
  return inRoom(dry, 0.55, 5000, 700, seed * 10 + side, 0.9)
}

function inRoom(dry: Float32Array, seconds: number, bright: number, dark: number, seed: number, amount: number) {
  const length = dry.length / RATE + seconds
  const wet = convolve(dry, room(seconds, bright, dark, seed), length)
  const peak = dry.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-9)
  const hp = new Biquad('hp', 95, 0.7, 0, RATE)
  return wet.map((v, i) => hp.run((dry[i] ?? 0) / peak + v * amount) * Math.min(1, (wet.length - i) / 800))
}

/** The classic techno rumble: a kick drowned in a big room, low-passed, driven, ducked. */
function rumble(root: number, drive: number, top: number, seed: number) {
  const seconds = 0.46
  const p = phasor()
  const kick = render(0.3, (t) => sine(p(root * 1.06 + 130 * decay(t, 0.03))) * decay(t, 0.11))
  const wet = convolve(kick, room(0.9, 900, 120, seed), seconds)
  const lp = [new Biquad('lp', top, 0.7, 0, RATE), new Biquad('lp', top * 1.3, 0.7, 0, RATE)]
  const hp = new Biquad('hp', 32, 0.8, 0, RATE)
  return wet.map((v, i) => {
    const t = i / RATE
    return lp[1].run(tanh(hp.run(lp[0].run(v)) * drive)) * smooth((t - 0.03) / 0.13) * smooth((seconds - t) / 0.04)
  })
}

/** Belgian body bass: snappy analog saw with a digital FM knock on top. */
function bodyBass(root: number, ratio: number, index: number, analog: number) {
  const a = phasor(), b = phasor(0.25), c = phasor(), m = phasor()
  const lp = new Biquad('lp', 2000, 2.5)
  let step = 0
  return render(0.4, (t) => {
    if (step++ % 32 === 0) lp.set('lp', 220 + 3400 * decay(t, 0.045), 2.8)
    const warm = lp.run(saw(a(root)) + (saw(b(root)) > 0 ? 0.6 : -0.6))
    const cold = Math.sin(TAU * c(root) + sine(m(root * ratio)) * index * (0.25 + decay(t, 0.05)))
    return tanh((warm * analog + cold * (1.2 - analog * 0.5)) * 1.7) * decay(t, 0.22)
  }, 0.03)
}

/** Snare in a big bright room that a gate slams shut. */
/**
 * A few men shouting one syllable: buzzing voices through moving formants, a hard breath in
 * front, overdriven like a cheap sampler. `from` and `to` are the vowels it moves between.
 */
function shout(from: number[], to: number[], pitch: number, seconds: number, side: number) {
  const men = [0.94, 1, 1.07, 1.16].map((r, i) => ({ r, p: phasor(i * 0.27 + side * 0.13), wobble: noise(11 + i + side * 7), drift: 0 }))
  const formants = from.map((f, i) => new Biquad('bp', f, [5, 7, 8][i]))
  const breath = new Biquad('bp', 1700, 0.8), body = new Biquad('hp', 170)
  const rnd = noise(5 + side)
  let step = 0
  return render(seconds, (t) => {
    const u = smooth(t / (seconds * 0.55))
    if (step++ % 64 === 0) formants.forEach((b, i) => b.set('bp', from[i] * (to[i] / from[i]) ** u, [5, 7, 8][i]))
    // Shouts jump up and fall away.
    const f = pitch * (1 + 0.22 * smooth(t / 0.04) - 0.4 * (t / seconds) ** 1.5)
    let x = 0
    for (const m of men) {
      m.drift += (m.wobble() - m.drift) * 0.0004
      const p = m.p(f * m.r * (1 + m.drift * 0.6))
      x += (2 * (p - Math.floor(p)) - 1) ** 3
    }
    const air = rnd()
    const voice = x * smooth((t - 0.018) / 0.02) + air * 0.35
    const y = formants[0].run(voice) * 1.1 + formants[1].run(voice) * 0.9 + formants[2].run(voice) * 0.6
    const h = breath.run(air) * 1.2 * decay(t, 0.03)
    return tanh(body.run(y + h) * 2.6) * smooth(t / 0.006) * (1 - smooth((t - seconds * 0.6) / (seconds * 0.4)))
  }, 0.02)
}

function gatedSnare(tone: number, open: number, drive: number, seed: number, side: number) {
  const p = phasor(), q = phasor()
  const rnd = noise(seed)
  const hp = new Biquad('hp', 140)
  const dry = render(0.16, (t) => {
    const body = sine(p(tone * (1 + 0.9 * decay(t, 0.01)))) * decay(t, 0.06) + 0.4 * sine(q(tone * 1.5)) * decay(t, 0.035)
    return tanh((body + hp.run(rnd()) * 0.8 * decay(t, 0.05)) * drive)
  }, 0.02)
  const wet = inRoom(dry, 0.7, 11000, 3500, seed * 10 + side, 0.85)
  return wet.slice(0, Math.round((open + 0.03) * RATE)).map((v, i) => v * (1 - smooth((i / RATE - open) / 0.028)))
}

/** Kick split in two bands: solid low end, wrecked upper band with noise in it. */
function splitKick(root: number, wreck: number, seed: number) {
  const p = phasor()
  const rnd = noise(seed)
  const low = new Biquad('lp', 130), high = new Biquad('hp', 150), shape = new Biquad('peak', 700, 0.7, 5), top = new Biquad('lp', 5000)
  return render(0.42, (t) => {
    const src = sine(p(root + 170 * decay(t, 0.028) + 1100 * decay(t, 0.004)))
    const dirt = clip(shape.run(tanh((src + rnd() * 0.12) * wreck)) * 1.6)
    return tanh((tanh(low.run(src) * 3) * decay(t, 0.3) + top.run(high.run(dirt)) * 1.2 * decay(t, 0.18)) * 1.8)
  }, 0.05)
}

/** Low FM strike in a tunnel: concrete rather than cutlery. */
function clang(root: number, ratio: number, index: number, ring: number, seed: number, side: number) {
  const c = phasor(), m = phasor()
  const dry = render(ring * 3, (t) =>
    Math.sin(TAU * c(root * (1 + 0.4 * decay(t, 0.012))) + sine(m(root * ratio)) * index * decay(t, ring * 0.45)) * decay(t, ring), 0.03)
  return inRoom(dry, 0.8, 4000, 500, seed * 10 + side, 1)
}

/** Machine hall: noise under a slowly opening filter, driven and beating like a motor. */
function grind(pitch: number, seed: number, side: number) {
  const rnd = noise(seed + side)
  const motor = phasor(), hum = phasor(side * 0.3)
  const lp = new Biquad('lp', 1500, 1)
  const hp = new Biquad('hp', 120)
  let step = 0
  return render(1.6, (t) => {
    if (step++ % 64 === 0) lp.set('lp', 1400 + 1100 * sine(t / 1.6 + side * 0.15), 1.4)
    const x = rnd() * (0.4 + 0.6 * smooth(0.5 + 0.5 * sine(motor(pitch / 4)))) + saw(hum(pitch * (side ? 1.004 : 0.996))) * 0.7
    return tanh(hp.run(lp.run(x)) * 2.4) * smooth(t / 0.01)
  }, 0.05)
}

function donk(root: number, ratio: number) {
  const c = phasor(), m = phasor()
  return render(0.32, (t) => {
    const mod = sine(m(root * ratio)) * 3.4 * decay(t, 0.05)
    return tanh(Math.sin(TAU * c(root * (1 + 0.8 * decay(t, 0.012))) + mod) * 2) * decay(t, 0.12)
  })
}

function impact() {
  const p = phasor()
  const rnd = noise(99)
  const lp = new Biquad('lp', 5000)
  let step = 0
  return render(2.6, (t) => {
    if (step++ % 64 === 0) lp.set('lp', 200 + 7000 * decay(t, 0.35))
    return tanh(sine(p(28 + 90 * decay(t, 0.18))) * 2.5 * decay(t, 0.9) + lp.run(rnd()) * 1.4 * decay(t, 0.5))
  }, 0.3)
}

function swell() {
  const seconds = 1.6
  const rnd = noise(31)
  const bp = new Biquad('bp', 500, 1)
  let step = 0
  return render(seconds, (t) => {
    const u = t / seconds
    if (step++ % 64 === 0) bp.set('bp', 500 * 14 ** u, 1.1)
    return tanh(bp.run(rnd()) * 3) * u ** 2.4
  }, 0.006)
}

/** name -> [note the recording is tuned to, variants selected with .n() or name:1] */
const RAW: Record<string, [string, (() => Float32Array | Float32Array[])[]]> = {
  hardkick: ['f1', [
    () => slamKick({ root: F1, seconds: 0.6, top: 105, knee: 0.056, drive: 2.2, grit: 0.35, shout: 700 }),
    () => slamKick({ root: F1, seconds: 0.6, top: 125, knee: 0.054, drive: 3, grit: 0.6, shout: 900 }),
    () => slamKick({ root: F1, seconds: 0.4, top: 125, knee: 0.054, drive: 3, grit: 0.65, shout: 480, to: 1900 }),
    () => slamKick({ root: F1 * 1.19, seconds: 0.33, top: 170, knee: 0.062, drive: 5, grit: 0.7, shout: 1200 }),
    () => hardKick({ root: F1, seconds: 0.34, sweep: [[150, 0.028], [500, 0.006]], stages: [
      { drive: 2.2, shape: tanh, f: 95, q: 0.9, db: 5 }, { drive: 1.6, shape: asym, f: 350, q: 1, db: -6 },
    ], punch: 1, lowpass: 4200 }),
    () => splitKick(F1, 9, 21),
    () => splitKick(F1 * 0.84, 22, 23),
    () => slamKick({ root: F1, seconds: 0.6, top: 90, knee: 0.05, drive: 1.7, grit: 0.22, shout: 420 }),
    () => slamKick({ root: F1, seconds: 0.6, top: 150, knee: 0.05, drive: 5, grit: 0.85, shout: 1700, to: 500 }),
    () => slamKick({ root: F1, seconds: 0.6, top: 115, knee: 0.062, drive: 2.6, grit: 0.55, shout: 330, to: 620 }),
  ]],
  revbass: ['f2', [
    () => stereo((c) => reverseBass(F2, tanh, 5, 4200, 6, c), 0.6),
    () => stereo((c) => reverseBass(F2, asym, 8, 6500, 12, c), 0.6),
    () => stereo((c) => reverseBass(F2, fold, 2.4, 3600, 6, c), 0.6),
    () => stereo((c) => reverseBass(F1, clip, 7, 5500, 10, c), 0.6),
  ]],
  growl: ['f1', [
    () => stereo((c) => growl(F1, [300, 870, 2240], [730, 1090, 2440], 2.2, c)),
    () => stereo((c) => growl(F1, [270, 1800, 2700], [570, 840, 2410], 3.7, c)),
    () => stereo((c) => growl(F1, [220, 700, 2000], [500, 1500, 3000], 5, c, 0.3)),
  ]],
  reese: ['f1', [
    () => stereo((c) => reese(F1, 1.2, 0.006, c)),
    () => stereo((c) => reese(F1, 3, 0.011, c)),
    () => stereo((c) => reese(F1, 6, 0.018, c)),
  ]],
  rumble: ['f1', [() => rumble(F1, 2.5, 130, 71), () => rumble(F1, 5, 240, 74)]],
  bodybass: ['f1', [() => bodyBass(F1, 1, 1.2, 0.9), () => bodyBass(F1, 2, 2.4, 0.5), () => bodyBass(F1, 3, 2, 0.6)]],
  shout: ['c4', [
    () => stereo((c) => shout([560, 1750, 2500], [330, 2150, 2900], 175, 0.34, c)),
    () => stereo((c) => shout([760, 1180, 2500], [640, 1050, 2400], 165, 0.26, c)),
    () => stereo((c) => shout([520, 900, 2400], [380, 760, 2300], 150, 0.38, c)),
  ]],
  gsnare: ['c4', [() => stereo((c) => gatedSnare(185, 0.2, 1.8, 41, c)), () => stereo((c) => gatedSnare(150, 0.28, 3, 43, c))]],
  clang: ['f4', [
    () => stereo((c) => clang(F3, 1.41, 3, 0.09, 61, c)),
    () => stereo((c) => clang(F2, 2.6, 4, 0.16, 62, c)),
    () => stereo((c) => clang(F4, 1.5, 2, 0.05, 63, c)),
  ]],
  grind: ['f4', [() => stereo((c) => grind(F1, 51, c)), () => stereo((c) => grind(F1 * 1.5, 57, c))]],
  donk: ['f2', [() => donk(F2, 2), () => donk(F2, 3.5)]],
  screech: ['f4', [
    () => stereo((c) => screech(F4, 600, 2600, 4, c)),
    () => stereo((c) => screech(F4, 3400, 800, 4.5, c)),
    () => stereo((c) => screech(F4, 900, 3800, 7, c)),
  ]],
  hoover: ['f3', [
    () => stereo((c) => hoover(F3, [1], 12, c)),
    () => stereo((c) => hoover(F3, [1, 1.1892, 1.4983], 0, c)),
    () => stereo((c) => hoover(F3, [0.5, 1, 1.4983], -7, c)),
  ]],
  metal: ['f4', [
    () => stereo((c) => metal([233, 611, 1127, 1893], 0.09, 0.4, 5, c)),
    () => stereo((c) => metal([123, 317, 603, 1019], 0.16, 0.3, 6, c)),
    () => stereo((c) => metal([2310, 3977, 6421], 0.03, 1.5, 8, c)),
    () => stereo((c) => metal([87, 203, 411, 777], 0.12, 1, 9, c)),
  ]],
  impact: ['f1', [impact]],
  swell: ['f4', [swell]],
}

/** Every variant returns one or two channels, levelled. */
export const RECIPES = Object.fromEntries(
  Object.entries(RAW).map(([name, [note, variants]]) => [
    name,
    [note, variants.map((make) => () => { const x = make(); return level(Array.isArray(x) ? x : [x]) })] as const,
  ]),
)

export function toWav(channels: Float32Array[]): ArrayBuffer {
  const count = channels.length
  const bytes = channels[0].length * count * 2
  const buffer = new ArrayBuffer(44 + bytes)
  const v = new DataView(buffer)
  const text = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, count, true)
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * count * 2, true)
  v.setUint16(32, count * 2, true); v.setUint16(34, 16, true)
  text(36, 'data'); v.setUint32(40, bytes, true)
  channels.forEach((data, c) => data.forEach((s, i) => v.setInt16(44 + (i * count + c) * 2, clip(s) * 32767, true)))
  return buffer
}
