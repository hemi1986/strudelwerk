import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { EFFECTS, type EffectId, type Sector } from '../engine/effects'
import { player } from '../engine/player'
import { agent } from '../agent/link'
import { useFrame } from './useFrame'

const R = 130
const point = (turn: number, r: number) => [Math.sin(turn * 2 * Math.PI) * r, -Math.cos(turn * 2 * Math.PI) * r] as const

/** Eight effects around a ring. The rim itself winds up a drop. */
export function Pad({ sectors }: { sectors: Sector[] }) {
  const origin = useRef<[number, number] | null>(null)
  const hand = useRef<[number, number]>([0, 0])
  const wasPending = useRef(false)
  const [, tick] = useState(0)
  const [, follow] = useState('')

  useEffect(() => {
    player.sectors = sectors
  }, [sectors])

  useFrame(() => {
    if (origin.current) player.hold(...hand.current)
    // Also redraws while a drop is pending, and once more when it has landed.
    const pending = player.conductor?.dropBar != null
    if (origin.current || pending || wasPending.current) tick((n) => n + 1)
    wasPending.current = pending
    follow([...player.focus].join())
  })

  const move = (e: PointerEvent) => {
    if (!origin.current) return
    const x = (e.clientX - origin.current[0]) / R
    const y = (e.clientY - origin.current[1]) / R
    const k = 1 / Math.max(1, Math.hypot(x, y))
    hand.current = [x * k, y * k]
  }
  const release = () => {
    if (!origin.current) return
    origin.current = null
    hand.current = [0, 0]
    const bar = player.letGo()
    if (bar !== null) agent.tell(`DROP fired, lands on bar ${bar}`)
    tick((n) => n + 1)
  }

  const { amounts, charge, loaded, focus } = player
  const armed = player.running && player.conductor.dropBar !== null
  const [x, y] = hand.current
  const held = Object.entries(amounts).sort((a, b) => b[1] - a[1]) as [EffectId, number][]
  const nameOf = (id: EffectId) => sectors.find((s) => s.effect === id)?.label ?? id
  const target = focus.size ? [...focus].join(' + ') : 'everything'

  const hint = armed
    ? `Drop on bar ${player.conductor.dropBar! + 1}`
    : loaded
      ? `Drop charged, ${Math.round(charge * 100)}%. Let go!`
      : held.length
        ? EFFECTS[held[0][0]]
        : 'Drag for effects. Hold at the rim to charge a drop.'

  return (
    <div className={`pad ${armed ? 'armed' : loaded ? 'loaded' : ''}`}>
      <svg viewBox="-230 -175 460 350" aria-hidden>
        <circle r={R} className="rim" />
        <circle r={R} className="charge" pathLength={1} strokeDasharray={`${armed ? 1 : charge} 1`} transform="rotate(-90)" />
        {sectors.map((s, i) => {
          const turn = i / sectors.length
          const amount = amounts[s.effect] ?? 0
          const [lx, ly] = point(turn, R + 20)
          const [ax, ay] = point(turn, 58)
          const [bx, by] = point(turn, 58 + (R - 64) * amount)
          const anchor = Math.abs(lx) < 20 ? 'middle' : lx > 0 ? 'start' : 'end'
          return (
            <g key={i} className={amount > 0.05 ? 'active' : ''}>
              <line x1={ax} y1={ay} x2={point(turn, R - 6)[0]} y2={point(turn, R - 6)[1]} className="track" />
              <line x1={ax} y1={ay} x2={bx} y2={by} className="level" />
              <text x={Math.abs(lx) < 20 ? 0 : lx - Math.sign(lx) * 8} y={ly + 4} textAnchor={anchor}>{s.label}</text>
            </g>
          )
        })}
      </svg>
      <button
        aria-label="Effect pad"
        style={{ transform: `translate(${x * R}px, ${y * R}px)` }}
        onPointerDown={(e) => {
          if (!player.running) return
          e.currentTarget.setPointerCapture(e.pointerId)
          origin.current = [e.clientX, e.clientY]
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {armed ? 'DROP' : held.length ? `${Math.round(held[0][1] * 100)}` : ''}
      </button>
      <p className="hint">
        <b>{held.length ? held.slice(0, 2).map(([id]) => nameOf(id)).join(' + ') : 'Pad'}</b> on {target}
        <br />
        {hint}
      </p>
    </div>
  )
}
