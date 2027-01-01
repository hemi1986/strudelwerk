import { useState } from 'react'
import { player } from '../engine/player'
import type { LayerName } from '../engine/types'
import { hum } from '../hum/session'
import { ROLE } from '../noise/ear'
import { noises } from '../noise/session'
import { CodeLayer } from './CodeLayer'
import { Microphone } from './HumDesk'
import { useFrame } from './useFrame'

function useNoises() {
  const [, redraw] = useState('')
  useFrame(() => redraw([noises.busy, noises.open, Math.round(noises.level * 10), noises.message, hum.busy, hum.inputs.length, player.running, Math.floor(player.position), ...noises.list.map((n) => n.id + n.code + n.from)].join()))
}

const failed = (e: unknown) => {
  noises.message = String(e instanceof Error ? e.message : e)
  noises.failed = true
}

/** A glass, a clap, a laugh. */
export function NoiseButton({ load }: { load: () => Promise<boolean> }) {
  useNoises()
  const start = async () => {
    if (await load()) await noises.record()
  }
  return (
    <button
      type="button" className={`mic noise ${noises.open ? 'live' : ''}`} disabled={noises.busy || hum.busy} style={{ '--loud': noises.level } as React.CSSProperties}
      onClick={() => start().catch(failed)} title="The music plays on. Wait for now!, then make any noise: a glass, a clap, a laugh. It joins the band"
    >
      {noises.open ? 'now!' : noises.busy ? 'wait …' : 'Noise'}
    </button>
  )
}

export function NoiseMessage() {
  useNoises()
  if (!noises.message) return null
  return <div className="hum">
    <p role={noises.failed ? 'alert' : 'status'}>{noises.message}</p>
    {noises.failed && hum.inputs.length > 0 && <Microphone />}
  </div>
}

/** The noises that play along with one voice, below its code. */
export function Guests({ layer }: { layer: LayerName }) {
  useNoises()
  return noises.list.filter((n) => ROLE[n.role].layer === layer).map((n) => {
    const left = player.running ? n.from - Math.floor(player.position) : 0
    return (
      <div className="guest" key={n.id}>
        <CodeLayer sounding={player} layer={layer} code={n.code} label="you" />
        <span>
          {left > 0 && <small>in {left}</small>}
          <button title="Click for another role" onClick={() => noises.turn(n).catch(failed)}>{n.role}</button>
          <button aria-label="Remove this noise" title="Remove" onClick={() => noises.drop(n)}>×</button>
        </span>
      </div>
    )
  })
}
