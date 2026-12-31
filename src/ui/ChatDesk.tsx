import { useState } from 'react'
import { chat } from '../chat/session'
import { clock } from './clock'
import { useFrame } from './useFrame'

/** The round as the human sees it, and a line to vote along. */
export function ChatDesk() {
  const [text, setText] = useState('')
  const [, redraw] = useState('')
  useFrame(() => redraw(`${chat.on} ${JSON.stringify(chat.vote?.choices)} ${chat.vote?.winner} ${Math.ceil(chat.vote?.seconds ?? 0)}`))
  if (!chat.on) return null
  const { vote } = chat
  return (
    <div className="chat">
      <small>{!vote ? 'The invented chat votes as soon as a track plays.' : vote.winner === null ? `The invented chat votes on the next track, ${clock(vote.seconds)}` : 'The invented chat has decided.'}</small>
      {vote && (
        <ol>
          {vote.choices.map((c, i) => <li key={c.name} className={c.planet === vote.winner ? 'won' : ''}>{i + 1} {c.name} <b>{c.votes}</b></li>)}
        </ol>
      )}
      <form onSubmit={(e) => {
        e.preventDefault()
        chat.hear('you', text)
        setText('')
      }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="vote along: 1 or !dub" aria-label="Your vote" maxLength={300} />
      </form>
      <button className="quiet" onClick={() => chat.stop()}>End the votes</button>
    </div>
  )
}

export function ChatButton() {
  const [, redraw] = useState(false)
  useFrame(() => redraw(chat.on))
  return chat.on ? null : <button title="After every track an invented chat chooses the next genre. Open the visuals to watch it" onClick={() => chat.start()}>Let a chat vote</button>
}
