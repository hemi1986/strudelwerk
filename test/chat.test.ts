import { expect, test } from 'vitest'
import { Ballot, nominate, planetOf, readVote } from '../src/chat/ballot'
import { channelOf, readLine } from '../src/chat/twitch'
import { Tug } from '../src/chat/tug'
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

test('the dark and the fast ones are told apart', () => {
  for (const [said, genre] of [
    ['!happy hardcore', 'happy hardcore'], ['!uk hardcore', 'happy hardcore'], ['!hardcore', 'gabber'], ['!uk', 'uk bass'], ['!handsup', 'hands up'], ['!hands-up', 'hands up'], ['!tekno', 'hardtek'], ['!techno', 'techno'],
    ['!darkwave', 'dark wave'], ['!coldwave', 'dark wave'], ['!synthwave', 'electropop'], ['!postpunk', 'post punk'], ['!dark electro', 'dark electro'], ['!electro', 'electropop'], ['!aggrotech', 'dark electro'], ['!euro dance', 'eurodance'], ['!italo dance', 'eurodance'], ['!italo disco', 'disco'], ['!ebm', 'ebm'],
  ] as const) expect(readVote(said, GENRES), said).toBe(genre)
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

test('the leash goes where more hands pull, and stops when they let go', () => {
  const tug = new Tug()
  const pull = (leash: number, from: number, seconds: number) => {
    for (let t = 0; t < seconds; t++) leash = tug.pull(leash, from + t, 1)
    return leash
  }
  expect(tug.hear('a', 'long', 0)).toBe(false)
  expect(pull(0.5, 0, 10)).toBe(0.5)
  tug.hear('a', '!long', 0)
  tug.hear('a', '!long', 0)
  tug.hear('b', '!Kurz', 0)
  expect(tug.hands(1)).toEqual({ short: 1, long: 1 })
  expect(pull(0.5, 0, 10)).toBe(0.5)
  tug.hear('b', '!long', 0)
  expect(pull(0.5, 0, 10)).toBeCloseTo(0.57, 1)
  for (const who of 'cdefgh') tug.hear(who, '!long', 0)
  expect(pull(0.5, 0, 10)).toBeCloseTo(0.72, 1)
  expect(pull(0.5, 0, 59)).toBe(1)
  expect(pull(0.5, 61, 20)).toBe(0.5)
})

test('a line of the Twitch chat gives the user and the words, nothing else does', () => {
  const said = ':ronni!ronni@ronni.tmi.twitch.tv PRIVMSG #dallas :!dub : now'
  expect(readLine(said)).toEqual({ who: 'ronni', text: '!dub : now' })
  expect(readLine(`@badge-info=;color=#0000FF;user-id=1337;user-type= ${said}`)).toEqual({ who: '1337', text: '!dub : now' })
  for (const line of ['PING :tmi.twitch.tv', '', ':tmi.twitch.tv 001 justinfan1 :Welcome, GLHF!', '@room-id=1 :tmi.twitch.tv ROOMSTATE #dallas']) expect(readLine(line)).toBeNull()
})

test('a channel may be typed or pasted', () => {
  for (const text of ['Some_Name', '#some_name', ' https://www.twitch.tv/some_name?x=1 ', 'twitch.tv/some_name/videos']) expect(channelOf(text)).toBe('some_name')
  for (const text of ['', 'a', 'two words', 'name\r\nJOIN #other', 'https://example.com/name']) expect(channelOf(text)).toBeNull()
})
