import { mkdir, writeFile } from 'node:fs/promises'
import type { Plugin } from 'vite'

const ROUTE = '/moments/'
const DIR = 'moments'
const LIMIT = 40 * 1024 * 1024

/** Writes the moments the human keeps into the folder `moments`. */
export function momentShelf(): Plugin {
  return {
    name: 'moment-shelf',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'POST' || !req.url?.startsWith(ROUTE)) return next()
        const send = (status: number) => res.writeHead(status).end()
        // Other websites must not write here: the header forces a preflight we never grant.
        if (req.headers['x-dj'] !== '1') return send(403)
        try {
          const name = decodeURIComponent(req.url.slice(ROUTE.length))
          if (!/^[\p{L}\p{N}][\p{L}\p{N} .-]*\.(wav|strudel)$/u.test(name)) return send(400)
          const chunks: Buffer[] = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > LIMIT) return send(413)
            chunks.push(chunk)
          }
          await mkdir(DIR, { recursive: true })
          // Never over an older one.
          await writeFile(`${DIR}/${name}`, Buffer.concat(chunks), { flag: 'wx' })
          send(201)
        } catch (e) {
          console.error('[moments]', e)
          send(500)
        }
      })
    },
  }
}
