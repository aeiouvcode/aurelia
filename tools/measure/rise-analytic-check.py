#!/usr/bin/env python3
"""Prove the rise statistic's scale against a case that can be computed on paper.

A tone at 2f is present throughout at amplitude A0; a coherent tone at the same
frequency starts at t0 at amplitude A2. Both sit in the same bin, so the level at
2f goes from A0 to A0 + A2 and the rise is exactly

    20 log10((A0 + A2) / A0)

No leakage, no envelope, no estimation: the answer is arithmetic, and the
instrument either reproduces it or it is measuring something else.

The second half shows what the large values on the bass scenes are made of: with a
lower tone sounding, the pre-onset level at the octave is that tone's spectral
leakage, so a +49 dB rise is a statement about how far the new note stands above
the leakage of the note below it, not a perceptual quantity.
"""
import importlib.util
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


def load(n, p):
    s = importlib.util.spec_from_file_location(n, p)
    m = importlib.util.module_from_spec(s)
    sys.modules[n] = m
    s.loader.exec_module(m)
    return m


rf = load('rf', os.path.join(HERE, 'presence-rise-floor.py'))
SR = 22050


def rise_at(x, f, t, span=0.08):
    ts, ms = rf.mag_env(x, f, t - span, t + 0.12)
    pre = ms[(ts >= t - 0.045) & (ts < t - 0.005)]
    post = ms[(ts >= t + 0.005) & (ts < t + 0.060)]
    level = float(np.median(pre))
    if level < rf.ABS_FLOOR:
        return None, level, float(post.max())
    return float(20 * np.log10(max(post.max(), 1e-12) / level)), level, float(post.max())


if __name__ == '__main__':
    f, t0 = 220.0, 1.0
    n = int(3.0 * SR)
    tt = np.arange(n) / SR
    print('tone at 2f present throughout at A0, coherent tone at 2f starting at t0 at A2')
    print('expected rise = 20 log10((A0 + A2) / A0)')
    for A0, A2 in [(0.01, 0.03), (0.01, 0.001), (0.02, 0.02), (0.05, 0.05)]:
        x = A0 * np.sin(2 * np.pi * 2 * f * tt)
        m = tt >= t0
        x[m] += A2 * np.sin(2 * np.pi * 2 * f * tt[m])
        got, pre, post = rise_at(x, 2 * f, t0)
        exp = 20 * np.log10((A0 + A2) / A0)
        if got is None:
            print('  A0 %.3f A2 %.3f  expected %+7.2f dB  REFUSED (pre-onset level %.6f)'
                  % (A0, A2, exp, pre))
        else:
            print('  A0 %.3f A2 %.3f  expected %+7.2f dB  measured %+7.2f dB  error %+.2f dB'
                  % (A0, A2, exp, got, got - exp))

    print()
    print('what the large rises are made of: lower tone A1 at f, octave A2 starting at t0')
    for A1, A2 in [(1.0, 0.05), (1.0, 0.10), (0.0, 0.05)]:
        x = A1 * np.sin(2 * np.pi * f * tt)
        m = tt >= t0
        x[m] += A2 * np.sin(2 * np.pi * 2 * f * tt[m])
        got, pre, post = rise_at(x, 2 * f, t0)
        print('  A1 %.2f A2 %.3f: %s (pre-onset level %9.4f, post %9.4f)'
              % (A1, A2, 'REFUSED' if got is None else '%+7.2f dB' % got, pre, post))
