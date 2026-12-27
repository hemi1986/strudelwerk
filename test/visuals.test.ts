import { expect, test } from 'vitest'
import { DrumEar, newestHit } from '../src/ui/beat'
import { Director, PICTURES } from '../src/visuals/director'
import { fit, layOut } from '../src/visuals/page'
import { SHADERS } from '../src/visuals/shaders'
import { Senses, type Frame } from '../src/visuals/signal'

const frame = (over: Partial<Frame> = {}): Frame => ({
  page: 'a', running: true, position: 0, bpm: 130, section: 'groove', title: 'One', code: [], charge: 0,
  levels: { kick: 0, bass: 0, lead: 0, hats: 0, perc: 0, atmos: 0 }, hits: { kick: 0, perc: 0 }, spectrum: new Uint8Array(128), wave: new Uint8Array(512), ...over,
})

test('every picture has a shader', () => {
  expect(SHADERS).toHaveLength(PICTURES.length)
})

test('a new part of the track brings a new picture that fits', () => {
  const director = new Director()
  director.follow(frame())
  for (let i = 1; i < 60; i++) {
    const section = ['groove', 'break', 'build', 'drop'][i % 4]
    const before = director.picture
    expect(director.follow(frame({ section, position: i * 8 }))).toBe(true)
    expect(director.picture).not.toBe(before)
    if (section === 'break') expect(PICTURES[director.picture].calm).toBe(true)
    if (section === 'drop') expect(PICTURES[director.picture].wild).toBe(true)
    expect(director.follow(frame({ section, position: i * 8 + 1 }))).toBe(false)
  }
})

test('a picture chosen by hand stays, also in silence', () => {
  const director = new Director()
  director.choose(-1)
  expect(director.picture).toBe(PICTURES.length - 1)
  director.follow(frame({ section: 'drop', position: 40 }))
  director.follow(null)
  expect(director.picture).toBe(PICTURES.length - 1)
  director.held = false
  expect(director.follow(null)).toBe(true)
})

test('pictures keep changing after the set starts over', () => {
  const director = new Director()
  director.follow(frame({ position: 400 }))
  director.follow(frame({ position: 0 }))
  expect(director.follow(frame({ position: 16 }))).toBe(true)
})

test('single kicks count once each, whatever the display rate', () => {
  for (const rate of [60, 144]) {
    const senses = new Senses()
    for (let i = 0; i < rate * 4; i++) {
      const t = i / rate
      const since = t % 0.5
      senses.feel(frame({ levels: { ...frame().levels, kick: 0.3 * Math.exp(-since * 8) }, hits: { kick: 1 + t - since, perc: 0 } }), t, 1 / rate)
    }
    expect(senses.steps).toBe(8)
  }
})

test('kicks inside a loop are heard', () => {
  const ear = new DrumEar()
  let hits = 0
  for (let i = 0; i < 240; i++) if (ear.hear(0.3 * Math.exp(-((i / 60) % 0.5) * 12), 0, i / 60)) hits++
  expect(hits).toBe(8)
})

test('slices and notes of the future are no hits', () => {
  const note = { layer: 'kick' as const, code: '', locations: [], to: 9 }
  expect(newestHit([{ ...note, from: 1, slice: false }, { ...note, from: 1.2, slice: true }, { ...note, from: 1.4, slice: false }], 'kick', 1.3)).toBe(1)
  expect(newestHit([], 'kick', 1)).toBe(0)
})

test('a drop hits, and with reduced motion it does not', () => {
  for (const [calm, drop] of [[false, 1], [true, 0]] as const) {
    const senses = new Senses(calm)
    senses.feel(frame({ section: 'build' }), 0, 0.016)
    senses.feel(frame({ section: 'drop' }), 0.016, 0.016)
    expect(senses.drop).toBe(drop)
  }
})

test('every letter of the code keeps its place when lines break', () => {
  const code = 'n("<0 0 5 [3 4]>".add("0@2 <4 7>@3")).scale("g3:minor")\n  .s("supersaw").struct("x*8").clip(.6).lpf(1500)'
  for (const wide of [10, 24, 200]) {
    const rows = layOut([{ code }, { code: 's("bd*4")' }], wide)
    for (const { voice, start, text } of rows) {
      expect(text.length).toBeLessThanOrEqual(wide)
      if (voice === 0) expect(code.slice(start, start + text.length)).toBe(text)
    }
    const letters = (s: string) => s.replace(/\s/g, '')
    expect(letters(rows.filter((r) => r.voice === 0).map((r) => r.text).join(''))).toBe(letters(code))
    expect(rows.at(-1)).toEqual({ voice: 1, start: 0, text: 's("bd*4")' })
  }
})

test('short code gets big letters, endless code still fits the screen', () => {
  expect(fit([{ code: 's("bd*4")' }], 1920, 1080).size).toBe(60)
  const { rows, line } = fit([{ code: 's("bd*4").gain(1)'.repeat(900) }], 1920, 1080)
  expect(rows.length * line).toBeLessThanOrEqual(1080)
})

test('the code comes and goes by itself until the human decides', () => {
  const director = new Director()
  const seen = [0, 16, 32, 48].map((position) => (director.follow(frame({ position })), director.words))
  expect(seen).toEqual([true, false, true, false])
  director.toggleWords()
  director.follow(frame({ position: 64 }))
  expect(director.words).toBe(true)
  director.letGo()
  director.follow(frame({ position: 80 }))
  expect(director.words).toBe(false)
})
