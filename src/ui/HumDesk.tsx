import { useEffect, useRef, useState } from 'react'
import { agent } from '../agent/link'
import { player } from '../engine/player'
import type { Lead } from '../engine/leads'
import { nameOf, type Step } from '../hum/ear'
import { add, move, stretch } from '../hum/edit'
import { hum, LENGTHS, VOICES, type Version } from '../hum/session'
import { noises } from '../noise/session'
import { useFrame } from './useFrame'

const FONT = 'ui-monospace, Menlo, monospace'

/** Before the take: what to do now, how long still, and which note you are humming. */
function drawCountIn(g: CanvasRenderingContext2D, w: number, h: number, left: number) {
  const counting = left <= 4
  const beat = Math.ceil(left)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  // Four fields fill up one by one, when the last is full it starts.
  for (let i = 0; i < 4; i++) {
    const x = (i * w) / 4 + 4
    g.fillStyle = '#151a18'
    g.fillRect(x, h - 24, w / 4 - 8, 16)
    g.fillStyle = i === 3 ? '#ff4d2e' : '#c6ff3d'
    g.fillRect(x, h - 24, (w / 4 - 8) * (counting ? Math.max(0, Math.min(1, 4 - left - i)) : 0), 16)
  }
  g.fillStyle = beat === 1 ? '#ff4d2e' : counting ? '#c6ff3d' : '#c9d4cf'
  g.font = counting ? `bold ${Math.round(80 + 35 * (left - Math.floor(left)))}px ${FONT}` : `19px ${FONT}`
  g.fillText(counting ? String(beat) : 'find your first note, the count comes next', w / 2, h / 2 - (counting ? 12 : 30))
  const voice = hum.live?.voice
  if (counting && voice == null) return
  g.fillStyle = '#5c6965'
  g.font = `15px ${FONT}`
  g.fillText(voice != null ? `you: ${nameOf(Math.round(voice))}` : 'I hear nothing yet', counting ? w - 60 : w / 2, counting ? 20 : h / 2 + 6)
}

/** Lowest pitch and how many semitones fit in. */
interface View { low: number; range: number }
/** What the hand is doing to the notes right now. */
interface Grab { take: number; base: Step[]; index: number; end: boolean; x: number; y: number; view: View; steps: Step[] | null }

function viewOf(blocks: Step[], voice: number[], room: number): View | null {
  const all = [...blocks.map((s) => s.midi), ...voice].sort((a, b) => a - b)
  if (!all.length) return null
  // Without the few frames where the pitch was misread, but never without a note.
  const low = Math.min(all[Math.floor(all.length * 0.03)], ...blocks.map((s) => s.midi)) - room
  const high = Math.max(all[Math.ceil(all.length * 0.97) - 1], ...blocks.map((s) => s.midi)) + room
  return { low, range: Math.max(12, high - low) }
}
const heardOf = (take: typeof hum.take) => (take?.frames ?? []).filter((f) => f.midi !== null && f.level > 0.003)
/** Folded out there is room above and below to pull notes to. */
const tuneView = () => viewOf(hum.steps, heardOf(hum.take).map((f) => f.midi! + hum.take!.lift), 4)!

