// Logs what a listener gets after clicking a genre: which parts sound when.
// Usage: pnpm dev, then: node scripts/journey.mjs hardstyle [then-switch-to]
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const [g, next] = process.argv.slice(2)
{
  const p = await b.newPage()
  await p.goto(process.env.APP_URL ?? 'http://localhost:5199')
  await p.getByRole('button', { name: new RegExp('^' + g) }).first().click()
  await p.waitForFunction(() => window.player.running, null, { timeout: 60000 })
  console.log('\n## ' + g)
  if (next) {
    await p.waitForTimeout(8000)
    // The demos fold away once music plays.
    const folded = p.getByRole('button', { name: 'demos', expanded: false })
    if (await folded.count()) await folded.click()
    await p.getByRole('button', { name: new RegExp('^' + next) }).first().click()
    console.log('clicked ' + next)
  }
  let last = ''
  const t = Date.now()
  while (Date.now() - t < 40000) {
    const s = await p.evaluate(() => {
      const { track, section } = player.conductor
      const bar = Math.floor(player.position)
      const slot = (l) => Object.entries(track.parts).find(([, code]) => code === player.timeline.at(l, bar)?.code)?.[0] ?? (player.timeline.at(l, bar) ? 'before' : '-')
      return `${track.title.padEnd(18)} ${section.padEnd(10)} ${['kick', 'bass', 'lead', 'hats', 'perc', 'atmos'].map((l) => `${l}:${slot(l)}`).join(' ')}`
    })
    if (s !== last) console.log(((Date.now() - t) / 1000).toFixed(0).padStart(3) + 's', s)
    last = s
    await new Promise((f) => setTimeout(f, 400))
  }
  await p.close()
}
await b.close()
