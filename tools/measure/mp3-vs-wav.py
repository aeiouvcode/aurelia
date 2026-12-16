#!/usr/bin/env python3
"""mp3-vs-wav.py WAV.wav DECODED.wav - what did the encode do to the file the page serves?

Why this is in the tree: the record's null on the served MP3 (a uniform -0.4 dB in every band) was first
produced by a script in /tmp, so nobody with a clone could reproduce it.

Compares two files band by band on a mean PSD and prints each band's level in both and the difference, then
rms and peak for both. A uniform offset moves no ratio, which is why the record says the served file changes
no balance finding; a band-dependent offset would.
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import welch

BANDS = [('formant 2.6-3.4k', 2600, 3400), ('4-5 kHz', 4000, 5000), ('1-5 kHz presence', 1000, 5000),
         ('200 Hz-1 kHz body', 200, 1000), ('100 Hz', 89, 112), ('45-52 Hz', 45, 52), ('full band', 20, 10000)]


def refuse(msg):
    sys.stderr.write('REFUSED: %s\n' % msg)
    sys.exit(2)


def load(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float64) / (32768.0 if x.dtype == np.int16 else 1.0)
    return sr, (x.mean(axis=1) if x.ndim > 1 else x)


def db(v):
    """Power ratio in dB: correct for a PSD band power, WRONG for an amplitude like rms or peak."""
    return 10.0 * np.log10(max(float(v), 1e-30))


def adb(v):
    """Amplitude ratio in dB, for rms and peak. Using db() on an amplitude reports half the true value in
    log terms - the first version of this file did exactly that and printed -11.65 dBFS for a file whose
    rms is -23.30, which is how the mistake was caught."""
    return 20.0 * np.log10(max(float(v), 1e-30))


def main(paths):
    if len(paths) != 2:
        refuse('need exactly two files: WAV DECODED')
    sr, w = load(paths[0])
    sr2, m = load(paths[1])
    if sr != sr2:
        refuse('%s is %d Hz and %s is %d Hz; a band comparison needs one rate' % (paths[0], sr, paths[1], sr2))
    n = min(len(w), len(m))
    if abs(len(w) - len(m)) > sr // 10:
        refuse('lengths differ by more than 100 ms (%d vs %d samples): they are not the same take' % (len(w), len(m)))
    w, m = w[:n], m[:n]
    f, Pw = welch(w, fs=sr, nperseg=16384, average='mean')
    _, Pm = welch(m, fs=sr, nperseg=16384, average='mean')

    def band(P, lo, hi):
        k = (f >= lo) & (f < hi)
        return P[k].sum() * (f[1] - f[0])

    print('%s against %s, %.2f s at %d Hz, mean PSD'
          % (paths[1].split('/')[-1], paths[0].split('/')[-1], n / sr, sr))
    a_name, b_name = paths[0].split('/')[-1][:14], paths[1].split('/')[-1][:14]
    print('%-18s %14s %14s %8s' % ('band', a_name + ' dBFS', b_name + ' dBFS', 'diff'))
    for name, lo, hi in BANDS:
        a = db(band(Pw, lo, hi)); b = db(band(Pm, lo, hi))
        print('%-18s %10.1f %10.1f %+8.1f' % (name, a, b, b - a))
    print('')
    print('on the mono downmix, which is what the bands above are computed from:')
    print('  rms  %s %.2f dBFS   %s %.2f dBFS   diff %+.2f'
          % (a_name, adb(np.sqrt((w ** 2).mean())), b_name, adb(np.sqrt((m ** 2).mean())),
             adb(np.sqrt((m ** 2).mean())) - adb(np.sqrt((w ** 2).mean()))))
    print('  peak %s %.2f dBFS   %s %.2f dBFS   diff %+.2f'
          % (a_name, adb(np.abs(w).max()), b_name, adb(np.abs(m).max()), adb(np.abs(m).max()) - adb(np.abs(w).max())))
    # and the stereo figures for the same two files: a mono downmix sits lower than the stereo rms on this
    # material, and the record quotes a mono figure in one place and a stereo one in another
    for label, path in (('WAV', paths[0]), ('MP3', paths[1])):
        sr_, x = wavfile.read(path)
        v = x.astype(np.float64) / (32768.0 if x.dtype == np.int16 else 1.0)
        print('  %s stereo: rms %.2f dBFS  peak %.2f dBFS'
              % (label, adb(np.sqrt((v ** 2).mean())), adb(np.abs(v).max())))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
