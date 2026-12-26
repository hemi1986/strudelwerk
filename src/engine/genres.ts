import type { Genre, GenreId } from './types'

/** The demo genres: who is the star in the mix, and how big the room is. The music is in styles.ts. */
export const GENRE_BOOK: Record<GenreId, Genre> = {
  electropop: { bpm: '108–130', mix: { kick: -1, bass: 1, lead: 1, atmos: 1, hats: -1 }, hall: 0.4 },
  ebm: { bpm: '114–142', mix: { bass: 5, perc: 3, lead: -1, hats: -3, kick: 0 }, hall: 0.06 },
  techno: { bpm: '128–140', mix: { bass: 2, lead: -4, hats: 2 }, hall: 0.8 },
  acid: { bpm: '122–146', mix: { bass: 3, lead: -3, kick: -1 }, hall: 0.35 },
  industrial: { bpm: '104–145', mix: { perc: 4, atmos: 2, lead: -2, bass: -1 }, hall: 1 },
  hardtechno: { bpm: '148–158', mix: { kick: 4, perc: 2, lead: -2, bass: -1 }, hall: 0.5 },
  hardstyle: { bpm: '145–161', mix: { kick: 5, lead: 0, hats: -4, perc: -1, atmos: -1 }, hall: 0.35 },
  gabber: { bpm: '168–192', mix: { kick: 5, lead: 1, bass: -3, hats: -3 }, hall: 0.3 },
  chiptune: { bpm: '130–176', mix: { kick: -2, lead: 1, bass: 1, atmos: 2, hats: -2 }, hall: 0.05 },
}

export const CRASH = `stack(s("impact"), s("cr:1").gain(.8))`
/** Four bars of build-up before a section hits. No notes, they have to fit every key. */
export const RISERS = [
  `stack(s("sd:3*16").gain(saw.range(.15, .6)).hpf(saw.range(200, 900)), s("swell").gain(.7))`,
  `s("<sd:1*4 sd:1*8 sd:1*16 sd:1*32>").speed(saw.range(1, 1.5)).gain(saw.range(.3, .7)).room(.3)`,
]
