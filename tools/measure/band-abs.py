"""Absolute third-octave band levels in dBFS, one method for every file.

ltas.py reports SHAPES: each curve is normalised to its own 400-2500 Hz median, which is what a
shape question needs and useless for a level question. Two files can have identical shapes and sit
30 dB apart, and normalising hides exactly that. This prints the absolute level so a solo render and
an ensemble render of the same bars can be compared without a reference band in between.

Method: Welch PSD (nperseg 16384, median average - the typical frame, not the loud ones), power
summed over each one-third-octave band, converted to dBFS (0 dBFS = full scale sine of amplitude 1).
A band level below -120 dBFS is printed as <-120 rather than as a number.

  python3 tools/measure/band-abs.py FILE [FILE ...] [--from S] [--to S] [--bands 100,200,...]
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import welch

def load(p, a=None, b=None):
    sr, x = wavfile.read(p)
    if x.dtype != np.float64 and x.dtype != np.float32:
        x = x.astype(np.float64) / 32768.0
    else:
        x = x.astype(np.float64)
    if x.ndim > 1:
        x = x.mean(axis=1)
    if a is not None:
        x = x[int(a * sr):]
    if b is not None:
        x = x[:int(b * sr)]
    return sr, x

CENTRES = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000]

def levels(sr, x, avg='median'):
    f, P = welch(x, fs=sr, nperseg=16384, average=avg)
    out = {}
    for c in CENTRES:
        lo, hi = c / 2 ** (1 / 6), c * 2 ** (1 / 6)
        m = (f >= lo) & (f < hi)
        # P is a PSD in units^2/Hz; integrating over the bin width gives band power
        pw = P[m].sum() * (f[1] - f[0])
        out[c] = 10 * np.log10(pw) if pw > 1e-12 else float('-inf')
    return out

if __name__ == '__main__':
    args = sys.argv[1:]
    a = b = None
    avg = 'median'
    if '--avg' in args:
        i = args.index('--avg'); avg = args[i + 1]; del args[i:i + 2]
    if '--from' in args:
        i = args.index('--from'); a = float(args[i + 1]); del args[i:i + 2]
    if '--to' in args:
        i = args.index('--to'); b = float(args[i + 1]); del args[i:i + 2]
    win = ''
    if '--window' in args:
        i = args.index('--window'); win = args[i + 1]; del args[i:i + 2]
    print('absolute third-octave level, dBFS (Welch %s PSD, band power summed)%s' % (avg, ('  window: ' + win) if win else '  window: NOT STATED'))
    # One line per file and band, with both named on the line. This printed a matrix - bands down, files across,
    # each cell's file given only by its column position - which is the shape that lets a number be read against
    # the wrong object the moment anyone slices the output.
    for p in args:
        sr, x = load(p, a, b)
        col = levels(sr, x, avg)
        name = p.split('/')[-1]
        print('%s  %.1f s at %d Hz  rms %.2f dBFS' % (name, len(x) / sr, sr, 20 * np.log10(max(np.sqrt((x ** 2).mean()), 1e-12))))
        for c in CENTRES:
            v = col[c]
            print('%s  band %5d Hz  %s' % (name, c, '<-120' if v == float('-inf') else '%+.1f dBFS' % v))
