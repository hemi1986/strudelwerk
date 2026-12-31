# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "soundfile", "librosa", "numba>=0.61", "soxr", "scipy"]
# ///
"""Hardstyle kicks and the basses made of their tails, for public/instruments:

  note("g1*4").s("harha09").clip(1)
  note("[~ g1]*4").s("harharev1").clip(1)

All of it comes from two packs by Harha on Freesound. Everything used here is CC0, only
"Hardstyle Kick 01 (Reversed Bass)" is CC BY 4.0:
https://freesound.org/people/Harha/packs/18234/
https://freesound.org/people/Harha/packs/8087/
Download both (Freesound wants an account), unpack them and pass the folder they are in:

  uv run scripts/kicks.py ~/Downloads
"""
import json
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

OUT = Path(__file__).resolve().parent.parent / "public/instruments"
RATE = 44100
NAMES = "c db d eb e f gb g ab a bb b".split()
KICKS_PACK, OTHER_PACK = "18234__harha__harhas-hardstyle-kicks", "8087__harha__harhas-hardstyle-kick-pack-01"
# File -> note. The names of the files count octaves one higher than Strudel does, and have lost their sharps.
KICKS = {f"harha{n}": (f"{KICKS_PACK}/*harha__kick_{n}_*.wav", note) for n, note in {"00": 29, "03": 29, "04": 32, "06": 32, "07": 29, "08": 29, "09": 32, "12": 29, "13": 29}.items()}
KICKS["harhareverse"] = (f"{OTHER_PACK}/129074_*.wav", 31)

# Where the bass of a kick lies: note -> (file, from, to) in seconds.
MANY = {note: (f"{OTHER_PACK}/{number}_*.wav", 0.15, 0.4) for number, note in {233090: 28, 233082: 33, 233083: 34, 233087: 36, 233088: 37, 233085: 38, 233086: 39, 233089: 40}.items()}
one = lambda number, note, start=0.16, end=0.5: {note: (f"{KICKS_PACK}/*harha__kick_{number}_*.wav", start, end)}
# Tail, seconds until it is loud, seconds until it is bright, distortion.
BASSES = {
    "harharev1": (MANY, 0.045, 0, 0), "harharev2": (MANY, 0.09, 0.16, 0), "harharev3": (MANY, 0.09, 0.16, 3.5),
    "harharev4": (one("09", 32), 0.07, 0.14, 0), "harharev5": (one("01", 29), 0.07, 0.14, 3),
    "harhadist1": (MANY, 0.004, 0, 0), "harhadist2": (MANY, 0.004, 0, 5), "harhadist3": (one("10", 32), 0.004, 0, 0),
    "harhadist4": (one("10", 32), 0.004, 0, 5), "harhadist5": (one("13", 29, 0.14, 0.37), 0.004, 0, 3),
}
label = lambda note: f"{NAMES[note % 12]}{note // 12 - 1}"


def load(folder: Path, pattern: str) -> np.ndarray:
    y, rate = sf.read(next(folder.glob(pattern)), always_2d=True, dtype="float32")
    y = y.T if y.shape[1] == 2 else np.repeat(y.T, 2, 0)
    return y if rate == RATE else librosa.resample(y, orig_sr=rate, target_sr=RATE)


def hold(y: np.ndarray, hz: float, seconds: float) -> np.ndarray:
    """Turns a short tail into a long note: jumps back by whole waves, crossfading where they match best."""
    fade, wave = int(RATE * 0.03), RATE / hz
    body = y.shape[1] - fade
    back = int(wave * max(1, int(body * 0.6 / wave)))
    end = y[:, -fade:].mean(0)

    def match(b):
        x = y[:, body - b : y.shape[1] - b].mean(0)
        return float((x * end).sum() / (np.linalg.norm(x) * np.linalg.norm(end) + 1e-9))

    back = max(range(max(fade, back - int(wave / 2)), min(body, back + int(wave / 2))), key=match)
    piece = y[:, body - back :]
    up = np.sqrt(np.linspace(0, 1, fade, dtype=np.float32))
    while y.shape[1] < seconds * RATE:
        y = np.concatenate([y[:, :-fade], y[:, -fade:] * up[::-1] + piece[:, :fade] * up, piece[:, fade:]], axis=1)
    return y[:, : int(seconds * RATE)].copy()


def bass(folder: Path, note: int, tails: dict, swell: float, opening: float, drive: float) -> np.ndarray:
    near = min(tails, key=lambda n: abs(n - note))
    pattern, start, end = tails[near]
    y = load(folder, pattern)[:, int(start * RATE) : int(end * RATE)]
    if note != near:
        y = librosa.resample(y, orig_sr=RATE * 2 ** ((note - near) / 12), target_sr=RATE, res_type="soxr_hq")
    y = hold(y, librosa.midi_to_hz(note), 1.2)
    if drive:
        y = np.tanh(y / np.abs(y).max() * drive + 0.15)
        y -= y.mean(1, keepdims=True)
    t = np.arange(y.shape[1]) / RATE
    if opening:
        # Dark first, then open: the "wow" of a reverse bass.
        dark = sosfilt(butter(2, 260, fs=RATE, output="sos"), y)
        light = np.clip(t / opening, 0, 1) ** 1.5
        y = dark * (1 - light) + y * light
    return y * np.clip(t / swell, 0, 1) ** 1.3


def write(name: str, note: int, y: np.ndarray, level: float, beat: float) -> str:
    y = y.copy()
    y[:, -256:] *= np.linspace(1, 0, 256)
    y *= min(10 ** (level / 20) / np.sqrt((y[:, : int(beat * RATE)] ** 2).mean()), 0.97 / np.abs(y).max())
    target = OUT / f"{name}/{label(note)}.ogg"
    target.parent.mkdir(exist_ok=True)
    with sf.SoundFile(target, "w", RATE, 2, format="OGG", subtype="VORBIS", compression_level=0.3) as f:
        for i in range(0, y.shape[1], 8192):
            f.write(y[:, i : i + 8192].T.astype(np.float32))
    return target.relative_to(OUT).as_posix()


def main(folder: Path):
    index_file = OUT / "index.json"
    index = json.loads(index_file.read_text())
    for name, (pattern, note) in KICKS.items():
        # Equally loud where it counts, in the first beat.
        index[name] = {label(note): write(name, note, load(folder, pattern)[:, :RATE], -9, 0.38)}
    for name, recipe in BASSES.items():
        index[name] = {label(note): write(name, note, bass(folder, note, *recipe), -11, 0.4) for note in range(28, 44, 3)}
    index_file.write_text(json.dumps(dict(sorted(index.items())), indent=1))
    print(len(KICKS), "kicks,", len(BASSES), "basses")


if len(sys.argv) != 2:
    sys.exit(__doc__)
main(Path(sys.argv[1]).expanduser())
