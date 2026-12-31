# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "soundfile", "librosa", "numba>=0.61", "soxr"]
# ///
"""Real synthesisers, recorded note by note, for note("...").s("moogbass").

    uv run scripts/synths.py

Fetches single notes from MusicRadar's SampleRadar (royalty-free in music, not to be handed on,
so they stay in .cache), tunes them by ear and writes .cache/kits/instruments.json. The hardstyle
basses are the tails of real hardstyle kicks, stretched into notes one can hold.
"""
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).parent))
import packs  # noqa: E402

ROOT = Path(__file__).parent.parent
RAW = ROOT / ".cache/synths"
OUT = ROOT / ".cache/kits"
HARD = ROOT / ".cache/hardstyle"
RATE = 44100
NAMES = "c db d eb e f gb g ab a bb b".split()
CDN = "https://cdn.mos.musicradar.com/"

# archive -> {file name in the pack: our name}
SHELF = {
    "musicradar-bass-synth-samples": {
        "BassSynth_Moe-Dee_Multi": "moedee", "BassSynth_OppenCrusher_Multi": "crusher", "BassSynth_QuadVoice_Multi": "quadbass", "BassSynth_Oper8tor_Multi": "operator",
        "BassSynth_RectoLo_Multi": "recto", "BassSynth_DexiBuzz_Multi": "dexibuzz", "BassSynth_BullFoot_Multi": "bullfoot", "BassSynth_MonoPunch_Multi": "monopunch",
        "BassSynth_Vectoriser_Multi": "vectorbass", "BassSynth_KlangVox_Multi": "klangvox", "BassSynth_PlasiPhase_Multi": "phasebass",
    },
    "audio/samples/musicradar-moog-synth-samples": {
        "Bass 01": "moog1", "Bass 02": "moog2", "Bass 03": "moog3", "Bass 04": "moog4", "Bass 05": "moog5", "Acid Tinged": "moogacid", "Rez Lead": "moogrez",
        "Buzz Lead": "moogbuzz", "Classic Sync": "moogsync", "Moog Brass": "moogbrass", "Moog String": "moogstring",
    },
    "audio/samples/musicradar-techno-120bpm": {"TechBassS": "techbass1", "TechBassT": "techbass2", "TechBassU": "techbass3", "TechSynthP": "techsynth"},
    "audio/samples/musicradar-techno-125bpm": {"TechBassB": "techbass4", "TechBassH": "techbass5"},
    "audio/samples/musicradar-techno-130bpm": {"TechBassJ": "techbass6", "TechBassL": "techbass7", "TechBassQ": "techbass8"},
    "audio/samples/musicradar-techno-132bpm": {"TechBassY": "techbass9", "TechBassZ": "techbass10"},
    "audio/samples/musicradar-sub-bass-samples": {"SH101 Modulated Sub": "sh101sub", "Ms-20 Sub": "ms20sub", "Juno Sub": "junosub", "Growly Sub": "growlsub", "Kick Bass": "kickbass"},
    "audio/samples/musicradar-nu-garage-samples": {"MiniBrute_Sub": "brutesub", "SH09_Bass": "sh09", "Grunt_bass": "grunt", "Org_Bass": "organbass"},
    "audio/samples/musicradar-nasty-leads-samples": {
        "Fat_Moog": "fatmoog", "Nasty_Moog": "nastymoog", "Juno_Buzz": "junobuzz", "Juno_Short": "junoshort", "Ripped_Squares": "rippedsquares",
        "BassStation_Saw": "stationsaw", "Broke_Bot": "brokebot", "Short_Strike": "shortstrike",
    },
    "audio/samples/musicradar-rave-synths-samples": {"Rave_Saw": "ravesaw", "Rave_Lead": "ravelead", "RavePiano": "ravepiano", "Pitched_Piano_Stab": "pianostab", "Pitched_String_Hit": "stringhit", "Short_String": "shortstring"},
    "audio/samples/sampleradar-00s-synth-samples": {"00s_SkweelyLead": "skweely", "00s_RoughProLead": "roughpro", "00s_SqulseLead": "squlse", "00s_ScoopSawLead": "scoopsaw", "00s_VaccessLead": "virus", "00s_BazzLead": "bazz"},
    "audio/samples/sampleradar-80s-synths-free-sample-pack": {
        "80s_CZbassB": "czbass", "80s_DXbassA": "dxbass", "80s_DXbassB": "dxbass2", "80s_JupiBassA": "jupiterbass", "80s_JupiBassB": "jupiterbass2", "80s_ProphetBassA": "prophetbass", "80s_ProphetBassB": "prophetbass2",
        "80s_MatrixBassA": "matrixbass", "80s_SynclavBassA": "synclavbass", "80s_JupiPoly": "jupiterpoly", "80s_MatrixPoly": "matrixpoly", "80s_ProphetPoly": "prophetpoly", "80s_CZpoly": "czpoly",
        "80s_ProBrass": "probrass", "80s_JupiLead": "jupiterlead", "80s_OberLead": "oberheim", "80s_DXlead": "dxlead", "80s_CZlead": "czlead", "80s_FairBellead": "fairbell",
    },
    "audio/samples/sampleradar-90s-synths-sample-pack": {
        "90s_StationBass": "stationbass", "90s_BuzzBass": "buzzbass", "90s_NovBass": "novabass", "90s_PulsaBass": "pulsabass", "90s_MassLead": "masslead", "90s_PulseBuzzLead": "pulsebuzz", "90s_SoftSawzLead": "softsaws",
        "90s_ShrillLead": "shrill", "90s_ClankLead": "clank", "90s_MelloSaw": "mellosaw", "90s_PuffSaw": "puffsaw", "90s_DeeStringPad": "deestring", "90s_JayPad": "jaypad", "90s_VoxyPad": "voxpad", "90s_CeeVoicePad": "voicepad", "90s_ProPad": "propad",
    },
    "audio/samples/sampleradar-essential-synths-samples": {
        "Super Saw": "supersawed", "Hoover": "hooverlead", "Dirty Acid": "dirtyacid", "Reese Bass": "reesebass", "Classic Synth Bass": "classicbass", "FM Bass": "fmbass", "Analog Bass": "analogbass", "Moog Bass": "moogbass",
        "Classic Sync": "syncpro", "Rich Sync": "richsync", "Wet Saw": "wetsaw", "Fat Pluck": "fatpluck", "House Piano": "housepiano", "M1 Style Organ": "m1organ", "String Machine": "stringmachine", "Buzz Pad": "buzzpad", "Chiptone": "chiptone",
    },
    "audio/samples/sampleradar-free-resonance-and-feedback-samples": {"MS20 Rez": "ms20rez", "No Input Lead": "feedback"},
    "audio/samples/sampleradar-stereo-fx-samples": {"Panning Supa Saw": "widesaw"},
    "audio/musicradar-analogue-polysynths-samples": {"AP_PolySaw": "polysaw", "AP_PolyPulsaw": "polypulse", "AP_BigPolyA": "bigpoly", "AP_BigPolyC": "bigpoly2", "AP_SoftPolyA": "softpoly", "AP_1ShotPolyA": "polystab", "AP_1ShotPolyC": "polystab2"},
    "audio/samples/musicradar-industrial-samples": {"BassK01": "indubass1", "BassK02": "indubass2", "BassK03": "indubass3", "LeadK01": "indulead1", "LeadK02": "indulead2", "LeadK03": "indulead3"},
}
# Notes of these ring on for longer than three seconds would show.
LONG = re.compile("pad|string|poly|saw$|voice")
NOTE = re.compile(r"(.*?)[ _-]*([A-G])(#|b)?[ _-]?(-?\d)$")


