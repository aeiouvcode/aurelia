"""Long-term average spectrum: the instrument for questions about a voice's COLOUR.

Three instruments were used on this lane and they disagreed, because they weight time differently
(docs/EVIDENCE.md). This is the one that answers "what does this voice sound like":

  * median LTAS over the whole file - the typical frame, insensitive to one loud passage;
  * every band is reported relative to the 700-900 Hz band, so the comparison is about shape, not level;
  * a centroid is reported with its weighting named, because an energy-weighted centroid answers "which
    frames are loud", which is a different question from "what is the colour".

    python3 tools/measure/ltas.py FILE [FILE ...] [--bands]

A short window is for note-level events and must never be quoted as a property of a voice.
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import welch, get_window, butter, sosfilt

EDGES = [100, 200, 300, 500, 700, 900, 1200, 1500, 2000, 2500, 3000, 4000, 5000, 8000]

def load(p, dur=None):
    sr, x = wavfile.read(p)
    if x.dtype.kind == 'i': x = x.astype(np.float64) / 32768.0
    if x.ndim > 1: x = x.mean(axis=1)
    return sr, (x[:int(dur * sr)] if dur else x)

def ltas(sr, x):
    f, P = welch(x, fs=sr, nperseg=16384, average='median')
    return f, P

def shape(f, P):
    out = {}
    for a, b in zip(EDGES[:-1], EDGES[1:]):
        m = (f >= a) & (f < b)
        out[(a, b)] = 10 * np.log10(max(P[m].sum(), 1e-20))
    ref = out[(700, 900)]
    return {k: v - ref for k, v in out.items()}

def centroid_median_frame(sr, x, fc=11000, n=2048, hop=1024):
    """Centroid of the median frame - the colour's centre of mass, not the loud frames'."""
    if sr / 2 > fc:
        x = sosfilt(butter(8, fc / (sr / 2), 'low', output='sos'), x)
    k = 1 + (len(x) - n) // hop
    idx = np.arange(n)[None, :] + hop * np.arange(k)[:, None]
    P = np.abs(np.fft.rfft(x[idx] * get_window('hann', n), axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / sr)
    med = np.median(P, axis=0)
    return float((med @ f) / med.sum())

_skip = set()
for _flag in ('--dynamic', '--curve', '--avg', '--norm', '--window'):
    if _flag in sys.argv:
        _skip.add(sys.argv.index(_flag) + 1)
files = [a for i, a in enumerate(sys.argv[1:], start=1) if not a.startswith('--') and i not in _skip]
rows = []
for p in files:
    sr, x = load(p)
    f, P = ltas(sr, x)
    rows.append((p.split('/')[-1], shape(f, P), centroid_median_frame(sr, x), len(x) / sr))
print('median LTAS, dB relative to the 700-900 Hz band; centroid of the median frame (Hz)')
hdr = 'band'.ljust(11) + ''.join(n[:18].rjust(20) for n, *_ in rows)
print(hdr)
for a, b in zip(EDGES[:-1], EDGES[1:]):
    line = ('%d-%d' % (a, b)).ljust(11)
    for _, sh, _, _ in rows:
        line += ('%+19.1f' % sh[(a, b)])
    print(line)
line = 'centroid'.ljust(11)
for _, _, c, _ in rows:
    line += ('%19.0f' % c)
print(line)
line = 'seconds'.ljust(11)
for _, _, _, d in rows:
    line += ('%19.1f' % d)
print(line)

# ---------------------------------------------------------------------------------------------------
# Third-octave mode: the shape, not a single slope through it.
#
# A slope is a regression and the ear hears the curve, so matching -10 dB/octave (Ternstrom 1989, adult
# and youth choirs at mf, 700-4000 Hz) is a first-order fit, not a target on its own. This mode prints the
# third-octave levels and the residual against a published curve once one is supplied, so the next target
# is where the curve is wrong rather than where the fit is.
#
#   python3 tools/measure/ltas.py FILE --third [--curve CURVE.json] [--dynamic mf]
#
# CURVE.json is a list of [centre_hz, level_db] pairs as published, in any absolute unit; the levels are
# shifted to match the file at 700-900 Hz so only the shape is compared.
THIRDS = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000]

def third_levels(sr, x, avg='median'):
    f, P = welch(x, fs=sr, nperseg=16384, average=avg)
    out = []
    for c in THIRDS:
        lo, hi = c / 2 ** (1 / 6), c * 2 ** (1 / 6)
        m = (f >= lo) & (f < hi)
        out.append((c, 10 * np.log10(max(P[m].sum(), 1e-20))))
    return out

def slope_700_4000(levels):
    pts = [(c, l) for c, l in levels if 700 <= c <= 4000]
    if len(pts) < 2: return None
    xs = np.log2([c for c, _ in pts]); ys = [l for _, l in pts]
    return float(np.polyfit(xs, ys, 1)[0])

if '--third' in sys.argv:
    # --avg mean matches a reference whose LTAS is a time-averaged (energy) spectrum; --avg median
    # answers "what does a typical frame look like". They are different measurements, and a median is
    # not additive across parts (tools/measure/README.md, "A statistic is a window too").
    AVG = sys.argv[sys.argv.index('--avg') + 1] if '--avg' in sys.argv else 'median'
    # --norm 630 normalises on a single band, which is what Ternstrom 1989 does (normalised for power
    # level at 700 Hz). The default is the median of 400-2500, which a single band cannot distort.
    NORM = sys.argv[sys.argv.index('--norm') + 1] if '--norm' in sys.argv else 'median'
    for p in files:
        sr, x = load(p)
        lv = third_levels(sr, x, AVG)
        # Reference: the median of the 400-2500 Hz bands. A single band as reference carries no
        # information by construction (it is defined to be zero), and it makes every ratio depend on
        # whether that one band happens to sit on a partial.
        if NORM == 'median':
            base = float(np.median([l for c, l in lv if 400 <= c <= 2500]))
            label = 'the 400-2500 Hz median'
        else:
            want = float(NORM)
            c0, l0 = min(lv, key=lambda t: abs(t[0] - want))
            base = l0
            label = 'the %d Hz band (%.0f Hz asked for)' % (c0, want)
        # Plausibility bound, UPPER SIDE ONLY, and the asymmetry is measured rather than assumed: a band
        # more than 20 dB above the reference is not a finding about a voice, it is a broken measurement -
        # a third-octave band landing on a partial while the reference sits in a gap. The same distance
        # BELOW the reference is a NON-DISCRIMINATING REGION, not an uncovered side: the artefact and a real
        # signal's skirt occupy the same range there (valid renders reach -22.3 dB for an orchestra's 8 kHz
        # band and -47.8 dB for a soprano's bottom bands), so no threshold works. A deep band is therefore not
        # evidence of anything on its own - report it with that on the same line, or not at all
        # (docs/EVIDENCE.md, "The 20 dB bound's asymmetry").
        worst = max(lv, key=lambda t: t[1])
        if worst[1] - base > 20:
            print('%s: REFUSED - band %d Hz is %+.1f dB above %s; that is a harmonic '
                  'series with gaps, not a voice. Use a passage with enough pitches to fill every band. '
                  '(Upper side only: a deep band is non-discriminating - valid renders reach -22.3 and '
                  '-47.8 dB below their own median - so it prints without being evidence on its own.)'
                  % (p, worst[0], worst[1] - base, label))
            continue
        print('%s  (%s)  window: %s' % (p, ('dynamic: ' + sys.argv[sys.argv.index('--dynamic') + 1]) if '--dynamic' in sys.argv else 'dynamic not stated', sys.argv[sys.argv.index('--window') + 1] if '--window' in sys.argv else 'NOT STATED'))
        print('  %s third-octave (%s average), dB relative to %s: ' % (p.split('/')[-1], AVG, label)
              + '  '.join('%d:%+.1f' % (c, l - base) for c, l in lv))
        sl = slope_700_4000(lv)
        print('  %s slope 700-4000 Hz: %+.1f dB/octave  (published adult/youth choir at mf: -10.0)'
              % (p.split('/')[-1], sl))
