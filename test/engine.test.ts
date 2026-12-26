import { beforeAll, describe, expect, it } from 'vitest'
import { compile, knobs, orbitOf } from '../src/engine/compile'
import { Conductor } from '../src/engine/conductor'
import { CRASH, GENRE_BOOK, RISERS } from '../src/engine/genres'
import { blend, PAD_BOOK } from '../src/engine/effects'
import { trimFor } from '../src/engine/engineer'
import { Timeline } from '../src/engine/timeline'
import { GENRES, LAYERS, type Clip, type LayerName } from '../src/engine/types'
import * as core from '@strudel/core'

const clips = new Map<string, Clip>()
beforeAll(async () => {
  for (const g of GENRES)
    for (const [layer, list] of Object.entries(GENRE_BOOK[g].layers))
      for (const code of list) clips.set(code, await compile(layer as LayerName, code))
  for (const code of [CRASH, ...RISERS]) clips.set(code, await compile('fx', code))
})
const clipFor = (code: string) => clips.get(code)!
const make = (genre: (typeof GENRES)[number] = 'techno') => {
  const timeline = new Timeline()
  return { timeline, conductor: new Conductor(timeline, clipFor, genre, () => 0.4) }
}
const run = (c: Conductor, from: number, to: number) => {
  for (let b = from; b <= to; b++) c.onBar(b)
}
const genreOf = (clip: Clip | null, layer: Exclude<LayerName, 'fx'>) =>
  clip && GENRES.find((g) => GENRE_BOOK[g].layers[layer].includes(clip.code))

describe('compile', () => {
  it('forces each layer onto its own orbit', () => {
    const clip = clipFor(GENRE_BOOK.techno.layers.bass[0])
    expect(clip.pattern.queryArc(0, 1)[0].value.orbit).toBe(orbitOf('bass'))
  })
  it.each([
    ['syntax error', 's("bd*4"'],
    ['unknown function', 's("bd").nope(3)'],
    ['not a pattern', '42'],
    ['silence', 'silence'],
    ['clock control', 's("bd*4"); setcps(9)'],
    ['event flood', 's("hh*999")'],
  ])('rejects %s', async (_, code) => {
    await expect(compile('hats', code)).rejects.toThrow()
  })
  it('rejects unknown sounds', async () => {
    await expect(compile('kick', 's("wumms*4")', { hasSound: (n) => n === 'bd' })).rejects.toThrow('wumms')
  })
})

it('knobs change a running pattern without evaluating it again', async () => {
  const { pattern } = await compile('lead', 'note("f3").s("sawtooth").lpf(knob("acid", .5).range(0, 1000))')
  expect(pattern.queryArc(0, 1)[0].value.cutoff).toBe(500)
  knobs.acid = 0.8
  expect(pattern.queryArc(0, 1)[0].value.cutoff).toBe(800)
})

describe('pad', () => {
  const pad = PAD_BOOK.techno
  it('hits a single effect on its label and blends in between', () => {
    expect(Object.keys(blend(pad, 0, -1))).toEqual([pad[0].effect])
    expect(Object.keys(blend(pad, 1, 0))).toEqual([pad[2].effect])
    const a = Math.PI / 8
    expect(Object.keys(blend(pad, Math.sin(a), -Math.cos(a)))).toEqual([pad[0].effect, pad[1].effect])
  })
  it('does nothing at rest', () => expect(blend(pad, 0.02, 0.02)).toEqual({}))
})

describe('timeline', () => {
  const span = (_: number, b: number, e: number) => new core.State(new core.TimeSpan(b, e))
  it('switches exactly on the bar, even inside one query window', () => {
    const t = new Timeline()
    const a = clipFor(GENRE_BOOK.techno.layers.kick[0])
    const b = clipFor(GENRE_BOOK.hardstyle.layers.kick[0])
    t.set('kick', 0, a)
    t.set('kick', 4, b)
    const hits = t.query(3.7, 4.3, span)
    expect(hits.length).toBeGreaterThan(0)
    for (const { clip, hap } of hits) expect(clip).toBe(Number(hap.whole!.begin) < 4 ? a : b)
  })
  it('returns to the previous clip after a punch', () => {
    const t = new Timeline()
    const a = clipFor(GENRE_BOOK.techno.layers.kick[0])
    t.set('kick', 0, a)
    t.punch('kick', 7, null)
    expect([6, 7, 8].map((b) => t.at('kick', b))).toEqual([a, null, a])
  })
})

