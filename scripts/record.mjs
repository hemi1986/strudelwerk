// Records full mixes and single layers to WAV so they can be analysed offline.
// Usage: pnpm dev, then: node scripts/record.mjs <out-dir> [genre ...] [--solo]
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const [dir, ...rest] = process.argv.slice(2)
const solo = rest.includes('--solo')
const wanted = rest.filter((a) => !a.startsWith('--'))
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 200)))
await page.goto('http://localhost:5199')
await page.getByRole('button', { name: /techno/ }).click()
await page.waitForFunction(() => window.player.running || document.querySelector('[role=alert]'), null, { timeout: 120000 })
const alert = await page.locator('[role=alert]').allTextContents()
if (alert.length) console.log('alert', alert)
await page.evaluate(async () => {
  const ctx = player.master.analyser.context
  const code = `registerProcessor('tape', class extends AudioWorkletProcessor {
    process([i]) { if (i[0]) this.port.postMessage([i[0].slice(), (i[1] ?? i[0]).slice()]); return true } })`
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
  const tape = new AudioWorkletNode(ctx, 'tape', { channelCount: 2, channelCountMode: 'explicit' })
  player.master.analyser.connect(tape)
  let chunks = null
  tape.port.onmessage = (e) => chunks?.push(e.data)
  player.conductor.onBar = () => {}
  window.recordClips = async (clips, seconds, bpm, genre) => {
    player.conductor.target = genre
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
const book = await page.evaluate(async () => (await import('/src/engine/genres.ts')).GENRE_BOOK)
const save = (name, { rate, data }) => {
  const pcm = Buffer.from(data, 'base64')
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 4, 28)
  h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
  fs.writeFileSync(`${dir}/${name}.wav`, Buffer.concat([h, pcm]))
}
for (const [id, { bpm, layers, form }] of Object.entries(book)) {
  if (wanted.length && !wanted.includes(id)) continue
  const most = Math.max(...Object.values(layers).map((v) => v.length))
  if (solo) {
    for (const [layer, codes] of Object.entries(layers))
      for (const [i, code] of codes.entries()) save(`${id}-${layer}${i}`, await page.evaluate((a) => recordClips(...a), [[[layer, code]], 7, bpm, id]))
  } else {
    for (let i = 0; i < Math.min(2, most); i++)
      save(`${id}-${i}`, await page.evaluate((a) => recordClips(...a), [form.drop.map((l) => [l, layers[l][i % layers[l].length]]), 10, bpm, id]))
  }
}
await browser.close()
