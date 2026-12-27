// The DJ's tools as an MCP server over stdio, for any agent that speaks MCP.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { introduce, TOOLS } from './tools.mjs'

const server = new McpServer(
  { name: 'dj', version: '0.2.0' },
  { instructions: 'Live DJ set in the strudelwerk web app. To be the DJ, call "guide" once and follow it: "look" with your name, then "next" again and again. Only one DJ plays at a time.' },
)
for (const { name, description, inputSchema, run } of TOOLS) server.registerTool(name, { description, inputSchema }, run)
server.registerPrompt('dj', { description: 'Be the DJ' }, () => ({
  messages: [{ role: 'user', content: { type: 'text', text: 'Be the DJ. Call the tool "guide" first and follow it until I tell you to stop.' } }],
}))
// Whoever does not say a name is called what the client calls itself.
server.server.oninitialized = () => {
  const client = server.server.getClientVersion()?.name ?? ''
  introduce(/^claude/i.test(client) ? 'Claude' : client.slice(0, 24))
}
await server.connect(new StdioServerTransport())
