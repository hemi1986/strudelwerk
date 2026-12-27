// The DJ's tools in the shell, for agents without MCP.
//   node server/dj.mjs                     lists the tools
//   node server/dj.mjs help track          shows the arguments of one
//   node server/dj.mjs look '{"name":"Ada"}'
//   node server/dj.mjs track @.cache/dj.json    reads the arguments from a file, no quoting trouble
//   node server/dj.mjs track -                  reads them from stdin
import { readFile } from 'node:fs/promises'
import { text } from 'node:stream/consumers'
import { toJsonSchemaCompat } from '@modelcontextprotocol/sdk/server/zod-json-schema-compat.js'
import { z } from 'zod'
import { TOOLS } from './tools.mjs'

const [command = 'help', input] = process.argv.slice(2)
const find = (name) => TOOLS.find((t) => t.name === name)
const fail = (message) => {
  console.error(message)
  process.exit(1)
}

if (command === 'help') {
  const tool = input && find(input)
  if (input && !tool) fail(`No tool "${input}"`)
  if (tool) console.log(`${tool.description}\n\n${JSON.stringify(toJsonSchemaCompat(z.object(tool.inputSchema)), null, 1)}`)
  else {
    console.log('node server/dj.mjs <tool> [json | @file | - for stdin]\nnode server/dj.mjs help <tool>\n\nStart with "guide".\n')
    for (const t of TOOLS) console.log(`${t.name.padEnd(8)} ${t.description.split('. ')[0]}`)
  }
} else {
  const tool = find(command) ?? fail(`No tool "${command}". Without arguments you get the list.`)
  let args
  try {
    args = JSON.parse((input === '-' ? await text(process.stdin) : input?.startsWith('@') ? await readFile(input.slice(1), 'utf8') : input) || '{}')
  } catch (e) {
    fail(`Cannot read the arguments as JSON: ${e.message}`)
  }
  const checked = z.object(tool.inputSchema).strict().safeParse(args)
  if (!checked.success) fail(checked.error.issues.map((i) => `${i.path.join('.') || 'arguments'}: ${i.message}`).join('\n'))
  const { content, isError } = await tool.run(checked.data)
  console.log(content[0].text)
  if (isError) process.exitCode = 1
}
