import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { GenreId } from '../src/engine/types'

/** A player without sound: tracks of 100 bars, and a queue that the vote fills. */
const stage = vi.hoisted(() => {
  const track = (genre: string | null, style = genre ?? '') => ({ title: `${style} ${Math.random()}`, genre, style, bpm: 120 })
  const player = {
    running: true, ending: false, position: 0, bpm: 120, queue: [] as object[], track,
    conductor: { track: track('techno'), openFrom: 8, left: 92 },
    async playTrack({ style }: { style: string }, soon: boolean) {
      const made = track(style)
      if (soon) player.turn(made)
      else player.queue.push(made)
      return { title: made.title }
    },
    turn(next: object) {
      player.conductor.track = next as typeof player.conductor.track
      player.at(0)
    },
    at(bar: number) {
      player.position = bar
      player.conductor.openFrom = bar + 8
      player.conductor.left = 92 - bar
    },
  }
  return player
})
vi.mock('../src/engine/player', () => ({ player: stage }))
const { chat } = await import('../src/chat/session')

const told: string[] = []
const dj = { present: false, leash: 0.5, tell: (event: string) => void told.push(event) }
beforeEach(() => {
  vi.useFakeTimers()
  Object.assign(stage, { running: true, ending: false })
  stage.queue.length = told.length = 0
  stage.turn(stage.track('techno'))
  dj.present = false
  chat.meet(dj)
  chat.rules = { ...chat.rules, every: 2, leash: false }
  chat.start(() => () => {})
})
afterEach(() => {
  chat.stop()
  vi.useRealTimers()
})
const wait = () => vi.advanceTimersByTimeAsync(600)
/** Plays the running track to its end and puts on what is queued. @returns its genre */
const playOut = async () => {
  for (const bar of [0, 40, 85, 95]) {
    stage.at(bar)
    await wait()
  }
  expect(stage.queue).toHaveLength(1)
  stage.turn(stage.queue.shift()!)
  await wait()
  return stage.conductor.track.genre as GenreId
}

test('the genre that won plays until the next vote, however many tracks that are', async () => {
  for (const every of [1, 2, 3, 4]) {
    chat.stop()
    chat.rules = { ...chat.rules, every }
    chat.start(() => () => {})
    await wait()
    for (let round = 0; round < 3; round++) {
      expect(chat.open).toBe(true)
      const won = await playOut()
      for (let i = 1; i < every; i++) {
        expect(chat.open).toBe(false)
        expect(chat.choice).toBe(won)
        expect(await playOut()).toBe(won)
      }
    }
  }
})

test('the DJ is told to stay, and a track from elsewhere is refused', async () => {
  dj.present = true
  await wait()
  stage.at(85)
  await wait()
  const won = chat.choice!
  expect(told.at(-1)).toContain(`comes ${won}`)
  expect(chat.mismatch({ style: won })).toBeNull()
  stage.turn(stage.track(won))
  await wait()
  expect(told.at(-1)).toContain(`${won} again`)
  expect(chat.mismatch({ style: won === 'dub' ? 'terror' : 'roots dub' })).toContain(won)
})

test('going somewhere else by hand ends the choice', async () => {
  const won = await playOut()
  stage.queue.length = 0
  stage.turn(stage.track(won === 'dub' ? 'gabber' : 'dub'))
  await wait()
  expect(chat.choice).toBeNull()
})

test('nobody votes about what comes after the last track', async () => {
  await wait()
  expect(chat.open).toBe(true)
  stage.ending = true
  for (const bar of [40, 85, 95]) {
    stage.at(bar)
    await wait()
  }
  expect(chat.open).toBe(false)
  expect(stage.queue).toHaveLength(0)
})
