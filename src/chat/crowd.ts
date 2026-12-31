import type { GenreId } from '../engine/types'

const TALK = ['nice', 'this kick!', 'hello from the train', 'what is this', 'louder', 'who writes this code?', '!help', 'I love it']
const VIEWERS = 60

/** Where chat messages come from. Returns how to stop it. */
export type Source = (hear: (who: string, text: string) => void, choices: () => readonly GenreId[]) => () => void

/** An invented chat, to try the vote without a stream. Some genres are more popular than others, and people change their minds. */
export const crowd: Source = (hear, choices) => {
  const liked = new Map<GenreId, number>()
  let timer: ReturnType<typeof setTimeout>
  const speak = () => {
    timer = setTimeout(speak, 300 + Math.random() * 2700)
    const who = `viewer${Math.floor(Math.random() * VIEWERS)}`
    const open = choices()
    let best = 0
    let love = -1
    open.forEach((genre, i) => {
      if (!liked.has(genre)) liked.set(genre, Math.random())
      const now = liked.get(genre)! + Math.random() * 1.2
      if (now > love) [best, love] = [i, now]
    })
    if (Math.random() < 0.12) return hear(who, Math.random() < 0.6 ? '!long' : '!short')
    const talks = !open.length || Math.random() < 0.3
    hear(who, talks ? TALK[Math.floor(Math.random() * TALK.length)] : Math.random() < 0.6 ? String(best + 1) : `!${open[best]}`)
  }
  timer = setTimeout(speak, 1000)
  return () => clearTimeout(timer)
}
