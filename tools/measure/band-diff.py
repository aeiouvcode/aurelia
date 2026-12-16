#!/usr/bin/env python3
"""band-diff.py A.wav B.wav - how much did B change A, band by band?

Built for an A/B where the two files differ by less than the band table's print resolution: a per-band level
printed to 0.1 dB cannot show a 0.05 dB change, and "0.0" then reads as "no difference" when the files are not
identical. This measures the difference signal itself.

For each band it prints the level of (B - A) against the level of A in that band, i.e. how much of A's energy in
that band the change moved. A change of -40 dB is a 1 per cent change; -20 dB is 10 per cent.

    python3 tools/measure/band-diff.py A.wav B.wav
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import welch

BANDS = [('2.6-3.4 kHz formant', 2600, 3400), ('2-4 kHz', 2000, 4000), ('1-5 kHz presence', 1000, 5000),
         ('4-8 kHz', 4000, 8000), ('200 Hz-1 kHz body', 200, 1000), ('full 20 Hz-10 kHz', 20, 10000)]


def refuse(msg):
    sys.stderr.write('REFUSED: %s\n' % msg)
    sys.exit(2)


def load(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float64) / (32768.0 if x.dtype == np.int16 else 1.0)
    return sr, (x.mean(axis=1) if x.ndim > 1 else x)


def main(paths):
    if len(paths) != 2:
        refuse('need exactly two files: A B')
    sr, a = load(paths[0])
    sr2, b = load(paths[1])
    if sr != sr2 or len(a) != len(b):
        refuse('%s and %s differ in rate or length; this compares two takes of one passage'
               % (paths[0], paths[1]))
    f, Pa = welch(a, fs=sr, nperseg=16384, average='mean')
    _, Pb = welch(b, fs=sr, nperseg=16384, average='mean')
    d = b - a
    _, Pd = welch(d, fs=sr, nperseg=16384, average='mean')

    def power(P, lo, hi):
        k = (f >= lo) & (f < hi)
        return P[k].sum() * (f[1] - f[0])

    print('%s against %s: how much of A each band moved' % (paths[1].split('/')[-1], paths[0].split('/')[-1]))
    print('%-20s %12s %12s %9s' % ('band', 'A dBFS', 'B-A dBFS', 'change'))
    for name, lo, hi in BANDS:
        pa, pd = power(Pa, lo, hi), power(Pd, lo, hi)
        print('%-20s %12.2f %12.2f %8.2f dB' % (name, 10 * np.log10(max(pa, 1e-30)),
                                                10 * np.log10(max(pd, 1e-30)),
                                                 10 * np.log10(max(pd, 1e-30)) - 10 * np.log10(max(pa, 1e-30))))
    rms_a = np.sqrt((a ** 2).mean()); rms_d = np.sqrt((d ** 2).mean())
    print('')
    print('full-band rms  A %.2f dBFS   difference %.2f dBFS   change %+.2f dB'
          % (20 * np.log10(rms_a), 20 * np.log10(max(rms_d, 1e-30)),
             20 * np.log10(max(rms_d, 1e-30)) - 20 * np.log10(rms_a)))
    print('max |B-A| %.6f  (%.3f LSB at 16-bit)' % (np.abs(d).max(), np.abs(d).max() * 32768))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
