import { appendFile, mkdir } from 'node:fs/promises'
import type { Plugin } from 'vite'

const FILE = 'pairs/pairs.jsonl'
const LIMIT = 256 * 1024

/**
 * Writes down what the human wanted, what the DJ sent and how the human took it, one JSON object
 * per line. Stays on this machine. Once there are enough, they can teach a small local model.
 */
export function pairBook(): Plugin {
  return {
    name: 'pair-book',
    configureServer(server) {
      server.middlewares.use('/pairs', async (req, res) => {
        const send = (status: number) => res.writeHead(status).end()
        // Other websites must not write here: the header forces a preflight we never grant.
        if (req.method !== 'POST' || req.headers['x-dj'] !== '1') return send(403)
        try {
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > LIMIT) return send(413)
            chunks.push(chunk)
          }
          const line = JSON.stringify({ at: new Date().toISOString(), ...JSON.parse(Buffer.concat(chunks).toString('utf8')) })
          await mkdir('pairs', { recursive: true })
          await appendFile(FILE, `${line}\n`)
          send(201)
        } catch (e) {
          console.error('[pairs]', e)
          send(500)
        }
      })
    },
  }
}
