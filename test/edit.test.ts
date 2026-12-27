import { expect, it } from 'vitest'
import { add, move, snap, stretch } from '../src/hum/edit'

const A = { key: 'a', mode: 'minor' } as const
const TUNE = [{ at: 0, len: 4, midi: 69 }, { at: 4, len: 2, midi: 72 }, { at: 8, len: 8, midi: 76 }]
const short = (steps: ReturnType<typeof move>) => steps?.map((s) => [s.at, s.len, s.midi])

it('moves a note into the key, and only sideways leaves its pitch alone', () => {
  expect(snap(70, A)).toBeOneOf([69, 71])
  expect(short(move(TUNE, 1, { at: 0, midi: 1.4 }, 1, A))).toEqual([[0, 4, 69], [4, 2, 74], [8, 8, 76]])
  const odd = [{ at: 0, len: 4, midi: 70 }]
  expect(short(move(odd, 0, { at: 2, midi: 0 }, 1, A))).toEqual([[2, 4, 70]])
})

it('makes room instead of losing notes', () => {
  expect(short(move(TUNE, 1, { at: -2, midi: 0 }, 1, A))).toEqual([[0, 2, 69], [2, 2, 72], [8, 8, 76]])
  expect(short(move(TUNE, 1, { at: 3, midi: 0 }, 1, A))).toEqual([[0, 4, 69], [7, 1, 72], [8, 8, 76]])
  expect(move(TUNE, 1, { at: 4, midi: 0 }, 1, A)).toBeNull()
  expect(short(move(TUNE, 0, { at: 40, midi: 0 }, 1, A))).toEqual([[4, 2, 72], [8, 7, 76], [15, 1, 69]])
})

it('stretches up to the next note and the end', () => {
  expect(short(stretch(TUNE, 1, 9, 1))![1]).toEqual([4, 4, 72])
  expect(short(stretch(TUNE, 2, 0, 1))![2]).toEqual([8, 1, 76])
  expect(short(stretch(TUNE, 2, 99, 1))![2]).toEqual([8, 8, 76])
})

it('adds a note in the key', () => {
  expect(short(add(TUNE, 6, 74.2, 1, A))![2]).toEqual([6, 2, 74])
  expect(add(TUNE, 8, 74, 1, A)).toBeNull()
})
