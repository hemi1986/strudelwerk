import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { WebSocketServer, type WebSocket } from 'ws'

const ANSWER_MS = 60_000
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/

/** A local program such as the Stream Deck software, not a website in a browser. */
export function isButton(method: string | undefined, headers: IncomingMessage['headers']) {
  return method === 'GET' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(headers.host ?? '')
    && !headers.origin && !headers.referer && !Object.keys(headers).some((h) => h.startsWith('sec-fetch-'))
}

/**
 * Passes agent requests from the MCP server to the open page and the answers back.
 * POST /dj/<method> with JSON. Code sent here runs in the page, so other websites must
 * not get in: the custom header forces a CORS preflight that we never grant.
 */
export function djBridge(): Plugin {
  return {
    name: 'dj-bridge',
    configureServer(server) {
      /** Open pages, the newest last. It gets the music, and when it closes the one before takes over. */
      const pages: WebSocket[] = []
      let counter = 0
      const waiting = new Map<number, { page: WebSocket; answer: (answer: object) => void }>()
      const sockets = new WebSocketServer({ noServer: true })

      server.httpServer?.on('upgrade', (req, socket, head) => {
        if (req.url !== '/dj') return
        if (!LOCAL.test(req.headers.origin ?? '')) return socket.destroy()
        sockets.handleUpgrade(req, socket, head, (ws) => {
          pages.push(ws)
          ws.on('message', (raw) => {
            const answer = JSON.parse(String(raw))
            waiting.get(answer.id)?.answer(answer)
            waiting.delete(answer.id)
          })
          ws.on('close', () => {
            pages.splice(pages.indexOf(ws), 1)
            // A closed or reloaded page never answers. Tell the DJ now instead of letting it hang.
            for (const [id, { page, answer }] of waiting) {
              if (page !== ws) continue
              waiting.delete(id)
              answer({ error: 'No web app open, the page was closed or reloaded just now.' })
            }
          })
        })
      })

      /** Hands a request to the newest page and waits for its answer. */
      const ask = (page: WebSocket, message: object) => new Promise<{ result?: object; error?: string }>((resolve) => {
        const id = ++counter
        const timer = setTimeout(() => {
          waiting.delete(id)
          resolve({ error: 'The web app does not answer. Is the tab asleep?' })
        }, ANSWER_MS)
        waiting.set(id, { page, answer: (a) => {
          clearTimeout(timer)
          resolve(a)
        } })
        page.send(JSON.stringify({ id, ...message }))
      })

      // A Stream Deck can only send a plain GET, so any website could send one as well. But browsers
      // say so in headers that a page cannot remove, and the host gives away a rebound name.
      server.middlewares.use('/deck/', async (req: IncomingMessage, res: ServerResponse) => {
        const send = (status: number, body: object) => {
          res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
        }
        if (!isButton(req.method, req.headers)) return send(403, { error: 'Only for buttons on this machine, not for browsers' })
        const page = pages.at(-1)
        if (!page) return send(503, { error: 'No web app open' })
        const url = new URL(req.url ?? '/', 'http://localhost')
        const answer = await ask(page, { deck: url.pathname.slice(1), params: Object.fromEntries(url.searchParams) })
        send(answer.error ? 400 : 200, answer.error ? { error: answer.error } : (answer.result ?? {}))
      })

      server.middlewares.use('/dj/', async (req: IncomingMessage, res: ServerResponse) => {
        const send = (status: number, body: object) => {
          res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
        }
        if (req.method !== 'POST' || req.headers['x-dj'] !== '1') return send(403, { error: 'DJ only' })
        const page = pages.at(-1)
        if (!page) return send(503, { error: 'No web app open. Open http://localhost:5199 in the browser.' })
        let body = ''
        for await (const chunk of req) body += chunk
        try {
          const params = body ? JSON.parse(body) : {}
          const name = decodeURIComponent(String(req.headers['x-dj-name'] ?? ''))
          const answer = await ask(page, { method: req.url?.slice(1), params, name })
          send(answer.error ? 500 : 200, answer.error ? { error: answer.error } : (answer.result ?? {}))
        } catch (e) {
          send(400, { error: String(e) })
        }
      })
    },
  }
}
