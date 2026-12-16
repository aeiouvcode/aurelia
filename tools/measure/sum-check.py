"""Standing regression: is the ensemble still its parts added?

Why this exists as a command rather than as a paragraph in the record: the check has already caught one
wrong conclusion - a 27 dB "gain defect" that was a median PSD being added up - and a control that has
caught something once is worth running on every level change afterwards.

It prints NUMBERS, not a verdict. A run that says PASS is a run nobody reads. A run that prints 0.7 dB
median where 2.6 dB was expected tells the next person where to look.

  1. render the five variants:   node tools/measure/levelpath.js     (writes /tmp/lp_S.wav ... /tmp/lp_ens.wav)
  2. check them:                 python3 tools/measure/sum-check.py  [--wavs DIR]

Two comparisons are printed:
  full band  - the ensemble's rms against the energy sum of the four parts (one number, the cheapest check)
  per band   - third-octave band power, sum of the four parts against the ensemble, on an energy average
The same per-band comparison on a MEDIAN average is printed last as the contrast that names the failure
mode: a median is not additive across parts whose median frames are not co-active, so it reads high
wherever the parts occupy the spectrum at different times (the low band here).
"""
import os
import sys
import importlib.util
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('ba', os.path.join(HERE, 'band-abs.py'))
ba = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ba)

def rms_db(x):
    return 20 * np.log10(max(np.sqrt((x ** 2).mean()), 1e-12))

def main():
    d = '/tmp'
    if '--wavs' in sys.argv:
        d = sys.argv[sys.argv.index('--wavs') + 1]
    paths = {k: os.path.join(d, 'lp_%s.wav' % k) for k in ('S', 'A', 'T', 'B', 'ens')}
    missing = [p for p in paths.values() if not os.path.exists(p)]
    if missing:
        print('missing renders: ' + ', '.join(missing))
        print('run: node tools/measure/levelpath.js')
        return 1
    audio = {k: ba.load(p) for k, p in paths.items()}

    print('FULL BAND, dBFS rms')
    p = {}
    for k in 'SATB':
        r = rms_db(audio[k][1]); p[k] = 10 ** (r / 10)
        print('  %-4s %8.2f' % (k, r))
    s = 10 * np.log10(sum(p.values())); m = rms_db(audio['ens'][1])
    print('  %-4s %8.2f   sum of S+A+T+B %8.2f   ensemble %8.2f   difference %+.2f dB'
          % ('ens', m, s, m, m - s))

    for avg in ('mean', 'median'):
        E = {k: ba.levels(*audio[k], avg=avg) for k in audio}
        print('\nPER BAND, third-octave %s average, dBFS' % ('energy' if avg == 'mean' else 'median'))
        print('  band      S+A+T+B  ensemble     diff')
        diffs = []
        for c in ba.CENTRES:
            sm = 10 * np.log10(sum(10 ** (E[k][c] / 10) for k in 'SATB'))
            df = E['ens'][c] - sm; diffs.append((df, c))
            print('  %5d %11.1f %9.1f %+8.1f' % (c, sm, E['ens'][c], df))
        a = np.array([x for x, _ in diffs]); worst = max(diffs, key=lambda t: abs(t[0]))
        print('  median |diff| %.2f dB   max |diff| %.2f dB at %d Hz' % (np.median(np.abs(a)), abs(worst[0]), worst[1]))
    return 0

if __name__ == '__main__':
    sys.exit(main())
