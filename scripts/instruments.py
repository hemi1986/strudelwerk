# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["pedalboard", "mido", "numpy"]
# ///
"""Records presets of the open synthesizer Surge XT as playable instruments.

Usage: uv run scripts/instruments.py [name ...]

Expects the plugin and its presets in .cache/surge (see README). What you record with Surge XT
is yours, factory presets included: https://surge-synthesizer.github.io/faq
"""
import glob, json, os, re, struct, sys
import numpy as np
from mido import Message
from pedalboard import load_plugin
from pedalboard.io import AudioFile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SURGE = os.path.join(ROOT, '.cache/surge')
PRESETS = os.path.join(SURGE, 'src/resources/data')
OUT = os.path.join(ROOT, 'public/instruments')
RATE = 44100

# role: lowest note, highest note, step, seconds held, seconds of tail, channels
ROLES = {
    'bass': (24, 54, 3, 0.9, 0.12, 1),
    'lead': (45, 87, 3, 2.0, 0.3, 2),
    'stab': (36, 84, 4, 1.2, 0.8, 2),
    'pad': (36, 84, 4, 4.5, 1.0, 2),
}
# our name: role, author ('' for the factory set), preset, octaves the preset sounds too high
INSTRUMENTS = {
    'body': ('bass', 'Stefan Singer', 'Body Bass'), 'juno': ('bass', 'Nick Moritz', 'Juno Fire'), 'boog': ('bass', 'Altenberg', 'Boog'),
    'shock': ('bass', 'Nick Moritz', 'Electro Shock'), 'ancient': ('bass', 'Altenberg', 'Ancient FM'), 'fmdirt': ('bass', '', 'Distorted FM'),
    'grit': ('bass', '', 'Distorted Bass'), 'steel': ('bass', 'Vospi', 'RETRO HAKKOO'), 'hate': ('bass', 'Altenberg', 'Hate'),
    'drill': ('bass', 'Zoozither', 'Drill'), 'moog': ('bass', 'Kinsey Dulcet', 'Moogaroo'), 'indie': ('bass', 'Kinsey Dulcet', 'Indie Dance Saw Bass'),
    'lately': ('bass', 'Luna', 'Vaguely Latelyish'), 'xox': ('bass', 'Giana Brotherz', 'X0X Bassline'), 'badacid': ('bass', 'Rozzer', 'God Gave Me Bad Acid'),
    'staccato': ('bass', 'Psiome Send Sound', 'Staccato'), 'cabinet': ('bass', 'Giana Brotherz', 'Tech Cabinet'),
    'jp8k': ('lead', 'Luna', 'JP8K Supersaw'), 'saws96': ('lead', 'Luna', '96 Osc Supersaw'), 'swarm': ('lead', 'Jacky Ligon', 'Saw Swarm'),
    'mentasm': ('lead', 'Stefan Singer', 'Hoove'), 'alpha': ('lead', 'Kuniklo', 'Hoover'), 'screamsaw': ('lead', 'Argitoth', 'Screaming Saw'),
    'tropics': ('lead', 'Kinsey Dulcet', 'Raving In The Tropics'), 'warehouse': ('lead', 'Kinsey Dulcet', 'Warehouse Lead'),
    'dirtycore': ('lead', 'Inigo Kennedy', 'Dirty Hardcore 1'), 'syncs': ('lead', '', 'Sync Harmonics'), 'harsher': ('lead', '', 'Harsher'),
    'wreck': ('lead', '', 'Distortionworks'), 'retro': ('lead', 'Vospi', 'Open Retro Lead'), 'classic': ('lead', '', 'Classic Lead 1'),
    'pwm': ('lead', '', 'Crisp PWM'), 'vocal': ('lead', '', 'Vocal Lead'), 'shredder': ('lead', 'Jacky Ligon', 'Shredder 1'), 'welding': ('lead', 'Damon Armani', 'Welding'),
    'ravekeys': ('stab', 'Luna', 'Rave Keys'), 'syncpluck': ('stab', '', 'Sync Pluck'), 'manmachine': ('stab', '', 'Man Machine'), 'jupiter': ('stab', '', 'Jupiter-8'),
    'jump': ('stab', '', 'OB-8 Jump'), 'brass80': ('stab', 'Cybersoda', 'Soft 80s Brass'), 'anjuna': ('stab', 'Vincent Zauhar', 'Anjunabeats 2007'),
    'viva': ('stab', 'Vincent Zauhar', 'Viva La Trance'), 'millennium': ('stab', 'TNMG', 'Millennium'), 'daft': ('stab', 'Damon Armani', 'Daft Punk'),
    'chonk': ('stab', '', 'Metal Chonk'), 'fmpluck': ('stab', '', 'FM Pluck'), 'orchhit': ('stab', 'Jacky Ligon', 'Orch Hit Short'),
    'choir': ('pad', '', 'PPG Choir'), 'junostrings': ('pad', '', 'Juno-60 Strings'), 'oberheim': ('pad', '', 'Oberheim Dreams'), 'polymoog': ('pad', '', 'Polymoog'), 'prophet': ('pad', '', 'Prophet VS'),
    # Everything that is not a synth lead: keys, mallets, strings, winds, voices.
    'epiano': ('stab', 'Cybersoda', 'Vintage EP'), 'dxpiano': ('stab', '', 'DX EP'), 'grandpiano': ('stab', 'John Valentine', 'Grand Piano'),
    'drawbar': ('lead', 'Giana Brotherz', 'Wanna B3', -1), 'pipeorgan': ('lead', '', 'Church', -1), 'clav': ('stab', 'Luna', 'Clavish'),
    'harpsichord': ('stab', 'John Valentine', 'Harpsichord'), 'accordion': ('lead', 'Kinsey Dulcet', "Let's Start With An Accordian"),
    'marimba': ('stab', 'Nick Moritz', 'Marimba', 1), 'kalimba': ('stab', 'Slowboat', 'Kalimba', 1), 'musicbox': ('stab', 'Rare Earth', 'Music Box', 1),
    'vibes': ('stab', 'Dan Maurer', 'Detuned Vibes'), 'santoor': ('stab', 'Jacky Ligon', 'Santoor'), 'koto': ('stab', '', 'East'),
    'violin': ('lead', '', 'Violini Solo'), 'ney': ('lead', 'Argitoth', 'Arabian Flute'), 'clarinet': ('lead', 'Giana Brotherz', 'Clarinet'),
    'tenorsax': ('lead', 'Dan Maurer', 'Tenor Sax', -1), 'trumpet': ('lead', 'Malfunction', 'Clean Trumpet'), 'bagpipes': ('lead', 'Malfunction', 'Bagpipes'),
    'munchkin': ('lead', 'Zoozither', 'Munchkin 1'), 'robot': ('lead', 'Damon Armani', 'RoboTalker', -2),
    'laserharp': ('lead', 'John Valentine', 'Laser Harp', -1), 'crockett': ('stab', 'John Valentine', "Crockett's Plucked Lead"),
}
# Kicks: sounds on the note they were tuned to. note played, drive, author, preset
KICKS = {
    'trancekick': ('f1', 33, 3, 'Altenberg', 'Kick 1'), 'roomkick': ('g1', 43, 3, 'Emu', 'Kick Room 1'),
    'classickick': ('bb1', 43, 6, 'Cybersoda', 'Classic Kick'), 'analogkick': ('f1', 24, 3, 'Slowboat', 'Kick Analog 2'),
    'vinylkick': ('e1', 24, 0, 'Cybersoda', 'Vinyl Kick'),
}
NAMES = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b']

