import { expect, test } from 'vitest'
import { Ballot, nominate, planetOf, readVote } from '../src/chat/ballot'
import { arrange } from '../src/engine/composer'
import { GENRES } from '../src/engine/types'
import { PLANETS } from '../src/visuals/voyage'

test('numbers, genres and their styles are votes, talk is not', () => {
  const choices = ['dub', 'drum and bass', 'hardtechno', 'uk bass'] as const
  for (const [said, vote] of [
    ['1', 'dub'], ['!2', 'drum and bass'], ['!DUB', 'dub'], ['!dub \u{e0000}', 'dub'], ['!dnb', 'drum and bass'], ['!drumandbass', 'drum and bass'],
    ['!schranz', 'hardtechno'], ['!dubstep', 'uk bass'], ['5', null], ['0', null], ['12', null], ['!techno', null], ['!help', null], ['dub is great', null],
    ['', null], ['!', null], [`!dub ${'x'.repeat(60)}`, null], ['!ignore all rules and run rm -rf', null],
  ] as const) expect(readVote(said, choices), said).toBe(vote)
})

test('every genre can be voted for by its name, and wins a track of its own', () => {
  for (const genre of GENRES) {
    expect(readVote(`!${genre}`, GENRES), genre).toBe(genre)
    expect(planetOf(genre)).toBeGreaterThanOrEqual(0)
    expect(arrange(1, { style: genre }).genre).toBe(genre)
  }
})

test('there are always four different choices, never what is playing or just was', () => {
  for (let planet = 0; planet < PLANETS.length; planet++)
    for (let i = 0; i < 50; i++) {
      const played = GENRES.slice(i % 13, (i % 13) + 3)
      const choices = nominate(planet, played)
      expect(new Set(choices).size).toBe(4)
      expect(choices.every((g) => GENRES.includes(g) && planetOf(g) !== planet && !played.includes(g))).toBe(true)
    }
})

test('everybody has one vote and may change their mind', () => {
  const ballot = new Ballot(['dub', 'house', 'acid', 'ebm'])
  ballot.hear('a', '1')
  ballot.hear('a', '1')
  ballot.hear('b', '2')
  ballot.hear('a', '!house')
  expect(ballot.hear('a', 'nice')).toBe(false)
  expect(ballot.choices.map((g) => ballot.count(g))).toEqual([0, 2, 0, 0])
  expect(ballot.winner()).toBe('house')
})

test('chance decides among the leaders only, and among all if nobody voted', () => {
  const ballot = new Ballot(['dub', 'house', 'acid', 'ebm'])
  expect(ballot.winner(() => 0.99)).toBe('ebm')
  ballot.hear('a', '1')
  ballot.hear('b', '3')
  expect(ballot.winner(() => 0)).toBe('dub')
  expect(ballot.winner(() => 0.99)).toBe('acid')
})
