export const LAYERS = ['kick', 'bass', 'lead', 'hats', 'perc', 'atmos', 'fx'] as const
export type LayerName = (typeof LAYERS)[number]

export const GENRES = ['electropop', 'ebm', 'techno', 'acid', 'industrial', 'hardtechno', 'hardstyle', 'gabber', 'chiptune', 'house', 'trance', 'drum and bass', 'uk bass', 'dub', 'disco', 'hiphop', 'dark wave', 'post punk', 'dark electro', 'eurodance', 'hands up', 'happy hardcore', 'hardtek'] as const
export type GenreId = (typeof GENRES)[number]

export type Voice = Exclude<LayerName, 'fx'>
export type Part = 'intro' | 'groove' | 'peak' | 'break' | 'build' | 'drop'

export interface Genre {
  /** Tempo range, for display. */
  bpm: string
  /** Fader offsets in dB: who is the star, who stays behind. */
  mix: Partial<Record<LayerName, number>>
  /** Size of the shared reverb, 0 is bone dry, 1 is a big hall. */
  hall: number
}

export interface Hap {
  value: Record<string, unknown>
  whole?: { begin: { valueOf(): number }; end: { valueOf(): number } }
  duration: { valueOf(): number }
  context: { locations?: { start: number; end: number }[]; onSchedule?: unknown; dominantSchedule?: boolean }
}

/** The parts of a Strudel Pattern that we touch. */
export interface Pattern {
  query(state: QueryState): Hap[]
  queryArc(begin: number, end: number, controls?: object): Hap[]
  orbit(n: number): Pattern
  late(cycles: number): Pattern
}
export interface QueryState {
  span: { begin: { valueOf(): number }; end: { valueOf(): number } }
}

export interface Clip {
  code: string
  pattern: Pattern
}
