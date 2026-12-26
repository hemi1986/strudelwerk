import { useRef } from 'react'
import type { Player } from '../engine/player'
import { useFrame } from './useFrame'

export function Scope({ player }: { player: Player }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const data = useRef(new Uint8Array(1024))
  useFrame(() => {
    const canvas = ref.current
    if (!canvas || !player.master) return
    const width = (canvas.width = canvas.clientWidth)
    const height = (canvas.height = canvas.clientHeight)
    const g = canvas.getContext('2d')!
    player.master.analyser.getByteFrequencyData(data.current)
    const bars = 96
    for (let i = 0; i < bars; i++) {
      const v = data.current[Math.floor(2 * 400 ** (i / bars))] / 255
      g.fillStyle = `hsl(${165 - v * 165} 90% ${25 + v * 40}%)`
      g.fillRect((i * width) / bars, height - v * height, width / bars - 2, v * height)
    }
  })
  return <canvas className="scope" ref={ref} />
}
