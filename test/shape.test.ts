import { describe, expect, it } from 'vitest'
import { average, cleanShapes, limit, moved, NEUTRAL, shapeNote } from '../src/engine/shape'
import { HitFinder } from '../src/ui/beat'

const saw = { s: 'supersaw', note: 60, cutoff: 1000, clip: 0.5 }
describe('sound of a voice', () => {
  it('leaves notes alone at rest', () => expect(shapeNote(saw, NEUTRAL)).toEqual(saw))
  it('opens the filter a note brings, within reason', () => {
    expect(shapeNote(saw, { ...NEUTRAL, tone: 1 }).cutoff).toBe(8000)
    expect(shapeNote({ ...saw, cutoff: 9000 }, { ...NEUTRAL, tone: 1 }).cutoff).toBe(18000)
    expect(shapeNote({ s: 'x' }, { ...NEUTRAL, tone: 1 }).cutoff).toBeUndefined()
  })
  it('changes the length of notes but never of loops', () => {
    expect(shapeNote(saw, { ...NEUTRAL, length: -1 }).clip).toBe(0.125)
    const slice = { s: 'lp', begin: 0, end: 0.5 }
    expect(shapeNote(slice, { ...NEUTRAL, length: -1 })).toEqual(slice)
  })
  it('shows several voices as their middle', () => {
    expect(average([{ ...NEUTRAL, buzz: 1, tone: -0.5 }, { ...NEUTRAL, tone: 0.5 }])).toEqual({ ...NEUTRAL, buzz: 0.5 })
  })
  it('keeps values in range and reports only what was moved', () => {
    expect([limit('echo', -1), limit('buzz', -3), limit('level', 2)]).toEqual([0, -1, 1])
    const shapes = cleanShapes()
    shapes.lead.buzz = 0.5
    expect(moved(shapes)).toEqual({ lead: { buzz: 0.5 } })
  })
})

describe('HitFinder', () => {
  const count = (level: (t: number) => number, seconds = 8) => {
    const finder = new HitFinder()
    let hits = 0
    for (let t = 0; t < seconds; t += 1 / 60) if (finder.hear(level(t), t)) hits++
    return hits
  }
  it('counts every kick once', () => expect(count((t) => 0.3 * Math.exp(-(t % 0.5) * 9))).toBe(16))
  it('stays still in silence and under a drone', () => {
    expect(count(() => 0)).toBe(0)
    expect(count((t) => 0.2 + 0.02 * Math.sin(t * 9))).toBeLessThan(2)
  })
})
