// Records full mixes and single layers to WAV so they can be analysed offline.
// Usage: pnpm dev, then: node scripts/record.mjs <out-dir> [genre or style ...] [--solo] [--takes=n]
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const [dir, ...rest] = process.argv.slice(2)
const solo = rest.includes('--solo')
const takes = Number(rest.find((a) => a.startsWith('--takes='))?.slice(8) ?? 1)
const wanted = rest.filter((a) => !a.startsWith('--'))
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 200)))
await page.goto(process.env.APP_URL ?? 'http://localhost:5199')
await page.getByRole('button', { name: /^techno/ }).click()
await page.waitForFunction(() => window.player.running || document.querySelector('[role=alert]'), null, { timeout: 120000 })
const alert = await page.locator('[role=alert]').allTextContents()
if (alert.length) console.log('alert', alert)
await page.evaluate(async () => {
  const ctx = player.master.analyser.context
  const code = `registerProcessor('recorder', class extends AudioWorkletProcessor {
    process([i]) { if (i[0]) this.port.postMessage([i[0].slice(), (i[1] ?? i[0]).slice()]); return true } })`
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
  const tape = new AudioWorkletNode(ctx, 'recorder', { channelCount: 2, channelCountMode: 'explicit' })
  player.master.analyser.connect(tape)
  let chunks = null
  tape.port.onmessage = (e) => chunks?.push(e.data)
  player.conductor.onBar = () => {}
  window.recordClips = async (clips, seconds, bpm, genre) => {
    player.conductor.target = genre
    player.conductor.track = { ...player.conductor.track, genre, mix: undefined, hall: undefined }
    const bar = Math.floor(player.position) + 1
    player.timeline.clearFrom(0)
    player.conductor.bpmAt = () => bpm
    for (const [layer, code] of clips) player.timeline.set(layer, bar, player.clips.get(code))
    // Long enough for the balancing engineer to settle.
    await new Promise((f) => setTimeout(f, 7000))
    chunks = []
    await new Promise((f) => setTimeout(f, seconds * 1000))
    const got = chunks
    chunks = null
    const out = new Int16Array(got.length * 256)
    got.forEach(([l, r], i) => { for (let k = 0; k < 128; k++) { out[(i * 128 + k) * 2] = l[k] * 32767; out[(i * 128 + k) * 2 + 1] = r[k] * 32767 } })
    let s = ''
    const bytes = new Uint8Array(out.buffer)
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return { rate: ctx.sampleRate, data: btoa(s) }
  }
})
const save = (name, { rate, data }) => {
  const pcm = Buffer.from(data, 'base64')
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 4, 28)
  h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  fs.writeFileSync(`${dir}/${name}.wav`, Buffer.concat([h, pcm]))
}
const styles = await page.evaluate(async () => Object.entries((await import('/src/engine/styles.ts')).STYLES).map(([style, { genre }]) => ({ style, genre })))
for (const { style, genre } of styles) {
  if (wanted.length && !wanted.includes(genre) && !wanted.includes(style)) continue
  for (let take = 0; take < takes; take++) {
  const { bpm, mixes, hook } = await page.evaluate(async ([style, solo, take]) => {
    const { arrange } = await import('/src/engine/composer.ts')
    const track = arrange(4711 + take * 97, { style }, [], player.kits)
    await player.learn(track)
    const { layers } = track.scenes.findLast((s) => s.section === 'drop')
    const all = Object.entries(layers).map(([layer, slot]) => [layer, track.parts[slot]])
    return { bpm: track.bpm, hook: track.parts.hook, mixes: solo ? all.map((one) => [one[0], [one]]) : [['drop', all]] }
  }, [style, solo, take])
  for (const [name, clips] of mixes) save(`${style.replaceAll(' ', '-')}${takes > 1 ? take : ''}-${name}`, await page.evaluate((a) => recordClips(...a), [clips, 9, bpm, genre]))
  console.log(style, take, bpm, hook?.slice(0, 90))
  }
}
await browser.close()
