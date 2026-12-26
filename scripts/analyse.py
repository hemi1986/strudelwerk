"""Mix report. Usage: uv run --with numpy --with scipy python scripts/analyse.py file.wav ...

crest  peak minus rms in dB: how much punch survives
wide   side/mid in dB per range: closer to 0 is wider, -60 is mono
bands  share of the K-less spectrum in dB, relative to the loudest band
tone   spectral peakiness 250 Hz to 6 kHz: standing resonances sound like tin
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import welch
from scipy.ndimage import median_filter

EDGES = [30, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 16000]
print('file'.ljust(24), 'rms   crest  wide lo/mid/hi      ' + ' '.join(f'{e:>5}' for e in EDGES[:-1]), '  tone')
for path in sys.argv[1:]:
    rate, x = wavfile.read(path)
    x = x / 32768 + 1e-9
    mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    f, pm = welch(mid, rate, nperseg=8192)
    _, ps = welch(side, rate, nperseg=8192)
    band = lambda p, a, b: p[(f >= a) & (f < b)].sum() + 1e-15
    db = lambda v: 10 * np.log10(v)
    rms = db((x**2).mean())
    crest = 20 * np.log10(np.abs(x).max()) - rms
    wide = [db(band(ps, a, b) / band(pm, a, b)) for a, b in [(30, 150), (250, 2500), (4000, 16000)]]
    b = db(np.array([band(pm + ps, a, c) for a, c in zip(EDGES, EDGES[1:])]))
    r = (f > 250) & (f < 6000)
    s = db(pm + ps + 1e-15)
    tone = np.percentile((s - median_filter(s, 61))[r], 98)
    print(path.split('/')[-1][:-4].ljust(24), f'{rms:5.1f} {crest:5.1f}  ', '/'.join(f'{max(-60, w):4.0f}' for w in wide).ljust(18), ' '.join(f'{v:5.0f}' for v in b - b.max()), f'{tone:6.1f}')
