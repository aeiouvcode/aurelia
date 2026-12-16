"""Compare the render against a reference recording on aligned windows.

Run from the repo root. The defaults are the two files these numbers were measured on, and both are
overridable:
    python3 tools/measure/ref-compare.py [--ref /tmp/ref_full.wav] [--ours /tmp/ours80b.wav] [--slopes 12,6,4]

Every slope prints with the span it was fitted over, because a slope is a statistic of a window: on a 21 s
windowed render a 12 s slope from the entry runs past the end of the music and down the hall's tail, which is a
real number about the window and not about the passage.

Their identity is in docs/EVIDENCE.md with each file's sha256 and the command that regenerates it, because a
path is a location and a hash is an identity.

The reference is archive.org item 01-mozart-requiem-in-d-minor-k.-626-1.-introitus-requiem, track 08
(183.6 s, 128 kbps mp3). It is a measurement reference only and is not part of this repo.

Everything here prints the windows it used, because the first attempt at this compared a 45 s window
from the start of each file - which is the orchestral introduction in both, with no choral sound in it
at all - and produced the opposite answer to the aligned comparison.
"""
import os

import numpy as np
from scipy.io import wavfile
from scipy.signal import get_window, butter, sosfilt, welch

def _arg(flag, default):
    import sys
    return sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else default


# A tool whose inputs can only be changed by editing the file is a tool that gets edited and not recorded.
REF = _arg('--ref', '/tmp/ref_full.wav')
OURS = _arg('--ours', '/tmp/ours80b.wav')
SLOPES = [float(v) for v in _arg('--slopes', '12').split(',')]
BANDS = [(0, 500), (500, 1000), (1000, 2000), (2000, 4000)]

def load(p):
    sr, x = wavfile.read(p)
    if x.dtype.kind == 'i': x = x.astype(np.float64) / 32768.0
    if x.ndim > 1: x = x.mean(axis=1)
    return sr, x

def lowpass(x, sr, fc=11000):
    return sosfilt(butter(8, fc / (sr / 2), 'low', output='sos'), x)

def band_env(x, sr, lo, hi, win=0.050):
    n = int(sr * win); hop = n // 2
    k = 1 + (len(x) - n) // hop
    idx = np.arange(n)[None, :] + hop * np.arange(k)[:, None]
    P = np.abs(np.fft.rfft(x[idx] * get_window('hann', n), axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / sr)
    m = (f >= lo) & (f < hi)
    return 10 * np.log10(np.maximum(P[:, m].sum(axis=1), 1e-20)), hop / sr

def choir_entry(sr, x):
    db, dt = band_env(x, sr, 300, 3000)
    med = np.median(db); hold = int(2.0 / dt)
    for i in range(len(db) - hold):
        if db[i] > med + 3 and np.all(db[i:i + hold] > med + 1.5):
            return i * dt, float(db[i] - med)
    return None, None

def band_table(sr, x, t0, t1):
    seg = x[int(t0 * sr):int(t1 * sr)]
    f, P = welch(seg, fs=sr, nperseg=8192)
    tot = P[(f >= 0) & (f < 4000)].sum()
    out = {}
    for lo, hi in BANDS:
        m = (f >= lo) & (f < hi)
        out[(lo, hi)] = (P[m].sum() / tot * 100.0, 10 * np.log10(max(P[m].sum() / tot, 1e-12)))
    return out

def envelope_series(sr, x, t0, dur=12.0, win=0.250):
    seg = x[int(t0 * sr):int((t0 + dur) * sr)]
    n = int(sr * win); k = len(seg) // n
    rms = np.sqrt((seg[:k * n].reshape(k, n) ** 2).mean(axis=1))
    db = 20 * np.log10(np.maximum(rms, 1e-12))
    return db - db.max(), np.arange(k) * win

# Every printed number carries its own object on its own line. The first version of this printed a header and
# then rows that inherited their object from it, and reading a slice of that output attached the reference's
# slope to our own file. A block is a hazard; a line that names its file is not.
for p in (REF, OURS):
    who = os.path.basename(p)
    sr, x = load(p)
    x = lowpass(x, sr)
    t, rise = choir_entry(sr, x)
    if t is None:
        print(f'{who}  entry  not found')
        continue
    print(f'{who}  length  {len(x)/sr:.1f} s')
    print(f'{who}  entry  {t:.2f} s  band +{rise:.1f} dB')
    bt = band_table(sr, x, t, t + 6.0)
    for lo, hi in BANDS:
        pct, db = bt[(lo, hi)]
        print(f'{who}  band {lo:>4}-{hi:<4} Hz over the 6 s after entry  {pct:5.1f}%  {db:6.1f} dB')
    db, tt = envelope_series(sr, x, t, dur=max(SLOPES))
    print(f'{who}  envelope, 250 ms windows, dB below the window peak  '
          + '  '.join(f'{tv:.2f}s={v:4.0f}' for tv, v in zip(tt, db)))
    for sp in SLOPES:
        m = tt < sp - 1e-9
        if m.sum() < 3:
            print(f'{who}  slope over {sp:g} s  too few windows')
            continue
        slope = np.polyfit(tt[m], db[m], 1)[0]
        print(f'{who}  slope over {sp:g} s from the entry  {slope:.2f} dB/s  range {db[m].max()-db[m].min():.1f} dB')
