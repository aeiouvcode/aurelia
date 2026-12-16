#!/usr/bin/env python3
"""Presence against a control taken when the SCORE says the pitch is silent.

The earlier control was "a window with no onset nearby", which in a texture with a
note every 0.227 s still contains notes, and the control rise came out at +1.2 dB
against an onset rise of +1.3 dB - the statistic could not see the difference.

This control is at the same pitch, at a moment when the score says that pitch is
not sounding. So the comparison is: how much does the level at this frequency rise
across this onset, against how much it rises at the same frequency at a moment when
this note is not in the score. The score is used twice - once for the hypothesis,
once for the control - which is legitimate because the claim under test is that the
score's note is audible.

Prediction, before the run: if the recording plays the score, the onset rise at a
note's own pitch should exceed its silent-moment control rise for most notes, and
the distribution of (onset - control) should be centred above zero.

Measured: median +0.2 dB, 39 per cent above the 1.0 dB threshold, 46 per cent below
zero. The prediction failed. But the same statistic on the app's OWN RENDER - 549
notes present by construction - gives median -0.2 dB and 30 per cent above threshold,
so the failure is not about the recording.

The cause is in that render run too: the onset detector finds 346 onsets for 549
notes in a clean synthetic render. Sixty-three per cent. Every presence number in
this lane was fed those onset times. The detector was floored on 24-note sequences
with 5 to 20 ms gaps and never on a dense passage, which is what it was then pointed
at.

The control is also weaker than it needs to be: a window where the note under test
is absent from the score can still contain the note's frequency as a harmonic of a
lower note that is sounding. The control has to be a window where nothing in the
pitch's harmonic family sounds.
"""
import importlib.util
import json
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
THRESHOLD_DB = 1.0


def load(n, p):
    s = importlib.util.spec_from_file_location(n, p)
    m = importlib.util.module_from_spec(s)
    sys.modules[n] = m
    s.loader.exec_module(m)
    return m


if __name__ == '__main__':
    pr = load('pr', os.path.join(HERE, 'presence-run.py'))
    rf = load('rf', os.path.join(HERE, 'presence-rise-floor.py'))
    ne = load('ne', os.path.join(HERE, 'note-extract.py'))
    sa = load('sa', os.path.join(HERE, 'score-align.py'))

    sr, x = ne.load('/tmp/ruz846.wav')
    rec_t = np.array(ne.onsets(x, sr))
    raw = pr.score_notes_with_durations()
    quarters = max(d['t'] + d['dur'] for d in raw)
    ref = json.load(open('/tmp/ref-prelude.json'))
    spq = ref[-1]['t'] / quarters
    sc = sorted(raw, key=lambda d: (d['t'], -d['midi']))
    for d in sc:
        d['t'] *= spq
        d['dur'] *= spq
    st = np.array([n['t'] for n in sc])
    ratio0 = (rec_t[-1] - rec_t[0]) / (st[-1] - st[0])
    (si, rj, slope, intercept), resid = sa.warp_fit(st, rec_t, ratio0)
    print('alignment: slope %.4f intercept %+.3f, matched %d of %d'
          % (slope, intercept, len(si), len(st)))

    # sounding intervals per pitch, in recording time
    sounding = {}
    for n in sc:
        a = intercept + slope * n['t']
        b = intercept + slope * (n['t'] + n['dur'])
        sounding.setdefault(n['midi'], []).append((a, b))

    def silent_moment(midi, t, span=4.0, guard=0.20):
        best, bestd = None, 1e9
        for c in np.arange(max(rec_t[0], t - span), min(rec_t[-1], t + span), 0.05):
            if any(a - guard <= c <= b + guard for a, b in sounding.get(midi, [])):
                continue
            d = abs(c - t)
            if d < bestd:
                best, bestd = float(c), d
        return best

    rows = []
    for n in sc:
        t_rec = intercept + slope * n['t']
        if np.min(np.abs(rec_t - t_rec)) > 0.114:
            rows.append((n['midi'], np.nan, 'no-onset'))
            continue
        c = silent_moment(n['midi'], t_rec)
        if c is None:
            rows.append((n['midi'], np.nan, 'no-control'))
            continue
        a = rf.rise_db(x, n['midi'], t_rec)
        b = rf.rise_db(x, n['midi'], c)
        if a is None or b is None:
            rows.append((n['midi'], np.nan, 'refused'))
            continue
        rows.append((n['midi'], a - b, 'measured'))

    d = np.array([r[1] for r in rows], dtype=float)
    ok = np.isfinite(d)
    print()
    print('paired rise against a same-pitch silent moment, %d score notes' % len(rows))
    print('  measured %d, no-onset %d, no-control %d, refused %d'
          % (int(ok.sum()), sum(1 for r in rows if r[2] == 'no-onset'),
             sum(1 for r in rows if r[2] == 'no-control'),
             sum(1 for r in rows if r[2] == 'refused')))
    print('  distribution: median %+.1f dB, p10 %+.1f, p25 %+.1f, p75 %+.1f, p90 %+.1f'
          % (np.median(d[ok]), np.percentile(d[ok], 10), np.percentile(d[ok], 25),
             np.percentile(d[ok], 75), np.percentile(d[ok], 90)))
    print('  above %.1f dB: %d of %d (%.0f%%)'
          % (THRESHOLD_DB, int((d[ok] > THRESHOLD_DB).sum()), int(ok.sum()),
             100.0 * (d[ok] > THRESHOLD_DB).mean()))
    print('  below zero: %d of %d (%.0f%%)'
          % (int((d[ok] < 0).sum()), int(ok.sum()), 100.0 * (d[ok] < 0).mean()))
