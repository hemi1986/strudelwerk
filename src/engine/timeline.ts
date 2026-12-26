import { LAYERS, type Clip, type Hap, type LayerName, type QueryState } from './types'

interface Entry {
  from: number
  clip: Clip | null
}

/**
 * Which clip each layer plays in which bar. Scheduling a change never touches the
 * clock: the player asks for each bar, and the answer depends on the bar number.
 */
export class Timeline {
  private entries = new Map<LayerName, Entry[]>()

  set(layer: LayerName, from: number, clip: Clip | null) {
    const list = (this.entries.get(layer) ?? []).filter((e) => e.from !== from)
    list.push({ from, clip })
    list.sort((a, b) => a.from - b.from)
    this.entries.set(layer, list)
  }

  /** Clip for one bar, then back to whatever would have played. */
  punch(layer: LayerName, bar: number, clip: Clip | null) {
    const after = this.at(layer, bar + 1)
    this.set(layer, bar, clip)
    this.set(layer, bar + 1, after)
  }

  at(layer: LayerName, bar: number): Clip | null {
    return this.entries.get(layer)?.findLast((e) => e.from <= bar)?.clip ?? null
  }

  upcoming(after: number) {
    return LAYERS.flatMap((layer) =>
      (this.entries.get(layer) ?? []).filter((e) => e.from > after).map((e) => ({ layer, ...e })),
    ).sort((a, b) => a.from - b.from)
  }

  /** Drops every planned change from this bar on; what plays just before it keeps playing. */
  clearFrom(bar: number, only?: LayerName) {
    for (const [layer, list] of this.entries)
      if (!only || layer === only) this.entries.set(layer, list.filter((e) => e.from < bar))
  }

  /** Forgets entries that can no longer be heard. */
  prune(bar: number) {
    for (const [layer, list] of this.entries) {
      const current = list.findLastIndex((e) => e.from <= bar)
      if (current > 0) this.entries.set(layer, list.slice(current))
    }
  }

  /** `sub(bar, begin, end)` builds the query state for the part inside one bar. */
  query(begin: number, end: number, sub: (bar: number, begin: number, end: number) => QueryState) {
    const out: { layer: LayerName; clip: Clip; hap: Hap }[] = []
    for (let bar = Math.floor(begin); bar < end; bar++) {
      const state = sub(bar, Math.max(begin, bar), Math.min(end, bar + 1))
      for (const layer of LAYERS) {
        const clip = this.at(layer, bar)
        if (clip) for (const hap of clip.pattern.query(state)) out.push({ layer, clip, hap })
      }
    }
    return out
  }
}
