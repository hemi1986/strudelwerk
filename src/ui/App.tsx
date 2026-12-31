import { Fragment, useEffect, useRef, useState } from 'react'
import { agent } from '../agent/link'
import { noteVerdict } from '../agent/pairs'
import { showGenrePad, Surface } from '../agent/surfaces'
import { moments } from '../engine/moments'
import { player } from '../engine/player'
import { noises } from '../noise/session'
import { GENRE_BOOK, HIT } from '../engine/genres'
import { SCENE } from '../engine/track'
import { GENRES, LAYERS, type GenreId, type LayerName } from '../engine/types'
import { chat } from '../chat/session'
import { ChatButton, ChatDesk } from './ChatDesk'
import { CodeLayer } from './CodeLayer'
import { Sound } from './Sound'
import { Dancer } from './Dancer'
import { HumButton, HumMessage, HumStage, Tune } from './HumDesk'
import { Kept, KeepButton, KeepTrouble } from './Keep'
import { Guests, NoiseButton, NoiseMessage } from './NoiseDesk'
import { Scope } from './Scope'
import { useFrame } from './useFrame'
import { momentNow } from '../visuals/feed'

/** Kept from the start: Strudel puts its own `open` into the global scope with the first code it reads. */
const openWindow = window.open.bind(window)
/** Below this, silence is just the pause between two calls. */
const THINKING = 15
/** From here on it may be stuck, and only the human can tell. */
const STUCK = 240
const clock = (s: number) => (s < THINKING ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)

/** `pnpm stream` starts the server with everything a stream needs, `pnpm dev` without. */
const STREAM = import.meta.env.MODE === 'stream'
const moment = () => ({ ...momentNow(), leash: agent.leash, name: agent.name })

