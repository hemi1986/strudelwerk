# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "soundfile", "librosa", "pedalboard"]
# ///
"""The DJ's record box: every loop in .cache/packs, found by words and made to fit.

    uv run scripts/loops.py index          # listens to everything once, a few minutes
    echo '{"key": "a", "bpm": 120, "want": [{"as": "bass", "words": "italo"}]}' | uv run scripts/loops.py find

`find` picks the loops that suit the words, the scale and each other, brings them to the wanted
tempo and key and writes them to .cache/kits/loops. The dev server calls it for the MCP tool "loops".
"""
import json
import re
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import kits  # noqa: E402
import numpy as np  # noqa: E402

INDEX = kits.OUT / "loops.json"

# What a loop is, by its path. The first match counts.
KINDS = [
    ("", r"mix(?![a-z])|full loops|multi|/hits|hit-|_hits|vocoder0|crowd|loops with bass|rise\b|sweep"),
    ("roll", r"trance-basics/rolls"),
    ("hats", r"hatloop|cymbal|justloop"),
    ("snare", r"snare|claploop"),
    ("perc", r"perc|tamb|noisepuls"),
    ("drums", r"beat|drum|kickloop|eighties08|disco_drum|/dd_|gameboy/|8bit_style/"),
    ("bass", r"bass|/am_bastat|subs?\b|lowend|techno-bass"),
    ("arp", r"arp(?!une)|seq|ditz|ticker|sh101 loops|tb303"),
    ("vox", r"vox|voice|wooh|robot(?!ic)"),
    ("keys", r"piano|clav|keys"),
    ("guitar", r"guit"),
    ("stab", r"stab|chunk|slammer|stacco|orch|hoov|poppy|juno_popper"),
    ("pad", r"pad|string|atmos|ambience|choir|glasswave|chords"),
    ("fx", r"fx|noise(?!r)|glitch"),
    ("lead", r"."),
]
# Which music a pack is good for. The agent searches for these words.
MOODS = {
    "303-style-acid": "acid house techno 303 squelch",
    "8-bit-bonanza": "chiptune 8bit game fm digital",
    "80s-heat": "80s synthwave retro pop rock synthpop power",
    "bboy-electro": "electro breakdance hiphop funk breakbeat 80s robot",
    "berlin-beat": "minimal techno deep house berlin dub tech",
    "distorted-drum-loops": "distorted industrial lofi trash rock hard broken",
    "dutch-house": "house electro bigroom club edm dutch",
    "eighties": "80s synthpop pop new wave ballad synthwave funk",
    "electronic-pop": "pop electropop dance indie",
    "future-rave": "rave edm bigroom festival techno hoover",
    "hi-nrg": "hi-nrg disco 80s italo eurobeat gay club synthpop",
    "industrial": "industrial metal dark gothic ebm noise",
    "industrial-metal": "industrial metal hard dark rock aggressive",
    "instant-hooks": "hook catchy edm pop house melody",
    "italodisco": "italo disco 80s space synthwave retro nu-disco",
    "old-school-euphoria": "trance euphoric 90s eurodance dance uplifting",
    "rave": "rave breakbeat hardcore 90s oldschool jungle",
    "retro-video-game": "chiptune 8bit game nintendo lofi",
    "robotic-synthpop": "synthpop kraftwerk robot electro minimal",
    "sampleradar-EBM": "ebm dark wave body industrial cold minimal",
    "techno-125bpm": "techno house tech minimal club",
    "techno-130bpm": "techno club driving",
    "techno-132bpm": "techno club driving hard",
    "techno-bass": "techno bass deep dark rolling",
    "trance": "trance uplifting euphoric melodic progressive",
    "trance-basics": "trance club drums progressive",
    "trance-essentials": "trance progressive goa psy melodic",
    "warehouse-techno": "techno warehouse deep dub house minimal",
}
BEATS = {"drums", "hats", "snare", "perc", "roll"}
LEVELS = {"drums": "kick", "snare": "perc", "bass": "bass", "lead": "hook", "arp": "riff", "keys": "riff", "guitar": "riff", "stab": "riff", "pad": "chords", "vox": "riff", "fx": "perc"}
# Kinds that may stand in when there is nothing better.
COUSINS = {"lead": ["arp", "stab"], "arp": ["lead"], "stab": ["keys", "lead"], "keys": ["stab"], "pad": ["stab"], "snare": ["perc"], "hats": ["perc"], "perc": ["hats", "snare"]}
MODES = {
    "minor": [0, 2, 3, 5, 7, 8, 10], "major": [0, 2, 4, 5, 7, 9, 11], "dorian": [0, 2, 3, 5, 7, 9, 10], "phrygian": [0, 1, 3, 5, 7, 8, 10],
    "mixolydian": [0, 2, 4, 5, 7, 9, 10], "lydian": [0, 2, 4, 6, 7, 9, 11], "locrian": [0, 1, 3, 5, 6, 8, 10], "harmonic minor": [0, 2, 3, 5, 7, 8, 11],
}


