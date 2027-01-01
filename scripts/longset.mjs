// Lets a set run through every genre and reports dropouts, load and errors.
// Usage: pnpm dev, then: node scripts/longset.mjs [seconds per genre] [screenshot]
import { chromium } from 'playwright-core'
const seconds = Number(process.argv[2] ?? 60)
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const problems = new Map()
const note = (t) => problems.set(t, (problems.get(t) ?? 0) + 1)
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type()) || /too late/i.test(m.text())) note(m.text().slice(0, 200))
})
page.on('pageerror', (e) => note(e.message))
page.on('response', (r) => r.status() >= 400 && note(`${r.status()} ${r.url()}`))
await page.goto(process.env.APP_URL ?? 'http://localhost:5199')
for (const genre of ['ebm', 'techno', 'acid', 'hardstyle', 'hardtechno', 'gabber', 'industrial', 'electropop', 'chiptune', 'house', 'trance', 'drum and bass', 'uk bass', 'dub', 'disco', 'hiphop', 'dark wave', 'post punk', 'dark electro', 'eurodance', 'hands up', 'happy hardcore', 'hardtek']) {
  // The demos fold away once music plays.
  const folded = page.locator('.more:not([open]) summary')
  if (await folded.count()) await folded.click()
  await page.getByRole('button', { name: new RegExp(`^${genre}`) }).click()
  await page.waitForFunction(() => window.player.running)
  for (let i = 0; i < 4; i++) {
    const r = await page.evaluate(async (ms) => {
      const buf = new Float32Array(2048)
      let quiet = 0, longest = 0, frames = 0, late = 0
      // Judge notes at the moment they are scheduled, not when we happen to look.
      player.notes.push = (n) => {
        if (n.from < player.time) late++
        return Array.prototype.push.call(player.notes, n)
      }
      const end = performance.now() + ms
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame)
        frames++
        player.master.analyser.getFloatTimeDomainData(buf)
        quiet = buf.some((v) => Math.abs(v) > 0.002) ? 0 : quiet + 1
        longest = Math.max(longest, quiet)
      }
      return `bar ${Math.floor(player.position)} ${player.conductor.section} ${player.conductor.genre} ${player.bpm.toFixed(1)}bpm | fps ${Math.round((frames * 1000) / ms)} | longest silence ${longest} frames | late notes ${late} | heap ${Math.round(performance.memory.usedJSHeapSize / 1e6)}MB`
    }, (seconds * 1000) / 4)
    console.log(r)
  }
  if (genre === 'hardtechno' && process.argv[3]) await page.screenshot({ path: process.argv[3] })
}
console.log(await page.evaluate(() => player.log.map((e) => `[${e.bar}] ${e.text}`).join('\n')))
console.log('problems', problems.size ? Object.fromEntries(problems) : 'none')
await browser.close()