export function App() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(player.loadedUp ? 'ready' : 'idle')
  const [progress, setProgress] = useState('')
  const [wish, setWish] = useState('')
  const more = useRef<HTMLDetailsElement>(null)
  const [, redraw] = useState('')

  // Re-render only when something visible changed, not 60 times a second.
  useFrame(() => {
    const { running, conductor, position, focus } = player
    redraw([running, Math.floor(position * 4), conductor?.target, conductor?.dropBar, [...focus].join('+'), agent.thought, agent.present, agent.name, clock(agent.quiet), agent.wish?.text, agent.wish?.heard, conductor?.track.title, conductor?.sceneIndex, player.queue.length, moments.list.length].join())
  })

  const load = async () => {
    if (status === 'loading') return false
    if (status === 'ready') return true
    setStatus('loading')
    try {
      await player.load(setProgress)
      await noises.wake()
    } catch (e) {
      console.error(e)
      setProgress(e instanceof Error ? e.message : String(e))
      setStatus('error')
      return false
    }
    setStatus('ready')
    return true
  }

  const shout = async () => {
    const text = wish.trim()
    if (!text) return
    agent.shout(text)
    setWish('')
    // Loading right here uses the click the browser wants before it allows sound.
    await load()
  }

  const next = () => {
    if (player.conductor.track) noteVerdict(player.conductor.track.title, 'skipped')
    // With a vote open, the button counts early.
    if (chat.open) return void chat.closeNow()
    if (!player.skip()) agent.tell('The human wants the next track now. Send one with start: "soon"')
  }

  const play = async (genre: GenreId) => {
    if (!(await load())) return
    agent.wish = null
    if (!player.running) {
      player.start(genre)
      agent.tell(`Set started with ${genre}`)
    } else {
      const journey = player.travelTo(genre)
      if (!journey) return
      agent.tell(`Travelling to ${genre}: the rebuild runs by itself from bar ${journey[0]} to ${journey[1]}, help shape it`)
    }
    showGenrePad(genre)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && player.stop()
    const onPointer = (e: PointerEvent) => {
      if (more.current && !more.current.contains(e.target as Node)) more.current.open = false
    }
    addEventListener('keydown', onKey)
    addEventListener('pointerdown', onPointer)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('pointerdown', onPointer)
    }
  }, [])

  const { running, conductor, timeline } = player
  const track = running ? conductor.track : null
  const position = player.position
  const { wish: called } = agent
  const bar = Math.floor(position)
  const upcoming = running ? timeline.upcoming(bar).filter((e) => e.layer !== 'fx').slice(0, 5) : []

  /** Voices the track never uses only take up room. The others stay, or every hole would make the page jump. */
  const shown = (l: LayerName) => {
    if (!track) return false
    const code = timeline.at(l, bar)?.code
    return Boolean(code && code !== HIT) || l === 'lead' || (l !== 'fx' && track.scenes.some((s) => s.layers[l]))
  }

  // No opener: a window of its own process, so heavy pictures cannot disturb the music.
  const visuals = <button className="screen" title="Opens a window for the projector. Click it for full screen" onClick={() => openWindow('/visuals.html', '_blank', 'popup,noopener,width=1280,height=720')}>Visuals</button>
  const stream = <button title="What the audience of a stream sees: the code, the DJ, the vote and the pictures. Capture this window" onClick={() => openWindow('/stream.html', '_blank', 'popup,noopener,width=1280,height=720')}>Stream window</button>
  const demos = (
    <nav aria-label="Demo genres">
      <small>demos</small>
      {GENRES.map((g) => (
        <button
          key={g}
          title={`${GENRE_BOOK[g].bpm} bpm`}
          onClick={() => play(g)}
          disabled={status === 'loading'}
          className={running && !conductor.free ? (conductor.genre === g ? 'here' : conductor.target === g ? 'there' : '') : ''}
        >
          {g}
        </button>
      ))}
    </nav>
  )

  return (
    <main>
      <header>
        <h1>strudelwerk</h1>
        {running && (
          <p className="clock">
            <b>{player.bpm.toFixed(1)}</b> bpm <b>{bar + 1}</b>
            <i>{'●'.repeat(Math.floor((position % 1) * 4) + 1).padEnd(4, '○')}</i>
            {conductor.section}
          </p>
        )}
        <p className={`who ${agent.present ? 'live' : ''}`}>{!agent.present ? 'Autopilot' : agent.quiet < THINKING ? `${agent.name} is playing` : `${agent.name} is thinking ${clock(agent.quiet)}`}</p>
        {running ? (
          <details className="more" ref={more}>
            <summary>more{moments.list.length > 0 && `, ${moments.list.length} kept`}</summary>
            <div>
              {visuals}
              {STREAM && stream}
              {demos}
              {STREAM && <ChatButton />}
              <Kept />
            </div>
          </details>
        ) : visuals}
        {running && <button className="panic" onClick={() => player.stop()}>Stop (Esc)</button>}
      </header>

      <div className="stage">
        <div className="desk">
          <form
            className="wish"
            onSubmit={(e) => {
              e.preventDefault()
              shout()
            }}
          >
            <input value={wish} onChange={(e) => setWish(e.target.value)} placeholder="Any style, any wish: dub techno in the rain, less melody, faster" aria-label="Zuruf" maxLength={300} />
            <HumButton load={load} />
            <NoiseButton load={load} />
          </form>
          {called && !agent.present && <p role="alert">Nobody is at the decks to hear that. Start your coding agent in the project folder and tell it <b>be the DJ</b>, your Zuruf is waiting.</p>}
          {called && agent.present && status !== 'loading' && (
            <p>
              {called.heard ? `${agent.name} heard “${called.text}” and is working on it …` : `“${called.text}” is waiting, ${agent.name} reads it with its next move.`}
              {agent.quiet >= STUCK && <b> It has been thinking for {clock(agent.quiet)}. If it is stuck, stop it and tell it: think less, call next.</b>}
            </p>
          )}
          <HumMessage />
          <NoiseMessage />
          {!running && demos}
          {STREAM && !running && <div><ChatButton /> {stream}</div>}
          {status === 'loading' && <p>loading {progress} …</p>}
          {status === 'error' && <p role="alert">Loading failed: {progress}. Try again.</p>}
          {track && (
            <div className="track">
              <p><b>{track.title}</b> {track.style}, {track.key} {track.mode}</p>
              <ol aria-label="Form of the track">
                {track.scenes.map((s, i) => (
                  <li key={i} className={`${s.section} ${i < conductor.sceneIndex ? 'past' : i === conductor.sceneIndex ? 'now' : ''}`} title={`${s.section}, ${SCENE} bars`} />
                ))}
              </ol>
              <button className="quiet" onClick={next}>Next track</button>
              <KeepButton />
              {player.queue[0] && <small>then: {player.queue[0].title}</small>}
            </div>
          )}
          <ChatDesk />
          <KeepTrouble />
          <div className="voice">
            {agent.thought && <p className="thought">{agent.thought}</p>}
            <Surface id="deck" />
          </div>
        <div className="code">
          {LAYERS.map((l) => (
            <Fragment key={l}>
              {shown(l) && <CodeLayer sounding={player} layer={l} code={running ? (timeline.at(l, bar)?.code ?? null) : null} />}
              {l === 'lead' && <Tune />}
              <Guests layer={l} />
            </Fragment>
          ))}
          <HumStage />
        </div>
        {running && <details className="next">
          <summary>what comes next</summary>
          <div className="booth">
          <ol className="plan">
            {upcoming.map((e) => (
              <li key={`${e.layer}${e.from}`}>
                <b>+{e.from - bar}</b> {e.layer} {e.clip ? 'in' : 'out'}
              </li>
            ))}
          </ol>
          <ol className="log">
            {player.log.slice(-4).map((e, i) => (
              <li key={i + e.text}>[{e.bar + 1}] {e.text}</li>
            ))}
          </ol>
          </div>
        </details>}
        </div>
        <aside>
          <Surface id="pad" />
          <Sound />
        </aside>
      </div>
      <Scope player={player} />
      <Dancer moment={moment} onPull={(leash) => (agent.leash = leash)} onDone={() => agent.tell('Leine changed')} />
    </main>
  )
}
