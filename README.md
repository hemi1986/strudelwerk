# strudelwerk

An AI agent plays a live DJ set by writing [Strudel](https://strudel.cc) code. You conduct it.

![strudelwerk playing dark disco: the track and the running code on the left, the effect pad and the bent body of the lead on the right, the DJ dancing on its leash at the bottom](docs/strudelwerk.png)

You ask for any style in your own words, the music never stops, and the code you hear is the code you see. The DJ looks up what makes the style, fetches samples if it needs them, writes one track after another and hands you controls it made up for the moment. You throw effects with the pad, bend the sound of every voice with your hands, shout wishes, hum a tune, clink a glass and decide how long the leash is. A second window fills a projector with pictures of what is playing.

There is no API key involved. The DJ is a coding agent on your machine, such as [Claude Code](https://claude.com/claude-code), that talks to the page through a small local server. Without it, an autopilot plays the demo genres.

## Quick start

You need Node 24, [pnpm](https://pnpm.io) and a current Chrome.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5199 and click a demo genre. The first start downloads the drum samples and caches them in `.cache`, later starts work offline.

### Let an agent play

Any coding agent that can run a shell command or speaks MCP can be the DJ.

1. Keep `pnpm dev` running and the page open.
2. Start your agent in this folder and tell it: **"Be the DJ."** It finds everything else in [AGENTS.md](AGENTS.md), sets itself up and says so if you have to do something.
3. Ask for something in the browser: "dub techno in the rain".

In Claude Code the MCP server and the command `/dj` are ready to use. Allow the DJ tools for good, otherwise a permission prompt interrupts the set. If the DJ is late or offline, the autopilot takes over and keeps using its ideas. The better a model writes code, the better it plays, and only one DJ can play at a time.

## Conducting

| Control | What it does |
|---|---|
| **Zuruf** | A shout to the DJ. Any style, or any wish such as "more pressure, less melody" |
| **Hum a tune** | Or press space. You get time to find your note, a count of four, then you hum 2, 4 or 8 bars and it becomes the lead, in the key of the track. From silence a small track grows around it. Wear headphones |
| **Noise** | The music plays on. Wait for `now!`, then make any noise: a glass, a clap, a knock on the table, a laugh. It joins the band on the next four-bar line, as hats, clap, thump, a stab in the key of the track or a shout. Its line stands below the voice it plays with, marked `you`: click its role for another one, × removes it. Pad and body of that voice act on it too. It stays over all tracks and after a reload, up to three at once. Wear headphones, or be clearly louder than the speakers |
| **Your tune** | Sits below the lead. Switch between your voice, your notes, the DJ's version and off. Its own leash says how far the DJ may change it: hands off, only slips, smooth it, make it big. Step through 40 instruments with the arrow keys, click the notes to edit them: drag them, pull their right edge, double click to remove or add one, Cmd+Z to go back. The DJ leaves alone what you set by hand |
| **Keep that!** | Or press K. Saves the last eight bars as a WAV that loops and as Strudel code, into the folder `moments`. The DJ hears that you loved it |
| **more** | During a set the visuals, the demos and what you kept are in here |
| **Demos** | Sixteen genres that play without a DJ. During a set they are under **more**, and the music is rebuilt, new kick and bass arrive after four bars |
| **Next track** | Skips to the next one |
| **Voices** | The row between pad and body says what both act on. Switch on as many as you like, `all` or none means everything. |
| **Pad** | Drag towards an effect, further out is stronger, let go and it springs back. Each genre has its own set |
| **Bodies** | Every voice is a living body with its own sound running along the skin. Grab the skin and bend it: buzz saw or soft, open or dark, long or short, wide or mono, loud or off, echo. It stays that way, a double click lets it go. With several voices chosen they all bend by the same amount, `~` marks a value in which they differ |
| **Rim of the pad** | Hold to charge a drop, let go to fire it on the next four-bar line |
| **Layer name** | Click `kick`, `lead` and so on, and the pad only grabs those layers |
| **Leine** | The leash for the set. The DJ dances on it: drag it to make it shorter or longer. Short: the DJ obeys. Long: it breaks out |
| **Esc** | Silence |

Zuruf and Leine are German for shout and leash. They stay.

What the DJ says and asks appears above the code. It builds these controls itself with [A2UI](https://a2ui.org): offers you can accept or refuse, and knobs that are wired into the running code. The plan for the next bars and the log are below the code.

The figure at the bottom dances to the kick it hears, not to a clock. Without a kick it sways with its eyes closed, and for a drop it puts on sunglasses.

## Visuals for the projector

![The visuals: laser beams behind the running Strudel code, the notes that sound are lit](docs/visuals.jpg)

**Visuals** at the top right, during a set under **more**, opens a second window that shows nothing but pictures. Drag it to the projector and click it for full screen. It has to be the same browser on the same computer, and the app may be covered or in another tab.

Eleven pictures follow the music: a tunnel, a mandala, the voices as liquid bodies, mountains made of the spectrum, a cathedral, the wave, walls of the code that is playing, a crowd of dancers, smoke, lasers and planets. A new part of the track brings a new picture, every track has its own colours, a build closes the curtain and the drop tears it open.

The planets are the genres, and the set is a comet among them. It circles the planet of the style that plays, a style with two names pulls it towards both, and when the genre changes it flies over. If the DJ has already sent the next track, the comet leans there before this one ends.

| Key | What it does |
|---|---|
| **Arrow keys**, **1** to **0** | Choose a picture. It stays |
| **P** | The planets |
| **C** | The running code over any picture, on and off. Notes light up in it while they sound. Otherwise it comes and goes by itself |
| **Space** | The visuals choose again |
| **Click** or **F** | Full screen on and off |

The kick moves the pictures instead of flashing them, but they are still fast and bright. If your system asks for reduced motion, they stay calmer.

## A chat that votes

The stream functions are off unless you ask for them when you start the server:

```sh
pnpm stream              # instead of pnpm dev
PORT=5299 pnpm stream    # on another port
TWITCH=name pnpm stream  # with the name of your channel
```

In PowerShell on Windows it is `$env:TWITCH="name"; pnpm stream`.

The chat, below the demos or under **more**, lets an audience choose where the set goes. Every track is one round with four genres to choose from: three neighbours of the one that plays and one from far away. A viewer types the number, `!dub` or a style such as `!jungle`. Everybody has one vote and the last one counts. The winner is the next track. If nobody votes, chance decides.

The DJ hears who won and writes the track. It gets a good minute for that, so the round closes earlier when a DJ plays. If it is late or there is none, the autopilot plays a track of that genre. The DJ is told the name of the genre and nothing else that a viewer wrote.

The line below the track has the rules:

| Rule | What it does |
|---|---|
| **vote on** | Every track, every second one and so on. The genre that won plays until the next vote is decided, for the DJ and the autopilot alike. If you choose another one yourself, yours counts |
| **stream shows** | The code, the pictures, or both in turns: the pictures take over for a drop and for the beginning and the end of a vote |
| **calm pictures** | The pictures in the stream window move less, and the five that flicker most stay away. On from the start. This is no guarantee for photosensitive viewers, so warn them all the same |
| **chat pulls the leash** | Viewers type `!short` or `!long`. A pull lasts a minute, and the leash moves to the side with more hands. You can still drag it yourself |

**End stream**, next to **Stop**, lets the running track play to its end, then the music stops and the stream window says goodbye. Until then a second click takes it back. Without the stream functions the button is called **End after this track**.

**Stream window**, next to **Visuals**, is what the audience sees: the title, the running code, the DJ on its leash and the vote, without your controls. It says that an AI plays by writing code, whether it is writing right now, and also when the autopilot stands in. A track counts as the DJ's own only if it sent code for it, not just the name of a style. Capture this window, not the app, and take the sound from the app.

In the visuals the votes are at the bottom. When a round begins and before it closes, the planets come on with the names of the choices, and the comet leans to where the votes are.

The chat is the one of a Twitch channel: type its name and click **Let its chat vote**. strudelwerk only reads, it needs no account and never writes there. Twitch does not document reading without an account, so this may end one day. As a stream arrives some seconds late, the clock runs out ten seconds before the votes are counted. **Invent a chat** makes one up, to try everything without a stream. You can vote along in the line below the track, and **Next track** counts early. These rules stay after a reload.

## Buttons on a Stream Deck

Every button is a plain address, so it works no matter which window is in front. In the Stream Deck software take the action **Website**, switch on the background GET request and enter one of these. The page has to be open, and you must have started music in it once.

| Address | What it does |
|---|---|
| `http://localhost:5199/deck/next` | Next track |
| `/deck/keep` | Keep that! |
| `/deck/hum`, `/deck/noise` | Hum a tune, make a noise |
| `/deck/drop` | A drop on the next four-bar line |
| `/deck/effect?name=echo&bars=2` | An effect of the pad for some bars: `open`, `muffle`, `thin`, `echo`, `hall`, `loop`, `gate`, `tape`, `scream`, `crush`, `swirl` |
| `/deck/wish?text=more pressure` | A Zuruf |
| `/deck/leash?by=0.2`, `/deck/leash?to=1` | Longer or shorter leash |
| `/deck/genre?name=techno` | A demo genre |
| `/deck/shows?view=code` | What the stream shows: `code`, `pictures` or `turns` |
| `/deck/end` | This track is the last one, then the music stops. Once more takes it back |
| `/deck/stop` | Silence, press twice within two seconds |

Websites cannot press these buttons, the bridge refuses requests from browsers.

## Demo genres

They play without a DJ, one composed track after another. Every track has its own key, tempo, chords, tune, sounds and form.

| Genre | Styles |
|---|---|
| Electropop | synthpop, electroclash, synthwave |
| EBM | sequencer punk, body music, command control, old school |
| Techno | hypnotic, peak time, melodic techno |
| Acid | acid house, acid techno |
| Industrial | rhythmic noise, industrial rock |
| Hardtechno | schranz, hard rave |
| Hardstyle | euphoric, raw, reverse, psy |
| Gabber | early rave, terror |
| Chiptune | platformer, boss fight |
| House | deep house, tech house, afro house, piano house |
| Trance | uplifting trance, progressive trance |
| Drum and bass | liquid, jungle, neurofunk |
| UK bass | uk garage, dubstep |
| Dub | dub techno, roots dub |
| Disco | nu disco, italo disco, funk |
| Hiphop | boom bap, lo-fi, trip hop |
| Dark wave | cold wave, velvet gothic |
| Post punk | motorik, gothic rock |
| Dark electro | occult electro, aggrotech |
| Eurodance | euro rave, italo dance |
| Hands up | dream dance, club bounce |
| Happy hardcore | happy rave, uk hardcore |
| Hardtek | free party, raggatek |

The DJ can use these styles too and replace any part of a track with its own, or write in a style that is not listed.

## The notebook

Every track a DJ sends is written to `pairs/pairs.jsonl`: what you had asked for, what was playing, the DJ's name, the track, and later whether you kept it or skipped it. The file stays on your machine and is not part of the repo. With enough lines it can teach a small local model to be the DJ. Before you train on it, check which DJ wrote the lines and whether its provider allows that.

## Instruments

The synths are recordings of 77 presets of [Surge XT](https://surge-synthesizer.github.io), an open synthesizer, in `public/instruments`, from leads and basses to pianos, organs, mallets, strings and winds, plus five of its kicks. They ship with the repo. What you record with Surge XT is yours, [factory presets included](https://surge-synthesizer.github.io/faq). To add more:

1. Unpack `surge-xt-macos-1.3.4-pluginsonly.zip` from the [releases](https://github.com/surge-synthesizer/releases-xt/releases) to `.cache/surge/zip`.
2. Clone the tag `release_xt_1.3.4` of [surge](https://github.com/surge-synthesizer/surge) to `.cache/surge/src` for the presets.
3. Add a line to `scripts/instruments.py` and run `uv run scripts/instruments.py <name>`.

The five guitars (clean, nylon, lead, power chords, palm mutes) are made from recordings by [FreePats](https://freepats.zenvoid.org), dedicated to the public domain (CC0), and ship with the repo too. Amplifier and speaker are a few lines in `scripts/guitars.py`. To change them, unpack the small bridge set of the [clean electric](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html), the direct electric from the same page and the [nylon guitar](https://freepats.zenvoid.org/Guitar/acoustic-guitar.html), each as SFZ with FLAC, to `.cache/guitars/clean`, `direct` and `nylon`, then run `uv run scripts/guitars.py`.

The bowed strings, the oboe, the muted trumpet and a few strangers (psaltery, đàn tranh, glass harp, bowed vibraphone, three string machines) are made from CC0 recordings by `uv run scripts/acoustic.py`. It fetches what it needs to `.cache/acoustic`, tunes and levels it.

### Studio loops

With loops the demo genres sound a lot more like records. They come from [MusicRadar's SampleRadar](https://www.musicradar.com/news/tech/free-music-samples-royalty-free-loops-hits-and-multis-to-download), free to use in music but not to be handed on, so everybody fetches their own copy into `.cache`. You need [uv](https://docs.astral.sh/uv/) and about 8 GB of space. On Ubuntu and Debian, WSL included, also `sudo apt install libatomic1`.

```sh
pnpm loops
```

It downloads several GB, puts bands together for the demo genres, makes instruments out of single notes and indexes 3500 loops the DJ can search and fit to any key and tempo. If it is interrupted, start it again.

Ten hardstyle kicks and ten basses to go with them ship with the repo. More can come from your own files in `.cache/hardstyle`, put them there before you run it. Without any of this the genres play on synthesisers.

## How it works

```
any agent ── MCP (server/mcp.mjs) or shell (server/dj.mjs)
                                   │ HTTP, localhost only
                              server/bridge.ts (Vite dev server)
                                   │ WebSocket
                              the page: src/agent → src/engine → speakers
```

- **`src/engine/timeline.ts`** knows which code plays on which layer from which bar.
- **`src/engine/conductor.ts`** plays tracks scene by scene and handles genre changes and drops.
- **`src/engine/composer.ts`** writes a track, or turns the agent's brief into one. `styles.ts` says what makes a style (with `club.ts`, `deep.ts`, `warm.ts` and `ebm.ts`, built from `bricks.ts`), `leads.ts` holds the lead sounds, `theory.ts` the notes, chords and tunes.
- **`src/engine/compile.ts`** checks Strudel code before it may play. It also adds `knob()` and the instruments `.anthem() .stab() .pluck() .pad() .roll() .acid()`.
- **`src/engine/dsp.ts`** synthesises the kicks, basses and screeches that per-note effects cannot reach.
- **`src/engine/console.ts`**, **`engineer.ts`** and **`master.ts`** are the mixing desk, automatic levels, pad effects and mastering. Behind a kick, percussion and beds are held back, so a track does not get crowded.
- **`src/engine/shape.ts`** is what your hands do to a voice: part of it happens inside the notes, the rest in the voice's own channel.
- **`src/engine/tape.ts`** always records the last 45 seconds, `moments.ts` cuts the kept bars out of it.
- **`src/hum/`** listens: `mic.ts` records on the audio clock, `ear.ts` turns a voice into notes on the grid, `edit.ts` moves them by hand, `session.ts` puts them on the lead and asks the DJ for a better version. The recording never leaves your computer, the DJ only gets notes.
- **`src/noise/`** does the same for noises: `ear.ts` cuts one out of the recording, finds its pitch and its job, `session.ts` lets it play next to the code of its layer. `shelf.ts` keeps the noises in the browser's own storage, so they survive a reload and go nowhere else.
- **`src/chat/`** is the vote: `ballot.ts` reads and counts votes, `session.ts` runs a round per track, `tug.ts` pulls the leash, `crowd.ts` is the invented chat.
- **`src/chat/twitch.ts`** reads the chat of a channel.
- **`src/stream/`** is the stream window. It draws what `feed.ts` sends and never loads the player.
- **`src/ui/`** draws the code, the pad, the bodies (`Sound.tsx`) and the dancer.
- **`src/visuals/`** is the second window: `feed.ts` answers it from the app, `signal.ts` turns that into movement, `director.ts` chooses the picture, `page.ts` sets the code in lines, `voyage.ts` knows the planets and flies the comet, `shaders.ts` holds all pictures and `screen.ts` draws them.
- **`src/agent/`** contains the A2UI surfaces and the link to the agent.
- **`server/`** contains the bridge, the DJ's tools (`tools.mjs`, offered by `mcp.mjs` and `dj.mjs`), the sample cache, the loop search (`scripts/loops.py`) and the folder for kept moments and the notebook (`pairs.ts`).
- **`.claude/skills/dj/`** teaches an agent how to play. The tool `guide` hands it to those that do not read skills.

Code the agent sends runs in your browser. The check in `compile.ts` prevents musical accidents, it is not a sandbox. The bridge only accepts requests from your own machine with a custom header, so other websites cannot reach it.

## Development

```sh
pnpm test                          # timing, genre changes, code checks, sound rendering
pnpm build
```

These scripts need `pnpm dev` and drive a muted Chrome. The newest page gets the DJ, so do not run them against a set that is playing. Use a second copy of the folder on its own port instead:

```sh
PORT=5299 pnpm dev
APP_URL=http://localhost:5299 node scripts/longset.mjs
```

| Script | Purpose |
|---|---|
| `node scripts/guest-dj.mjs` | Plays through the real MCP server, the way an agent does |
| `node scripts/journey.mjs hardstyle ebm` | Logs what a listener gets after a click and a genre change |
| `node scripts/longset.mjs` | Travels through several genres and watches timing and memory |
| `node scripts/anystyle.mjs` | A style without a demo: Zuruf, samples from GitHub, whole tracks |
| `node scripts/levels.mjs` | Loudness of every part in every style |
| `node scripts/shapes.mjs` | Bends the lead in every direction and measures what comes out |
| `node scripts/soundcheck.mjs` | Genre change, pad effects and a drop |
| `node scripts/record.mjs <dir>` | Records every style to WAV |

`uv run --with numpy --with scipy python scripts/analyse.py <dir>/*.wav` reports punch, stereo width and spectrum of the recordings.

`demos/` holds test pieces for [strudel.cc](https://strudel.cc): paste one, press ctrl+enter and judge a sound by ear before it goes into the app. What makes each style is collected in [docs/styles-research.md](docs/styles-research.md).

## Status

Early and loud.

## Credits

- [Strudel](https://strudel.cc) by Felix Roos, Alex McLean and contributors
- Drums from [uzu-drumkit](https://github.com/tidalcycles/uzu-drumkit) by Switch Angel, Mot4i and Ludens, and the Tidal drum machine samples
- Wavetables from [uzu-wavetables](https://github.com/tidalcycles/uzu-wavetables)
- Synths, keys, strings and winds recorded with [Surge XT](https://surge-synthesizer.github.io), from presets by its authors and community. Who made which one is in `scripts/instruments.py`
- Guitars from [FreePats](https://freepats.zenvoid.org) (CC0)
- Violin, celli, oboe and muted trumpet from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), psaltery, đàn tranh, glass harp and bowed vibraphone from [VCSL](https://github.com/sgossner/VCSL), both by Versilian Studios (CC0)
- `blackheart`, `ironface` and `zinc` from [String Cyborgs](https://github.com/sfzinstruments/karoryfer.string-cyborgs) by Karoryfer Samples (CC0)
- Hardstyle kicks by [Harha](https://freesound.org/people/Harha/), from the packs [Harha's Hardstyle Kicks](https://freesound.org/people/Harha/packs/18234/) and [Hardstyle Kick Pack 01](https://freesound.org/people/Harha/packs/8087/) (CC0). One of them, `harhareverse`, is [Hardstyle Kick 01 (Reversed Bass)](https://freesound.org/s/129074/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), shortened, resampled and levelled. The reverse and distorted basses are made from the tails of the CC0 ones, see `scripts/kicks.py`

These instruments are part of the repository. Drums, wavetables and studio loops are not, they are downloaded to your machine. Packs that the DJ adds during a set come from GitHub under their own licences.

## License

[AGPL-3.0-or-later](LICENSE), like Strudel itself.
