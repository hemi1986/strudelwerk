import { describe, expect, it } from 'vitest'
import { compile } from '../src/engine/compile'
import { arrange, write } from '../src/engine/composer'
import shipped from '../public/instruments/index.json'
import { composeFromKit, kicksFor, type Kit } from '../src/engine/kits'
import { STYLE_NAMES, STYLES } from '../src/engine/styles'
import { type Slot, type Track, VOICE_OF } from '../src/engine/track'

const KITS: Kit[] = STYLE_NAMES.flatMap((style, i) =>
  [1, 2, 3].map((n) => ({
    id: `kit${i}x${n}`, genre: STYLES[style].genre, style, bpm: STYLES[style].bpm[0] + n, key: ['f', 'g', 'a'][n - 1],
    // The third band is a small one.
    bars: n === 3 ? { hook: 2, kick: 4, hats: 2 } : { hook: 8, hook2: 4, riff: 2, soft: 4, bass: 2, bass2: 2, chords: 8, kick: 4, kick2: 2, hats: 2, ride: 2, perc: 1, roll: 2 },
  })),
)

describe('studio kits', () => {
  it.each(STYLE_NAMES)('%s: every part compiles and only plays its own kits', async (style) => {
    for (let seed = 0; seed < 6; seed++) {
      const track = composeFromKit(seed, STYLES[style].genre, KITS, { style })!
      expect(track.style).toBe(style)
      expect(track.scenes.length).toBeGreaterThan(5)
      expect(track.scenes.every((s) => Object.values(s.layers).every((slot) => track.parts[slot]))).toBe(true)
      for (const [slot, code] of Object.entries(track.parts) as [Slot, string][]) {
        expect(code).not.toContain('undefined')
        await compile(VOICE_OF[slot], code)
      }
    }
  })
  it('finds a kick for every style, whatever is installed', () => {
    for (const style of STYLE_NAMES) {
      const all = kicksFor(style)
      const none = kicksFor(style, [])
      expect(Boolean(none?.length), style).toBe(Boolean(all?.length))
      for (const name of none ?? []) expect(shipped, name).toHaveProperty(name)
      if (all?.some((name) => name.startsWith('kick'))) expect(kicksFor(style, ['kickdist', 'kickreverse', 'kickzaag', 'kickpsy'])!.length).toBeGreaterThan(none!.length)
    }
  })
  it('puts reverse and distorted basses between short kicks, and no second bass', () => {
    for (const [style, bass] of [['reverse', 'harharev'], ['euphoric', 'harharev'], ['raw', 'harhadist']]) {
      const tracks = Array.from({ length: 40 }, (_, seed) => composeFromKit(seed, 'hardstyle', KITS, { style })!)
      const withBass = tracks.filter((t) => new RegExp(`${bass}\\d`).test(t.parts.kick!))
      expect(withBass.length, style).toBeGreaterThan(3)
      expect(withBass.length, style).toBeLessThan(37)
      for (const t of withBass) {
        expect(t.parts.kick).toContain('.clip(0.5)')
        expect(t.parts.bass).toBeUndefined()
      }
    }
  })
  it('plays every kit of a genre before one comes back', () => {
    const list: Track[] = []
    const mine = KITS.filter((k) => k.genre === 'ebm')
    for (let i = 0; i < mine.length; i++) list.push(composeFromKit(i, 'ebm', KITS, {}, list)!)
    expect(new Set(list.map((t) => t.parts.hook!.split('_')[0])).size).toBe(mine.length)
  })
  it('leaves other keys, other tempos and an empty shelf to the synthesisers', () => {
    expect(composeFromKit(1, 'ebm', KITS, { key: 'eb' })).toBeNull()
    expect(composeFromKit(1, 'ebm', KITS, { bpm: 90 })).toBeNull()
    expect(write(1, 'ebm').parts.bass).toBeTruthy()
  })
  it('keeps what the agent wrote itself', () => {
    const track = arrange(1, { style: 'ebm', title: 'Mine', parts: { bass: 'note("f1*8").s("sine")' } }, [], KITS)
    expect(track.title).toBe('Mine')
    expect(track.parts.bass).toBe('note("f1*8").s("sine")')
    expect(track.parts.hook).toContain('loopAt')
  })
})