describe('conductor', () => {
  it('never goes silent and never leaves the kick out for more than 16 bars', () => {
    const { timeline, conductor } = make()
    let withoutKick = 0
    for (let b = 0; b < 400; b++) {
      conductor.onBar(b)
      expect(LAYERS.some((l) => timeline.at(l, b)), `bar ${b}`).toBe(true)
      withoutKick = timeline.at('kick', b) ? 0 : withoutKick + 1
      expect(withoutKick, `bar ${b}`).toBeLessThanOrEqual(16)
    }
  })

  for (const from of GENRES)
    for (const to of GENRES.filter((g) => g !== from))
      it(`travels ${from} → ${to} step by step`, () => {
        const { timeline, conductor } = make(from)
        run(conductor, 0, 21)
        const [start, end] = conductor.travelTo(to, 21.3)!
        expect(start).toBe(24)
        const heard = new Set<string>()
        for (let b = 22; b <= end; b++) {
          conductor.onBar(b)
          heard.add(LAYERS.filter((l) => l !== 'fx').map((l) => genreOf(timeline.at(l, b), l)).join())
          expect(Math.abs(conductor.bpmAt(b) - conductor.bpmAt(b - 1))).toBeLessThan(2.1)
        }
        expect(heard.size).toBeGreaterThanOrEqual(4)
        expect(conductor.genre).toBe(to)
        expect(conductor.bpmAt(end)).toBe(GENRE_BOOK[to].bpm)
        expect(genreOf(timeline.at('kick', end), 'kick')).toBe(to)
      })

  it('lets the agent take over some layers and keeps its ideas in rotation', async () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 9)
    const mine = await compile('bass', 'note("f1*3").s("reese")')
    clips.set(mine.code, mine)
    const kick = timeline.at('kick', 11)
    conductor.perform(12, [{ bar: 0, layers: { bass: mine } }, { bar: 4, layers: { hats: null } }], 16)
    expect(timeline.at('bass', 12)).toBe(mine)
    expect(timeline.at('kick', 12)).toBe(kick)
    expect(timeline.at('hats', 15)).not.toBeNull()
    expect(timeline.at('hats', 16)).toBeNull()
    run(conductor, 10, 12)
    expect(conductor.section).toBe('agent')
    let again = 0
    for (let b = 13; b < 300; b++) {
      conductor.onBar(b)
      if (b >= 28 && timeline.at('bass', b) === mine) again++
    }
    expect(again).toBeGreaterThan(0)
  })

  it('still arrives when the agent plays during a transition', () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 9)
    const [, end] = conductor.travelTo('hardstyle', 9)!
    conductor.perform(16, [{ bar: 0, layers: { hats: null } }], 16)
    run(conductor, 10, end)
    expect(conductor.genre).toBe('hardstyle')
    expect(genreOf(timeline.at('kick', end), 'kick')).toBe('hardstyle')
  })

  it('can change its mind mid-transition', () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 10)
    conductor.travelTo('hardstyle', 10)
    run(conductor, 11, 18)
    const [, end] = conductor.travelTo('ebm', 18.2)!
    run(conductor, 19, end)
    expect(genreOf(timeline.at('bass', end), 'bass')).toBe('ebm')
  })

  it('drops on the 4-bar line, with a hole right before it', () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 9)
    const bar = conductor.drop(9.5)
    expect(bar).toBe(12)
    expect(timeline.at('kick', 11)).toBeNull()
    for (const l of GENRE_BOOK.techno.form.drop) expect(timeline.at(l, 12), l).not.toBeNull()
    expect(timeline.at('fx', 12)).not.toBeNull()
    expect(timeline.at('fx', 13)).toBeNull()
  })

  it('jumps to the target when dropped during a transition', () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 9)
    conductor.travelTo('hardstyle', 9)
    run(conductor, 10, 14)
    const bar = conductor.drop(14.1)
    run(conductor, 15, bar)
    expect(conductor.genre).toBe('hardstyle')
    expect(conductor.bpmAt(bar)).toBe(152)
    expect(genreOf(timeline.at('kick', bar), 'kick')).toBe('hardstyle')
  })
})

describe('genres are told apart quickly', () => {
  it.each(GENRES)('%s shows its form from the first bar', (g) => {
    const { timeline } = make(g)
    for (const v of GENRE_BOOK[g].form.intro) expect(timeline.at(v, 0)?.code).toBe(GENRE_BOOK[g].layers[v][0])
  })
  it('swaps kick and bass four bars into a change', () => {
    const { timeline, conductor } = make('techno')
    run(conductor, 0, 21)
    const [start] = conductor.travelTo('ebm', 21.3)!
    expect(genreOf(timeline.at('kick', start + 4), 'kick')).toBe('ebm')
    expect(genreOf(timeline.at('bass', start + 4), 'bass')).toBe('ebm')
  })
})

describe('engineer', () => {
  it('cuts what is too loud, lifts what is lost and leaves the rest alone', () => {
    expect(trimFor('perc', -3)).toBe(-12)
    expect(trimFor('perc', -18)).toBe(0)
    expect(trimFor('perc', -24)).toBe(5)
    expect(trimFor('perc', -60)).toBe(12)
  })
})
