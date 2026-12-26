import { RECIPES } from './dsp'
import * as core from '@strudel/core'
import * as mini from '@strudel/mini'
import * as tonal from '@strudel/tonal'
import { transpiler } from '@strudel/transpiler'
import { LAYERS, type Clip, type LayerName, type Pattern } from './types'

/** Most events one layer may fire per bar before it threatens the audio thread. */
const MAX_HAPS_PER_BAR = 128
const TEST_BARS = 16

// Clock, output routing and loading belong to the engine. This is a guard against
// musical accidents, not a sandbox for hostile code.
const FORBIDDEN =
  /\b(setcps|setcpm|samples|hush|fetch|import|window|document|globalThis|eval|Function|while|for|orbit|onSchedule|onTrigger|play)\b/i

/** Live controls the agent invents: `knob("acid", .3)` in code, a knob of that name in the UI. */
export const knobs: Record<string, number> = {}
const knob = (name: unknown, initial: unknown = 0.5) => {
  const key = plain(name)
  knobs[key] ??= Number(plain(initial))
  return core.ref(() => knobs[key])
}
/** How far the hand has opened the filters, 0 to 1. Half open when nobody touches the pad. */
export const openness = { value: 0.5 }
/** A cutoff in the human's hand: `.lpf(hand(400, 8000))`. */
const hand = (low = 400, high = 8000) => core.ref(() => low * (high / low) ** openness.value)
/** Double-quoted strings arrive as patterns; knob names need the text back. */
const plain = (v: any): string => (core.isPattern(v) ? String(v.queryArc(0, 1)[0]?.value) : String(v))

/**
 * A 303 voice: `note(...).acid(cutoff, accents, slides)`. Accents are louder and open the
 * filter further, as on the machine. Slides give the semitones a note glides in from.
 */
function registerAcid() {
  core.Pattern.prototype.acid = function (cutoff: unknown = 500, accents: unknown = 0, slides: unknown = 0) {
    const accent = core.reify(accents)
    const slide = core.reify(slides)
    return this.s('sawtooth')
      .penv(slide).pdecay(0.07)
      .decay(accent.fmap((a: number) => 0.13 + a * 0.05)).sustain(slide.fmap((v: number) => (v ? 0.4 : 0)))
      .lpf(cutoff).lpq(accent.fmap((a: number) => 14 + a * 6))
      .lpenv(accent.fmap((a: number) => 2 + a * 2.2)).lpd(0.12).ftype('ladder')
      .velocity(accent.fmap((a: number) => 0.62 + a * 0.38))
  }
}

/**
 * Playable instruments, so a line of code starts out sounding finished. They shape recordings
 * of real synth patches (public/instruments): `.stab('jupiter', 1800)` or just `.stab(1800)`.
 * The name stands in single quotes, double quotes would make a pattern of it.
 */
function registerInstruments() {
  const P = core.Pattern.prototype
  const define = (name: string, voice: string, cutoff: number, shape: (p: any, cutoff: unknown, plain: any) => unknown) => {
    P[name] = function (...args: unknown[]) {
      const named = typeof args[0] === 'string'
      return shape(this.s(named ? args[0] : voice).clip(1).postgain(1.6), args[named ? 1 : 0] ?? cutoff, this)
    }
  }
  /** Wide lead, filter snaps open on every note. */
  define('anthem', 'jp8k', 2500, (p, cutoff) => p.attack(0.002).decay(0.35).sustain(0.65).release(0.2).lpf(cutoff).lpq(1).lpenv(2).lpd(0.25).lps(0.4))
  /** Short chord hit for dub and rave stabs. */
  define('stab', 'jupiter', 1200, (p, cutoff) => p.attack(0.001).decay(0.24).sustain(0).release(0.08).lpf(cutoff).lpq(2).lpenv(2.4).lpd(0.14).lps(0).ftype('24db'))
  /** Soft bubble for sequences. */
  define('pluck', 'syncpluck', 900, (p, cutoff) => p.attack(0.001).decay(0.18).sustain(0).release(0.08).lpf(cutoff).lpq(3).lpenv(2.6).lpd(0.1).lps(0).ftype('24db'))
  /** Slow wide bed. */
  define('pad', 'oberheim', 1200, (p, cutoff) => p.attack(0.5).decay(0.5).sustain(0.85).release(1).lpf(cutoff).lpq(0.7))
  /** Tight rolling bass with a clean sine underneath. */
  define('roll', 'boog', 300, (p, cutoff, plain) => core.stack(
    p.attack(0.001).decay(0.15).sustain(0.1).release(0.02).hpf(90).lpf(cutoff).lpq(3).lpenv(3).lpd(0.08).lps(0).ftype('24db'),
    plain.s('sine').attack(0.002).decay(0.16).sustain(0.3).release(0.02).gain(0.9),
  ))
}

let ready: Promise<void> | undefined
export function initScope(): Promise<void> {
  ready ??= (async () => {
    await core.evalScope(core, mini, tonal, { knob, hand })
    mini.miniAllStrings()
    registerAcid()
    registerInstruments()
  })()
  return ready
}

/** Each layer has its own orbit, so sidechain targets are stable: kick=1, bass=2, lead=3 ... */
export const orbitOf = (layer: LayerName) => LAYERS.indexOf(layer) + 1

/**
 * Strudel plays a sample without a note as if it were asked for c2, however it was tuned.
 * Our own sounds then come out up to two octaves too low or a fifth too high.
 */
function atHome(value: Record<string, unknown>) {
  const home = RECIPES[value.s as string]?.[0]
  return home && value.note == null && value.freq == null ? { ...value, note: home } : value
}

export interface CompileOptions {
  hasSound?: (name: string) => boolean
}

/** Turns code into a clip, or throws with a message the author can act on. */
export async function compile(layer: LayerName, code: string, { hasSound }: CompileOptions = {}): Promise<Clip> {
  await initScope()
  const banned = FORBIDDEN.exec(code)
  if (banned) throw new Error(`${layer}: "${banned[0]}" is controlled by the engine`)

  const { pattern } = await core.evaluate(code, transpiler, {})
  if (!core.isPattern(pattern)) throw new Error(`${layer}: code does not return a pattern`)

  const routed: Pattern = pattern.withValue(atHome).orbit(orbitOf(layer))
  let total = 0
  for (let bar = 0; bar < TEST_BARS; bar++) {
    const haps = routed.queryArc(bar, bar + 1, { propagateExceptions: true })
    if (haps.length > MAX_HAPS_PER_BAR) {
      throw new Error(`${layer}: ${haps.length} events in one bar (max ${MAX_HAPS_PER_BAR})`)
    }
    total += haps.length
    for (const { value } of haps) {
      const { s, bank } = value as { s?: string; bank?: string }
      if (!s || s === '-' || s === '~') continue
      const name = bank ? `${bank}_${s}` : s
      if (hasSound && !hasSound(name)) throw new Error(`${layer}: unknown sound "${name}"`)
    }
  }
  if (!total) throw new Error(`${layer}: pattern is silent`)
  return { code, pattern: routed }
}
