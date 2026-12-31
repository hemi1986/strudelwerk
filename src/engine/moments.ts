// "Keep that!": the last bars as a recording and as code.
import { toWav } from './dsp'
import { noteVerdict } from '../agent/pairs'
import { player } from './player'
import { LAYERS, type LayerName } from './types'

/** Whole bars, so the recording loops. */
const BARS = 8
/** So many stay at hand in the page. The files on disk stay anyway. */
const SHOWN = 3

export interface Moment { name: string; title: string; audio: string; code: string; saved: boolean }

/** Everything that plays, as one piece of Strudel. */
export function score(layers: Partial<Record<LayerName, string | null>>, bpm: number, about: string, guests: string[] = []) {
  return [
    `// ${about.replace(/\s+/g, ' ')}`,
    '// Written for strudelwerk. On strudel.cc its own sounds and helpers (hand, knob, .roll, .pad ...) are missing.',
    `setcpm(${+bpm.toFixed(2)}/4)`,
    ...LAYERS.flatMap((l) => (layers[l] ? [`${l}: ${layers[l]}`] : [])),
    ...(guests.length ? [['// The noises you made. Their sound is only in the recording.', ...guests.map((g) => `// ${g}`)].join('\n')] : []),
  ].join('\n\n') + '\n'
}

export class Moments {
  list: Moment[] = []
  busy = false
  message = ''
  tell: (event: string) => void = () => {}

  /** Takes the bar that is playing to its end, and the seven before it. */
  async keep() {
    if (this.busy || !player.running) return
    this.busy = true
    this.message = ''
    try {
      const { tape, barTimes, conductor } = player
      const now = player.time
      const heard = [...barTimes].filter(([, time]) => time <= now)
      const bar = heard.at(-1)?.[0]
      if (bar === undefined) return
      const { track } = conductor
      const from = barTimes.get(bar - BARS + 1) ?? heard[0][1]
      const code = score(
        Object.fromEntries(LAYERS.map((l) => [l, player.timeline.at(l, bar)?.code])), conductor.bpmAt(bar),
        `${track.title}, ${track.style}, ${track.key} ${track.mode}`, player.guestCode(bar),
      )
      // Until the bar is over. If the music is stopped before, that is the end.
      let to = Infinity
      while (tape.end < to) {
        if (to === Infinity) to = !player.running ? player.time : barTimes.get(bar + 1) ?? Infinity
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      const audio = toWav(tape.cut(from, to), player.context.sampleRate)
      const day = new Date()
      const two = (n: number) => String(n).padStart(2, '0')
      const stamp = `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())} ${[day.getHours(), day.getMinutes(), day.getSeconds()].map(two).join('.')}`
      const name = `${stamp} ${track.title.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60)}`.trim()
      const files = { wav: new Blob([audio], { type: 'audio/wav' }), strudel: new Blob([code], { type: 'text/plain' }) }
      const saved = (await Promise.all(Object.entries(files).map(([end, body]) =>
        fetch(`/moments/${encodeURIComponent(`${name}.${end}`)}`, { method: 'POST', headers: { 'x-dj': '1' }, body }).then((r) => r.ok, () => false),
      ))).every(Boolean)
      this.list = [{ name, title: track.title, audio: URL.createObjectURL(files.wav), code: URL.createObjectURL(files.strudel), saved }, ...this.list]
      for (const old of this.list.splice(SHOWN)) for (const url of [old.audio, old.code]) URL.revokeObjectURL(url)
      noteVerdict(track.title, 'kept')
      this.tell(`The human KEPT the moment around bar ${bar + 1} of "${track.title}" (${conductor.section}). They love it: remember what made it.`)
    } catch (e) {
      this.message = `That did not work: ${e instanceof Error ? e.message : e}`
    } finally {
      this.busy = false
    }
  }
}

export const moments = new Moments()
if (import.meta.env?.DEV && typeof window !== 'undefined') Object.assign(window, { moments })