function draw(canvas: HTMLCanvasElement, grab?: Grab | null) {
  const g = canvas.getContext('2d')!
  const { clientWidth: w, clientHeight: h } = canvas
  const dpr = devicePixelRatio
  const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)]
  if (canvas.width !== pw || canvas.height !== ph) Object.assign(canvas, { width: pw, height: ph })
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.clearRect(0, 0, w, h)
  const { live, take } = hum
  if (live && hum.heard < live.bar) return drawCountIn(g, w, h, (live.bar - hum.heard) * 4)
  const bars = live?.bars ?? take?.bars ?? hum.bars
  for (let i = 0; i <= bars * 4; i++) {
    g.fillStyle = i % 4 ? '#151a18' : '#2a332f'
    g.fillRect((i / bars / 4) * w, 0, 1, h)
  }
  const bpm = live ? player.bpm : take?.bpm ?? 120
  const lift = live ? 0 : take?.lift ?? 0
  const voice = live ? live.points.filter((f) => f.midi !== null && f.level > 0.003) : heardOf(take)
  const blocks = live ? [] : grab?.steps ?? hum.steps
  // While a note is held the picture must not move under the hand.
  const view = grab?.view ?? viewOf(blocks, voice.map((f) => f.midi! + lift), !live && h > 100 ? 4 : 2)
  if (view) {
    const { low, range } = view
    const y = (midi: number) => h - ((midi - low) / range) * h
    const at = live ? null : hum.cursor
    for (const s of blocks) {
      g.fillStyle = at !== null && at >= s.at && at < s.at + s.len ? '#c6ff3d' : '#55702a'
      g.fillRect((s.at / bars / 16) * w + 1, y(s.midi + 0.5), (s.len / bars / 16) * w - 2, h / range)
    }
    const held = grab?.steps && grab.steps.find((s) => !grab.base.includes(s) && (grab.end ? s.at === grab.base[grab.index].at : !grab.base.some((b, i) => i !== grab.index && b.at === s.at)))
    if (held) {
      g.fillStyle = '#fff'
      g.fillRect((held.at / bars / 16) * w + 1, y(held.midi + 0.5), (held.len / bars / 16) * w - 2, h / range)
      g.font = `13px ${FONT}`
      g.textAlign = held.at > bars * 14 ? 'right' : 'left'
      g.textBaseline = 'bottom'
      g.fillText(nameOf(held.midi), (held.at / bars / 16) * w + 2, Math.max(14, y(held.midi + 0.5) - 3))
    }
    // Folded up there is only room for one of them: the voice if it plays, else the notes.
    const small = !live && h < 100 && hum.version !== 'voice'
    g.fillStyle = live ? '#ff4d2e' : small ? '#ffffff55' : '#fff'
    const size = live ? 4 : small ? 1 : 2
    for (const f of voice) g.fillRect((((f.t - hum.delay / 1000) * bpm) / 240 / bars) * w, y(f.midi! + lift) - size / 2, size, size)
    if (at !== null) g.fillRect((at / bars / 16) * w, 0, 1, h)
  }
  if (live) {
    g.fillStyle = '#fff'
    g.fillRect(((hum.heard - live.bar) / bars) * w, 0, 1, h)
  }
}

const failed = (e: unknown) => {
  hum.message = String(e instanceof Error ? e.message : e)
  hum.failed = true
}

/** Re-renders when something about the tune changed that React does not know of. */
function useHum() {
  const [, redraw] = useState('')
  useFrame(() => {
    const { live, take } = hum
    redraw([live && Math.max(0, Math.ceil((live.bar - hum.heard) * 4)), hum.busy, hum.message, take?.id, take?.past.length, hum.version, hum.sound, hum.dj, Boolean(take?.polished), hum.playing, hum.waiting, hum.unanswered, hum.delay, hum.inputs.length, player.running, agent.present, agent.quiet < 240].join())
  })
}

