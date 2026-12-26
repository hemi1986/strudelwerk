import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'

const ORIGIN = 'https://raw.githubusercontent.com/'
const ROUTE = '/samples/'
const DIR = '.cache/samples'
const TRIES = 3
const PATIENCE = 45_000

/** Fetches with a deadline: GitHub sometimes accepts a request and then never answers. */
async function download(url: string) {
  let last: unknown
  for (let i = 0; i < TRIES; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(PATIENCE) })
      if (res.ok) return Buffer.from(await res.arrayBuffer())
      last = new Error(`${res.status} ${url}`)
      if (res.status === 404) break
    } catch (e) {
      last = e
    }
  }
  throw last
}

/** Serves GitHub sample banks from disk, so a set survives a bad network once it was loaded. */
export function sampleCache(): Plugin {
  const running = new Map<string, Promise<Buffer>>()
  const get = async (path: string) => {
    const file = join(DIR, createHash('sha1').update(path).digest('hex'))
    try {
      return await readFile(file)
    } catch {
      const data = await download(ORIGIN + path)
      await mkdir(DIR, { recursive: true })
      // Rename is atomic, a killed server leaves no half file behind.
      const part = `${file}.${process.pid}.part`
      await writeFile(part, data)
      await rename(part, file)
      return data
    }
  }
  return {
    name: 'sample-cache',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' || !req.url?.startsWith(ROUTE)) return next()
        const path = req.url.slice(ROUTE.length).split('?')[0]
        try {
          if (!running.has(path)) running.set(path, get(path).finally(() => running.delete(path)))
          const data = await running.get(path)!
          const json = path.endsWith('.json')
          res.setHeader('Content-Type', json ? 'application/json' : 'application/octet-stream')
          // Banks name their own address; point it back here.
          res.end(json ? data.toString().replaceAll(ORIGIN, ROUTE) : data)
        } catch (e) {
          server.config.logger.warn(`sample ${path}: ${e instanceof Error ? e.message : e}`)
          res.statusCode = 502
          res.end()
        }
      })
    },
  }
}