def kind_of(rel: str) -> str:
    # The name of the pack says nothing about the single loop, except where it holds one kind only.
    text = rel.lower() if rel.startswith(("trance-basics", "techno-bass", "distorted", "retro", "trance-essentials")) else "/" + rel.lower().split("/", 1)[1]
    return next(kind for kind, pattern in KINDS if re.search(pattern, text))


def listen(path: Path) -> dict | None:
    try:
        rel = kits.REL[path]
        kind = kind_of(rel)
        bars = kits.bars_of(path) if kind else 0
        if not bars:
            return None
        info = kits.sf.info(path)
        entry = {"file": rel, "kind": kind, "bpm": round(kits.tempo_of(path, info.frames / info.samplerate), 2), "bars": bars}
        y = kits.loop(path).mean(0)
        if np.abs(y).max() < 0.01:
            return None
        spectrum = np.abs(np.fft.rfft(y)) ** 2
        hz = np.fft.rfftfreq(len(y), 1 / kits.RATE)
        entry["bright"] = round(float(np.sum(spectrum[hz > 2500]) / np.sum(spectrum)), 3)
        entry["busy"] = round(len(kits.librosa.onset.onset_detect(y=y, sr=kits.RATE)) / bars, 1)
        if kind in BEATS:
            low = float(np.sum(spectrum[(hz > 30) & (hz < 120)]) / np.sum(spectrum))
            entry["beat"] = "no kick" if low < 0.12 or re.search(r"no_?kick", rel, re.I) else "straight kick" if kits.floor(path) > 1.45 else "broken kick"
        else:
            entry["notes"] = [[round(float(v), 2) for v in slot] for slot in kits.harmony(path)]
            key = kits.key_of(path)
            entry["key"] = key if key is not None else kits.guess(path)
            entry["sure"] = key is not None
        return entry
    except Exception as e:
        print("skipped", path.name, e, file=sys.stderr)
        return None


def index():
    with ProcessPoolExecutor() as pool:
        loops = [e for e in pool.map(listen, kits.ALL, chunksize=8) if e]
    INDEX.parent.mkdir(parents=True, exist_ok=True)
    INDEX.write_text(json.dumps(loops))
    kinds = [e["kind"] for e in loops]
    print(len(loops), "loops:", {k: kinds.count(k) for k in sorted(set(kinds))})


# ---- finding


