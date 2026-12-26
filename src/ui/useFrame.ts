import { useEffect, useRef } from 'react'

/** Runs a callback every animation frame while mounted. */
export function useFrame(callback: () => void) {
  const latest = useRef(callback)
  latest.current = callback
  useEffect(() => {
    let id = requestAnimationFrame(function tick() {
      latest.current()
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [])
}
