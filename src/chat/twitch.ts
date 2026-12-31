import type { Source } from './crowd'

const SERVER = 'wss://irc-ws.chat.twitch.tv:443'
/** Twitch says something every five minutes at least. Longer silence is a dead line. */
const SILENCE_MS = 6 * 60_000
/** A channel that exists answers at once. */
const ANSWER_MS = 10_000

export type Line = 'connecting' | 'reading' | 'lost' | 'no such channel'

/** The name out of what people paste: "Name", "#name", "https://www.twitch.tv/name". Null if it cannot be one. */
export function channelOf(text: string) {
  const name = text.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.|m\.)?twitch\.tv\//, '').replace(/^[#@]/, '').replace(/[/?].*$/, '')
  return /^[a-z0-9_]{3,25}$/.test(name) ? name : null
}

/** One line of the chat protocol, if somebody said something. The number of a user stays when they change their name. */
export function readLine(line: string): { who: string; text: string } | null {
  const m = /^(?:@(\S+) )?:([^!\s]+)!\S+ PRIVMSG #\S+ :(.*)$/.exec(line)
  if (!m) return null
  const id = m[1]?.split(';').find((t) => t.startsWith('user-id='))?.slice(8)
  return { who: id || m[2], text: m[3] }
}

/**
 * Reads the chat of a channel, without an account. It never writes. Twitch does not document that
 * a nameless guest may read, it has just always been that way: should it end, a token is needed.
 */
export function twitch(channel: string, tell: (line: Line) => void): Source {
  return (hear) => {
    let socket: WebSocket
    let ended = false
    let tries = 0
    let again: ReturnType<typeof setTimeout>
    let silence: ReturnType<typeof setTimeout>
    let answer: ReturnType<typeof setTimeout>

    const connect = () => {
      tell('connecting')
      const mine = (socket = new WebSocket(SERVER))
      const listen = () => {
        clearTimeout(silence)
        silence = setTimeout(() => mine.close(), SILENCE_MS)
      }
      listen()
      mine.onopen = () => {
        mine.send('CAP REQ :twitch.tv/tags twitch.tv/commands')
        mine.send(`NICK justinfan${10_000 + Math.floor(Math.random() * 80_000)}`)
        mine.send(`JOIN #${channel}`)
        answer = setTimeout(() => tell('no such channel'), ANSWER_MS)
      }
      mine.onmessage = ({ data }) => {
        if (ended) return
        listen()
        for (const line of String(data).split('\r\n')) {
          if (line.startsWith('PING')) mine.send(line.replace('PING', 'PONG'))
          else if (/^(@\S+ )?:tmi\.twitch\.tv RECONNECT/.test(line)) mine.close()
          else if (/^(@\S+ )?:tmi\.twitch\.tv ROOMSTATE /.test(line)) {
            clearTimeout(answer)
            tries = 0
            tell('reading')
          } else {
            const said = readLine(line)
            if (said) hear(said.who, said.text)
          }
        }
      }
      mine.onclose = () => {
        clearTimeout(silence)
        clearTimeout(answer)
        if (ended) return
        tell('lost')
        again = setTimeout(connect, Math.min(30_000, 1000 * 2 ** tries++))
      }
    }
    connect()
    return () => {
      ended = true
      clearTimeout(again)
      clearTimeout(silence)
      clearTimeout(answer)
      socket.close()
    }
  }
}
