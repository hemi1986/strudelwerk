// Logs what a listener gets after clicking a genre: which clips sound when.
// Usage: pnpm dev, then: node scripts/journey.mjs hardstyle [then-switch-to]
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const [g, next] = process.argv.slice(2)
{
  const p = await b.newPage()
  await p.goto('http://localhost:5199')
  await p.getByRole('button', { name: new RegExp(g) }).first().click()
  await p.waitForFunction(() => window.player.running, null, { timeout: 60000 })
  console.log('\n## ' + g)
  if (next) {
    await p.waitForTimeout(8000)
    await p.getByRole('button', { name: new RegExp(next) }).first().click()
    console.log('clicked ' + next)
  }
  let last = ''
  const t = Date.now()
  while (Date.now() - t < 40000) {
    const s = await p.evaluate(async () => {
      const { GENRE_BOOK } = await import('/src/engine/genres.ts')
      const bar = Math.floor(player.position)
      const at = (l) => { const c = player.timeline.at(l, bar)?.code; if (!c) return '-'; for (const [g, { layers }] of Object.entries(GENRE_BOOK)) { const i = (layers[l] ?? []).indexOf(c); if (i >= 0) return g.slice(0, 4) + i } return 'fx' }
      return [player.conductor.section, ...['kick', 'bass', 'lead', 'hats', 'perc', 'atmos'].map((l) => l + ':' + at(l))].join(' ')
    })
    if (s !== last) console.log(((Date.now() - t) / 1000).toFixed(0).padStart(3) + 's', s)
    last = s
    await new Promise((f) => setTimeout(f, 400))
  }
  await p.close()
}
await b.close()
