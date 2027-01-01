import { readFileSync } from 'node:fs'
import * as core from '@strudel/core'
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, knobs, orbitOf } from '../src/engine/compile'
import { arrange, compose, stylesOf } from '../src/engine/composer'
import { Conductor } from '../src/engine/conductor'
import { blend, PAD_BOOK } from '../src/engine/effects'
import { trimFor } from '../src/engine/engineer'
import { HIT } from '../src/engine/genres'
import { STYLE_NAMES, STYLES } from '../src/engine/styles'
import { keyOf } from '../src/engine/theory'
import { Timeline } from '../src/engine/timeline'
import { type Slot, type Track, VOICE_OF } from '../src/engine/track'
import { GENRES, LAYERS, type Clip, type GenreId } from '../src/engine/types'

/** Twelve tracks in a row for every genre, all of them compiled. */
const PER_GENRE = 12
const crate = {} as Record<GenreId, Track[]>
const clips = new Map<string, Clip>()
beforeAll(async () => {
  for (const genre of GENRES) {
    const list: Track[] = (crate[genre] = [])
    for (let i = 0; i < PER_GENRE; i++) list.push(compose(i * 7919 + 1, genre, {}, list))
    for (const t of list)
      for (const [slot, code] of Object.entries(t.parts) as [Slot, string][]) {
        try {
          clips.set(code, await compile(VOICE_OF[slot], code))
        } catch (e) {
          throw new Error(`${t.style} ${slot}: ${e}\n${code}`)
        }
      }
  }
  clips.set(HIT, await compile('fx', HIT))
}, 120_000)
const clipFor = (code: string) => {
  const clip = clips.get(code)
  if (!clip) throw new Error(`not compiled: ${code}`)
  return clip
}
const make = (genre: GenreId = 'techno') => {
  const timeline = new Timeline()
  const served: Partial<Record<GenreId, number>> = {}
  const conductor = new Conductor(timeline, clipFor, genre, (g) => {
    const n = (served[g] = (served[g] ?? 0) + 1)
    return crate[g][(n - 1) % PER_GENRE]
  })
  return { timeline, conductor, served }
}
const run = (c: Conductor, from: number, to: number) => {
  for (let b = from; b <= to; b++) c.onBar(b)
}
const belongs = (clip: Clip | null, genre: GenreId) => Boolean(clip) && crate[genre].some((t) => Object.values(t.parts).includes(clip!.code))
const notesOf = (clip: Clip, bar: number) => clip.pattern.queryArc(bar, bar + 1).map((h) => h.value.note)

