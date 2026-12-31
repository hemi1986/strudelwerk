# What makes each style

Collected on 2026-12-26 before rebuilding the composer. Three kinds of evidence, marked in the text:
**[loops]** measured on professional loops (20 to 40 per group, pitch tracking, so shares are approximate),
**[code]** read off the screen in videos of people playing the style in Strudel, **[text]** articles and forums.
**[ours]** is our own conclusion and still has to survive listening.

## True for all of them [code]
- Three to six voices. One or two of them carry the track, the rest is drums and noise.
- Few pitches, much movement: filter, envelope and FM change while the notes stay.
- Something repeats exactly (`rib`) so that one change is an event.
- Bass is short and dry: `sawtooth`, `lpf` 100 to 200 plus envelope, `decay` about .15, then distortion. Not a detuned supersaw.

## Notes measured in loops [loops]
| group | notes per bar | pitches | favourite intervals (semitones) |
|---|---|---|---|
| EBM bass | 7, straight eighths | 4 | 0: 57 %, 1: 13 %, 3: 8 %, 10: 6 % |
| acid | 12 of 16 | 3 | 0: 57 %, 10: 8 %, 3: 7 %, 7: 6 % |
| techno bass | 6 | 4 | 0: 45 %, 3: 12 %, 10: 9 %, 1: 8 % |
| 80s and pop bass | 6, eighths, octave jumps | 5 | 0: 35 %, 3: 15 %, 5: 13 %, 10: 12 %, 7: 10 % |
| industrial bass | 5 | 3 | 0: 28 %, 11: 12 %, 3: 11 %, 1: 10 %, 6: 9 % |
| rave lead | 6 | 4 | 0: 45 %, 3: 11 %, 10: 10 %, 7: 9 % |
| trance bass | 6, often every third sixteenth | 4 | 0: 43 %, 7, 5, 10: 14 % each |
| trance lead | 8 | 6 | 0: 35 %, 3: 25 %, 7: 12 % |

## Recipes
- **EBM**: the bass is the song. One root in eighths or sixteenths, octave, minor second. Attack 0, short decay, sustain 0 [text]. Dry, snappy kick, backbeat snare, shouts, metal hits [text]. "Coding Music for Cold Machines": 132 bpm, f1 in sixteenths, saw plus wavetable, diode distortion, lead of only c, c#, f that answers the bass [code].
- **Acid**: kick, one 303 line, one chord hit with a lot of room, hats. Sixteenths, `lpf(200)`, `lpq(12)`, `distort("2.2:.3")`, the hand on the envelope [code]. Slides with octave jumps, 12-step patterns over four on the floor [text].
- **Hardstyle**: the tail of the kick plays the melody's notes, reverse bass exactly between kicks, saw lead in three layers, chords in the lead's rhythm, hardly any drums in the drop, phrases of 4 or 8 bars [text]. 150 to 160 bpm.
- **Gabber**: 909 overdriven far beyond the limit, hoover as a riff and not as a tune, rave stabs, much distorted percussion [text].
- **Hard techno**: kick in three layers, ride, distorted break, one short lead on the root, false drop without low end [text].
- **Techno**: rumble made from the kick's reverb, sixteenth pulse between the kicks, tuned toms, ghost kick before two and four, no big breaks [text].
- **Industrial**: distorted 909, march, noises, melody second to rhythm [text]; tritone and major seventh [loops].
- **Synthpop**: bass in octave eighths, a sequence and a tune that take turns, drum machine, arrangement in 16 bar blocks (a "Blue Monday" cover at 130 bpm) [code].
- **Chiptune**: two pulses, triangle, noise, each with one note at a time; chords as fast arpeggios; triangle as bass and kick; parts A A B B [code, text].

## Added on 2026-12-29
[text] only, nothing measured. Tempo ranges differ from source to source. Everything about single notes is [ours].
- **Deep house**: 118 to 125 bpm, minor sevenths, electric piano, a bass that supports, a touch of swing.
- **Tech house**: 126 to 132 bpm, the syncopated offbeat bass carries the track, ghost notes. Leading at Beatport in 2026.
- **Afro house**: 110 to 125 bpm, four on the floor under interlocking percussion, sixteenth shaker with moving accents, a log drum between kick and bass, few chords.
- **Trance**: progressive 126 to 132, uplifting 136 to 142 with longer progressions and breaks; supersaw, sidechain, rolling bass.
- **Melodic techno**: 120 to 128, sixteenth bass, a simple arpeggio that delay and automation bring to life.
- **Drum and bass**: 170 to 176, second kick on the "and" of three. Liquid: Rhodes, jazz, flowing bass. Neurofunk: cold, engineered bass. Jungle: about 160 to 168, lives by how the break is cut.
- **UK garage**: 130 to 134, kicks on steps 1 and 11, snares on 5 and 13, open hats on 3, 7, 11, 15, much swing (MPC 68).
- **Dubstep**: 140, kick on one, snare on three, sub below 60 Hz, wobble in time with the beat.
- **Dub techno**: minor chord stab, dotted delay, movement from the echo and not from swing.
- **Roots dub**: one drop: snare and kick on three, one is empty. Steppers: kick on all four, skank off the beat.
- **Disco**: 110 to 130, open hat off the beat, octave bass, flammed claps, muted guitar in sixteenths. Italo: the same octaves from a sequencer, 120 to 130.
- **Synthwave**: 80 to 118, gated snare, root jumping an octave in eighths or sixteenths, arpeggio.
- **Boom bap**: 80 to 105, about 60 % swing, snare on two and four, kicks around it.
- Found nothing solid on trip hop, lo-fi and funk; those are written from general knowledge and need an ear most.

## Sources
2026-12-29: edmprod.com (classic deep house, melodic techno, synthwave), native-instruments.com/blogs (deep house, afro house, uk garage, boom bap, disco), attackmagazine.com (uk-garage, basic-channel-style-dub-techno, 90s-boom-bap-hip-hop, cosmic-nu-disco), musicradar.com (6 jungle and dnb grooves, one drop reggae), theproducerschool.com (tech house bass, UK garage drums), en.wikipedia.org (Uplifting trance, One drop rhythm), beatportal.com (mid-year review 2026), elektronauts.com/t/50529. Read as search summaries, not page by page.

Videos: youtube.com/watch?v= GWXCCBsOMSg (trance), AifAIqHezb8 (cold machines), HkgV_-nJOuE (deep acid), IXnx_AAcmYY (hardstyle), ilF4t0jSBUo (Blue Monday), f5dJ-Wh6bx0 (chiptune).
Text: edmprod.com/how-to-make-hardstyle, edmprod.com/what-is-hardstyle, musicproductionwiki.com/articles/how-to-make-hardstyle, thehardcoreoverdogs.blogspot.com (2024/08 and 2025/08), theproducerschool.com (hard techno), attackmagazine.com (dark-techno-rumble, rolling-techno), musicradar.com (producers-guide-roland-tb-303), elektronauts.com/t/11394, kvraudio.com p=8989615, en.wikipedia.org (Electronic body music, Power noise), blog.landr.com (chiptune).
Found nothing solid on schranz and nothing precise on original EBM sequences.