def spelled(path: str) -> tuple[str, int] | None:
    m = NOTE.match(Path(path).stem)
    return m and (m[1], 12 * (int(m[4]) + 1) + "C D EF G A B".index(m[2]) + {"#": 1, "b": -1}.get(m[3], 0))


def fetch_all():
    def plan(pack):
        url, jobs, seen = f"{CDN}{pack}.zip", [], set()
        for info in packs.contents(url):
            if "__MACOSX" in info.filename or not info.filename.lower().endswith(".wav") or not (hit := spelled(info.filename)):
                continue
            name = SHELF[pack].get(hit[0])
            if hit[1] > 108:
                continue
            # Every third semitone is plenty, sets that are spaced wider come whole.
            if name and (name, hit[1]) not in seen:
                seen.add((name, hit[1]))
                jobs.append((url, info, name, hit[1]))
        crowded = {n for _, _, n, _ in jobs if sum(j[2] == n for j in jobs) > 22}
        return [j for j in jobs if j[2] not in crowded or j[3] % 3 == 0]

    with ThreadPoolExecutor(16) as pool:
        jobs = [j for found in pool.map(plan, SHELF) for j in found]
        todo = [(u, i, t) for u, i, n, k in jobs if not (t := RAW / n / f"{k}.wav").exists()]
        print(f"{len(todo)} of {len(jobs)} notes to fetch, {sum(i.compress_size for _, i, _ in todo) / 1e6:.0f} MB", flush=True)
        list(pool.map(lambda j: packs.extract(*j), todo))