export const Microphone = () => (
  <label>microphone <select defaultValue={hum.device} onChange={(e) => (hum.device = e.target.value)}><option value="">default</option>{hum.inputs.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
)

/** The button beside the Zuruf: type it or hum it. */
export function HumButton({ load }: { load: () => Promise<boolean> }) {
  useHum()
  const start = async () => {
    if (noises.busy) return
    if (hum.busy || (await load())) await hum.start()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.target !== document.body) return
      // Otherwise the page scrolls away.
      e.preventDefault()
      if (!e.repeat) start().catch(failed)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  const { live } = hum
  const left = live ? Math.ceil((live.bar - hum.heard) * 4) : 0
  return (
    <>
      <button type="button" className={`mic ${live && left <= 0 ? 'live' : ''}`} onClick={() => start().catch(failed)} title="Space. Once more during the count to stop">
        {!hum.busy ? 'Hum' : !live ? '…' : left > 4 ? 'stop' : left > 0 ? left : 'hum!'}
      </button>
      <select aria-label="Length of the tune" defaultValue={hum.bars} disabled={hum.busy} onChange={(e) => (hum.bars = Number(e.target.value))}>
        {LENGTHS.map((n) => <option key={n} value={n}>{n} bars</option>)}
      </select>
      {!player.running && (
        <select aria-label="Tempo of the drums" defaultValue={hum.bpm} onChange={(e) => (hum.bpm = Number(e.target.value))}>
          {[90, 100, 110, 120, 126, 132, 138, 145, 155, 170].map((n) => <option key={n} value={n}>{n} bpm</option>)}
        </select>
      )}
    </>
  )
}

export function HumMessage() {
  useHum()
  if (!hum.message) return null
  return <div className="hum">
    <p role={hum.failed ? 'alert' : 'status'}>{hum.message}</p>
    {hum.failed && hum.inputs.length > 0 && <Microphone />}
  </div>
}

/** Takes the stage while you count in and sing. */
export function HumStage() {
  useHum()
  const canvas = useRef<HTMLCanvasElement>(null)
  useFrame(() => canvas.current && draw(canvas.current))
  return hum.live && <canvas className="humming" ref={canvas} aria-label="Count in, then your voice" />
}

const VERSIONS: [Version, string][] = [['voice', 'my voice'], ['mine', 'mine'], ['dj', ''], ['off', 'off']]

/** The notes, big enough to grab. */
function Notes() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const grab = useRef<Grab | null>(null)
  useFrame(() => canvas.current && draw(canvas.current, grab.current))

  /** What lies under the pointer. `end` is the handle at the right edge of a note. */
  const under = (e: { clientX: number; clientY: number }) => {
    const { left, top, width, height } = canvas.current!.getBoundingClientRect()
    const view = grab.current?.view ?? tuneView()
    const step = width / hum.take!.bars / 16
    const [x, y] = [e.clientX - left, e.clientY - top]
    const line = height / view.range
    const at = x / step
    const midi = view.low + (height - y) / line
    const index = hum.steps.findIndex((s) => at >= s.at && at < s.at + s.len && Math.abs(midi - s.midi) * line < Math.max(line / 2, 9))
    const s = hum.steps[index]
    return { view, step, line, at, midi, index, end: Boolean(s) && (s.at + s.len) * step - x < Math.min(10, (s.len * step) / 3) }
  }
  const onMove = (e: React.PointerEvent) => {
    const { take } = hum
    const g = grab.current
    if (!take) return
    if (!g) {
      const { index, end } = under(e)
      canvas.current!.style.cursor = index < 0 ? 'default' : end ? 'ew-resize' : 'grab'
      return
    }
    // A click that trembles is no move.
    if (!g.steps && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return
    const { step, line } = under(e)
    const at = Math.round((e.clientX - g.x) / step)
    const steps = g.end
      ? stretch(g.base, g.index, g.base[g.index].len + at, take.bars)
      : move(g.base, g.index, { at, midi: Math.round((g.y - e.clientY) / line) }, take.bars, take.scale)
    // Where another note begins there is no place, it waits at the last one.
    g.steps = steps ?? g.steps ?? g.base
  }
  const letGo = () => {
    const g = grab.current
    grab.current = null
    if (g?.steps && g.take === hum.take?.id && JSON.stringify(g.steps) !== JSON.stringify(g.base)) hum.edit(g.steps).catch(failed)
  }
  return (
    <canvas
      ref={canvas} className={`notes ${hum.version}`} role="img" aria-label="Your notes. Drag to move them, drag the right edge for the length, double click removes or adds one"
      onPointerDown={(e) => {
        const { index, end, view } = under(e)
        if (index < 0 || e.button) return
        e.currentTarget.setPointerCapture(e.pointerId)
        grab.current = { take: hum.take!.id, base: hum.steps, index, end, x: e.clientX, y: e.clientY, view, steps: null }
      }}
      onPointerMove={onMove} onPointerUp={letGo} onPointerCancel={() => (grab.current = null)}
      onDoubleClick={(e) => {
        const { index, at, midi } = under(e)
        const { bars, scale } = hum.take!
        const steps = index < 0 ? add(hum.steps, Math.floor(at), midi, bars, scale) : hum.steps.filter((_, i) => i !== index)
        if (steps) hum.edit(steps).catch(failed)
      }}
    />
  )
}

/** The hummed tune, below the lead it plays on. */
export function Tune() {
  useHum()
  const [open, setOpen] = useState(false)
  const [leash, setLeash] = useState(hum.leash)
  const canvas = useRef<HTMLCanvasElement>(null)
  useFrame(() => canvas.current && draw(canvas.current))
  const undo = () => hum.undo().catch(failed)
  const step = (by: number) => hum.stepSound(by).catch(failed)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === 'z' && hum.playing && !hum.live && !(e.target as Element).closest('input:not([type=range]), textarea')) {
        e.preventDefault()
        return undo()
      }
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!by || e.metaKey || e.altKey || e.ctrlKey || !hum.playing || hum.live) return
      // Sliders and text have their own use for the arrows.
      if ((e.target as Element).closest('input, textarea, [role=slider], select:not(.tune select)')) return
      e.preventDefault()
      step(by)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  const { take, version } = hum
  if (!take || !hum.playing || hum.live) return null
  const pull = () => hum.setLeash(leash).catch(failed)
  return (
    <section className={`hum tune ${open ? 'open' : ''}`} aria-label="Your tune">
      {open ? <Notes /> : <button className="notes" title="Edit the notes" onClick={() => setOpen(true)}><canvas ref={canvas} className={version} /></button>}
      {open && (
        <div className="row">
          <small>Drag a note, or its right edge for the length. Double click removes one or adds one.</small>
          <button onClick={undo} disabled={!take.past.length} title="Cmd+Z">undo</button>
          <button onClick={() => setOpen(false)}>done</button>
        </div>
      )}
      <div className="row">
        <span role="group" aria-label="Whose version">
          {VERSIONS.map(([v, name]) => (
            <button key={v} aria-pressed={version === v} className={v === 'dj' && hum.waiting ? 'asked' : ''} onClick={() => hum.choose(v).catch(failed)}>{name || `${hum.dj}'s`}</button>
          ))}
        </span>
        <span title="Arrow keys left and right">
          <button className="step" aria-label="Previous sound" onClick={() => step(-1)}>←</button> <select aria-label="Sound of your tune" value={hum.sound} onChange={(e) => hum.setSound(e.target.value as Lead).catch(failed)}>{VOICES.map((v) => <option key={v}>{v}</option>)}</select>{' '}
          <button className="step" aria-label="Next sound" onClick={() => step(1)}>→</button>
        </span>
        <label title="How far the DJ may change your tune">
          {hum.dj} may <input type="range" min={0} max={1} step={0.01} value={leash} onChange={(e) => setLeash(Number(e.target.value))} onPointerUp={pull} onKeyUp={pull} /> {hum.ruleAt(leash).name}
        </label>
      </div>
      {hum.waiting && <small>{agent.present && !hum.unanswered ? `${hum.dj} is working on it …` : agent.present && agent.quiet < 240 ? `${hum.dj} is still thinking, your tune is waiting …` : <b>No DJ is listening. Tell your coding agent in the project folder: be the DJ. Your tune is waiting.</b>}</small>}
      {open && (
        <div className="row">
          <label>my delay <input type="range" min={-150} max={300} step={5} key={hum.delay} defaultValue={hum.delay} onPointerUp={(e) => hum.setDelay(Number(e.currentTarget.value)).catch(failed)} onKeyUp={(e) => hum.setDelay(Number(e.currentTarget.value)).catch(failed)} /> {hum.delay} ms</label>
          <Microphone />
        </div>
      )}
    </section>
  )
}
