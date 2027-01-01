import { useRef, useState } from 'react'
import type { Note } from '../engine/player'
import { clock } from '../ui/clock'
import { CodeLayer } from '../ui/CodeLayer'
import { Dancer } from '../ui/Dancer'
import { useFrame } from '../ui/useFrame'
import { AppLine } from '../visuals/app'
import type { Frame } from '../visuals/signal'
import { PLANETS } from '../visuals/voyage'

const app = new AppLine()
/** What the code view needs to light up letters. The app already sends only what sounds. */
const sounding = { time: 0, notes: [] as Note[] }
/** The dancer is drawn for a window of this height. */
const DRAWN_FOR = 640

/** Big letters for little code. It is a stream, people watch it on phones. */
const sizeFor = (code: Frame['code']) => {
  const letters = code.reduce((sum, c) => sum + c.code.length + 60, 0)
  return Math.max(1.7, Math.min(3, 90 / Math.sqrt(letters)))
}

/** The moments that belong to the pictures: a vote that begins or ends, and the drop. */
function pictures({ stage, vote, section }: Frame) {
  if (stage.view !== 'turns') return stage.view === 'pictures'
  return Boolean(vote?.hot) || section === 'drop'
}

/** What the audience of a stream sees: the app without its controls, in turns with the pictures. */
export function Stage() {
  const frame = useRef<Frame | null>(null)
  const [, redraw] = useState('')

  useFrame(() => {
    const now = (frame.current = app.ask(performance.now()))
    sounding.notes = now?.running ? now.code.flatMap(({ layer, code, lit }) => lit.map(([start, end]) => ({ layer, code, locations: [{ start, end }], from: 0, to: 0, slice: false }))) : []
    // Re-render only when something visible changed, not 60 times a second.
    redraw(now?.running ? JSON.stringify([now.title, now.code.map((c) => c.code), { ...now.stage, leash: 0 }, pictures(now), Math.round(now.bpm), now.vote && { ...now.vote, seconds: Math.ceil(now.vote.seconds) }]) : now?.over ? 'over' : '')
  })

  const live = frame.current?.running ? frame.current : null
  const scale = innerHeight / DRAWN_FOR
  const picture = live && pictures(live)
  return (
    <div className={`stream ${picture ? 'picture' : 'desk'} ${live?.stage.wait == null ? 'alone' : live.vote ? '' : 'between'}`}>
      <iframe src="/visuals.html?stream" title="Pictures" tabIndex={-1} />
      {!live ? <p className="soon">strudelwerk<br /><small>{frame.current?.over ? 'that was the last track, thank you for listening' : 'the music starts soon'}</small></p> : (
        <>
          <header>
            <div>
              <h1>{live.title}</h1>
              <p>{live.stage.style}, {live.stage.tonic}, {Math.round(live.bpm)} bpm</p>
            </div>
            <ol aria-label="Form of the track">
              {live.stage.form.map((s, i) => <li key={i} className={`${s} ${i < live.stage.scene ? 'past' : i === live.stage.scene ? 'now' : ''}`} />)}
            </ol>
            <Who {...live.stage} />
          </header>
          <section className="lines" style={{ fontSize: `${sizeFor(live.code)}vh` }}>
            {live.stage.thought && <p className="thought">{live.stage.thought}</p>}
            {live.code.map((c) => <CodeLayer key={c.layer} sounding={sounding} layer={c.layer} code={c.code} />)}
          </section>
          {live.stage.wait != null && <Floor own={live.stage.own} vote={live.vote} wait={live.stage.wait} hands={live.stage.hands} />}
          <div className="dancefloor" style={{ transform: `scale(${scale})`, width: `${100 / scale}vw` }}>
            <Dancer room={() => innerWidth / scale} moment={() => frame.current && { ...frame.current, leash: frame.current.stage.leash, name: frame.current.stage.dj ?? 'The DJ' }} />
          </div>
        </>
      )}
    </div>
  )
}

/** Pauses shorter than this are the way between two calls. */
const WRITING = 8

/** The most important thing for everybody who drops in: a machine plays here, live, by writing code. Never claims it for the autopilot. */
function Who({ dj, own, writing }: Frame['stage']) {
  return (
    <div className="dj">
      <strong>{dj && own ? 'An AI plays live by writing code' : 'An AI DJ that writes code'}</strong>
      {!dj ? <p>on a break, the autopilot plays</p>
        : writing >= WRITING ? <p><b>{dj}</b> is writing new code <span>{clock(writing)}</span></p>
        : own ? <p><b>{dj}</b> wrote this track as code</p>
        : <p><b>{dj}</b> is listening, the autopilot plays</p>}
    </div>
  )
}

/** The bottom of the picture: the vote, and how to take part. The dancer stands on it. */
function Floor({ own, vote, wait, hands }: { own: boolean; vote: Frame['vote']; wait: number; hands: Frame['stage']['hands'] }) {
  const all = Math.max(1, vote?.choices.reduce((sum, c) => sum + c.votes, 0) ?? 0)
  return (
    <footer>
      <p>
        <b>{!vote ? (wait === 1 ? 'The next vote comes with the next track' : `The next vote comes in ${wait} tracks`) : vote.winner === null ? `Where next? Type 1, 2, 3 or 4 ${vote.seconds ? clock(vote.seconds) : ', last votes'}` : `Next stop: ${PLANETS[vote.winner].name}`}</b>
        {hands && <span>Leash: <b>!short</b> {hands.short} : {hands.long} <b>!long</b></span>}
      </p>
      {!vote && own && <p>An AI agent wrote this code live, during the set. What lights up is what you hear.</p>}
      {vote && (
        <ol>
          {vote.choices.map(({ name, planet, votes }, i) => (
            <li key={name} className={vote.winner !== null && vote.winner !== planet ? 'lost' : ''} style={{ color: PLANETS[planet].colours[0] }}>
              <b>{i + 1}</b> <span>{name}</span> <em>{votes}</em>
              <i style={{ transform: `scaleX(${votes / all})` }} />
            </li>
          ))}
        </ol>
      )}
    </footer>
  )
}
