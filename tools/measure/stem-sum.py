#!/usr/bin/env python3
"""stem-sum.py BOTH.wav A.wav B.wav - do two stems add up to the render they were cut from?

Why this is in the tree: the record's stem-additivity figure (max 0.000031, rms -97.7 dBFS) was first
produced by a script in /tmp, so nobody with a clone could reproduce it. A number whose instrument lives
outside the repository is not a measurement a stranger can check.

Prints, for each file, its rms and peak; then the sum against the whole: the maximum absolute difference in
quantisation steps of the file's own format and in normalised units, the rms of the difference, and the share
of samples that moved. No verdict line: the numbers are the result, and what counts as "adds up" is set in
docs/EVIDENCE.md beside them.
"""
import sys
import numpy as np
from scipy.io import wavfile


def refuse(msg):
    sys.stderr.write('REFUSED: %s\n' % msg)
    sys.exit(2)


def load(path):
    sr, x = wavfile.read(path)
    if x.dtype.kind != 'i':
        refuse('%s: integer PCM only; a float render has no quantisation step' % path)
    full = float(1 << (8 * x.dtype.itemsize - 1))
    if x.ndim == 1:
        x = x[:, None]
    return sr, x.astype(np.int64), full


def db(v):
    return 20.0 * np.log10(max(float(v), 1e-15))


def main(paths):
    if len(paths) != 3:
        refuse('need exactly three files: BOTH A B')
    whole = load(paths[0])
    parts = [load(p) for p in paths[1:]]
    sr0, x0, full = whole
    for p, (sr, x, f) in zip(paths, [whole] + parts):
        if (sr, x.shape) != (sr0, x0.shape) or f != full:
            refuse('%s does not match %s in rate, length, channels or format' % (p, paths[0]))
    for p, (sr, x, f) in zip(paths, [whole] + parts):
        v = x.astype(np.float64) / f
        print('%-28s rms %7.2f dBFS  peak %7.2f dBFS' % (p.split('/')[-1], db(np.sqrt((v ** 2).mean())),
                                                         db(np.abs(v).max())))
    s = parts[0][1] + parts[1][1]
    d = s - x0
    step = 1.0 / full
    max_lsb = np.abs(d).max()
    rms = np.sqrt(((d.astype(np.float64) / full) ** 2).mean())
    frac = float((d != 0).mean())
    print('')
    print('%s + %s against %s' % (paths[1].split('/')[-1], paths[2].split('/')[-1], paths[0].split('/')[-1]))
    print('   max |diff| %.6f  = %.3f LSB of the format (1 LSB = %.4e)' % (max_lsb / full, max_lsb, step))
    print('   rms of the difference %.1f dBFS, %.1f dB under the whole'
          % (db(rms), db(np.sqrt(((x0.astype(np.float64) / full) ** 2).mean())) - db(rms)))
    print('   samples that moved %.3f%%' % (100.0 * frac))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