def load(path: Path) -> np.ndarray:
    y, rate = sf.read(path, always_2d=True, dtype="float32")
    y = y.T if y.shape[1] == 2 else np.repeat(y.T[:1], 2, 0)
    return y if rate == RATE else librosa.resample(y, orig_sr=rate, target_sr=RATE)


def heard(y: np.ndarray, near: float) -> float:
    """Pitch as a MIDI number, looked for around the note in the name."""
    m = y.mean(0)[int(0.05 * RATE) : int(1.2 * RATE)]
    if len(m) < 4096:
        m = np.pad(m, (0, 4096 - len(m)))
    f = librosa.yin(m, fmin=max(25, librosa.midi_to_hz(near - 14)), fmax=min(4000, librosa.midi_to_hz(near + 14)), sr=RATE, frame_length=4096)
    return float(np.median(librosa.hz_to_midi(f)))


def save(name: str, note: int, y: np.ndarray, level: float) -> str:
    y = y - y.mean(1, keepdims=True)
    y[:, -441:] *= np.linspace(1, 0, min(441, y.shape[1]), dtype=np.float32)
    # Loudness of the first half second, that is what a sequence hears.
    loud = np.sqrt((y[:, : RATE // 2] ** 2).mean() + 1e-12)
    y = y * min(10 ** (level / 20) / loud, 0.97 / (np.abs(y).max() + 1e-9))
    target = OUT / f"inst/{name}/{note}.ogg"
    target.parent.mkdir(parents=True, exist_ok=True)
    with sf.SoundFile(target, "w", RATE, 2, format="OGG", subtype="VORBIS", compression_level=0.3) as f:
        for i in range(0, y.shape[1], 8192):
            f.write(y[:, i : i + 8192].T)
    return target.relative_to(OUT).as_posix()


def label(note: int) -> str:
    return f"{NAMES[note % 12]}{note // 12 - 1}"


def trim(y: np.ndarray) -> np.ndarray:
    """Cuts the silence in front, sequences have to be tight."""
    m = np.abs(y).max(0)
    start = int(np.argmax(m > m.max() * 0.03))
    return y[:, max(0, start - 32) :].copy()


def instrument(name: str) -> dict[str, str]:
    notes = {int(p.stem): trim(load(p)) for p in (RAW / name).glob("*.wav") if int(p.stem) <= 108}
    # Makers disagree about which c is c4, and some sets are simply out of tune.
    off = {n: heard(y, n) - n for n, y in notes.items()}
    middle = float(np.median(list(off.values())))
    spread = float(np.median(np.abs(np.array(list(off.values())) - middle)))
    # Notes that disagree cannot tell the octave either.
    octave = round(middle / 12) * 12 if spread < 1 else 0
    drift = middle - octave
    # Only trust the ear if the notes agree with each other.
    cents = drift if spread < 0.25 and abs(drift) < 1.5 else 0
    seconds = 5 if LONG.search(name) else 3
    out = {}
    for n, y in sorted(notes.items()):
        if abs(cents) > 0.05:
            y = librosa.resample(y, orig_sr=RATE, target_sr=RATE * 2 ** (cents / 12), res_type="soxr_hq")
        out[label(n + octave)] = save(name, n + octave, y[:, : seconds * RATE].copy(), -17)
    print(f"{name:14} {len(out):3} notes {label(min(notes) + octave):>4}..{label(max(notes) + octave):4} octave {octave:+3} tuned {-cents:+.2f} spread {spread:.2f}", flush=True)
    return out


# ---- hardstyle: name -> [(file, where the bass starts in seconds)]
TAILS = {
    "reversebass": [("GB_Reverse_Bass_Kick_15_D_155BPM", 0.21), ("BTO_Reverse_Bass_Kick_F_155BPM", 0.2), ("GB_Reverse_Bass_Kick_03_G#_150BPM", 0.2), ("GB_Reverse_Bass_Kick_26_A#_160BPM", 0.1)],
    "distbass": [("GB_Distorted_Kick_01_F_150BPM", 0.16), ("GB_Distorted_Kick_02_G_155BPM", 0.14), ("GB_Distorted_Kick_03_G#_160BPM", 0.1)],
    "zaagbass": [("GB_ZAAG_Kick_02_F_160BPM", 0.16), ("GB_ZAAG_Kick_01_G#_155BPM", 0.1)],
}


def hold(y: np.ndarray, hz: float, seconds: float) -> np.ndarray:
    """Turns a short tail into a long note: jumps back by whole waves, crossfading where they match best."""
    fade = int(RATE * 0.03)
    wave = RATE / hz
    body = y.shape[1] - fade
    back = int(wave * max(1, int(body * 0.6 / wave)))
    end = y[:, -fade:].mean(0)
    # Fine search around the whole number of waves.
    tries = range(max(fade, back - int(wave / 2)), min(body, back + int(wave / 2)))
    def match(b):
        x = y[:, y.shape[1] - fade - b : y.shape[1] - b].mean(0)
        return float((x * end).sum() / (np.linalg.norm(x) * np.linalg.norm(end) + 1e-9))
    back = max(tries, key=match)
    piece = y[:, y.shape[1] - fade - back :]
    up = np.sqrt(np.linspace(0, 1, fade, dtype=np.float32))
    out = y
    while out.shape[1] < seconds * RATE:
        seam = out[:, -fade:] * up[::-1] + piece[:, :fade] * up
        out = np.concatenate([out[:, :-fade], seam, piece[:, fade:]], axis=1)
    return out[:, : int(seconds * RATE)].copy()


def tails(name: str) -> dict[str, str]:
    source = {}
    for stem, start in TAILS[name]:
        path = HARD / f"{stem}.wav"
        if path.exists():
            y = load(path)
            pitch = heard(y[:, int(start * RATE) :], 32)
            # The makers tuned them, so a note in the name beats the ear.
            if named := re.search(r"_([A-G]#?)_\d", stem):
                want = "C C# D D# E F F# G G# A A# B".split().index(named[1])
                close = min((want + 12 * o for o in range(1, 5)), key=lambda n: abs(n - pitch))
                pitch = close if abs(close - pitch) < 0.6 else pitch
            source[float(pitch)] = y[:, int(start * RATE) : -int(0.02 * RATE)]
    out = {}
    for note in range(26, 51, 2) if source else []:
        near = min(source, key=lambda p: abs(p - note))
        shift = note - near
        y = librosa.resample(source[near], orig_sr=RATE, target_sr=RATE / 2 ** (shift / 12), res_type="soxr_hq")
        y = hold(y, librosa.midi_to_hz(note), 1.6)
        # The swell that gives reverse bass its name. The others hit straight away.
        n = int(RATE * (0.045 if name == "reversebass" else 0.004))
        y[:, :n] *= np.linspace(0, 1, n, dtype=np.float32)
        out[label(note)] = save(name, note, y, -11)
    print(f"{name:14} {len(out):3} notes from {[round(p, 1) for p in source]}", flush=True)
    return out


if __name__ == "__main__":
    fetch_all()
    names = [n for pack in SHELF.values() for n in pack.values()]
    lost = [n for n in names if not (RAW / n).exists()]
    if lost:
        print("not found:", lost)
    bank = {n: instrument(n) for n in names if n not in lost} | {n: tails(n) for n in TAILS}
    (OUT / "instruments.json").write_text(json.dumps({k: v for k, v in bank.items() if v}))
    print(len(bank), "instruments")
