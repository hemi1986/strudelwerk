import { memo, useRef } from 'react'
import type { Player } from '../engine/player'
import type { LayerName } from '../engine/types'
import { useFrame } from './useFrame'

interface Props {
  player: Player
  layer: LayerName
  code: string | null
  /** What stands in front, if not the name of the layer. */
  label?: string
}

/** One layer's running code. Characters light up while the notes they produced sound. */
export const CodeLayer = memo(function CodeLayer({ player, layer, code, label = layer }: Props) {
  const pre = useRef<HTMLPreElement>(null)
  const lit = useRef(new Set<number>())

  useFrame(() => {
    const now = new Set<number>()
    const t = player.time
    for (const n of player.notes) {
      if (n.layer !== layer || n.code !== code || n.from > t || n.to < t) continue
      for (const { start, end } of n.locations) for (let i = start; i < end; i++) now.add(i)
    }
    const chars = pre.current?.children
    if (!chars) return
    for (const i of lit.current) if (!now.has(i)) chars[i]?.classList.remove('on')
    for (const i of now) if (!lit.current.has(i)) chars[i]?.classList.add('on')
    lit.current = now
  })

  return (
    <section className={`layer ${code ? '' : 'mute'}`} data-layer={layer}>
      <b>{label}</b>
      <pre ref={pre} key={code}>
        {code ? [...code].map((c, i) => <span key={i}>{c}</span>) : '// –'}
      </pre>
    </section>
  )
})
