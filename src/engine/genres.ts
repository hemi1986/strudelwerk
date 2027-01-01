import type { Genre, GenreId } from './types'

/** The demo genres: who is the star in the mix, and how big the room is. The music is in styles.ts. */
export const GENRE_BOOK: Record<GenreId, Genre> = {
  electropop: { bpm: '96–130', mix: { kick: -1, bass: 1, lead: 1, hats: -1 }, hall: 0.4 },
  ebm: { bpm: '114–142', mix: { bass: 5, perc: 1, lead: -1, hats: -3, kick: 0 }, hall: 0.06 },
  techno: { bpm: '122–140', mix: { bass: 2, lead: -4, hats: 2 }, hall: 0.8 },
  acid: { bpm: '122–146', mix: { bass: 3, lead: -3, kick: -1 }, hall: 0.35 },
  industrial: { bpm: '104–145', mix: { perc: 1, lead: -2, bass: -1 }, hall: 1 },
  hardtechno: { bpm: '148–158', mix: { kick: 4, lead: -2, bass: -1 }, hall: 0.5 },
  hardstyle: { bpm: '145–161', mix: { kick: 5, lead: 0, hats: -4, perc: -1, atmos: -1 }, hall: 0.35 },
  gabber: { bpm: '168–192', mix: { kick: 5, lead: 1, bass: -3, hats: -3 }, hall: 0.3 },
  chiptune: { bpm: '130–176', mix: { kick: -2, lead: 1, bass: 1, hats: -2 }, hall: 0.05 },
  house: { bpm: '118–130', mix: { bass: 2, lead: -1, hats: 1 }, hall: 0.4 },
  trance: { bpm: '126–141', mix: { bass: 1, lead: 1, hats: 0 }, hall: 0.6 },
  'drum and bass': { bpm: '160–176', mix: { kick: 1, bass: 3, lead: -2, perc: 2 }, hall: 0.45 },
  'uk bass': { bpm: '130–142', mix: { bass: 4, lead: -2, perc: 2 }, hall: 0.4 },
  dub: { bpm: '118–146', mix: { bass: 4, lead: -1, hats: -2 }, hall: 0.9 },
  disco: { bpm: '100–128', mix: { bass: 2, lead: 0, hats: 1 }, hall: 0.3 },
  hiphop: { bpm: '80–94', mix: { kick: 1, bass: 2, lead: -1, perc: 2, hats: -2 }, hall: 0.25 },
  'dark wave': { bpm: '98–128', mix: { bass: 2, lead: 1, hats: -2 }, hall: 0.8 },
  'post punk': { bpm: '126–160', mix: { bass: 3, lead: 0, perc: 1, hats: -1 }, hall: 0.45 },
  'dark electro': { bpm: '112–142', mix: { bass: 3, lead: 0, perc: 1, hats: -3 }, hall: 0.55 },
  eurodance: { bpm: '132–146', mix: { kick: 1, bass: 2, lead: 1, hats: -1 }, hall: 0.35 },
  'hands up': { bpm: '138–150', mix: { kick: 2, bass: 2, lead: 1, hats: -1 }, hall: 0.4 },
  'happy hardcore': { bpm: '166–176', mix: { kick: 3, bass: 1, lead: 1, hats: -3 }, hall: 0.35 },
  hardtek: { bpm: '170–182', mix: { kick: 4, bass: 2, lead: -1, hats: -3 }, hall: 0.25 },
}

/** Opens a new section. A deep thump and nothing that hisses: no crash cymbals, no noise risers. */
export const HIT = `s("impact")`
