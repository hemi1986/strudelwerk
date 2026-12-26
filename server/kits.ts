import { readFile } from 'node:fs/promises'
import { join, normalize } from 'node:path'
import type { Plugin } from 'vite'

const ROUTE = '/kits/'
const DIR = '.cache/kits'

/** Serves the studio loops prepared by scripts/kits.py. They live in the cache because nobody may pass them on. */
export function kitShelf(): Plugin {
  return {
    name: 'kit-shelf',
    configureServer(server) {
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
