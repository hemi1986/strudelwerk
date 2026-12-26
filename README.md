# strudelwerk

An AI agent plays a live DJ set by writing [Strudel](https://strudel.cc) code. You conduct it.

![strudelwerk playing hardstyle: running code on the left, the effect pad on the right](docs/strudelwerk.png)

You pick a genre, the music never stops, and the code you hear is the code you see. Claude invents new patterns while the set is running, rebuilds the track when you change genre, and hands you controls it made up for the moment. You bend the sound on the pad, shout wishes and decide how long the leash is.

There is no API key involved. The DJ is a [Claude Code](https://claude.com/claude-code) session on your machine that talks to the page through a small local MCP server. Without it, an autopilot keeps the set going.

## Quick start

You need Node 24, [pnpm](https://pnpm.io) and a current Chrome.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5199 and click a genre. The first start downloads the drum samples and caches them in `.cache`, later starts work offline.

### Let Claude play

1. Keep `pnpm dev` running and start a set in the browser.
2. Run `claude` in this folder and approve the `dj` MCP server.
3. Type `/dj`.

Choose "always allow" for the DJ tools, otherwise a permission prompt interrupts the set. If Claude is late or offline, the autopilot takes over and keeps using its ideas.

## Conducting

| Control | What it does |
|---|---|
| **Genre** | Starts a set, or rebuilds the running one: new kick and bass arrive four bars into the change |
| **Pad** | Drag towards an effect, further out is stronger, let go and it springs back. Each genre has its own set |
| **Rim of the pad** | Hold to charge a drop, let go to fire it on the next four-bar line |
| **Layer name** | Click `kick`, `lead` and so on, and the pad only grabs those layers |
| **Zuruf** | A shout to the DJ, such as "more pressure, less melody" |
| **Leine** | The leash. Short: the DJ obeys. Long: it breaks out |
| **Esc** | Silence |

Zuruf and Leine are German for shout and leash. They stay.

Below the leash the agent builds its own controls with [A2UI](https://a2ui.org): knobs that are wired into the running code, and offers you can accept or refuse.

## Genres

| Genre | BPM | Recognise it by |
|---|---|---|
| EBM | 122 | Dry sequenced bass, gated snare |
| Techno | 134 | Rumble and hats, no tune |
| Acid | 138 | The 303 is the whole show |
| Industrial | 142 | Broken kick, machines, a big hall |
| Hardstyle | 152 | Distorted kick, reverse bass, a large melody |
| Gabber | 175 | Kick and hoover, little else |

Everything is in F minor, so any two genres can overlap during a change.

## How it works

```
Claude Code ── MCP (stdio) ── server/mcp.mjs
                                   │ HTTP, localhost only
                              server/bridge.ts (Vite dev server)
                                   │ WebSocket
                              the page: src/agent → src/engine → speakers
```

- **`src/engine/timeline.ts`** knows which code plays on which layer from which bar.
- **`src/engine/conductor.ts`** handles form, genre changes and drops, and is the autopilot.
- **`src/engine/compile.ts`** checks Strudel code before it may play. It also adds `knob()` and the instruments `.anthem() .stab() .pluck() .pad() .roll() .acid()`.
- **`src/engine/genres.ts`** holds the starting material: patterns, form, mix and space per genre.
- **`src/engine/dsp.ts`** synthesises the kicks, basses and screeches that per-note effects cannot reach.
- **`src/engine/console.ts`**, **`engineer.ts`** and **`master.ts`** are the mixing desk, automatic levels, pad effects and mastering.
- **`src/agent/`** contains the A2UI surfaces and the link to the agent.
- **`server/`** contains the bridge, the MCP server and the sample cache.
- **`.claude/skills/dj/`** teaches Claude how to play.

Code the agent sends runs in your browser. The check in `compile.ts` prevents musical accidents, it is not a sandbox. The bridge only accepts requests from your own machine with a custom header, so other websites cannot reach it.

## Development

```sh
pnpm test                          # timing, genre changes, code checks, sound rendering
pnpm build
```

These scripts need `pnpm dev` and drive a muted Chrome:

| Script | Purpose |
|---|---|
| `node scripts/guest-dj.mjs` | Plays through the real MCP server, the way Claude does |
| `node scripts/journey.mjs hardstyle ebm` | Logs what a listener gets after a click and a genre change |
| `node scripts/longset.mjs` | Travels through several genres and watches timing and memory |
| `node scripts/soundcheck.mjs` | Levels of every clip, the pad and a drop |
| `node scripts/record.mjs <dir>` | Records every genre to WAV |

`uv run --with numpy --with scipy python scripts/analyse.py <dir>/*.wav` reports punch, stereo width and spectrum of the recordings.

## Status

Early and loud. Planned next: conducting by gravity, with genres as masses and the set as a comet between them, and a second window with visuals for the projector.

## Credits

- [Strudel](https://strudel.cc) by Felix Roos, Alex McLean and contributors
- Drums from [uzu-drumkit](https://github.com/tidalcycles/uzu-drumkit) by Switch Angel, Mot4i and Ludens, and the Tidal drum machine samples
- Wavetables from [uzu-wavetables](https://github.com/tidalcycles/uzu-wavetables)

Samples are downloaded at runtime and are not part of this repository.

## License

[AGPL-3.0-or-later](LICENSE), like Strudel itself.