def rub(a: np.ndarray, b: np.ndarray) -> float:
    """How much two loops clash, both already in the wanted key."""
    n = int(np.lcm(len(a), len(b)))
    a, b = np.tile(a, (n // len(a), 1)), np.tile(b, (n // len(b), 1))
    table = kits.RUB[(np.arange(12)[:, None] - np.arange(12)[None]) % 12]
    return float(np.einsum("ti,ij,tj->t", a, table, b).mean())


def words_of(entry: dict) -> str:
    pack = entry["file"].split("/")[0]
    # CamelCase names fall apart into words: "SoreBass" -> "sore bass".
    name = re.sub(r"(?<=[a-z])(?=[A-Z])|[^A-Za-z0-9]+", " ", entry["file"])
    return f"{name} {MOODS.get(pack, '')} {entry.get('beat', '')}".lower()


def options(loops, want, key, scale, bpm, others, taken):
    kind = want["as"]
    words = [w for w in re.split(r"[^a-z0-9-]+", want.get("words", "").lower()) if len(w) > 1]
    found = []
    for e in loops:
        if e["file"] in taken or (e["kind"] != kind and e["kind"] not in COUSINS.get(kind, [])):
            continue
        # A slow loop may play in half time and a fast one in double time.
        factor = min((1, 2, 0.5), key=lambda f: abs(np.log2(bpm / (e["bpm"] * f))) + (f != 1) * 0.1)
        stretch = abs(np.log2(bpm / (e["bpm"] * factor)))
        bars = e["bars"] * factor
        if stretch > 0.26 or bars < 1 or bars > 16:
            continue
        text = words_of(e)
        hits = sum(w in text for w in words)
        # The first word matters most, and a pack that carries the word in its name is the real thing.
        worth = [1 / (i + 1) for i in range(len(words))]
        match = sum(v * (1.0 if w in e["file"].lower() else 0.7 if w in text else 0) for w, v in zip(words, worth)) / (sum(worth) or 1)
        cost = stretch * 6 + (factor != 1) * 0.6 + (e["kind"] != kind) * 1.5 - match * 4
        shift = 0
        if "notes" in e:
            shift = kits.nearest(e["key"], key)
            notes = np.roll(np.array(e["notes"]), shift, axis=1)
            outside = float(np.delete(notes, [(key + s) % 12 for s in scale], axis=1).sum(1).mean())
            # Without a key in its name we only guessed it.
            cost += (not e["sure"]) * 0.4 + abs(shift) * 0.12 + outside * 5 + sum(rub(notes, o) for o in others) * 4
        found.append((cost, e["file"], e, factor, shift, hits))
    return sorted(found, key=lambda f: f[:2]), len(words)


def bring(e: dict, bpm: float, factor: float, shift: int, key: int) -> dict:
    """Renders one loop, unless it is already there, and says how to play it."""
    stem = re.sub(r"[^a-z0-9]+", "", Path(e["file"]).stem.lower())[-18:]
    tonal = "notes" in e
    name = f"lp_{stem}_{zlib.crc32(e['file'].encode()) % 1000}_{round(bpm * 10)}" + (f"_{kits.NAMES[key]}" if tonal else "")
    bars = int(e["bars"] * factor)
    if not (kits.OUT / f"loops/{name}.ogg").exists():
        kits.LEVEL[name] = kits.LEVEL[LEVELS.get(e["kind"], e["kind"])]
        kits.write("loops", name, kits.render(kits.PACKS / e["file"], bpm / factor, shift))
    play = f's("{name}").loopAt({bars})'
    if e["kind"] == "drums":
        # Cut per beat, so every beat moves the sidechain.
        play += f".chop({bars * 4})" + ("" if e["beat"] == "no kick" else '.duck("2:3:6").duckattack(.14).duckdepth(.5)')
    else:
        play += f".chop({bars})"
    out = {"play": play, "file": f"loops/{name}.ogg", "sound": name, "kind": e["kind"], "from": e["file"], "bars": bars, "hits_per_bar": round(e["busy"] / factor, 1)}
    if tonal:
        notes = np.roll(np.array(e["notes"]), shift, axis=1)
        per_bar = np.array_split(notes, max(1, bars)) if len(notes) >= bars else [notes]
        out["strongest_note_per_bar"] = " ".join(kits.NAMES[int(b.sum(0).argmax())] for b in per_bar)
        out["moved"] = f"{shift:+d} semitones, {(bpm / (e['bpm'] * factor) - 1) * 100:+.0f} % tempo"
    else:
        out["beat"] = e["beat"]
    return out


def sibling(loops: list[dict], e: dict) -> dict | None:
    """Another take of the same line, so a short loop does not go stale."""
    family = lambda x: re.sub(r"\d+(\.\w+)$", r"\1", x["file"])
    takes = [x for x in loops if family(x) == family(e) and x["kind"] == e["kind"] and x["bars"] == e["bars"] and x.get("key") == e.get("key") and x["bpm"] == e["bpm"]]
    return takes[(takes.index(e) + 1) % len(takes)] if len(takes) > 1 else None


def find(ask: dict) -> dict:
    if not INDEX.exists():
        return {"error": "No loops installed. The human can fetch them with: uv run scripts/packs.py && uv run scripts/loops.py index"}
    loops = json.loads(INDEX.read_text())
    root = str(ask.get("key", "a")).lower()
    root = kits.SHARP.get(root, root)
    if root not in kits.NAMES:
        return {"error": f"Unknown key {root}. One of: {' '.join(kits.NAMES)}"}
    key, bpm = kits.NAMES.index(root), float(ask["bpm"])
    scale = MODES.get(ask.get("mode", "minor"), MODES["minor"])
    others: list[np.ndarray] = []
    taken: set[str] = set(ask.get("avoid", []))
    result = []
    for want in ask["want"]:
        found, asked = options(loops, want, key, scale, bpm, others, taken)
        picks = []
        for _, _, e, factor, shift, hits in found[: max(1, min(3, int(want.get("n", 1))))]:
            pick = bring(e, bpm, factor, shift, key)
            if other := sibling(loops, e):
                twin = bring(other, bpm, factor, shift, key)
                pick["variation"] = {k: twin[k] for k in ("play", "sound", "file")}
                taken.add(other["file"])
            if asked and not hits:
                pick["note"] = "nothing matched your words, this is the closest fit"
            picks.append(pick)
            taken.add(e["file"])
        if found and "notes" in found[0][2]:
            others.append(np.roll(np.array(found[0][2]["notes"]), found[0][4], axis=1))
        result.append({"as": want["as"], "words": want.get("words", ""), "picks": picks})
    return {"key": root, "mode": ask.get("mode", "minor"), "bpm": bpm, "found": result}


if __name__ == "__main__":
    if sys.argv[1:] == ["index"]:
        index()
    elif sys.argv[1:] == ["find"]:
        print(json.dumps(find(json.load(sys.stdin))))
    else:
        sys.exit(__doc__)
