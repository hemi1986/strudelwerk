# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "soundfile"]
# ///
"""Hardstyle kicks for public/instruments, as tuned sounds: note("g1*4").s("harha09").clip(1)

They are made by Harha and given away as CC0, "Harha's Hardstyle Kicks":
https://freesound.org/people/Harha/packs/18234/
Download the pack (Freesound wants an account), unpack it and pass the folder:

  uv run scripts/kicks.py path/to/18234__harha__harhas-hardstyle-kicks
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

OUT = Path(__file__).resolve().parent.parent / "public/instruments"
# The names of the files count octaves one higher than Strudel does, and have lost their sharps.
KICKS = {"00": "f1", "03": "f1", "04": "ab1", "06": "ab1", "07": "f1", "08": "f1", "09": "ab1", "12": "f1", "13": "f1"}


def main(folder: Path):
    index_file = OUT / "index.json"
    index = json.loads(index_file.read_text())
    for number, note in KICKS.items():
        y, rate = sf.read(next(folder.glob(f"*harha__kick_{number}_*.wav")), always_2d=True, dtype="float32")
        y = y[:rate].copy()
        y[-256:] *= np.linspace(1, 0, 256, dtype=np.float32)[:, None]
        # All equally loud where it counts, in the first beat.
        beat = y[: int(0.38 * rate)]
        y *= min(10 ** (-9 / 20) / np.sqrt((beat**2).mean()), 0.97 / np.abs(y).max())
        target = OUT / f"harha{number}/{note}.ogg"
        target.parent.mkdir(exist_ok=True)
        with sf.SoundFile(target, "w", rate, 2, format="OGG", subtype="VORBIS", compression_level=0.3) as f:
            for i in range(0, len(y), 8192):
                f.write(y[i : i + 8192])
        index[f"harha{number}"] = {note: f"harha{number}/{note}.ogg"}
        print(target.relative_to(OUT), f"{20 * np.log10(np.sqrt((y[: len(beat)] ** 2).mean())):.1f} dB")
    index_file.write_text(json.dumps(dict(sorted(index.items())), indent=1))


if len(sys.argv) != 2:
    sys.exit(__doc__)
main(Path(sys.argv[1]).expanduser())