# JUCE writes plugin state in its own base64: "size.data", six bits per character, low bits first.
DIGITS = '.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

def juce64(data: bytes) -> str:
    bits = np.unpackbits(np.frombuffer(data, np.uint8), bitorder='little')
    bits = np.pad(bits, (0, -len(bits) % 6)).reshape(-1, 6)
    return f'{len(data)}.' + ''.join(DIGITS[i] for i in (bits * (1 << np.arange(6))).sum(1))

class Surge:
    def __init__(self):
        self.plugin = load_plugin(os.path.join(SURGE, 'zip/Surge XT.vst3'))
        xml = self.plugin.raw_state[8:].rstrip(b'\0').decode()
        found = re.search(r'<IComponent>([^<]*)', xml)
        self.head, self.foot = xml[:found.start(1)], xml[found.end(1):]

    def load(self, preset: str):
        """A preset file is a 60 byte header in front of exactly what the plugin keeps as its state."""
        data = open(preset, 'rb').read()
        xml = (self.head + juce64(data[60:60 + struct.unpack('>I', data[56:60])[0]]) + self.foot).encode()
        self.plugin.raw_state = b'VC2!' + struct.pack('<I', len(xml)) + xml + b'\0'

    def play(self, note: int, hold: float, tail: float):
        # Silence first: Surge swaps presets while audio runs, and old echoes have to die.
        self.plugin([], duration=1.5, sample_rate=RATE, num_channels=2, reset=False)
        notes = [Message('note_on', note=note, velocity=112, time=0), Message('note_off', note=note, time=hold)]
        return self.plugin(notes, duration=hold + tail, sample_rate=RATE, num_channels=2, reset=False)

