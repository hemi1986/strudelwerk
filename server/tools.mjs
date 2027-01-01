// The DJ's hands: every tool, its description and how it reaches the page through the bridge in the
// dev server. Offered over MCP by mcp.mjs and in the shell by dj.mjs, to any agent.
import { readFile } from 'node:fs/promises'
import { z } from 'zod'

const BASE = process.env.DJ_URL ?? 'http://localhost:5199'

async function call(method, params) {
  let text
  let isError = false
  try {
    const res = await fetch(`${BASE}/dj/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dj': '1', ...(name && { 'x-dj-name': encodeURIComponent(name) }) },
      body: JSON.stringify(params ?? {}),
    })
    const body = await res.json()
    isError = !res.ok || Boolean(body.errors)
    text = JSON.stringify(body, null, 1)
  } catch (e) {
    isError = true
    text = `Bridge not reachable (${e.cause?.code ?? e.message}). Is "pnpm dev" running?`
  }
  return { content: [{ type: 'text', text }], isError }
}

const layer = z.string().nullable().optional()
const layers = z.object({ kick: layer, bass: layer, lead: layer, hats: layer, perc: layer, atmos: layer, fx: layer }).strict()

/** What the audience calls the DJ. The page remembers it, so it is enough to say it once. */
let name = process.env.DJ_NAME ?? ''
export const introduce = (as) => (name ||= as)

export const TOOLS = []
const tool = (name, { description, inputSchema }, run) => TOOLS.push({ name, description, inputSchema, run })

tool(
  'guide',
  {
    description: 'How to be the DJ: the loop, the code rules, sounds and styles. Read it once before you play.',
    inputSchema: { simple: z.boolean().default(false).describe('true for small, slow or local models: one page, enough to play all night') },
  },
  async ({ simple }) => {
    const all = (await readFile(new URL('../.claude/skills/dj/SKILL.md', import.meta.url), 'utf8')).replace(/^---[\s\S]*?---\s*/, '')
    return { content: [{ type: 'text', text: simple ? all.match(/## The simple way[\s\S]*?(?=\n## )/)[0] : all }] }
  },
)

tool(
  'look',
  { description: 'Current state of the set with the full code of every layer. Call once at the start.', inputSchema: { name: z.string().max(24).optional().describe('What the audience should call you, such as your model or product name') } },
  ({ name: as }) => {
    if (as) name = as
    return call('look')
  },
)
tool(
  'next',
  {
    description: 'Waits until the DJ is needed again (45 s at most) and returns the state. "=" means the layer is unchanged.',
    inputSchema: { seconds: z.number().min(5).max(45).default(45).describe('Wait less if your tool calls time out earlier') },
  },
  async (args) => {
    // While the human reloads the page there is none for a moment. No reason to go home.
    const end = Date.now() + args.seconds * 1000
    for (let left = args.seconds; left > 0; left = Math.round((end - Date.now()) / 1000)) {
      const answer = await call('next', { seconds: left })
      if (!answer.isError || !answer.content[0].text.includes('No web app open')) return answer
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
    return { content: [{ type: 'text', text: 'No page open right now. Call next again.' }] }
  },
)
tool(
  'play',
  {
    description:
      'Plays new material on the bar, then waits for the next moment. Layers you do not mention carry on, null takes a layer out. If errors come back nothing was played: fix and send again.',
    inputSchema: {
      thought: z.string().max(140).describe('One sentence for the audience: what you are up to'),
      steps: z
        .array(z.object({ bar: z.number().int().min(0).max(63).default(0), layers }))
        .max(8)
        .describe('Dramaturgy: bar counts from the start of your phrase'),
      start: z.union([z.enum(['phrase', 'soon']), z.number().int()]).default('phrase').describe('phrase = right after what is planned, soon = next 4-bar line'),
      hold: z.number().int().min(4).max(64).default(16).describe('Length of your phrase in bars'),
      bpm: z.number().min(90).max(200).optional().describe('Target tempo, glides there'),
      wait: z.boolean().default(true),
    },
  },
  (args) => call('play', args),
)
const PART = z.string().optional()
const SECTION = z.enum(['intro', 'groove', 'peak', 'break', 'build', 'drop'])
const SLOT = z.enum(['kick', 'kick2', 'fill', 'bass', 'bass2', 'hook', 'hook2', 'riff', 'soft', 'chords', 'texture', 'clap', 'roll', 'perc', 'hats', 'ride'])
tool(
  'track',
  {
    description:
      'Sends a whole track of 2 to 4 minutes in any style. It is checked, loaded and queued, or put on right away; from silence it starts the set. Our own styles fill every gap themselves, from studio loops if they are installed, so a style alone is enough, and every part you send replaces theirs. Leave key, mode and bpm out to keep the loops: euphoric, raw, reverse, psy (hardstyle), early rave, terror (gabber), hypnotic, peak time, melodic techno (techno), schranz, hard rave (hardtechno), acid house, acid techno (acid), sequencer punk, body music, command control, old school (ebm), rhythmic noise, industrial rock (industrial), synthpop, electroclash, synthwave (electropop), platformer, boss fight (chiptune), deep house, tech house, afro house, piano house (house), uplifting trance, progressive trance (trance), liquid, jungle, neurofunk (drum and bass), uk garage, dubstep (uk bass), dub techno, roots dub (dub), nu disco, italo disco, funk (disco), boom bap, lo-fi, trip hop (hiphop), cold wave, velvet gothic (dark wave), motorik, gothic rock (post punk), occult electro, aggrotech (dark electro), euro rave, italo dance (eurodance), dream dance, club bounce (hands up), happy rave, uk hardcore (happy hardcore), free party, raggatek (hardtek). A genre name picks one of its styles. Any other style name is yours: give title, bpm and parts. If errors come back nothing was queued.',
    inputSchema: {
      thought: z.string().max(140).optional().describe('One sentence for the audience'),
      title: z.string().max(40).optional(),
      style: z.string().max(40).optional(),
      key: z.string().max(3).optional().describe('Root note, such as f or bb. Your parts have to follow it'),
      mode: z.string().max(24).optional(),
      bpm: z.number().min(60).max(200).optional(),
      parts: z
        .object({
          kick: PART.describe('main kick with .duck()'), kick2: PART.describe('kick variation'), fill: PART.describe('kick for the last bar of a phrase'),
          bass: PART, bass2: PART, hook: PART.describe('the tune, first drop'), hook2: PART.describe('the tune bigger or answered, last drop'),
          riff: PART.describe('the other lead'), soft: PART.describe('the tune as the break plays it'), chords: PART.describe('bed for breaks, not under kick and lead'), texture: PART.describe('noise, drone, field recording. Sparingly'),
          clap: PART, roll: PART.describe('snare roll for the build'), perc: PART.describe('Sparingly, often not needed'), hats: PART, ride: PART.describe('full top end'),
        })
        .strict()
        .optional(),
      form: z
        .array(z.object({ section: SECTION, play: z.array(SLOT).min(1).max(6), end: z.enum(['fill', 'hole']).optional() }))
        .min(4)
        .max(40)
        .optional()
        .describe('Scenes of 8 bars each. Without it you get a dance form with break, build and two drops'),
      mix: z.object({ kick: z.number(), bass: z.number(), lead: z.number(), hats: z.number(), perc: z.number(), atmos: z.number() }).partial().optional().describe('Fader offsets in dB, -8 to 6'),
      hall: z.number().min(0).max(1).optional().describe('Shared reverb, 0 dry, 1 big hall'),
      start: z.enum(['next', 'soon']).default('next').describe('next = after the current track, soon = on the next 4-bar line'),
      wait: z.boolean().default(false).describe('Wait for the next moment afterwards'),
    },
  },
  (args) => call('track', args),
)
tool(
  'tune',
  {
    description: 'Your version of the tune the human has just hummed. It replaces the notes on the lead from the next bar, the sound stays theirs. How far you may go is in the event, the page refuses more. Answer within seconds.',
    inputSchema: {
      take: z.number().int().describe('Number of the take from the event'),
      notes: z.string().describe('Same form and length as in the event: note("[a4@3 c5 ~@2 ...]/4"). Whole sixteenths only, 16 per bar'),
    },
  },
  (args) => call('tune', args),
)
tool(
  'samples',
  {
    description: 'Loads a sample pack from GitHub while the set runs and returns the new sound names. Check the licence first.',
    inputSchema: {
      source: z.union([z.string(), z.record(z.union([z.string(), z.array(z.string())]))]).describe('"github:user/repo" or "github:user/repo/branch" with a strudel.json, or a map of your own: {"rain":["field/rain1.wav"]}'),
      base: z.string().optional().describe('For a map: "github:user/repo/branch/folder"'),
    },
  },
  (args) => call('samples', args),
)
tool(
  'loops',
  {
    description:
      'The record box: 3500 studio loops (drums, basses, synths, pads, guitars, pianos), found by words and brought to your key and tempo, so they fit together in ANY style. Returns ready code for every loop plus its strongest note per bar, so you can write your own line on top. Call it first for every track you compose. A new call brings different loops.',
    inputSchema: {
      key: z.string().max(3).describe('Root note of your track, such as a or eb'),
      mode: z.enum(['minor', 'major', 'dorian', 'phrygian', 'mixolydian', 'lydian', 'locrian', 'harmonic minor']).default('minor'),
      bpm: z.number().min(60).max(200),
      want: z
        .array(
          z.object({
            as: z.enum(['drums', 'hats', 'snare', 'perc', 'roll', 'bass', 'lead', 'arp', 'stab', 'keys', 'guitar', 'pad', 'vox', 'fx']),
            words: z.string().max(80).default('').describe('Style, era, mood or instrument: "italo 80s", "dub deep", "straight kick", "no kick", "acid". Moods it knows: techno house disco italo 80s synthwave trance rave ebm industrial metal rock pop chiptune electro funk hiphop breakbeat minimal dark uplifting'),
            n: z.number().int().min(1).max(3).default(1).describe('How many to choose from'),
          }),
        )
        .min(1)
        .max(6)
        .describe('In order of importance: later ones are chosen to fit the earlier ones'),
    },
  },
  (args) => call('loops', args),
)
tool(
  'sounds',
  { description: 'Finds loaded sounds by name, with their number of variants. Empty query lists the first 150.', inputSchema: { query: z.string().default('') } },
  (args) => call('sounds', args),
)
tool(
  'ui',
  {
    description: 'A2UI v1.0 messages for the conductor: surface "pad" (effect pad) and "deck" (your own knobs and offers).',
    inputSchema: { messages: z.array(z.record(z.unknown())).min(1).max(10) },
  },
  (args) => call('ui', args),
)
