import { expect, test } from 'vitest'
import { DrumEar, newestHit } from '../src/ui/beat'
import { GENRES } from '../src/engine/types'
import { Director, PICTURES, VOYAGE } from '../src/visuals/director'
import { fit, layOut } from '../src/visuals/page'
import { SHADERS } from '../src/visuals/shaders'
import { Senses, type Frame } from '../src/visuals/signal'
import { placeOf, PLANETS, Voyage } from '../src/visuals/voyage'

const frame = (over: Partial<Frame> = {}): Frame => ({
  page: 'a', running: true, position: 0, bpm: 130, section: 'groove', title: 'One', place: { planet: 0, second: 0 }, next: null, vote: null, stage: { style: '', tonic: '', form: [], scene: 0, dj: null, own: false, writing: 0, thought: '', leash: 0.6, view: 'turns', calm: false, wait: null, hands: null }, left: 64, code: [], charge: 0,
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

const planet = (name: string) => PLANETS.findIndex((p) => p.name === name)

test('every style finds its planet', () => {
  for (const genre of GENRES) expect(placeOf({ genre, style: 'whatever', bpm: 130 }).planet).toBe(planet(genre))
  const styled = (style: string, bpm = 130) => placeOf({ genre: null, style, bpm })
  expect(styled('hard techno')).toEqual({ planet: planet('hardtechno'), second: planet('hardtechno') })
  expect(styled('Acid House')).toEqual({ planet: planet('house'), second: planet('acid') })
  expect(styled('hard dance shuffle').planet).toBe(planet('hardstyle'))
  expect(styled('drum & bass').planet).toBe(planet('drum and bass'))
  expect(styled('klezmer', 81).planet).toBe(planet('ambient'))
})

test('another genre brings the planets on, unless a picture is held', () => {
  const director = new Director()
  director.follow(frame())
  director.follow(frame({ title: 'Two', position: 8, place: { planet: 3, second: 3 } }))
  expect(director.picture).toBe(VOYAGE)
  director.choose(0)
  director.follow(frame({ title: 'Three', position: 16 }))
  expect(director.picture).toBe(0)
})

test('the comet flies to every other planet without jumps and never through one', () => {
  const voyage = new Voyage()
  let flow = 0
  const fly = (over: Partial<Frame>, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      const before = voyage.at
      voyage.follow(frame(over), { flow: (flow += 0.8 / 60) }, 1 / 60)
      if (flow > 0.1) expect(Math.hypot(...voyage.at.map((v, k) => v - before[k]))).toBeLessThan(0.5)
      for (const { at, radius } of PLANETS)
        for (const who of [voyage.at, voyage.eye]) expect(Math.hypot(...who.map((v, k) => v - at[k]))).toBeGreaterThan(radius * 1.05)
      expect(voyage.tail().every(Number.isFinite)).toBe(true)
    }
  }
  const distance = (i: number) => Math.hypot(...voyage.at.map((v, k) => v - PLANETS[i].at[k]))
  fly({}, 1)
  for (const i of [5, 15, 2, 8, 0]) {
    fly({ place: { planet: i, second: i } }, 16)
    expect(distance(i)).toBeLessThan(PLANETS[i].radius * 2.3)
  }
  const before = distance(9)
  fly({ next: { planet: 9, second: 9 }, left: 8 }, 12)
  expect(distance(9)).toBeLessThan(before)
})

test('a vote shows the map with everything one can vote for, and the comet leans to the votes', () => {
  const vote = (votes: number[], winner: number | null = null) => ({ choices: [5, 15, 2, 11].map((planet, i) => ({ name: PLANETS[planet].name, planet, votes: votes[i] })), seconds: 20, winner, hot: true })
  const voyage = new Voyage()
  let flow = 0
  const fly = (over: Partial<Frame>, seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      const before = voyage.at
      voyage.follow(frame(over), { flow: (flow += 0.8 / 60) }, 1 / 60)
      if (flow > 0.1) expect(Math.hypot(...voyage.at.map((v, k) => v - before[k]))).toBeLessThan(0.6)
    }
  }
  const distance = (i: number) => Math.hypot(...voyage.at.map((v, k) => v - PLANETS[i].at[k]))
  fly({}, 1)
  fly({ vote: vote([0, 0, 0, 0]) }, 12)
  for (const i of [0, 5, 15, 2, 11]) {
    const [x, y, z] = voyage.see(PLANETS[i].at)
    expect(z).toBeGreaterThan(1)
    expect(Math.abs(x)).toBeLessThan(1.6)
    expect(Math.abs(y)).toBeLessThan(0.85)
  }
  const before = distance(2)
  fly({ vote: vote([0, 0, 9, 0]) }, 12)
  expect(distance(2)).toBeLessThan(before * 0.8)
  fly({ vote: vote([0, 0, 9, 0], 2) }, 5)
  fly({ place: { planet: 2, second: 2 } }, 16)
  expect(distance(2)).toBeLessThan(PLANETS[2].radius * 2.3)
})

test('the map comes when a vote gets hot and goes again', () => {
  const director = new Director(() => 0)
  const vote = { choices: [], seconds: 9, winner: null, hot: true }
  director.follow(frame())
  expect(director.follow(frame({ position: 3, vote }))).toBe(true)
  expect(director.picture).toBe(VOYAGE)
  expect(director.words).toBe(false)
  director.follow(frame({ position: 5, vote: { ...vote, hot: false } }))
  expect(director.picture).not.toBe(VOYAGE)
})

test('calm, there is always a picture that does not flicker', () => {
  const director = new Director()
  director.calm = true
  for (let i = 0; i < 300; i++) {
    director.follow(frame({ section: ['groove', 'break', 'build', 'drop', 'intro'][i % 5], position: i * 8 }))
    expect(['mandala', 'bodies', 'cathedral', 'smoke', 'lasers', 'planets']).toContain(PICTURES[director.picture]?.name)
  }
})
