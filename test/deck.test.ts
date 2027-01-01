import { expect, test } from 'vitest'
import { isButton } from '../server/bridge'

test('only local programs press buttons, websites do not', () => {
  const host = 'localhost:5199'
  expect(isButton('GET', { host })).toBe(true)
  expect(isButton('GET', { host, 'sec-fetch-site': 'cross-site' })).toBe(false)
  expect(isButton('GET', { host, origin: 'https://evil.example' })).toBe(false)
  expect(isButton('GET', { host, referer: 'https://evil.example/' })).toBe(false)
  expect(isButton('GET', { host: 'evil.example:5199' })).toBe(false)
  expect(isButton('POST', { host })).toBe(false)
})
