"""Is the mid-peak width one parameter or two defects?

Our ensemble is hotter than the reference at BOTH ends of the curve (100 Hz about 20 dB, 4 kHz about
13 dB), measured against Ternstrom 1989 Fig. 7 on the reference's own statistic. Two gaps of the same
sign at both ends of one curve are more likely one property - a mid peak that is less sharp - than two
independent defects. This tests that before anyone spends a run on a low-end cause and another on a
high-end cause.

Model, in x = log2(f/630):   L(x) = a + b*x + c*exp(-(x-x0)^2/(2*sigma^2))
A sloping floor plus one bump. sigma is the width parameter; if the residuals at 100 Hz and 4 kHz
collapse when our curve is fitted with the reference's sigma, one width accounts for both ends.

  python3 tools/measure/peak-width.py [--ours /tmp/lp_ens.wav]
"""
import sys, json, importlib.util
import numpy as np
from scipy.optimize import least_squares

HERE = __file__.rsplit('/', 1)[0]
spec = importlib.util.spec_from_file_location('lt', HERE + '/ltas.py')
# ltas.py runs its report on import, so import only its numbers by re-reading the module source
src = open(HERE + '/ltas.py').read()
ns = {}
exec(src.split("if '--third' in sys.argv:")[0].replace("if __name__", "if False and __name__"), ns)
load, third_levels, THIRDS = ns['load'], ns['third_levels'], ns['THIRDS']

# The reference's adult/youth curve as read off Fig. 7 (dB re its 700-800 Hz peak, +/-2 dB). Read by
# eye from the figure, so its precision is a couple of dB and the fit below is not finer than that.
REF = {100: -27, 500: -1, 800: 0, 1000: -3, 2000: -19, 4000: -31}

def model(p, x):
    a, b, c, x0, s = p
    return a + b * x + c * np.exp(-(x - x0) ** 2 / (2 * s ** 2))

def fit(x, y, s_fixed=None):
    def res(p):
        q = list(p)
        if s_fixed is not None: q = q + [s_fixed]
        return model(q, x) - y
    p0 = [0.0, -3.0, 12.0, 0.4, 1.0] if s_fixed is None else [0.0, -3.0, 12.0, 0.4]
    out = least_squares(res, p0, bounds=([-60, -40, 0, -2, .05] if s_fixed is None else [-60, -40, 0, -2],
                                         [60, 40, 60, 2, 4] if s_fixed is None else [60, 40, 60, 2]))
    return out.x, out.fun

def main():
    wav = '/tmp/lp_ens.wav'
    if '--ours' in sys.argv: wav = sys.argv[sys.argv.index('--ours') + 1]
    sr, x = load(wav)
    lv = third_levels(sr, x, 'mean')
    d = dict(lv)
    pivot = d[630]
    ours = {c: d[c] - pivot for c in THIRDS}

    xo = np.log2(np.array(THIRDS, float) / 630); yo = np.array([ours[c] for c in THIRDS])
    xr = np.log2(np.array(sorted(REF), float) / 630); yr = np.array([REF[c] for c in sorted(REF)])

    po, _ = fit(xo, yo); pr, _ = fit(xr, yr)
    print('free fit            a      b      c     x0     sigma')
    print('  ours   %s' % '  '.join('%6.2f' % v for v in po))
    print('  ref    %s' % '  '.join('%6.2f' % v for v in pr))
    print('  sigma ratio ours/ref %.2f' % (po[4] / pr[4]))

    # freeze our width to the reference's and refit the rest: do the two ends close?
    pf, res = fit(xo, yo, s_fixed=pr[4])
    print('\nour curve refitted with sigma fixed at the reference\'s %.2f:' % pr[4])
    print('  a %.2f  b %.2f  c %.2f  x0 %.2f' % tuple(pf))
    print('  band   ours   frozen-fit   residual')
    for c, r in zip(THIRDS, res):
        print('  %5d %+7.1f %+10.1f %+9.1f' % (c, ours[c], ours[c] - r, r))
    ends = [abs(res[THIRDS.index(100)]), abs(res[THIRDS.index(4000)])]
    print('  |residual| at 100 Hz %.1f dB, at 4 kHz %.1f dB, rms over all bands %.1f dB'
          % (ends[0], ends[1], float(np.sqrt((res ** 2).mean()))))

    # pivot sensitivity: moving the pivot from 630 to 800 shifts every level by one number
    print('\npivot sensitivity: our 630->800 shift is %+.1f dB on every band' % (d[800] - d[630]))

main()
