#!/usr/bin/env python3
"""null-step.py A.wav B.wav [C.wav ...] - is a renderer change neutral to the output?

The criterion has two bounds, because each is blind to the other's failure:

  magnitude: max |diff| at or under one quantisation step of the file's format
  extent:    the fraction of samples that moved is under 5 per cent

A 16-bit format's quantisation floor is about -96 dBFS, so a difference bounded
by one LSB sits about 16 dB below the format's noise floor - it is a difference
in the last bit of the encoding, and no listening test can detect it at any
level. That bound holds at any signal level, session or path. What it cannot see
is extent: a render that moved every sample by exactly one step passes a
magnitude bound while being the whole signal shifted in the last bit, a different
event from rounding at a few samples. The extent bound is that second eye, set
well above ordinary session noise (this build measures 0.7 per cent of samples).

One number prints beside them and decides nothing:

  rms of the difference against the signal's level  - the magnitude bound in dB

There are three outcomes, not two, and they are kept apart on purpose: PASS (exit
0), FAIL (exit 1), and REFUSED (exit 2) for a pair that cannot be compared at all
- a length, rate, channel-count or sample-type mismatch. A refusal is not a pass:
it means no comparison happened, and printing it as a failure would hide that.

The threshold is a constant below, not an argument. Moving it has to be a diff
someone can read: a threshold chosen after seeing the result is not a test. The
criterion and the measurements behind it are in docs/EVIDENCE.md, "The
neutrality criterion for a renderer change".

Run the same-code pair first. Two renders of identical code are the instrument's
own null; if that pair fails, the renderer is not reproducible enough for this
test and the test is what is broken.
"""
import sys
import numpy as np
from scipy.io import wavfile


def refuse(msg):
    """No comparison happened. Distinct from FAIL, and it exits distinct from it."""
    sys.stderr.write('REFUSED: %s\n' % msg)
    sys.exit(2)

MAX_DIFF_STEPS = 1.0     # magnitude bound: quantisation steps of the file's own format
MAX_FRAC_MOVED = 0.05    # extent bound: fraction of samples that may move at all
REF_RMS_DBFS = -110.0    # printed for reference only; the magnitude bound seen in dB


def load(path):
    sr, x = wavfile.read(path)
    if x.dtype.kind == 'f':
        refuse('%s: float PCM has no quantisation step; this criterion is for integer PCM' % path)
    if x.dtype.kind == 'u':
        bits = 8 * x.dtype.itemsize
        full = float(1 << (bits - 1))
        x = x.astype(np.int64) - (1 << (bits - 1))
    elif x.dtype.kind == 'i':
        full = float(1 << (8 * x.dtype.itemsize - 1))
        x = x.astype(np.int64)
    else:
        refuse('%s: unsupported sample type %s' % (path, x.dtype))
    if x.ndim == 1:
        x = x[:, None]
    return sr, x, full


def db(v):
    return 20.0 * np.log10(max(float(v), 1e-15))


def main(paths):
    if len(paths) < 2:
        refuse('need at least two files to compare')
    loaded = [(p,) + load(p) for p in paths]
    sr0, n0, ch0, full0 = loaded[0][1], loaded[0][2].shape[0], loaded[0][2].shape[1], loaded[0][3]
    for p, sr, x, full in loaded:
        if (sr, x.shape[1], x.shape[0], full) != (sr0, ch0, n0, full0):
            refuse('%s does not match %s: %d Hz %d ch %d samples full-scale %g vs '
                   '%d Hz %d ch %d samples full-scale %g. A length or format mismatch is a change, '
                   'not something to truncate away.' % (p, paths[0], sr, x.shape[1], x.shape[0], full,
                                                        sr0, ch0, n0, full0))
    step = 1.0 / full0
    print('%d Hz, %d ch, %d samples, %.2f s, 1 LSB = %.4e' % (sr0, ch0, n0, n0 / sr0, step))
    for p, sr, x, full in loaded:
        f = x.astype(np.float64) / full
        print('  %-28s rms %6.2f dBFS  peak %6.2f dBFS' % (p.split('/')[-1], db(np.sqrt((f ** 2).mean())),
                                                           db(np.abs(f).max())))
    ref = db(np.sqrt(((loaded[0][2].astype(np.float64) / full0) ** 2).mean()))
    print('')
    fails = 0
    for i in range(len(loaded)):
        for j in range(i + 1, len(loaded)):
            a, b = loaded[i][2], loaded[j][2]
            d = (a - b)
            max_steps = np.abs(d).max() / 1.0          # integer counts: exactly LSBs
            rms = np.sqrt(((d.astype(np.float64) / full0) ** 2).mean())
            frac = float((d != 0).mean())   # of individual samples, not frames
            ok = (max_steps <= MAX_DIFF_STEPS) and (frac < MAX_FRAC_MOVED)
            fails += (not ok)
            # The pair is on every line, not in a header above them: a block is what let a slope get attached to
            # the wrong file in ref-compare.py.
            pair = '%s vs %s' % (loaded[i][0].split('/')[-1], loaded[j][0].split('/')[-1])
            print('%s  magnitude  max |diff| %.3f LSB (bound %.2f)' % (pair, max_steps, MAX_DIFF_STEPS))
            print('%s  extent  samples moved %.3f%% (bound %.2f%%)'
                  % (pair, 100.0 * frac, 100.0 * MAX_FRAC_MOVED))
            print('%s  reference  diff rms %.2f dBFS against a signal at %.2f dBFS (%.1f dB under; ref %.1f)'
                  % (pair, db(rms), ref, ref - db(rms), REF_RMS_DBFS))
            print('%s  %s' % (pair, 'PASS' if ok else 'FAIL'))
    print('')
    n = len(loaded) * (len(loaded) - 1) // 2
    print('%d of %d pairs pass, %d fail, 0 refused' % (n - fails, n, fails))
    return 0 if fails == 0 else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
