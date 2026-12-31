import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { player } from '../engine/player'
import { average, NEUTRAL, type Shape } from '../engine/shape'
import type { LayerName, Voice } from '../engine/types'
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
const one = new Float32Array(1024)

/** The voices the human has picked, or all of them. The pad follows the same choice. */
const chosen = (): LayerName[] => (player.focus.size ? [...player.focus] : VOICES)

/** Outline of one or more voices: their shape, with the sound itself running along the skin. */
function outline(voices: LayerName[], time: number) {
  const shape = average(voices.map((v) => player.shapes[v]))
  let loud = 0
  wave.fill(0)
  if (player.running && player.master) {
    for (const voice of voices) {
      player.master.wave(voice, one)
      for (let i = 0; i < wave.length; i++) wave[i] += one[i]
    }
    for (const v of wave) loud = Math.max(loud, Math.abs(v))
  }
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
  return { d: d + 'Z', loud, shape }
}

/**
 * Every voice as a living body, and the chosen ones as a big one. Grab its skin anywhere and bend
 * it, it stays as you leave it. Several voices bend by the same amount and keep their differences.
 */
export function Sound() {
  const [, follow] = useState('')
  const [, redraw] = useState(0)
  const bodies = useRef(new Map<string, SVGPathElement>())
  const grip = useRef<{ x: number; y: number; angle: number; scale: number; from: [LayerName, Shape][]; pull: [keyof Shape, number][] } | null>(null)
  const voices = chosen()
  const shape = average(voices.map((v) => player.shapes[v]))
  const snapshot = () => chosen().map((v): [LayerName, Shape] => [v, { ...player.shapes[v] }])
  const change = (from: [LayerName, Shape][], patch: (shape: Shape) => Partial<Shape>) => {
    for (const [v, was] of from) player.shape(v, patch(was))
    redraw((n) => n + 1)
  }
  const calm = (key: keyof Shape, v: number) => (SIDES.find((s) => s.key === key)!.in && Math.abs(v) < 0.05 ? 0 : v)

  useFrame(() => {
    const time = performance.now() / 1000
    follow([...player.focus].join())
    for (const [name, group] of [['all', VOICES], ...VOICES.map((v) => [v, [v]])] as [string, Voice[]][]) {
      const { d, loud } = outline(group, time)
      const small = bodies.current.get(name)
      small?.setAttribute('d', d)
      small?.setAttribute('fill-opacity', String(0.1 + Math.min(0.8, loud * 1.6)))
    }
    const { d, shape: { echo, ...bent } } = outline(chosen(), time)
    const wide = Math.max(0, bent.wide)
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
      x: e.clientX, y: e.clientY, angle, scale, from: snapshot(),
      pull: [[SIDES[side % 6].key, 1 - t], [SIDES[(side + 1) % 6].key, t]],
    }
  }
  const bend = (e: PointerEvent) => {
    if (!grip.current) return
    const { x, y, angle, scale, from, pull } = grip.current
    const out = (((e.clientX - x) * Math.sin(angle) - (e.clientY - y) * Math.cos(angle)) * scale) / REACH
    change(from, (was) => Object.fromEntries(pull.filter(([, w]) => w > 0).map(([key, w]) => [key, calm(key, was[key] + out * w)])))
  }
  const release = () => (grip.current = null)
  const nudge = (key: keyof Shape) => (e: KeyboardEvent) => {
    const step = { ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 }[e.key]
    if (!step) return
    e.preventDefault()
    change(snapshot(), (was) => ({ [key]: calm(key, was[key] + step) }))
  }

  const name = player.focus.size ? voices.join(' + ') : 'everything'
  return (
    <section className="sound" aria-label="Sound of the chosen voices">
      <div className="voices" role="group" aria-label="Voices for pad and body">
        <button aria-label="All voices" aria-pressed={!player.focus.size} onClick={() => { player.clearFocus(); redraw((n) => n + 1) }}>
          <svg viewBox="-130 -130 260 260" aria-hidden><path ref={keep('all')} /></svg>
          all
        </button>
        {VOICES.map((v) => (
          <button key={v} aria-label={`Choose ${v}`} aria-pressed={player.focus.has(v)} onClick={() => { player.toggleFocus(v); redraw((n) => n + 1) }}>
            <svg viewBox="-130 -130 260 260" aria-hidden><path ref={keep(v)} /></svg>
            {v}
          </button>
        ))}
      </div>
      <svg
        className="body" viewBox="-230 -152 460 304" role="group" aria-label={`Body of ${name}`}
        style={{ '--heat': `${Math.max(0, shape.buzz) * 100}%` } as React.CSSProperties}
        onPointerDown={grab} onPointerMove={bend} onPointerUp={release} onPointerCancel={release}
        onDoubleClick={() => change(snapshot(), () => NEUTRAL)}
      >
        <circle r={REST} className="rest" />
        {['echo3', 'echo2', 'echo1', 'left', 'right', 'skin'].map((name) => <path key={name} className={name} ref={keep(name)} />)}
        {SIDES.map(({ key, out, in: less }, i) => {
          const [x, y] = [Math.sin((i / 6) * TURN), -Math.cos((i / 6) * TURN)]
          const v = Math.abs(shape[key]) < 0.005 ? 0 : shape[key]
          const mixed = voices.some((o) => Math.abs(player.shapes[o][key] - shape[key]) > 0.01)
          return (
            <g
              key={key} className={v || mixed ? 'touched' : ''} role="slider" tabIndex={0} onKeyDown={nudge(key)}
              aria-label={out} aria-valuemin={less ? -100 : 0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}
            >
              <text x={x * 150} y={y * 141 + 4} textAnchor={Math.abs(x) < 0.1 ? 'middle' : x > 0 ? 'start' : 'end'}>
                {v < 0 ? less : out}{v || mixed ? ` ${mixed ? '~' : ''}${Math.round(Math.abs(v) * 100)}` : ''}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="hint">Bend the skin of <b>{name}</b>. It stays, double click lets it go.</p>
    </section>
  )
}
