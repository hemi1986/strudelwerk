// Measures how loud every part of freshly composed tracks is, before the engineer touches it.
// Usage: pnpm dev, then: node scripts/levels.mjs [tracks per style] [style ...]
import { chromium } from 'playwright-core'
const [n = 1, ...only] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const page = await browser.newPage()
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/Lit is in dev/.test(m.text()) && console.log(m.type(), m.text().slice(0, 300)))
page.on('pageerror', (e) => console.log('pageerror', e.message))
await page.goto(process.env.APP_URL ?? 'http://localhost:5199')
await page.getByRole('button', { name: /^techno/ }).click()
await page.waitForFunction(() => window.player.running, null, { timeout: 180000 })
const styles = await page.evaluate(async () => (await import('/src/engine/styles.ts')).STYLE_NAMES)
// Rounds that sound together: one part per layer, so nothing hides another.
const ROUNDS = [['kick', 'bass', 'hook', 'clap', 'hats', 'chords'], ['kick2', 'bass2', 'hook2', 'perc', 'ride', 'texture'], ['riff', 'roll'], ['soft']]
for (const style of styles.filter((s) => !only.length || only.includes(s)))
  for (let i = 0; i < Number(n); i++)
    console.log(await page.evaluate(async ([style, seed, ROUNDS]) => {
      const { arrange } = await import('/src/engine/composer.ts')
      const { VOICE_OF } = await import('/src/engine/track.ts')
      const track = arrange(seed, { style })
      const errors = await player.learn(track)
      player.conductor.onBar = () => {}
      player.conductor.bpmAt = () => track.bpm
      const out = {}
      for (const round of ROUNDS) {
        const bar = Math.floor(player.position) + 1
        player.timeline.clearFrom(0)
        for (const layer of ['kick', 'bass', 'lead', 'hats', 'perc', 'atmos', 'fx']) {
          const slot = round.find((s) => VOICE_OF[s] === layer)
          player.timeline.set(layer, bar, player.clips.get(track.parts[slot]) ?? null)
        }
        await new Promise((f) => setTimeout(f, 6000))
        for (const slot of round) {
          const h = track.parts[slot] && player.master.engineer.heard.get(`${VOICE_OF[slot]} ${track.parts[slot]}`)
          if (track.parts[slot]) out[slot] = h ? Math.round(10 * Math.log10(h.power / h.frames)) : 'SILENT'
        }
      }
      return `${style.padEnd(16)} ${track.bpm} ${Object.entries(out).map(([k, v]) => `${k} ${v}`).join('  ')}${errors.length ? ` ERRORS ${errors}` : ''}`
    }, [style, 4711 + i * 31, ROUNDS]))
await browser.close()