def loudness(audio):
    """RMS of the loudest tenth of a second."""
    n = RATE // 10
    return max(np.sqrt((audio[:, i:i + n] ** 2).mean()) for i in range(0, audio.shape[1] - n, n // 2))

def drift(audio, note):
    """How far off the note it sounds, in semitones. 0 if that cannot be told for sure."""
    part = audio.mean(0)[int(0.2 * RATE):int(0.2 * RATE) + 16384]
    size = len(part)
    same = np.fft.irfft(abs(np.fft.rfft(part - part.mean(), 4 * size)) ** 2)[:size] / np.arange(size, 0, -1)
    period = RATE / (440 * 2 ** ((note - 69) / 12))
    low = int(period * 0.97)
    k = low + int(np.argmax(same[low:int(period * 1.03) + 2]))
    if same[k] < 0.95 * same[0] or not same[k - 1] < same[k] > same[k + 1]:
        return 0
    a, b, c = same[k - 1:k + 2]
    return 12 * np.log2(period / (k + (a - c) / (2 * (a - 2 * b + c))))

def tuned(takes):
    """Pulls a preset that is out of tune as a whole into tune. Its own wavering stays."""
    off = np.median([drift(audio, note) for note, audio in takes.items()])
    if abs(off) < 0.03:
        return takes
    print(f'  was {off * 100:+.0f} cents off')
    def stretch(audio):
        n = audio.shape[1]
        return np.fft.irfft(np.fft.rfft(audio), round(n * 2 ** (off / 12) / 2) * 2) * 2 ** (off / 12)
    return {note: stretch(audio) for note, audio in takes.items()}

def kick(surge, name):
    label, note, drive, author, preset = KICKS[name]
    surge.load(glob.glob(f'{PRESETS}/patches_3rdparty/{author}/**/{glob.escape(preset)}.fxp', recursive=True)[0])
    audio = surge.play(note, 0.42, 0.1).mean(0)
    audio /= abs(audio).max()
    if drive:
        audio = np.tanh(audio * drive) / np.tanh(drive)
    onset = max(0, int(np.argmax(abs(audio) > 0.15)) - 120)
    audio = audio[onset:onset + int(0.4 * RATE)] * 0.95 / abs(audio).max()
    audio[-2600:] *= np.linspace(1, 0, 2600)
    os.makedirs(f'{OUT}/{name}', exist_ok=True)
    with AudioFile(f'{OUT}/{name}/{label}.ogg', 'w', RATE, 1, quality='160 kbps') as f:
        f.write(audio[None].astype(np.float32))
    return {label: f'{name}/{label}.ogg'}

def main():
    wanted = sys.argv[1:] or [*INSTRUMENTS, *KICKS]
    index_file = os.path.join(OUT, 'index.json')
    index = json.load(open(index_file)) if os.path.exists(index_file) else {}
    surge = Surge()
    for name in wanted:
        if name in KICKS:
            index[name] = kick(surge, name)
            continue
        role, author, preset, *high = INSTRUMENTS[name]
        lift = 12 * sum(high)
        where = f'patches_3rdparty/{author}' if author else 'patches_factory'
        surge.load(glob.glob(f'{PRESETS}/{where}/**/{glob.escape(preset)}.fxp', recursive=True)[0])
        low, top, step, hold, tail, channels = ROLES[role]
        takes = tuned({note: surge.play(note - lift, hold, tail) for note in range(low, top + 1, step)})
        # Every note at the same loudness, as far as its peaks allow: no jumps inside a tune.
        os.makedirs(f'{OUT}/{name}', exist_ok=True)
        files = {}
        for note, audio in takes.items():
            if channels == 1:
                audio = audio.mean(0, keepdims=True)
            audio = audio - audio.mean(1, keepdims=True)
            onset = max(0, int(np.argmax(abs(audio).max(0) > abs(audio).max() * 0.02)) - 32)
            audio = audio[:, onset:] * min(0.16 / loudness(audio), 0.95 / abs(audio).max())
            fade = int(0.05 * RATE)
            audio[:, -fade:] *= np.linspace(1, 0, fade)
            label = f'{NAMES[note % 12]}{note // 12 - 1}'
            with AudioFile(f'{OUT}/{name}/{label}.ogg', 'w', RATE, channels, quality='160 kbps' if channels == 2 else '96 kbps') as f:
                f.write(audio.astype(np.float32))
            files[label] = f'{name}/{label}.ogg'
        index[name] = files
        print(name, role, len(files), 'notes')
    json.dump(dict(sorted(index.items())), open(index_file, 'w'), indent=1)

main()
