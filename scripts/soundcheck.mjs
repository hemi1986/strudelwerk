// Plays the app in a muted Chrome and measures what we cannot hear:
// a full set with transition, every pad effect and a drop, errors, timing. Single parts: levels.mjs
// Usage: pnpm dev, then: node scripts/soundcheck.mjs [screenshot-dir]
import { chromium } from 'playwright-core'

const shots = process.argv[2]
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const problems = new Map()
const note = (text) => problems.set(text, (problems.get(text) ?? 0) + 1)
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type()) || /error|too late|not found/i.test(m.text())) note(m.text().slice(0, 200))
})
page.on('pageerror', (e) => note(`pageerror ${e.message}`))
await page.goto(process.env.APP_URL ?? 'http://localhost:5199')
const t0 = Date.now()
await page.getByRole('button', { name: /^techno/ }).click()
await page.waitForFunction(() => window.player.running || document.querySelector('[role=alert]'), null, { timeout: 60000 })
console.log(`loaded in ${Date.now() - t0} ms, ${await page.evaluate(() => player.soundCount)} sounds`)

await page.evaluate(() => {
  const ctx = player.master.analyser.context
  const tap = (node) => {
    const a = new AnalyserNode(ctx, { fftSize: 4096 })
    node.connect(a)
    return a
  }
  const taps = { mix: tap(player.master.mix), out: tap(player.master.analyser) }
  const buf = new Float32Array(4096)
  window.measure = async (ms) => {
    const r = { mix: [0, 0], out: [0, 0] }
    let n = 0
    const end = performance.now() + ms
    while (performance.now() < end) {
      for (const k in taps) {
        taps[k].getFloatTimeDomainData(buf)
        let sum = 0
        for (const v of buf) {
          sum += v * v
          r[k][0] = Math.max(r[k][0], Math.abs(v))
        }
        r[k][1] += sum / buf.length
      }
      n++
      await new Promise((f) => setTimeout(f, 60))
    }
    const db = (v) => +(20 * Math.log10(v + 1e-9)).toFixed(1)
    return Object.fromEntries(Object.entries(r).map(([k, [p, s]]) => [k, { peak: db(p), rms: db(Math.sqrt(s / n)) }]))
  }
})

console.log('\nfull set')
const row = async (label, ms) => {
  const m = await page.evaluate((ms) => measure(ms), ms)
  const s = await page.evaluate(() => `bar ${Math.floor(player.position)} ${player.conductor.section} ${player.conductor.genre} ${player.bpm.toFixed(1)}bpm`)
  console.log(label.padEnd(12), s.padEnd(40), 'mix', m.mix, 'out', m.out)
}
await row('intro', 6000)
if (shots) await page.screenshot({ path: `${shots}/1-techno.png` })
// The demos fold away once music plays.
const folded = page.getByRole('button', { name: 'demos', expanded: false })
if (await folded.count()) await folded.click()
await page.getByRole('button', { name: /hardstyle/ }).click()
for (let i = 0; i < 5; i++) await row('to hardstyle', 5000)
const knob = await page.locator('.pad button').boundingBox()
const [cx, cy] = [knob.x + knob.width / 2, knob.y + knob.height / 2]
await page.mouse.move(cx, cy)
await page.mouse.down()
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * 2 * Math.PI
  await page.mouse.move(cx + Math.sin(a) * 105, cy - Math.cos(a) * 105, { steps: 6 })
  await row(await page.evaluate(() => Object.entries(player.amounts).map(([k, v]) => k + v.toFixed(1)).join('+')), 1300)
  if (shots && i === 2) await page.screenshot({ path: `${shots}/2-pad.png` })
}
await page.mouse.move(cx + 200, cy - 200, { steps: 6 })
await row('rim', 3000)
if (shots) await page.screenshot({ path: `${shots}/2-pull.png` })
await page.mouse.up()
const bar = await page.evaluate(() => player.conductor.dropBar)
console.log('drop planned for bar', bar)
await page.waitForFunction((b) => player.position >= b, bar)
await row('drop', 4000)
if (shots) await page.screenshot({ path: `${shots}/3-drop.png` })

await page.keyboard.press('Escape')
await page.waitForTimeout(500)
console.log('\nafter panic', await page.evaluate(() => measure(500)))
console.log('\nproblems', problems.size ? Object.fromEntries(problems) : 'none')
await browser.close()
