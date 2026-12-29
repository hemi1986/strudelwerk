// Turns every sound knob of the lead while a saw plays and measures what comes out.
// Usage: pnpm dev, then: node scripts/shapes.mjs [screenshot]
import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const problems = []
page.on('console', (m) => (['error', 'warning'].includes(m.type()) || /too late/i.test(m.text())) && !/Lit is/.test(m.text()) && problems.push(m.text().slice(0, 200)))
page.on('pageerror', (e) => problems.push(e.message))
await page.goto(process.env.APP_URL ?? 'http://localhost:5199')
await page.getByRole('button', { name: /^techno/ }).click()
await page.waitForFunction(() => window.player.running, null, { timeout: 90000 })
await page.evaluate(async () => {
  const lead = 'n("<0 0 5 [3 4]>".add("0@2 <4 7>@3 <2 1 4 -1>@3")).scale("g3:minor").s("supersaw").struct("x*8").clip(.6).lpf(1500)'
  player.playTrack({ style: 'saw test', title: 'Saw', bpm: 132, parts: { hook: lead, kick: 's("bd*4").gain(.01)', hats: 's("hh*4").gain(.01)' }, form: Array(6).fill({ section: 'drop', play: ['hook'] }) }, true)
})
await page.waitForFunction(() => player.conductor.track.title === 'Saw' && player.position % 8 > 4, null, { timeout: 40000 })
await page.evaluate(() => {
  const ctx = player.master.analyser.context, split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 })
  player.master.mix.connect(split)
  const taps = [0, 1].map((c) => { const a = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0 }); split.connect(a, c); return a })
  window.listen = async () => {
    let sum = 0, side = 0, high = 0, all = 0, sounding = 0, n = 0, most = 0; const levels = []
    const end = performance.now() + 3600, l = new Float32Array(4096), r = new Float32Array(4096), f = new Float32Array(2048)
    while (performance.now() < end) {
      taps[0].getFloatTimeDomainData(l); taps[1].getFloatTimeDomainData(r); taps[0].getFloatFrequencyData(f)
      let e = 0
      for (let i = 0; i < 4096; i++) { sum += (l[i] + r[i]) ** 2; side += (l[i] - r[i]) ** 2; if (i < 512) e += l[i] ** 2 }
      f.forEach((db, i) => { const p = 10 ** (db / 10); all += p; if (i * ctx.sampleRate / 4096 > 2500) high += p })
      levels.push(e); most = Math.max(most, e); n++
      await new Promise((d) => setTimeout(d, 25))
    }
    sounding = levels.filter((e) => e > most * 0.05).length / n
    return `rms ${(10 * Math.log10((sum + side) / 4 / 4096 / n)).toFixed(1).padStart(6)} dB | above 2.5 kHz ${(100 * high / all).toFixed(1).padStart(5)} % | sides ${(100 * side / (sum + side)).toFixed(0).padStart(3)} % | sounding ${(100 * sounding).toFixed(0)} %`
  }
})
const turn = async (label, patch) => {
  await page.evaluate((p) => { player.shape('lead', { tone: 0, buzz: 0, wide: 0, length: 0, echo: 0, level: 0, ...p }) }, patch)
  await page.waitForTimeout(700)
  console.log(label.padEnd(12), await page.evaluate(() => listen()))
}
await turn('at rest', {})
await turn('dark', { tone: -0.8 })
await turn('open', { tone: 1 })
await turn('buzz half', { buzz: 0.5 })
await turn('buzz full', { buzz: 1 })
await turn('soft', { buzz: -1 })
await turn('mono', { wide: -1 })
await turn('open soft', { tone: 1, buzz: -1 })
await turn('wide', { wide: 1 })
await turn('short', { length: -1 })
await turn('long', { length: 1 })
await turn('echo', { echo: 1 })
await turn('level off', { level: -1 })
await turn('level up', { level: 1 })
// By hand: pull the skin out at the top, push it in at the side, then double click.
await turn('at rest', {})
await page.evaluate(() => player.focus.has('lead') || player.toggleFocus('lead'))
const body = page.getByRole('group', { name: 'Body of lead' })
await body.scrollIntoViewIfNeeded()
const box = await body.boundingBox()
const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2]
const drag = async (x, y, tx, ty) => {
  await page.mouse.move(cx + x, cy + y)
  await page.mouse.down()
  await page.mouse.move(cx + tx, cy + ty, { steps: 8 })
  await page.mouse.up()
}
const lead = () => page.evaluate(() => JSON.stringify(player.shapes.lead))
await drag(0, -72, 0, -115)
await drag(62, -36, 40, -23)
await drag(-62, 36, -100, 58)
await drag(0, 72, 0, 105)
console.log('bent out', await lead())
await page.mouse.dblclick(cx, cy)
await drag(0, -72, 0, -40)
await drag(-62, 36, -35, 20)
console.log('bent', await lead())
if (process.argv[2]) await page.screenshot({ path: process.argv[2] })
await page.mouse.dblclick(cx, cy)
console.log('let go', await lead())
console.log('problems', problems.length ? [...new Set(problems)] : 'none')
await browser.close()
