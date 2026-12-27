import type { Voiced } from './signal'

/** One line on the screen: a piece of a voice's code and where it starts in there. */
export interface Row {
  voice: number
  start: number
  text: string
}

/** Breaks the code into lines of at most this many letters, where Strudel code may breathe. An empty line parts the voices. */
export function layOut(voices: readonly Pick<Voiced, 'code'>[], wide: number): Row[] {
  const rows: Row[] = []
  voices.forEach(({ code }, voice) => {
    if (rows.length) rows.push({ voice, start: 0, text: '' })
    let start = 0
    for (const line of code.split('\n')) {
      let from = 0
      while (line.length - from > wide) {
        const piece = line.slice(from, from + wide + 1)
        // Before a dot that begins a call, or after a space. Never so early that a line looks lost.
        const breaks = [...piece.matchAll(/(?=\.[a-z])|(?<= )/g)].map((m) => m.index).filter((i) => i > wide * 0.5 && i <= wide)
        const cut = breaks.at(-1) ?? wide
        rows.push({ voice, start: start + from, text: line.slice(from, from + cut) })
        from += cut
      }
      if (line.slice(from).trim()) rows.push({ voice, start: start + from, text: line.slice(from) })
      start += line.length + 1
    }
  })
  return rows
}

const LETTER = 0.602
const LINE = 1.5
/** The biggest letters with which everything fits. Very long code loses its end. */
export function fit(voices: readonly Pick<Voiced, 'code'>[], width: number, height: number) {
  for (let size = 60; ; size -= 2) {
    const rows = layOut(voices, Math.max(8, Math.floor((width * 0.88) / (size * LETTER))))
    const room = Math.floor((height * 0.86) / (size * LINE))
    if (rows.length <= room || size <= 20) return { size, letter: size * LETTER, line: size * LINE, rows: rows.slice(0, room) }
  }
}
