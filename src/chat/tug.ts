/** Seconds one message keeps pulling. */
const HOLDS = 60
/** With everybody on one side the leash goes from end to end in this many seconds. */
const END_TO_END = 45
/** Fewer hands than this pull more slowly, or a single viewer would swing the DJ around. */
const STRONG = 6

/** The chat at both ends of the leash: "!short" and "!long" pull, and everybody has two hands only. */
export class Tug {
  private pulls = new Map<string, { by: 1 | -1; until: number }>()

  /** @param now in seconds */
  hear(who: string, text: string, now: number) {
    const said = text.replace(/[^\x20-\x7e]/g, '').trim().toLowerCase()
    const by = /^!(long|lang)$/.test(said) ? 1 : /^!(short|kurz)$/.test(said) ? -1 : 0
    if (by) this.pulls.set(who, { by, until: now + HOLDS })
    return by !== 0
  }

  /** Hands on each side. */
  hands(now: number) {
    let [short, long] = [0, 0]
    for (const [who, { by, until }] of this.pulls) {
      if (until < now) this.pulls.delete(who)
      else if (by > 0) long++
      else short++
    }
    return { short, long }
  }

  /** Where the leash is after some seconds of pulling. */
  pull(leash: number, now: number, passed: number) {
    const { short, long } = this.hands(now)
    if (short === long) return leash
    return Math.max(0, Math.min(1, leash + ((long - short) / Math.max(STRONG, long + short)) * (passed / END_TO_END)))
  }
}
