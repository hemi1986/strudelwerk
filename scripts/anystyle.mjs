// The agent path for a style without a demo: silence, a Zuruf, samples from GitHub, a whole track,
// a queued one and a change of style in the middle. Usage: pnpm dev, then this script [screenshot-dir]
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { chromium } from 'playwright-core'

const shots = process.argv[2]
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const problems = []
page.on('console', (m) => (['error', 'warning'].includes(m.type()) || /too late/i.test(m.text())) && !/Lit is in dev/.test(m.text()) && problems.push(m.text().slice(0, 300)))
page.on('pageerror', (e) => problems.push(e.message))
const dj = new Client({ name: 'guest', version: '1' })
await dj.connect(new StdioClientTransport({ command: 'node', args: ['server/mcp.mjs'], env: { ...process.env, DJ_URL: process.env.APP_URL ?? 'http://localhost:5199' } }))
const call = async (name, args = {}) => {
  const t = Date.now()
  const r = await dj.callTool({ name, arguments: args })
  console.log(`\n> ${name} (${Date.now() - t} ms)${r.isError ? ' ERROR' : ''}\n${r.content[0].text.slice(0, 900)}`)
}
const now = () => page.evaluate(() => {
  const b = new Float32Array(2048)
  player.master.analyser.getFloatTimeDomainData(b)
  return `${player.conductor.track?.title} | bar ${Math.floor(player.position)} | ${player.bpm.toFixed(0)} bpm | peak ${Math.max(...b.map(Math.abs)).toFixed(2)}`
})

await page.goto(process.env.APP_URL ?? 'http://localhost:5199')
await page.waitForTimeout(1500)
await call('look')
await page.getByLabel('Zuruf').fill('dub techno in the rain')
await page.getByRole('button', { name: 'Zurufen' }).click()
await page.waitForFunction(() => player.loadedUp, null, { timeout: 60000 })
await call('next')
await call('samples', { source: 'github:nobody-at-all-here/nothing' })
await call('samples', { source: { bongos: ['drumtraks/000_DT Bass.wav'] }, base: 'github:tidalcycles/Dirt-Samples/master' })
await call('sounds', { query: 'bongos' })
await call('track', { style: 'dub techno', title: 'Broken', bpm: 118, parts: { kick: 's("bd*4"', bass: 'note("a1").s("nosuchsound")', hats: 's("hh*8")' } })
const dub = {
  title: 'Puddles', style: 'dub techno', key: 'a', bpm: 118, hall: 0.9, mix: { kick: 0, atmos: 3 },
  parts: {
    kick: 's("bd:3*4").duck("2:3:6").duckattack(.2).duckdepth(.6)',
    bass: 'note("<[~ a1 ~ a1] [~ a1 ~ g1]>*2").s("sine").decay(.3).sustain(.2)',
    riff: 'note("[~ [a3,c4,e4,g4] ~ ~]*2").stab(perlin.range(500, 1600)).delay(.6).delaytime(.381).delayfeedback(.6)',
    texture: 's("pink").lpf(sine.range(900, 3000).slow(16)).gain(.15)',
    hats: 's("[~ hh:2]*4").gain(.4)',
  },
  form: [
    { section: 'intro', play: ['texture', 'kick'] }, { section: 'groove', play: ['texture', 'kick', 'bass'] },
    { section: 'groove', play: ['texture', 'kick', 'bass', 'riff', 'hats'], end: 'hole' }, { section: 'break', play: ['texture', 'riff'] },
    { section: 'peak', play: ['texture', 'kick', 'bass', 'riff', 'hats'] },
  ],
}
await call('track', { thought: 'It rains, and the chords are getting wet.', ...dub })
await page.waitForTimeout(9000)
console.log('\nplaying', await now())
await call('look')
await call('track', { ...dub, title: 'Gutter', bpm: 121 })
await page.getByRole('button', { name: 'Next track' }).click()
await page.waitForTimeout(9000)
console.log('\nplaying', await now())
await call('track', { style: 'euphoric', title: 'Sun After Rain', start: 'soon' })
await page.waitForTimeout(14000)
console.log('\nplaying', await now())
if (shots) await page.screenshot({ path: `${shots}/anystyle.png` })
await page.getByRole('button', { name: 'Next track' }).click()
await page.waitForTimeout(8000)
console.log('\nplaying', await now())
// The demos fold away once music plays.
const folded = page.getByRole('button', { name: 'demos', expanded: false })
if (await folded.count()) await folded.click()
await page.getByRole('button', { name: /^ebm/ }).click()
await page.waitForTimeout(30000)
console.log('\nplaying', await now(), await page.evaluate(() => player.conductor.genre))
console.log('\nproblems', problems.length ? problems : 'none')
await browser.close()
await dj.close()
