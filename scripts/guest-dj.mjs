// Smoke test for the agent path: opens the app, starts a set, then plays through the real
// MCP server exactly as Claude Code would. Usage: pnpm dev, then this script [screenshot-dir]
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { chromium } from 'playwright-core'

const shots = process.argv[2]
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const problems = []
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/Lit is in dev/.test(m.text()) && problems.push(m.text().slice(0, 300)))
page.on('pageerror', (e) => problems.push(e.message))

const dj = new Client({ name: 'guest', version: '1' })
await dj.connect(new StdioClientTransport({ command: 'node', args: ['server/mcp.mjs'], env: { ...process.env, DJ_URL: process.env.APP_URL ?? 'http://localhost:5199' } }))
const call = async (name, args = {}) => {
  const t = Date.now()
  const r = await dj.callTool({ name, arguments: args })
  console.log(`\n> ${name} (${Date.now() - t} ms)${r.isError ? ' ERROR' : ''}\n${r.content[0].text}`)
  return JSON.parse(r.content[0].text.startsWith('{') ? r.content[0].text : '{}')
}
console.log('tools', (await dj.listTools()).tools.map((t) => t.name).join(', '))
const blocked = await fetch(`${process.env.APP_URL ?? 'http://localhost:5199'}/dj/look`, { method: 'POST' })
console.log('without header:', blocked.status)

await page.goto(process.env.APP_URL ?? 'http://localhost:5199')
await page.waitForTimeout(1500)
await call('look')
await page.getByRole('button', { name: /hardstyle/ }).click()
await page.waitForFunction(() => window.player.running, null, { timeout: 60000 })
await call('look')
await call('play', { thought: 'broken', steps: [{ bar: 0, layers: { bass: 'note("f1").s("nosuchsound")' } }] })
await call('ui', { messages: [{ version: '1.0', updateComponents: { surfaceId: 'deck', components: [{ id: 'root', component: 'NoSuchThing' }] } }] })
await call('ui', {
  messages: [
    { version: '1.0', updateDataModel: { surfaceId: 'deck', path: '/knobs/dirt', value: 0.3 } },
    {
      version: '1.0',
      updateComponents: {
        surfaceId: 'deck',
        components: [
          { id: 'root', component: 'Board', children: ['dirt', 'ask'] },
          { id: 'dirt', component: 'Knob', label: 'Dirt in the bass', value: { '@path': '/knobs/dirt' } },
          { id: 'ask', component: 'Offer', text: 'Shall I strip it down to the kick?', yes: 'Strip it', no: 'Keep it full', onYes: { event: { name: 'strip' } }, onNo: { event: { name: 'full' } } },
        ],
      },
    },
    { version: '1.0', updateComponents: { surfaceId: 'pad', components: [{ id: 'root', component: 'Pad', sectors: [{ effect: 'scream', label: 'Scream' }, { effect: 'gate', label: 'Chop' }, { effect: 'loop', label: 'Stuck' }, { effect: 'tape', label: 'Crash' }] }] } },
  ],
})
await call('play', {
  thought: 'The bass talks backwards now, and you turn up the dirt.',
  start: 'soon',
  hold: 16,
  wait: false,
  steps: [
    { bar: 0, layers: { kick: 's("hardkick:2*4").clip(1).duck("2:3:6").duckattack(.22).duckdepth(1).gain(.9)', bass: 'note("<[~ f2]*4 [~ f2]*4 [~ db2]*4 [~ eb2 f2]*4>").s("revbass:1").clip(1).distort(knob("dirt", .3).range(0, 6)).gain(.8)' } },
    { bar: 7, layers: { kick: 'note("f1*8 f1*16").s("hardkick:1").clip(1).gain(.8)' } },
    { bar: 8, layers: { kick: 's("hardkick*4").clip(1).duck("2:3:6").duckattack(.22).duckdepth(1).gain(.9)', lead: 'note("<f4 ab4 g4 [eb4 c4]>").s("screech:2").clip(.8).struct("x ~ x x ~ x ~ ~").delay(.3).delaytime(.197).gain(.4)' } },
  ],
})
await page.waitForFunction(() => player.conductor.section === 'agent', null, { timeout: 20000 })
await page.waitForTimeout(3000)
if (shots) await page.screenshot({ path: `${shots}/5-agent.png` })
await page.locator('.knob input').fill('0.9')
await page.getByRole('button', { name: 'Strip it' }).click()
await page.getByLabel('Zuruf').fill('more pressure, less melody')
await page.keyboard.press('Enter')
await call('next')
await call('next')
console.log('\nproblems', problems.length ? problems : 'none')
await browser.close()
await dj.close()
