import { expect, it } from 'vitest'
import { score } from '../src/engine/moments'
import { Tape } from '../src/engine/tape'

it('cuts across blocks and never reaches back before the tape began', () => {
  const tape = new Tape(10)
  const block = (from: number) => Float32Array.from({ length: 10 }, (_, i) => from * 10 + i)
  for (const t of [5, 6, 7]) tape.add([t, block(t), block(t + 100)])
  expect(tape.end).toBe(8)
  expect([...tape.cut(5.5, 7.2)[0]]).toEqual(Array.from({ length: 17 }, (_, i) => 55 + i))
  expect(tape.cut(5.5, 7.2)[1][0]).toBe(1055)
  expect(tape.cut(0, 6)[0].length).toBe(10)
})

it('forgets what is too long ago', () => {
  const tape = new Tape(1)
  for (let t = 0; t < 100; t++) tape.add([t, new Float32Array(1), new Float32Array(1)])
  expect(tape.cut(0, 100)[0].length).toBe(46)
})

it('writes one line per voice that plays', () => {
  const text = score({ kick: 's("bd*4")', bass: null, lead: 'note("a4")' }, 138, 'Title,\nraw')
  expect(text).toContain('// Title, raw\n')
  expect(text).toContain('setcpm(138/4)\n\nkick: s("bd*4")\n\nlead: note("a4")')
  expect(text).not.toContain('bass:')
})
