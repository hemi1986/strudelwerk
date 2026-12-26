import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { player } from '../engine/player'
import { NEUTRAL, type Shape } from '../engine/shape'
import type { Voice } from '../engine/types'
import { useFrame } from './useFrame'

const VOICES: Voice[] = ['lead', 'bass', 'kick', 'hats', 'perc', 'atmos']
/** Clockwise from the top. Pulling the skin out there gives more, pushing it in gives less. */
const SIDES: { key: keyof Shape; out: string; in?: string }[] = [
  { key: 'buzz', out: 'Buzz saw', in: 'soft' },
  { key: 'tone', out: 'Open', in: 'dark' },
  { key: 'length', out: 'Long', in: 'short' },
  { key: 'echo', out: 'Echo' },
  { key: 'wide', out: 'Wide', in: 'mono' },
  { key: 'level', out: 'Loud', in: 'off' },
]
const REST = 72
const REACH = 54
const POINTS = 192
const TURN = 2 * Math.PI

const wave = new Float32Array(1024)

/** Outline of a voice: its shape, with the sound itself running along the skin. */
function outline(voice: Voice, time: number) {
  const shape = player.shapes[voice]
  let loud = 0
  if (player.running && player.master) {
    player.master.wave(voice, wave)
    for (const v of wave) loud = Math.max(loud, Math.abs(v))
  } else wave.fill(0)
  let d = ''
  for (let i = 0; i < POINTS; i++) {
    const turn = i / POINTS
    const at = turn * SIDES.length
    const side = Math.floor(at)
    const mix = (1 - Math.cos((at - side) * Math.PI)) / 2
    const value = shape[SIDES[side].key] * (1 - mix) + shape[SIDES[(side + 1) % SIDES.length].key] * mix
    // There and back again, so the wave closes without a jump.
    const sample = wave[Math.round(Math.abs(1 - 2 * turn) * 700)]
    // Buzz grows the teeth of a saw blade, and the blade turns.
    const tooth = (turn * 32 + time * 1.5) % 1
    const r = REST + value * REACH + Math.max(-16, Math.min(16, sample * 60)) * (1 + Math.min(0, shape.buzz) * 0.7) + Math.max(0, shape.buzz) * (11 + loud * 16) * (tooth - 0.5)
    d += `${i ? 'L' : 'M'}${(Math.sin(turn * TURN) * r).toFixed(1)} ${(-Math.cos(turn * TURN) * r).toFixed(1)}`
  }
  return { d: d + 'Z', loud }
}