describe('compile', () => {
  it('forces each layer onto its own orbit', async () => {
    const clip = await compile('bass', 'note("f1*4").s("sawtooth")')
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
  it('plays our own sounds at the pitch they were tuned to unless a note is given', async () => {
    const notes = async (code: string) => (await compile('kick', code)).pattern.queryArc(0, 1).map((h: { value: { note?: unknown } }) => h.value.note)
    expect(await notes('s("hardkick:1 gsnare bd")')).toEqual(['f1', 'c4', undefined])
    expect(await notes('note("g1").s("hardkick")')).toEqual(['g1'])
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
  it('switches exactly on the bar, even inside one query window', async () => {
    const t = new Timeline()
    const [a, b] = [await compile('kick', 's("bd*4")'), await compile('kick', 's("bd*8")')]
    t.set('kick', 0, a)
    t.set('kick', 4, b)
    const hits = t.query(3.7, 4.3, span)
    expect(hits.length).toBeGreaterThan(0)
    for (const { clip, hap } of hits) expect(clip).toBe(Number(hap.whole!.begin) < 4 ? a : b)
  })
})

describe('composer', () => {
  it('writes the same track for the same seed', () => {
    for (const g of GENRES) expect(compose(5, g)).toEqual(compose(5, g))
  })
  it('knows at least two styles per genre and has nothing left over', () => {
    for (const g of GENRES) expect(stylesOf(g).length, g).toBeGreaterThanOrEqual(2)
    expect(GENRES.flatMap(stylesOf).sort()).toEqual([...STYLE_NAMES].sort())
  })
  it.each(GENRES)('%s: neighbours differ in style, key and tune, and stay in tempo', (g) => {
    const list = crate[g]
    expect(new Set(list.map((t) => `${t.parts.hook} ${t.parts.bass}`)).size).toBe(list.length)
    list.forEach((t, i) => {
      const [slow, fast] = STYLES[t.style as keyof typeof STYLES].bpm
      expect(t.bpm).toBeGreaterThanOrEqual(slow)
      expect(t.bpm).toBeLessThanOrEqual(fast)
      if (!i) return
      expect(t.style).not.toBe(list[i - 1].style)
      expect(t.key).not.toBe(list[i - 1].key)
      expect(t.title).not.toBe(list[i - 1].title)
    })
  })
  it('only plays parts that exist, and has a drop in every track', () => {
    for (const t of GENRES.flatMap((g) => crate[g])) {
      expect(t.scenes.some((s) => s.section === 'drop'), t.title).toBe(true)
      expect(t.scenes.length, t.title).toBeGreaterThanOrEqual(10)
      for (const s of t.scenes) for (const slot of Object.values(s.layers)) expect(t.parts[slot], `${t.title} ${slot}`).toBeTruthy()
    }
  })
  it('keeps every hard kick between f1 and c2, where it has weight', () => {
    for (const t of GENRES.flatMap((g) => crate[g]))
      for (const h of clipFor(t.parts.kick!).pattern.queryArc(0, 8))
        if (String(h.value.s).startsWith('hardkick') && h.value.note) expect(['f1', 'gb1', 'g1', 'ab1', 'a1', 'bb1', 'b1', 'c2'], t.style).toContain(h.value.note)
  })
  it('takes what the agent sends and fills the rest', () => {
    const t = arrange(3, { style: 'Synthpop', key: 'F#', bpm: 117, parts: { hook: 'note("gb4").s("sine")' } })
    expect(t).toMatchObject({ genre: 'electropop', style: 'synthpop', key: 'gb', bpm: 117 })
    expect(t.parts.hook).toBe('note("gb4").s("sine")')
    expect(t.parts.bass).toBeTruthy()
    expect(arrange(3, { style: 'chiptune' }).genre).toBe('chiptune')
    expect(keyOf('H')).toBeUndefined()
  })
  it('understands what people call a style', () => {
    for (const [said, genre, style] of [['DnB', 'drum and bass'], ['2-step', 'uk bass', 'uk garage'], ['Hip-Hop', 'hiphop'], ['reggae', 'dub', 'roots dub'], ['Deep House', 'house', 'deep house']]) {
      const t = arrange(3, { style: said })
      expect(t.genre).toBe(genre)
      if (style) expect(t.style).toBe(style)
    }
  })
  it('tells the DJ about every style, in the tool and in the simple guide', () => {
    const [tools, guide] = ['server/tools.mjs', '.claude/skills/dj/SKILL.md'].map((f) => readFileSync(f, 'utf8'))
    const simple = guide.match(/## The simple way[\s\S]*?(?=\n## )/)![0]
    for (const s of STYLE_NAMES) for (const text of [tools, simple]) expect(text).toContain(s)
  })
  it('lets a free style be exactly what was sent', () => {
    const parts = { kick: 's("bd*4")', bass: 'note("a1*4").s("sine")', hats: 's("hh*8")' }
    const t = arrange(3, { style: 'ska punk', title: 'Rain', bpm: 118, parts, form: [{ section: 'groove', play: ['kick', 'hats'] }] })
    expect(t.genre).toBeNull()
    expect(t.parts).toEqual(parts)
    expect(t.scenes).toEqual([{ section: 'groove', layers: { kick: 'kick', hats: 'hats' } }])
    expect(() => arrange(3, { style: 'ska punk', title: 'Rain', bpm: 118 })).toThrow('three parts')
    expect(() => arrange(3, { style: 'ska punk', title: 'Rain', bpm: 118, parts, form: [{ section: 'drop', play: ['hook'] }] })).toThrow('hook')
  })
})

describe('conductor', () => {
  it.each(GENRES)('plays an hour of %s without silence, a lost kick or a second serving', (g) => {
    const { timeline, conductor, served } = make(g)
    let empty = 0, noKick = 0
    for (let b = 0; b < 1800; b++) {
      conductor.onBar(b)
      empty = LAYERS.some((l) => l !== 'fx' && timeline.at(l, b)) ? 0 : empty + 1
      noKick = timeline.at('kick', b) ? 0 : noKick + 1
      expect(empty, `bar ${b}`).toBeLessThan(2)
      expect(noKick, `bar ${b}`).toBeLessThanOrEqual(33)
    }
    expect(served[g]).toBeGreaterThan(11)
  })

  for (const from of GENRES)
    for (const to of GENRES.filter((g) => g !== from))
      it(`travels ${from} → ${to} step by step`, () => {
        const { timeline, conductor } = make(from)
        run(conductor, 0, 21)
        const [start, end] = conductor.travelTo(to, 21.3)!
        expect(start).toBe(24)
        expect(belongs(timeline.at('kick', start + 4), to)).toBe(true)
        const heard = new Set<string>()
        for (let b = 22; b <= end; b++) {
          conductor.onBar(b)
          heard.add(LAYERS.map((l) => timeline.at(l, b)?.code).join())
          expect(Math.abs(conductor.bpmAt(b) - conductor.bpmAt(b - 1))).toBeLessThan(6)
        }
        expect(heard.size).toBeGreaterThanOrEqual(4)
        expect(conductor.genre).toBe(to)
        expect(conductor.bpmAt(end)).toBe(crate[to][0].bpm)
        expect(belongs(timeline.at('kick', end), to)).toBe(true)
      })

  it('keeps what the agent rewrote until the track is over', async () => {
    const { timeline, conductor } = make('hardstyle')
    run(conductor, 0, 9)
    const mine = await compile('lead', 'note("f4*3").s("sine")')
    clips.set(mine.code, mine)
    const kick = timeline.at('kick', 12)
    conductor.perform(12, [{ bar: 0, layers: { lead: mine } }, { bar: 4, layers: { hats: null } }], 8)
    expect(timeline.at('lead', 12)).toBe(mine)
    expect(timeline.at('kick', 12)?.code).toBe(kick?.code)
    expect(timeline.at('hats', 16)).toBeNull()
    run(conductor, 10, 12)
    expect(conductor.section).toBe('agent')
    const first = conductor.track
    let during = 0, after = 0
    for (let b = 13; b < 400; b++) {
      conductor.onBar(b)
      if (timeline.at('lead', b)?.code !== mine.code) continue
      if (conductor.track === first) during++
      else after++
    }
    expect(during).toBeGreaterThan(16)
    expect(after).toBeLessThanOrEqual(2)
  })
  it('still arrives when the agent plays during a transition', () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 9)
    const [, end] = conductor.travelTo('hardstyle', 9)!
    conductor.perform(16, [{ bar: 0, layers: { hats: null } }], 16)
    run(conductor, 10, end)
    expect(conductor.genre).toBe('hardstyle')
    expect(belongs(timeline.at('kick', end), 'hardstyle')).toBe(true)
  })
  it('can change its mind mid-transition', () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 10)
    conductor.travelTo('hardstyle', 10)
    run(conductor, 11, 18)
    const [, end] = conductor.travelTo('ebm', 18.2)!
    run(conductor, 19, end)
    expect(belongs(timeline.at('bass', end), 'ebm')).toBe(true)
  })
  it.each(GENRES)('%s drops on the 4-bar line, with a hole before it and the tune from its beginning', (g) => {
    const { timeline, conductor } = make(g)
    run(conductor, 0, 9)
    const bar = conductor.drop(9.5)
    expect(bar).toBe(12)
    expect(timeline.at('kick', 11)).toBeNull()
    expect(timeline.at('kick', 12)).not.toBeNull()
    expect(timeline.at('fx', 12)).not.toBeNull()
    expect(timeline.at('fx', 13)).toBeNull()
    expect(notesOf(timeline.at('lead', 12)!, 12)).toEqual(notesOf(clipFor(timeline.at('lead', 12)!.code), 0))
  })
  it('jumps to the target when dropped during a transition', () => {
    const { timeline, conductor } = make()
    run(conductor, 0, 9)
    conductor.travelTo('hardstyle', 9)
    run(conductor, 10, 14)
    const bar = conductor.drop(14.1)
    run(conductor, 15, bar)
    expect(conductor.genre).toBe('hardstyle')
    expect(conductor.bpmAt(bar)).toBe(crate.hardstyle[0].bpm)
    expect(belongs(timeline.at('kick', bar), 'hardstyle')).toBe(true)
  })
  it('drops into the fullest scene of a track that has no drop', () => {
    const { timeline, conductor } = make()
    const { parts } = crate.techno[1]
    conductor.cutTo({ ...crate.techno[1], scenes: [{ section: 'intro', layers: { kick: 'kick' } }, { section: 'groove', layers: { kick: 'kick', hats: 'hats', bass: 'bass' } }] }, 1)
    run(conductor, 1, 5)
    const bar = conductor.drop(5.2)
    expect(timeline.at('hats', bar)?.code).toBe(parts.hats)
  })
})

describe('a hummed tune', () => {
  const tune = async () => compile('lead', 'note("[c5@64]/4").s("sine")')

  it('gets room: groove without a lead, a count of at least two bars, a start on a 4-bar line', () => {
    for (const genre of GENRES)
      for (const at of [0.2, 5.9, 21.4, 47.1]) {
        const { timeline, conductor } = make(genre)
        run(conductor, 1, Math.floor(at))
        const { quiet, bar } = conductor.makeRoom(at, 4)!
        expect(bar % 4).toBe(0)
        expect(bar - quiet).toBeGreaterThanOrEqual(2)
        run(conductor, Math.floor(at) + 1, bar + 3)
        for (let b = quiet; b < bar + 4; b++) {
          expect(timeline.at('lead', b)).toBeNull()
          expect(timeline.at('kick', b)).not.toBeNull()
        }
      }
  })

  it('runs on from where it was sung and stays until the track is over, in every style', async () => {
    const clip = await tune()
    clips.set(clip.code, clip)
    for (const genre of GENRES) {
      const { timeline, conductor } = make(genre)
      run(conductor, 1, 5)
      const { bar } = conductor.makeRoom(5.1, 4)!
      run(conductor, 6, bar + 4)
      const { track } = conductor
      conductor.sing(clip, bar + 5, { bar, bars: 4 })
      expect(timeline.at('lead', bar + 5)!.pattern.queryArc(bar + 8, bar + 9).filter((h) => Number(h.whole!.begin) === bar + 8)).toHaveLength(1)
      let after = 0
      for (let b = bar + 5; b < bar + 100; b++) {
        conductor.onBar(b)
        if (conductor.track !== track) break
        const lead = timeline.at('lead', b)
        if (lead) expect(lead.code).toBe(clip.code)
        if (lead && b > bar + 24) after++
      }
      expect(after).toBeGreaterThan(8)
    }
  })

  it('switched off, the track has its own leads back in every later scene', async () => {
    const clip = await tune()
    clips.set(clip.code, clip)
    for (const genre of GENRES) {
      const { timeline, conductor } = make(genre)
      run(conductor, 1, 5)
      const { bar } = conductor.makeRoom(5.1, 4)!
      run(conductor, 6, bar + 5)
      const { track } = conductor
      conductor.sing(clip, bar + 5, { bar, bars: 4 })
      conductor.letTuneGo(bar + 7, false)
      let scenes = 0
      for (let b = bar + 6; b < bar + 90; b++) {
        conductor.onBar(b)
        if (conductor.track !== track) break
        if (b < bar + 7) continue
        expect(timeline.at('lead', b)?.code).not.toBe(clip.code)
        // During the hold the groove plays on, after that the form decides.
        if (conductor.section === 'hum') continue
        const slot = track.scenes[conductor.sceneIndex].layers.lead
        expect(timeline.at('lead', b)?.code).toBe(slot && track.parts[slot])
        scenes++
      }
      expect(scenes).toBeGreaterThan(20)
    }
  })

  it('waits until a change of style is over', () => {
    const { conductor } = make('techno')
    conductor.travelTo('hardstyle', 4)
    expect(conductor.makeRoom(5, 4)).toBeNull()
  })
})

describe('engineer', () => {
  it('cuts what is too loud, lifts what is lost and leaves the rest alone', () => {
    expect(trimFor('perc', -3)).toBe(-12)
    expect(trimFor('perc', -18)).toBe(0)
    expect(trimFor('perc', -24)).toBe(5)
    expect(trimFor('perc', -60)).toBe(12)
  })

  it('keeps percussion and beds behind the kick and never lifts them there', () => {
    expect(trimFor('atmos', -18, 0, true)).toBe(-6)
    expect(trimFor('perc', -15, 0, true)).toBe(-4)
    expect(trimFor('atmos', -50, 0, true)).toBe(0)
    expect(trimFor('lead', -60, 0, true)).toBe(12)
  })

  it('composes no track that is buried in percussion and beds', () => {
    for (const style of STYLE_NAMES) for (let seed = 0; seed < 8; seed++) {
      const { scenes, title } = compose(seed, STYLES[style].genre, { style })
      const last = scenes.findLastIndex((s) => s.section === 'drop')
      scenes.forEach(({ layers }, i) => {
        if (!layers.kick) return
        expect(layers.perc === 'perc' && Boolean(layers.lead || layers.atmos), `${title} ${i}`).toBe(false)
        expect(Boolean(layers.lead && layers.atmos) && i !== last, `${title} ${i}`).toBe(false)
      })
    }
  })
})

describe('the last track', () => {
  const ended = (c: Conductor) => {
    let bar = 0
    while (c.endBar === null && bar < 400) c.onBar(++bar)
    return bar
  }
  it.each(['techno', 'dark wave', 'hardtek'] as const)('%s: plays to its end, then there is silence and no other track', (g) => {
    const { timeline, conductor, served } = make(g)
    const { track } = conductor
    conductor.finish(true)
    const bar = ended(conductor)
    const end = conductor.endBar!
    expect(end).toBe(track.scenes.length * 8)
    expect(LAYERS.some((l) => l !== 'fx' && timeline.at(l, end - 2))).toBe(true)
    run(conductor, bar + 1, end + 20)
    for (let b = end; b < end + 20; b++) for (const l of LAYERS) if (l !== 'fx' || b > end) expect(timeline.at(l, b)).toBeNull()
    expect(conductor.track).toBe(track)
    expect(served[g]).toBe(1)
  })
  it('goes on without a hole when it is taken back, early or in the last moment', () => {
    for (const late of [false, true]) {
      const { timeline, conductor, served } = make('techno')
      conductor.finish(true)
      let bar = late ? ended(conductor) : 20
      if (!late) run(conductor, 1, bar)
      conductor.finish(false)
      for (; bar < 300; bar++) {
        conductor.onBar(bar)
        expect(LAYERS.some((l) => l !== 'fx' && timeline.at(l, bar)), `bar ${bar}`).toBe(true)
      }
      expect(served.techno).toBeGreaterThan(1)
    }
  })
  it('a track that is put on right away becomes the last one', () => {
    const { conductor } = make('techno')
    conductor.finish(true)
    ended(conductor)
    const bar = conductor.cutTo(crate.house[0], conductor.endBar! - 1.5)
    expect(conductor.endBar).toBeNull()
    run(conductor, bar, bar + crate.house[0].scenes.length * 8)
    expect(conductor.endBar).toBe(bar + crate.house[0].scenes.length * 8)
  })
})
