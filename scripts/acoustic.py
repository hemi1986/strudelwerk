# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["pedalboard", "numpy", "scipy"]
# ///
"""Makes playable strings, winds and a few strangers out of free recordings (all CC0).

Usage: uv run scripts/acoustic.py [name ...]

Fetches what it needs to .cache/acoustic on the first run, from
  https://github.com/sgossner/VSCO-2-CE, https://github.com/sgossner/VCSL (Versilian Studios)
  https://github.com/sfzinstruments/karoryfer.string-cyborgs (Karoryfer Samples)
The libraries disagree about which octave is number 4, so the pitch is measured, not read.
"""
import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from pedalboard.io import AudioFile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SOURCE = os.path.join(ROOT, '.cache/acoustic')
OUT = os.path.join(ROOT, 'public/instruments')
RATE = 44100
NAMES = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b']
SHARP = {'c#': 1, 'd#': 3, 'f#': 6, 'g#': 8, 'a#': 10, **{n: i for i, n in enumerate(NAMES)}}

# The exact state of each library that was listened to.
VSCO = ('sgossner/VSCO-2-CE', '52ceb8232052f43e60090dbdccc6eff7d0252ac2')
VCSL = ('sgossner/VCSL', '7f9e4b50cf48d03092cbcb8091c77bc67cd81409')
CYBORGS = ('sfzinstruments/karoryfer.string-cyborgs', 'f2238b3e36ae64c6383356221dc89c9c476c7b11')
# our name: library, files with the note as the first group, seconds, lowest and highest note worth keeping
INSTRUMENTS = {
    'soloviolin': (VSCO, r'Strings/Solo Violin/Arco Vib/.*_([A-G]#?\d)_f\.wav', 3.0, 55, 91),
    'violintrem': (VSCO, r'Strings/Solo Violin/Trem/.*_([A-G]#?\d)_v2_rr1\.wav', 3.0, 55, 88),
    'violinspic': (VSCO, r'Strings/Solo Violin/spic/.*_([A-G]#?\d)_v2_rr1\.wav', 0.8, 55, 91),
    'celli': (VSCO, r'Strings/Cello Section/susvib/susvib_([A-G]#?\d)_v3_1\.wav', 3.0, 36, 79),
    'cellotrem': (VSCO, r'Strings/Cello Section/trem/trem_([A-G]#?\d)_v2_1\.wav', 3.0, 36, 79),
    'cellospic': (VSCO, r'Strings/Cello Section/spic/spic_([A-G]#?\d)_v2_RR1\.wav', 0.8, 36, 79),
    'oboe': (VSCO, r'Woodwinds/Oboe/Vib/.*_([A-G]#?\d)_v3_Main\.wav', 3.0, 58, 91),
    'mutedtrumpet': (VSCO, r'Brass/Trumpet/harmonM-sus/.*_([A-G]#?\d)_v3_rr1\.wav', 3.0, 52, 84),
    'psaltery': (VCSL, r'Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow/.*_([A-G]#?\d)_Main_LongBow_rr\d\.wav', 3.0, 48, 100),
    'dantranh': (VCSL, r'Chordophones/Zithers/Dan Tranh/Normal/([A-G]#?\d)_f_1\.wav', 2.2, 40, 90),
    'glassharp': (VCSL, r'Idiophones/Friction Idiophones/Wine Glasses/Sustains/Slow/glass\d_([A-G]#?\d)_Slow_\d_Main\.wav', 3.0, 48, 90),
    'bowedvibes': (VCSL, r'Idiophones/Struck Idiophones/Vibraphone/Bowed/Vibes_bowed_([A-G]#?\d)_rr1_Main\.wav', 3.0, 48, 90),
    'blackheart': (CYBORGS, r'Samples/blackheart/([A-G]b?\d)\.wav', 2.5, 28, 88),
    'ironface': (CYBORGS, r'Samples/ironface/([a-g]b?\d)_dist\.wav', 2.5, 28, 88),
    'zinc': (CYBORGS, r'Samples/zinc/full/((?:a|c|eb|gb)\d)\.wav', 2.5, 28, 88),
}

def fetch(url):
    """GitHub drops a connection now and then."""
    for attempt in range(6):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'sample-fetch'}), timeout=60).read()
        except OSError:
            if attempt == 5:
                raise
            time.sleep(1 + attempt)

def files(library, pattern):
    """note as the library calls it -> local file"""
    repo, commit = library
    home = os.path.join(SOURCE, repo.split('/')[1])
    listing = os.path.join(home, 'files.json')
    if not os.path.exists(listing):
        os.makedirs(home, exist_ok=True)
        tree = json.loads(fetch(f'https://api.github.com/repos/{repo}/git/trees/{commit}?recursive=1'))['tree']
        json.dump([x['path'] for x in tree], open(listing, 'w'))
    found = {m[1].lower(): m[0] for path in json.load(open(listing)) if (m := re.fullmatch(pattern, path))}
    def get(path):
        local = os.path.join(home, path)
        if not os.path.exists(local):
            os.makedirs(os.path.dirname(local), exist_ok=True)
            data = fetch(f'https://raw.githubusercontent.com/{repo}/{commit}/{urllib.parse.quote(path)}')
            open(local, 'wb').write(data)
        return local
    with ThreadPoolExecutor(4) as pool:
        return dict(zip(found, pool.map(get, found.values())))