/** Every voice as a living body. Grab its skin anywhere and bend it, it stays as you leave it. */
export function Sound() {
  const [voice, setVoice] = useState<Voice>('lead')
  const [, redraw] = useState(0)
  const bodies = useRef(new Map<string, SVGPathElement>())
  const grip = useRef<{ x: number; y: number; angle: number; scale: number; from: Shape; pull: [keyof Shape, number][] } | null>(null)
  const shape = player.shapes[voice]
  const change = (patch: Partial<Shape>) => {
    player.shape(voice, patch)
    redraw((n) => n + 1)
  }
  const calm = (key: keyof Shape, v: number) => (SIDES.find((s) => s.key === key)!.in && Math.abs(v) < 0.05 ? 0 : v)

  useFrame(() => {
    const time = performance.now() / 1000
    for (const v of VOICES) {
      const { d, loud } = outline(v, time)
      const small = bodies.current.get(v)
      small?.setAttribute('d', d)
      small?.setAttribute('fill-opacity', String(0.1 + Math.min(0.8, loud * 1.6)))
      if (v !== voice) continue
      const { echo } = player.shapes[v]
      const wide = Math.max(0, player.shapes[v].wide)
      const draw = (name: string, transform: string, opacity: number) => {
        const path = bodies.current.get(name)
        path?.setAttribute('d', d)
        path?.setAttribute('transform', transform)
        path?.setAttribute('opacity', String(opacity))
      }
      draw('skin', '', 1)
      draw('left', `translate(${-wide * 16} 0)`, wide * 0.7)
      draw('right', `translate(${wide * 16} 0)`, wide * 0.7)
      for (const n of [1, 2, 3]) draw(`echo${n}`, `scale(${1 + n * 0.09 * echo})`, (echo * 0.6) / n)
    }
  })

  const keep = (name: string) => (path: SVGPathElement | null) => {
    if (path) bodies.current.set(name, path)
    else bodies.current.delete(name)
  }

  const grab = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const scale = 460 / box.width
    const x = (e.clientX - box.left - box.width / 2) * scale
    const y = (e.clientY - box.top - box.height / 2) * scale
    const angle = Math.atan2(x, -y)
    const at = (((angle / TURN) + 1) % 1) * SIDES.length
    const side = Math.floor(at)
    // Between two sides both give way, close to one only that one.
    const t = Math.max(0, Math.min(1, (at - side - 0.2) / 0.6))
    e.currentTarget.setPointerCapture(e.pointerId)
    grip.current = {
      x: e.clientX, y: e.clientY, angle, scale, from: { ...shape },
      pull: [[SIDES[side % 6].key, 1 - t], [SIDES[(side + 1) % 6].key, t]],
    }
  }
  const bend = (e: PointerEvent) => {
    if (!grip.current) return
    const { x, y, angle, scale, from, pull } = grip.current
    const out = (((e.clientX - x) * Math.sin(angle) - (e.clientY - y) * Math.cos(angle)) * scale) / REACH
    change(Object.fromEntries(pull.filter(([, w]) => w > 0).map(([key, w]) => [key, calm(key, from[key] + out * w)])))
  }
  const release = () => (grip.current = null)
  const nudge = (key: keyof Shape) => (e: KeyboardEvent) => {
    const step = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 }[e.key]
    if (!step) return
    e.preventDefault()
    change({ [key]: calm(key, shape[key] + step) })
  }

  return (
    <section className="sound" aria-label="Sound of one voice">
      <div className="voices" role="group" aria-label="Voice">
        {VOICES.map((v) => (
          <button key={v} aria-label={`Shape ${v}`} aria-pressed={v === voice} onClick={() => setVoice(v)}>
            <svg viewBox="-130 -130 260 260" aria-hidden><path ref={keep(v)} /></svg>
            {v}
          </button>
        ))}
      </div>
      <svg
        className="body" viewBox="-230 -152 460 304" role="group" aria-label={`Body of ${voice}`}
        style={{ '--heat': `${Math.max(0, shape.buzz) * 100}%` } as React.CSSProperties}
        onPointerDown={grab} onPointerMove={bend} onPointerUp={release} onPointerCancel={release}
        onDoubleClick={() => change(NEUTRAL)}
      >
        <circle r={REST} className="rest" />
        {['echo3', 'echo2', 'echo1', 'left', 'right', 'skin'].map((name) => <path key={name} className={name} ref={keep(name)} />)}
        {SIDES.map(({ key, out, in: less }, i) => {
          const [x, y] = [Math.sin((i / 6) * TURN), -Math.cos((i / 6) * TURN)]
          const v = shape[key]
          return (
            <g
              key={key} className={v ? 'touched' : ''} role="slider" tabIndex={0} onKeyDown={nudge(key)}
              aria-label={out} aria-valuemin={less ? -100 : 0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}
            >
              <text x={x * 150} y={y * 141 + 4} textAnchor={Math.abs(x) < 0.1 ? 'middle' : x > 0 ? 'start' : 'end'}>
                {v < 0 ? less : out}{v ? ` ${Math.round(Math.abs(v) * 100)}` : ''}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="hint">Grab the skin of <b>{voice}</b> and bend it. It stays. Double click lets it go.</p>
    </section>
  )
}
