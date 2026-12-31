import { Director, paletteOf, PICTURES, VOYAGE } from './director'
import { Poll } from './poll'
import { Screen } from './screen'
import { CHANNEL, Senses, type Frame } from './signal'
import { Voyage } from './voyage'

const canvas = document.querySelector('canvas')!
const hint = document.querySelector('p')!
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** What the app said last. An answer that never comes must not stop the picture. */
const app = { frame: null as Frame | null, heard: -Infinity, asked: -Infinity, waiting: false }
const channel = new BroadcastChannel(CHANNEL)
channel.onmessage = ({ data }: MessageEvent<Frame>) => {
  if (typeof data !== 'object') return
  const now = performance.now()
  // With several apps open, the one that plays wins.
  if (!data.running && app.frame?.running && data.page !== app.frame.page && now - app.heard < 1000) return
  app.frame = data
  app.heard = now
  app.waiting = false
}
function ask(now: number) {
  if (app.waiting && now - app.asked < 250) return
  app.waiting = true
  app.asked = now
  channel.postMessage('now?')
}

let shown = -Infinity
const KEYS = 'Click for full screen. Arrow keys change the picture, P shows the planets, C shows the code, space lets it choose again.'
function say(now: number) {
  const missing = now - app.heard > 3000 && now > 3000
  const moved = now - shown < 3000
  const text = missing ? 'No music here yet. Open strudelwerk in this browser and start a set.' : KEYS
  document.body.classList.toggle('quiet', !moved && !(missing && now < 20_000))
  if (hint.textContent !== text) hint.textContent = text
}

async function fullScreen() {
  if (document.fullscreenElement) return document.exitFullscreen()
  await document.documentElement.requestFullscreen()
}
/** A projector must not go to sleep in the middle of the set. */
const stayAwake = () => document.visibilityState === 'visible' && navigator.wakeLock?.request('screen').catch(() => {})

function run() {
  const screen = new Screen(canvas)
  const senses = new Senses(calm)
  const director = new Director()
  const voyage = new Voyage()
  const part = (name: string) => document.querySelector<HTMLElement>(name)!
  const poll = new Poll(part('#vote'), part('#vote h1'), part('#vote time'), part('#vote ol'), part('#names'))
  if (import.meta.env.DEV) Object.assign(window, { visuals: { app, senses, director, screen, voyage } })

  addEventListener('pointermove', () => (shown = performance.now()))
  addEventListener('click', () => fullScreen().catch(console.warn))
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (step) director.choose(director.picture + step) && screen.change()
    else if (/^\d$/.test(e.key)) director.choose((Number(e.key) + PICTURES.length - 1) % PICTURES.length) && screen.change()
    else if (e.key === 'p') director.choose(VOYAGE) && screen.change()
    else if (e.key === ' ') director.letGo()
    else if (e.key === 'c') director.toggleWords()
    else if (e.key === 'f') fullScreen().catch(console.warn)
    else return
    e.preventDefault()
  })
  document.addEventListener('visibilitychange', stayAwake)
  stayAwake()
  // The graphics card was taken away, for example by another display. Starting over is the way back.
  canvas.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 1000))

  let before = performance.now()
  requestAnimationFrame(function tick(now) {
    const passed = Math.max(0, (now - before) / 1000)
    before = now
    ask(now)
    const frame = now - app.heard < 1500 ? app.frame : null
    senses.feel(frame, now / 1000, Math.min(passed, 0.1))
    voyage.follow(frame, senses, Math.min(passed, 0.1))
    if (director.follow(frame)) screen.change()
    screen.draw(frame, senses, voyage, { picture: director.picture, mirror: director.mirror, words: director.words, palette: paletteOf(frame?.running ? frame.title : '') }, now / 1000, passed)
    // The same squeeze as in the frame of the shaders.
    const squeeze = 1 - senses.kick * 0.07 - senses.drop * 0.25 + senses.tension * 0.35
    poll.show(frame?.vote ?? null, frame?.vote?.hot && director.picture === VOYAGE ? voyage : null, squeeze)
    say(now)
    requestAnimationFrame(tick)
  })
}

try {
  run()
} catch (e) {
  console.error(e)
  document.body.classList.remove('quiet')
  hint.textContent = `The visuals cannot start: ${e instanceof Error ? e.message : e}`
}
