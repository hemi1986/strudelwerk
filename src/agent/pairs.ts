// Remembers which wish led to which track, see server/pairs.ts.
type Verdict = 'kept' | 'skipped'

const write = (entry: object) => {
  // A missing line is no reason to disturb a set.
  fetch('/pairs', { method: 'POST', headers: { 'x-dj': '1' }, body: JSON.stringify(entry) }).catch(() => {})
}
const ids = new Map<string, string>()

/** A track the page has accepted. `events` is what the DJ had heard since its last track. */
export function notePair(dj: string, leine: number, events: string[], before: object | null, track: { title: string }, sent: object) {
  const id = crypto.randomUUID()
  ids.set(track.title, id)
  write({ kind: 'track', id, dj, leine, events, before, title: track.title, track: sent })
}

/** What the human thought of a track, if the DJ sent it. */
export function noteVerdict(title: string, verdict: Verdict) {
  const id = ids.get(title)
  if (id) write({ kind: 'verdict', id, verdict })
}
