import { useEffect, useState } from 'react'
import { agent } from '../agent/link'
import { showGenrePad, Surface } from '../agent/surfaces'
import { player } from '../engine/player'
import { GENRE_BOOK } from '../engine/genres'
import { SCENE } from '../engine/track'
import { GENRES, LAYERS, type GenreId } from '../engine/types'
import { CodeLayer } from './CodeLayer'
import { Sound } from './Sound'
import { Dancer } from './Dancer'
import { Scope } from './Scope'
import { useFrame } from './useFrame'

export function App() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [progress, setProgress] = useState('')
  const [wish, setWish] = useState('')
  const [asked, setAsked] = useState('')
  const [, redraw] = useState('')

  // Re-render only when something visible changed, not 60 times a second.
  useFrame(() => {
    const { running, conductor, position, focus } = player
    redraw([running, Math.floor(position * 4), conductor?.target, conductor?.dropBar, focus.size, agent.thought, agent.present, conductor?.track.title, conductor?.sceneIndex, player.queue.length].join())
  })

  const load = async () => {
    if (status === 'loading') return false
    if (status === 'ready') return true
    setStatus('loading')
    try {
      await player.load(setProgress)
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
    agent.tell(`Zuruf: ${text}`)
    setAsked(text)
    setWish('')
    // Loading right here uses the click the browser wants before it allows sound.
    await load()
  }

  const next = () => {
    if (!player.skip()) agent.tell('The human wants the next track now. Send one with start: "soon"')
  }

  const play = async (genre: GenreId) => {
    if (!(await load())) return
    setAsked('')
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
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  const { running, conductor, timeline, focus } = player
  const track = running ? conductor.track : null
  const position = player.position
  const bar = Math.floor(position)
  const upcoming = running ? timeline.upcoming(bar).filter((e) => e.layer !== 'fx').slice(0, 5) : []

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
        <p className={`who ${agent.present ? 'live' : ''}`}>{agent.present ? 'Claude is playing' : 'Autopilot'}</p>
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
            <button>Zurufen</button>
          </form>
          {asked && !agent.present && <p role="alert">Claude is not here to hear that. Run <b>claude</b> in the project folder and type <b>/dj</b>, your Zuruf is waiting.</p>}
          {asked && agent.present && !running && status === 'ready' && <p>Claude is working on “{asked}” …</p>}
          <nav>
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
              <button onClick={next}>Next track</button>
              {player.queue[0] && <small>then: {player.queue[0].title}</small>}
            </div>
          )}
          <div className="voice">
            {agent.thought && <p className="thought">{agent.thought}</p>}
            <Surface id="deck" />
          </div>
        <div className="code">
          {LAYERS.map((l) => (
            <CodeLayer
              key={l}
              player={player}
              layer={l}
              code={running ? (timeline.at(l, bar)?.code ?? null) : null}
              focused={focus.has(l)}
            />
          ))}
        </div>
        <section className="booth" aria-label="What the DJ is up to">
          <label className="leash">
            Leine
            <input
              type="range" min={0} max={1} step={0.01} defaultValue={agent.leash}
              onChange={(e) => (agent.leash = Number(e.target.value))}
              onPointerUp={() => agent.tell('Leine changed')}
            />
            <small>short: obeys, long: breaks out</small>
          </label>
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
        </section>
        </div>
        <aside>
          <Surface id="pad" />
          <Sound />
        </aside>
      </div>
      <Scope player={player} />
      <Dancer />
    </main>
  )
}
