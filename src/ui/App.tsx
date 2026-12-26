import { useEffect, useState } from 'react'
import { agent } from '../agent/link'
import { showGenrePad, Surface } from '../agent/surfaces'
import { player } from '../engine/player'
import { GENRE_BOOK } from '../engine/genres'
import { GENRES, LAYERS, type GenreId } from '../engine/types'
import { CodeLayer } from './CodeLayer'
import { Scope } from './Scope'
import { useFrame } from './useFrame'

export function App() {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [progress, setProgress] = useState('')
  const [wish, setWish] = useState('')
  const [, redraw] = useState('')

  // Re-render only when something visible changed, not 60 times a second.
  useFrame(() => {
    if (status !== 'ready') return
    const { running, conductor, position, focus } = player
    redraw([running, Math.floor(position * 4), conductor?.target, conductor?.dropBar, focus.size, agent.thought, agent.present].join())
  })

  const play = async (genre: GenreId) => {
    if (status === 'loading') return
    if (status !== 'ready') {
      setStatus('loading')
      try {
        await player.load(setProgress)
      } catch (e) {
        console.error(e)
        setProgress(e instanceof Error ? e.message : String(e))
        return setStatus('error')
      }
      setStatus('ready')
    }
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

      <nav>
        {GENRES.map((g) => (
          <button
            key={g}
            onClick={() => play(g)}
            disabled={status === 'loading'}
            className={running ? (conductor.genre === g ? 'here' : conductor.target === g ? 'there' : '') : ''}
          >
            {g} <small>{GENRE_BOOK[g].bpm}</small>
          </button>
        ))}
        {status === 'loading' && <p>loading {progress} …</p>}
        {status === 'error' && <p role="alert">Loading failed: {progress}. Click a genre to try again.</p>}
        {status === 'idle' && <p>Click a genre and the set starts.</p>}
      </nav>

      {agent.thought && <p className="thought">{agent.thought}</p>}

      <div className="stage">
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
        <aside>
          <Surface id="pad" />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!wish.trim()) return
              agent.tell(`Zuruf: ${wish.trim()}`)
              setWish('')
            }}
          >
            <input value={wish} onChange={(e) => setWish(e.target.value)} placeholder="Tell the DJ something" aria-label="Zuruf" maxLength={200} />
            <button>Zurufen</button>
          </form>
          <label className="leash">
            Leine
            <input
              type="range" min={0} max={1} step={0.01} defaultValue={agent.leash}
              onChange={(e) => (agent.leash = Number(e.target.value))}
              onPointerUp={() => agent.tell('Leine changed')}
            />
            <small>short: obeys, long: breaks out</small>
          </label>
          <Surface id="deck" />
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
        </aside>
      </div>
      <Scope player={player} />
    </main>
  )
}
