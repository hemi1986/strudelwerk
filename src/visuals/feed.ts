import { chat } from '../chat/session'
import { player } from '../engine/player'
import { HIT } from '../engine/genres'
import type { Track } from '../engine/track'
import { LAYERS } from '../engine/types'
import { newestHit } from '../ui/beat'
import { BANDS, CHANNEL, VOICES, WAVE, type Frame } from './signal'
import { placeOf, type Place } from './voyage'

const page = Math.random().toString(36)
const bins = new Uint8Array(1024)
const sound = new Float32Array(1024)

/** Between two bins as well, the lows have too few of them for smooth hills. */
function loudAt(bin: number) {
  const low = Math.floor(bin)
  return bins[low] + (bins[low + 1] - bins[low]) * (bin - low)
}

/** The conductor plans a moment ahead. The picture must not change before the music does. */
let part = { section: '', title: '', place: { planet: 0, second: 0 } as Place }
let coming: { section: string; title: string; from: number } | null = null
function partAt(position: number, section: string, track: Track) {
  const { title } = track
  if (section === part.section && title === part.title) coming = null
  else if (coming?.section !== section || coming.title !== title) coming = { section, title, from: Math.round(position) }
  // A long wait means that the set started over.
  if (coming && (position >= coming.from || coming.from - position > 1)) part = { section, title, place: placeOf(track) }
  return part
}

function look(): Partial<Frame> {
  if (!player.running || !player.master) return { page, running: false }
  const { conductor, timeline, master, position, notes, time } = player
  master.analyser.getByteFrequencyData(bins)
  master.analyser.getFloatTimeDomainData(sound)
  const bar = Math.floor(position)
  // Starts where the wave rises through zero, so the picture stands still.
  let start = sound.findIndex((v, i) => i > 0 && i < sound.length - WAVE && v >= 0 && sound[i - 1] < 0)
  if (start < 0) start = 0
  const peak = sound.reduce((m, v) => Math.max(m, Math.abs(v)), 0.05)
  return {
    page,
    running: true,
    position,
    bpm: player.bpm,
    ...partAt(position, conductor.section, conductor.track),
    next: player.queue[0] ? placeOf(player.queue[0]) : null,
    vote: chat.vote,
    left: conductor.left,
    code: LAYERS.flatMap((layer) => {
      const code = timeline.at(layer, bar)?.code
      if (!code || code === HIT) return []
      const sounding = notes.filter((n) => n.layer === layer && n.code === code && n.from <= time && n.to >= time)
      return [{ layer, code, lit: sounding.flatMap((n) => n.locations.map(({ start, end }): [number, number] => [start, end])) }]
    }),
    charge: conductor.dropBar === null ? player.charge : 1,
    levels: Object.fromEntries(VOICES.map((v) => [v, master.thump(v)])) as Frame['levels'],
    hits: { kick: newestHit(notes, 'kick', time), perc: newestHit(notes, 'perc', time) },
    spectrum: Uint8Array.from({ length: BANDS }, (_, i) => loudAt(2 * 400 ** (i / BANDS))),
    wave: Uint8Array.from({ length: WAVE }, (_, i) => 128 + (sound[start + i] / peak) * 127),
  }
}

/**
 * Tells the screen what is playing. It only answers: without a screen it costs nothing, and
 * unlike timers and animation frames, messages also arrive when this window is covered.
 */
export function feedScreens() {
  const channel = new BroadcastChannel(CHANNEL)
  channel.onmessage = ({ data }) => data === 'now?' && channel.postMessage(look())
}
