// The shape of a track. Written by the composer or by the agent, played by the conductor.
import type { GenreId, LayerName, Part, Voice } from './types'

/** The parts a track is made of, and the layer that plays them. Every one is a line of Strudel code. */
export const VOICE_OF = {
  /** Main kick, variation, and the last bar of a phrase. */
  kick: 'kick', kick2: 'kick', fill: 'kick',
  bass: 'bass', bass2: 'bass',
  /** The tune, the tune bigger, the other lead, the tune as the break plays it. */
  hook: 'lead', hook2: 'lead', riff: 'lead', soft: 'lead',
  chords: 'atmos', texture: 'atmos',
  /** Backbeat, backbeat with more around it, the roll of a build. */
  clap: 'perc', perc: 'perc', roll: 'perc',
  hats: 'hats', ride: 'hats',
} as const satisfies Record<string, Voice>
export type Slot = keyof typeof VOICE_OF

/** Bars per scene. */
export const SCENE = 8

export interface Scene {
  section: Part
  layers: Partial<Record<Voice, Slot>>
  /** The kick's last bar: a fill, or silence. */
  end?: 'fill' | 'hole'
  /** Four bars of rising noise at the end. */
  riser?: boolean
}
export interface Track {
  title: string
  /** The demo genre it belongs to, or null if the agent came up with the style. */
  genre: GenreId | null
  style: string
  key: string
  mode: string
  bpm: number
  chords: string[]
  parts: Partial<Record<Slot, string>>
  scenes: Scene[]
  /** Fader offsets in dB and reverb size, if they differ from the demo genre's. */
  mix?: Partial<Record<LayerName, number>>
  hall?: number
}
