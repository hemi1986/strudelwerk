export const LAYERS = ['kick', 'bass', 'lead', 'hats', 'perc', 'atmos', 'fx'] as const
export type LayerName = (typeof LAYERS)[number]

export const GENRES = ['ebm', 'techno', 'acid', 'industrial', 'hardstyle', 'gabber'] as const
export type GenreId = (typeof GENRES)[number]

export type Voice = Exclude<LayerName, 'fx'>
export type Part = 'intro' | 'groove' | 'peak' | 'break' | 'build' | 'drop'

export interface Genre {
  id: GenreId
  bpm: number
  /** Which layers sound in which part. The first part must already give the genre away. */
  form: Record<Part, Voice[]>
  /** Fader offsets in dB: who is the star, who stays behind. */
  mix: Partial<Record<LayerName, number>>
  /** Size of the shared reverb, 0 is bone dry, 1 is a big hall. */
  hall: number
  /** Interchangeable code variants per layer, simplest first. */
  layers: Record<Exclude<LayerName, 'fx'>, string[]>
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
}
export interface QueryState {
  span: { begin: { valueOf(): number }; end: { valueOf(): number } }
}

export interface Clip {
  code: string
  pattern: Pattern
}
