import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join, normalize } from 'node:path'
import type { Plugin } from 'vite'

const ROUTE = '/kits/'
const DIR = '.cache/kits'

/** Asks the record box for loops that fit. Python does the stretching, it needs a second or two. */
function findLoops(request: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('uv', ['run', '--quiet', 'scripts/loops.py', 'find'], { timeout: 50_000 })
    let out = ''
    let err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('error', () => reject(new Error('uv is not installed, loops need it: https://docs.astral.sh/uv/')))
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim().split('\n').at(-1) || 'The loop search failed'))))
    child.stdin.end(request)
  })
}

/** Serves the studio loops prepared by scripts/kits.py. They live in the cache because nobody may pass them on. */
export function kitShelf(): Plugin {
  return {
    name: 'kit-shelf',
    configureServer(server) {
      server.middlewares.use(`${ROUTE}find`, async (req, res) => {
        const send = (status: number, body: string) => res.writeHead(status, { 'content-type': 'application/json' }).end(body)
        // It starts a process, so other websites must not reach it: the header forces a preflight we never grant.
        if (req.method !== 'POST' || req.headers['x-dj'] !== '1') return send(403, '{"error":"DJ only"}')
        let body = ''
        for await (const chunk of req) body += chunk
        try {
          send(200, await findLoops(body))
        } catch (e) {
          send(500, JSON.stringify({ error: e instanceof Error ? e.message : String(e) }))
        }
      })
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' || !req.url?.startsWith(ROUTE)) return next()
        const path = normalize(decodeURIComponent(req.url.slice(ROUTE.length).split('?')[0]))
        try {
          if (path.startsWith('..')) throw new Error('outside')
          const data = await readFile(join(DIR, path))
          res.setHeader('Content-Type', path.endsWith('.json') ? 'application/json' : 'audio/ogg')
          res.end(data)
        } catch {
          res.statusCode = 404
          res.end()
        }
      })
    },
  }
}