def read(file):
    """From just before the sound begins, mono: a lead sits in the middle."""
    with AudioFile(file).resampled_to(RATE) as f:
        audio = f.read(f.frames).mean(0).astype(float)
    audio -= audio.mean()
    onset = max(0, int(np.argmax(abs(audio) > abs(audio).max() * 0.04)) - 96)
    return audio[onset:]

def pitch(audio, candidates):
    """Which of these notes sounds, and by how many cents it is off."""
    at = int(min(0.25 * RATE, len(audio) * 0.15))
    part = audio[at:at + int(1.2 * RATE)]
    n = len(part)
    part = part * np.hanning(n)
    spectrum = abs(np.fft.rfft(part, 4 * n))
    hz = RATE / (4 * n)
    def strength(midi):
        """How much of the sound lies on the harmonics of this note, and nothing between them."""
        f = 440 * 2 ** ((midi - 69) / 12)
        total = 0
        for k in range(1, 13):
            lo, hi = int(f * k * 0.975 / hz), int(f * k * 1.025 / hz) + 1
            if hi < len(spectrum):
                total += spectrum[lo:hi].max() / k ** 0.5
            # A note an octave too low finds nothing on its odd harmonics.
            lo, hi = int(f * (k - 0.5) * 0.985 / hz), int(f * (k - 0.5) * 1.015 / hz) + 1
            if hi < len(spectrum):
                total -= spectrum[lo:hi].max() / k ** 0.5
        return total
    midi = max(candidates, key=strength)
    same = np.fft.irfft(spectrum ** 2)[:n]
    period = RATE / (440 * 2 ** ((midi - 69) / 12))
    lo, hi = int(period * 0.96), int(period * 1.04) + 2
    k = lo + int(np.argmax(same[lo:hi]))
    a, b, c = same[k - 1:k + 2]
    found = RATE / (k + (a - c) / (2 * (a - 2 * b + c) or 1))
    cents = 1200 * np.log2(found / (440 * 2 ** ((midi - 69) / 12)))
    # No recording is that far off: several voices at once have fooled the measurement.
    return midi, cents if abs(cents) < 60 else 0.0

def loudness(audio):
    n = RATE // 10
    return max(np.sqrt((audio[i:i + n] ** 2).mean()) for i in range(0, max(1, len(audio) - n), n // 2))

def main():
    index_file = f'{OUT}/index.json'
    index = json.load(open(index_file))
    for name in sys.argv[1:] or INSTRUMENTS:
        library, pattern, seconds, lowest, highest = INSTRUMENTS[name]
        os.makedirs(f'{OUT}/{name}', exist_ok=True)
        notes, report = {}, []
        sounds = {said: read(file) for said, file in files(library, pattern).items()}
        written = {said: SHARP[said[:-1]] + 12 * (int(said[-1]) + 1) for said in sounds}
        # One recording may fool the ear by an octave, a whole instrument does not.
        shifts = [pitch(audio, [m for m in range(24, 103) if m % 12 == written[said] % 12])[0] - written[said] for said, audio in sounds.items()]
        # The string machine has a second voice an octave below the note it is meant to play.
        shift = 0 if name == 'zinc' else max(set(shifts), key=shifts.count)
        for said, audio in sounds.items():
            midi, cents = pitch(audio, [written[said] + shift])
            report.append((midi, said, round(float(cents))))
            if not lowest <= midi <= highest:
                continue
            # Played a little faster or slower until it is in tune.
            at = np.arange(int(min(seconds * RATE, len(audio) - 2))) * 2 ** (-cents / 1200)
            audio = np.interp(at[at < len(audio) - 1], np.arange(len(audio)), audio)
            audio *= min(0.16 / loudness(audio), 0.95 / abs(audio).max())
            fade = int(0.08 * RATE)
            audio[-fade:] *= np.linspace(1, 0, fade)
            notes[midi] = audio
        index[name] = {}
        for midi, audio in sorted(notes.items()):
            label = f'{NAMES[midi % 12]}{midi // 12 - 1}'
            with AudioFile(f'{OUT}/{name}/{label}.ogg', 'w', RATE, 1, quality='96 kbps') as f:
                f.write(audio.astype(np.float32)[None])
            index[name][label] = f'{name}/{label}.ogg'
        print(name, len(index[name]), 'notes:', ' '.join(f'{said}={NAMES[m % 12]}{m // 12 - 1}({c:+d})' for m, said, c in sorted(report)))
    json.dump(dict(sorted(index.items())), open(index_file, 'w'), indent=1)

main()
