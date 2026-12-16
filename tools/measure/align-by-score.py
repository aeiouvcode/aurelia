#!/usr/bin/env python3
"""Fit the score-to-audio alignment directly against the onset envelope.

The pipeline used to align by detecting onsets and matching them to score notes. On
the app's own render the detector finds 346 onsets for 549 notes, so the alignment
inherits a third of the piece as missing evidence and the presence test loses 24
points against its own known-answer result.

This removes the detector from the path. The score says where every note starts; the
audio gives an onset-strength envelope; the alignment is the (slope, intercept) that
puts the score's onsets where the envelope is strongest. Two parameters, coarse then
fine, searched over the whole piece rather than over detected events.

The known-answer test is the render: the app's own event list gives the true note
times, so the fitted map is checked against them rather than trusted.
"""
import importlib.util
import json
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


def onset_envelope(x, sr, win=256, hop=64):
    w = np.hanning(win)
    prev = None
    vals = []
    for i in range(0, len(x) - win, hop):
        cur = np.log1p(100.0 * np.abs(np.fft.rfft(x[i:i + win] * w)))
        vals.append(0.0 if prev is None else float(np.maximum(cur - prev, 0.0).sum()))
        prev = cur
    e = np.array(vals)
    return (e / e.max() if e.max() > 0 else e), hop / sr


def score_fit(env, dt, score_t, slope0=1.0, b0=0.0, tol=0.012):
    def value(slope, b):
        t = slope * score_t + b
        i = np.round(t / dt).astype(int)
        ok = (i >= 1) & (i < len(env) - 1)
        if ok.sum() < 10:
            return -1e9
        w = int(max(1, tol / dt))
        idx = i[ok]
        return float(np.mean([env[max(0, j - w):j + w + 1].max() for j in idx]))

    best = (-1e9, slope0, b0)
    for slope in np.arange(slope0 - 0.08, slope0 + 0.0801, 0.004):
        for b in np.arange(b0 - 2.0, b0 + 2.01, 0.05):
            v = value(slope, b)
            if v > best[0]:
                best = (v, slope, b)
    _, s1, b1 = best
    for slope in np.arange(s1 - 0.004, s1 + 0.0041, 0.0004):
        for b in np.arange(b1 - 0.05, b1 + 0.051, 0.005):
            v = value(slope, b)
            if v > best[0]:
                best = (v, slope, b)
    return best


if __name__ == '__main__':
    ne = load('ne', os.path.join(HERE, 'note-extract.py'))
    pr = load('pr', os.path.join(HERE, 'presence-run.py'))
    raw = pr.score_notes_with_durations()
    quarters = max(d['t'] + d['dur'] for d in raw)
    ref = json.load(open('/tmp/ref-prelude.json'))
    spq = ref[-1]['t'] / quarters
    st = np.array(sorted(d['t'] * spq for d in raw))

    for label, path in [('app render', '/tmp/lufsP2/Prelude-in-C-major---Aurelia.wav'),
                        ('Ruzickova', '/tmp/ruz846.wav')]:
        sr, x = ne.load(path)
        env, dt = onset_envelope(x, sr)
        v, slope, b = score_fit(env, dt, st, 1.0, 0.0)
        print('%s: slope %.4f intercept %+.3f, mean onset strength %.4f'
              % (label, slope, b, v))
        if 'render' in label:
            ev = np.array([e[0] for e in json.load(open('/tmp/lufsP2/events.json'))['ev']])
            pred = slope * st + b
            d = np.array([np.min(np.abs(pred - t)) for t in ev])
            print('  against the app event list: median %.3f s, p90 %.3f s, max %.3f s'
                  % (np.median(d), np.percentile(d, 90), d.max()))
