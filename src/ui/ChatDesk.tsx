import { useState } from 'react'
import { chat, VIEWS, type Rules } from '../chat/session'
import { clock } from './clock'
import { useFrame } from './useFrame'

/** The round as the human sees it, the rules, and a line to take part. */
export function ChatDesk() {
  const [text, setText] = useState('')
  const [, redraw] = useState('')
  useFrame(() => redraw(JSON.stringify([chat.on, chat.rules, chat.desk, chat.vote?.choices, chat.vote?.winner, Math.ceil(chat.vote?.seconds ?? 0)])))
  if (!chat.on) return null
  const { vote, rules, desk } = chat
  return (
    <div className="chat">
      <small>{vote ? (vote.winner === null ? `The invented chat votes, ${clock(vote.seconds)}` : 'The invented chat has decided.') : desk.wait === 1 ? 'The next vote comes with the next track.' : `The next vote comes in ${desk.wait} tracks.`}</small>
      {vote && (
        <ol>
          {vote.choices.map((c, i) => <li key={c.name} className={c.planet === vote.winner ? 'won' : ''}>{i + 1} {c.name} <b>{c.votes}</b></li>)}
        </ol>
      )}
      <div className="rules">
        <label>vote on <select value={rules.every} onChange={(e) => chat.rule({ every: Number(e.target.value) })}>
          {[1, 2, 3, 4, 6].map((n) => <option key={n} value={n}>{n === 1 ? 'every track' : `every ${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'} track`}</option>)}
        </select></label>
        <label>stream shows <select value={rules.view} onChange={(e) => chat.rule({ view: e.target.value as Rules['view'] })}>
          {Object.entries(VIEWS).map(([view, words]) => <option key={view} value={view}>{words}</option>)}
        </select></label>
        <label><input type="checkbox" checked={rules.leash} onChange={(e) => chat.rule({ leash: e.target.checked })} /> chat pulls the leash{desk.hands && `, ${desk.hands.short} short : ${desk.hands.long} long`}</label>
      </div>
      <form onSubmit={(e) => {
        e.preventDefault()
        chat.hear('you', text)
        setText('')
      }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="take part: 1, !dub, !long" aria-label="Your message as a viewer" maxLength={300} />
      </form>
      <button className="quiet" onClick={() => chat.stop()}>Send the chat home</button>
    </div>
  )
}

export function ChatButton() {
  const [, redraw] = useState(false)
  useFrame(() => redraw(chat.on))
  return chat.on ? null : <button title="An invented chat votes on the next genre and pulls the leash. Open the stream window to see what an audience sees" onClick={() => chat.start()}>Let a chat vote</button>
}
