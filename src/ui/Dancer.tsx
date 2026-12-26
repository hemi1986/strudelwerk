import { useRef } from 'react'
import { player } from '../engine/player'
import { HitFinder } from './beat'
import { useFrame } from './useFrame'

const MOVES = ['bounce', 'lean', 'bang', 'spin'] as const
const ORANGE = '#d97757'
const LEGS = [-32, -18, 10, 24]
const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Claude on the dance floor. It hears the sound itself, not the clock: no kick, no jump. */
export function Dancer() {
  const root = useRef<SVGSVGElement>(null)
  const s = useRef({ kick: new HitFinder(), clap: new HitFinder(), hits: 0, hitAt: -9, clapAt: -9, bass: 0, hats: 0, before: 0, note: 0 })

  useFrame(() => {
    const svg = root.current
    if (!svg) return
    const now = performance.now() / 1000
    const d = s.current
    const passed = Math.min(0.1, now - d.before)
    d.before = now
    const set = (part: string, transform: string) => svg.querySelector(`[data-p=${part}]`)?.setAttribute('transform', transform)
    const awake = player.running && Boolean(player.master)
    const section = awake ? player.conductor.section : ''
    const beat = awake ? 60 / player.bpm : 0.5
    if (awake) {
      const level = player.master.thump('kick')
      const heard = d.kick.hear(level, now)
      // Single kicks say exactly when they hit. Inside a loop only listening helps.
      const singles = player.notes.filter((n) => n.layer === 'kick' && !n.slice && n.from <= player.time && player.time - n.from < 0.5)
      const newest = Math.max(0, ...singles.map((n) => n.from))
      const struck = newest > d.note + 0.03 && level > 0.01
      if (struck || newest < d.note - 0.03) d.note = newest || d.note
      if (singles.length ? struck : heard) {
        d.hits++
        d.hitAt = now
      }
      if (d.clap.hear(player.master.thump('perc'), now)) d.clapAt = now
      const follow = (old: number, level: number) => Math.max(level, old * Math.exp(-passed * 9))
      d.bass = follow(d.bass, Math.min(1, player.master.thump('bass') * 5))
      d.hats = follow(d.hats, Math.min(1, player.master.thump('hats') * 14))
    }
    const since = now - d.hitAt
    const dancing = awake && since < beat * 2.6
    const wild = section === 'drop' || section === 'peak'
    const side = d.hits % 2 ? 1 : -1
    // Lands when the next kick is due and is squashed by the kick that really comes.
    const air = dancing && since < beat ? Math.sin((since / beat) * Math.PI) : 0
    const hit = dancing ? Math.exp(-since * 11) : 0
    const clap = awake ? Math.exp(-(now - d.clapAt) * 7) : 0
    const move = MOVES[Math.floor(d.hits / 16) % MOVES.length]

    let [x, y, turn, wide, tall] = [0, 0, 0, 1, 1]
    if (!awake) tall = 1 + Math.sin(now * 1.6) * 0.03
    else if (!dancing) {
      // A break: sways along, and shakes when the build winds up.
      turn = Math.sin((player.position * TAU) / 2) * 7
      if (section === 'build') x = Math.sin(now * 70) * 2.5
    } else {
      const power = wild ? 1 : 0.6
      y = -air * 30 * power
      tall = 1 - hit * 0.36 * power + air * 0.08
      wide = 1 + hit * 0.26 * power - air * 0.05
      if (move === 'lean') { x = side * air * 14; turn = side * air * 16 * power }
      if (move === 'bang') turn = side * 5 + hit * 18
      if (move === 'spin' && d.hits % 4 === 0) wide *= Math.cos(Math.min(1, since / beat) * TAU)
    }
    if (calm.matches) [x, y, turn, wide, tall] = [0, y * 0.12, 0, 1, 1]
    // Strolls along the front of the stage while it dances, 32 bars there and back.
    const stroll = awake && !calm.matches ? Math.sin((player.position * TAU) / 32) * 0.5 + 0.5 : 0.5
    svg.style.transform = `translateX(${stroll * (innerWidth * 0.42)}px)`
    svg.dataset.hits = String(d.hits)
    svg.dataset.mood = !awake ? 'asleep' : !dancing ? 'dreaming' : wild ? 'wild' : 'dancing'

    set('all', `translate(${x} ${y}) rotate(${turn}) scale(${wide} ${tall})`)
    const wave = calm.matches ? 0 : Math.max(clap * 100, dancing ? air * 55 : 0)
    const shiver = d.hats * 14 * Math.sin(now * 45)
    const only = move === 'lean' && clap < 0.3
    set('left', `rotate(${only && side > 0 ? 0 : wave + shiver} -34 -42)`)
    set('right', `rotate(${only && side < 0 ? 0 : -wave - shiver} 34 -42)`)
    LEGS.forEach((_, i) => set(`leg${i}`, `translate(0 ${dancing && (i % 2 ? 1 : -1) === side ? -air * 7 : -d.bass * 2})`))
    set('shadow', `scale(${1 + y / 60} 1)`)
  })

  return (
    <svg ref={root} className="dancer" viewBox="-70 -118 140 122" role="img" aria-label="Claude, dancing">
      <g data-p="shadow"><ellipse cy={0} rx={44} ry={3.5} fill="#000" opacity={0.6} /></g>
      <g data-p="all" fill={ORANGE} shapeRendering="geometricPrecision">
        {LEGS.map((x, i) => <rect key={x} data-p={`leg${i}`} x={x} y={-18} width={8} height={18} />)}
        <rect data-p="left" x={-50} y={-49} width={16} height={14} />
        <rect data-p="right" x={34} y={-49} width={16} height={14} />
        <rect x={-36} y={-68} width={72} height={52} />
        <g className="eyes" fill="#101010"><rect x={-22} y={-54} width={7} height={13} /><rect x={15} y={-54} width={7} height={13} /></g>
        <g className="shut" fill="#101010"><rect x={-24} y={-46} width={11} height={3} /><rect x={13} y={-46} width={11} height={3} /></g>
        <g className="shades" fill="#101010"><rect x={-36} y={-56} width={72} height={4} /><rect x={-27} y={-56} width={21} height={14} /><rect x={6} y={-56} width={21} height={14} /><g fill="#c6ff3d"><rect x={-23} y={-52} width={6} height={3} /><rect x={10} y={-52} width={6} height={3} /></g></g>
      </g>
      <text className="zzz" x={40} y={-76}>z z</text>
    </svg>
  )
}
const TAU = 2 * Math.PI
