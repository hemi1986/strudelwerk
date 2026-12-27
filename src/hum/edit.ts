// Notes under the hand. Every move gives a new list and never loses a note.
import { KEYS, MODES } from '../engine/theory'
import type { Scale, Step } from './ear'

/** Where a lead still sounds like one. */
const LOW = 45
const HIGH = 96

const inside = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))

/** The nearest note of the key. */
export function snap(midi: number, { key, mode }: Scale) {
  const home = KEYS.indexOf(key)
  const near = Math.round(inside(midi, LOW, HIGH))
  return [0, 1, -1, 2, -2].map((by) => near + by).filter((m) => MODES[mode].includes((((m - home) % 12) + 12) % 12))
    .reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a))
}

/** Puts a note among the others: the one before makes room, the next one stays where it is. Null if its place is taken. */
function place(others: Step[], note: Step, bars: number): Step[] | null {
  if (others.some((s) => s.at === note.at)) return null
  const next = others.find((s) => s.at > note.at)?.at ?? bars * 16
  return [
    ...others.map((s) => (s.at < note.at ? { ...s, len: Math.min(s.len, note.at - s.at) } : s)),
    { ...note, len: inside(note.len, 1, next - note.at) },
  ].sort((a, b) => a.at - b.at)
}

/** By so many sixteenths and semitones. Pitches land in the key, a note that only moves sideways keeps its own. */
export function move(steps: Step[], index: number, by: { at: number; midi: number }, bars: number, scale: Scale) {
  const note = steps[index]
  const at = inside(note.at + by.at, 0, bars * 16 - 1)
  return place(steps.filter((s) => s !== note), { ...note, at, midi: by.midi ? snap(note.midi + by.midi, scale) : note.midi }, bars)
}
export const stretch = (steps: Step[], index: number, len: number, bars: number) =>
  place(steps.filter((_, i) => i !== index), { ...steps[index], len }, bars)
export const add = (steps: Step[], at: number, midi: number, bars: number, scale: Scale) =>
  place(steps, { at: inside(at, 0, bars * 16 - 1), len: 2, midi: snap(midi, scale) }, bars)
