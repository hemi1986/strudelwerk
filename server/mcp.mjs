// MCP server for Claude Code: the DJ's hands. Talks to the bridge in the dev server.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const BASE = process.env.DJ_URL ?? 'http://localhost:5199'

async function call(method, params) {
  let text
  let isError = false
  try {
    const res = await fetch(`${BASE}/dj/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dj': '1' },
      body: JSON.stringify(params ?? {}),
    })
    const body = await res.json()
    isError = !res.ok || Boolean(body.errors)
    text = JSON.stringify(body, null, 1)
  } catch (e) {
    isError = true
    text = `Bridge not reachable (${e.cause?.code ?? e.message}). Is "pnpm dev" running?`
  }
  return { content: [{ type: 'text', text }], isError }
}

const layer = z.string().nullable().optional()
const layers = z.object({ kick: layer, bass: layer, lead: layer, hats: layer, perc: layer, atmos: layer, fx: layer }).strict()

const server = new McpServer({ name: 'dj', version: '0.1.0' })

server.registerTool(
  'look',
  { description: 'Current state of the set with the full code of every layer. Call once at the start.', inputSchema: {} },
  () => call('look'),
)
server.registerTool(
  'next',
  {
    description: 'Waits until the DJ is needed again (45 s at most) and returns the state. "=" means the layer is unchanged.',
    inputSchema: {},
  },
  () => call('next'),
)
server.registerTool(
  'play',
  {
    description:
      'Plays new material on the bar, then waits for the next moment. Layers you do not mention carry on, null takes a layer out. If errors come back nothing was played: fix and send again.',
    inputSchema: {
      thought: z.string().max(140).describe('One sentence for the audience: what you are up to'),
      steps: z
        .array(z.object({ bar: z.number().int().min(0).max(63).default(0), layers }))
        .max(8)
        .describe('Dramaturgy: bar counts from the start of your phrase'),
      start: z.union([z.enum(['phrase', 'soon']), z.number().int()]).default('phrase').describe('phrase = right after what is planned, soon = next 4-bar line'),
      hold: z.number().int().min(4).max(64).default(16).describe('Length of your phrase in bars'),
      bpm: z.number().min(90).max(200).optional().describe('Target tempo, glides there'),
      wait: z.boolean().default(true),
    },
  },
  (args) => call('play', args),
)
server.registerTool(
  'ui',
  {
    description: 'A2UI v1.0 messages for the conductor: surface "pad" (effect pad) and "deck" (your own knobs and offers).',
    inputSchema: { messages: z.array(z.record(z.unknown())).min(1).max(10) },
  },
  (args) => call('ui', args),
)

await server.connect(new StdioServerTransport())
