# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["pedalboard", "numpy", "scipy"]
# ///
"""Makes playable guitars out of free recordings (CC0, https://freepats.zenvoid.org).

Usage: uv run scripts/guitars.py [name ...]

Expects three FreePats sets unpacked in .cache/guitars/{clean,direct,nylon} (see README).
The direct set is the bare signal of the pickup, amplifier and speaker are made here.
"""
import glob, json, os, re, sys
import numpy as np
from pedalboard.io import AudioFile
from scipy.signal import butter, resample_poly, sosfilt

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SOURCE = os.path.join(ROOT, '.cache/guitars')
OUT = os.path.join(ROOT, 'public/instruments')
RATE = 44100
NAMES = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b']
SHARP = {'c#': 1, 'd#': 3, 'f#': 6, 'g#': 8, 'a#': 10, **{n: i for i, n in enumerate(NAMES)}}

def takes(kind, take=1):
    """midi -> file, the hard strokes only."""
    found = {}
    for file in sorted(glob.glob(f'{SOURCE}/{kind}/**/*.flac', recursive=True)):
        m = re.match(r'([A-G]#?)(\d)(?:_s\d_(\d+))?\.flac$', os.path.basename(file))
        if not m:
            continue
        midi = SHARP[m[1].lower()] + 12 * (int(m[2]) + 1)
        if midi not in found or int(m[3] or 1) == take:
            found[midi] = file
    return found

def read(file, seconds):
    """Mono, from just before the stroke on."""
    with AudioFile(file).resampled_to(RATE) as f:
        audio = f.read(int(min(f.frames, (seconds + 1.5) * RATE)))
    audio = audio.mean(0).astype(float)
    audio -= audio.mean()
    onset = max(0, int(np.argmax(abs(audio) > abs(audio).max() * 0.05)) - 48)
    audio = audio[onset:onset + int(seconds * RATE)]
    return np.pad(audio, (0, int(seconds * RATE) - len(audio))) / abs(audio).max()

def sharp(audio, midi):
    """By how much the string was out of tune, as a ratio."""
    part = audio[int(0.08 * RATE):int(1.2 * RATE)]
    n = len(part)
    power = abs(np.fft.rfft(part, 4 * n)) ** 2
    same = np.fft.irfft(power)[:n] / np.arange(n, 0, -1)
    period = RATE / (440 * 2 ** ((midi - 69) / 12))
    k = int(period * 0.96) + int(np.argmax(same[int(period * 0.96):int(period * 1.04) + 2]))
    a, b, c = same[k - 1:k + 2]
    return period / (k + (a - c) / (2 * (a - 2 * b + c)))

def pitched(files, midi, seconds):
    """The nearest recording, played a little faster or slower."""
    near = min(files, key=lambda m: (abs(m - midi), m))
    ratio = 2 ** ((midi - near) / 12) / sharp(read(files[near], 1.5), near)
    audio = read(files[near], seconds * ratio + 0.05)
    at = np.arange(int(seconds * RATE)) * ratio
    return np.interp(at, np.arange(len(audio)), audio)

def cut(audio, kind, hz, order=2, rate=RATE):
    return sosfilt(butter(order, hz, kind, fs=rate, output='sos'), audio)

def amp(audio, drive):
    """Two tubes and a speaker. Oversampled, or the harmonics fold back as a hiss."""
    x = resample_poly(cut(audio, 'high', 130, 1), 8, 1)
    # Tight before the tube, so chords growl and do not flub.
    x = np.tanh(drive * x + 0.15) - np.tanh(0.15)
    x = cut(x, 'low', 6500, 1, RATE * 8)
    x = np.tanh(2.2 * x)
    x = resample_poly(x, 1, 8)
    x = cut(x, 'high', 75)
    bite = cut(cut(x, 'high', 1600, 1), 'low', 3400, 1)
    box = cut(cut(x, 'high', 280, 1), 'low', 520, 1)
    # Above 5 kHz a guitar speaker has nothing to say.
    return cut(x + 0.7 * bite - 0.35 * box, 'low', 4900, 4)

def chord(files, midi, seconds):
    """Root, fifth and octave through one amplifier: only then they growl against each other."""
    out = np.zeros(int(seconds * RATE))
    for i, (by, level) in enumerate([(0, 1), (7, 0.8), (12, 0.6)]):
        late = int(i * 0.006 * RATE)
        out[late:] += level * pitched(files, midi + by, seconds)[:len(out) - late]
    return out / abs(out).max()

def twice(make):
    """Played twice and spread left and right, as on a record."""
    return np.stack([make(takes('direct', take)) for take in (1, 2)])

def muted(audio):
    """The palm on the strings: no treble, no sustain."""
    t = np.arange(len(audio)) / RATE
    return cut(audio, 'low', 1100) * np.exp(-t / 0.13)

LEAD_DRIVE, CHORD_DRIVE, CHUG_DRIVE = 28, 11, 16
# our name: notes, how to make one
GUITARS = {
    'cleanguitar': (range(36, 85, 4), lambda m: pitched(takes('clean'), m, 3.2)[None]),
    'nylonguitar': (range(36, 85, 4), lambda m: pitched(takes('nylon'), m, 3.0)[None]),
    'leadguitar': (range(40, 89, 3), lambda m: amp(pitched(takes('direct'), m, 3.0), LEAD_DRIVE)[None]),
    'powerchord': (range(36, 70, 3), lambda m: twice(lambda files: amp(chord(files, m, 3.0), CHORD_DRIVE))),
    'chug': (range(36, 61, 3), lambda m: twice(lambda files: amp(muted(chord(files, m, 0.6)), CHUG_DRIVE))),
}

def loudness(audio):
    """RMS of the loudest tenth of a second."""
    n = RATE // 10
    return max(np.sqrt((audio[:, i:i + n] ** 2).mean()) for i in range(0, audio.shape[1] - n, n // 2))

def main():
    index_file = f'{OUT}/index.json'
    index = json.load(open(index_file))
    for name in sys.argv[1:] or GUITARS:
        notes, make = GUITARS[name]
        os.makedirs(f'{OUT}/{name}', exist_ok=True)
        index[name] = {}
        for midi in notes:
            audio = make(midi)
            audio = audio * min(0.16 / loudness(audio), 0.95 / abs(audio).max())
            fade = int(0.08 * RATE)
            audio[:, -fade:] *= np.linspace(1, 0, fade)
            label = f'{NAMES[midi % 12]}{midi // 12 - 1}'
            with AudioFile(f'{OUT}/{name}/{label}.ogg', 'w', RATE, len(audio), quality='160 kbps' if len(audio) == 2 else '96 kbps') as f:
                f.write(audio.astype(np.float32))
            index[name][label] = f'{name}/{label}.ogg'
        print(name, len(index[name]), 'notes')
    json.dump(dict(sorted(index.items())), open(index_file, 'w'), indent=1)

main()
