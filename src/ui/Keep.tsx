import { useEffect, useRef, useState } from 'react'
import { moments } from '../engine/moments'
import { useFrame } from './useFrame'

/** Saves what was just heard. Also on the key K. */
export function KeepButton() {
  const [, redraw] = useState('')
  const last = useRef({ name: moments.list[0]?.name, until: 0 })
  useFrame(() => {
    const name = moments.list[0]?.name
    if (name !== last.current.name) last.current = { name, until: performance.now() + 3000 }
    redraw([moments.busy, name, performance.now() < last.current.until].join())
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (!(e.target as Element).closest('input, textarea, select')) moments.keep()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  return <button className="keep" onClick={() => moments.keep()} disabled={moments.busy} title="K. Saves the last eight bars as audio and code">{moments.busy ? 'keeping …' : performance.now() < last.current.until ? 'kept ✓' : 'Keep that!'}</button>
}

/** Only when something went wrong. That must not hide behind "more". */
export function KeepTrouble() {
  const [message, show] = useState('')
  useFrame(() => show(moments.message))
  return message ? <p role="alert">{message}</p> : null
}

export function Kept() {
  const [, redraw] = useState('')
  useFrame(() => redraw([moments.message, moments.list[0]?.name].join()))
  if (!moments.list.length) return null
  return (
    <ul className="kept" aria-label="Kept moments">
      {moments.list.map(({ name, title, audio, code, saved }) => (
        <li key={name}>
          kept: {title} <a href={audio} download={`${name}.wav`}>audio</a> <a href={code} download={`${name}.strudel`}>code</a>{' '}
          <small>{saved ? 'in the folder moments' : 'not on disk yet, download it here'}</small>
        </li>
      ))}
    </ul>
  )
}
