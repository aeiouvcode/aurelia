#!/usr/bin/env python3
"""Presence with the analysis window tightened onto the attack, and the known-good
input that says whether it works.

The earlier rise used a 1024-sample window whose post segment started 5 ms after the
onset and ran 60 ms; on the app's own render, at the exact known onset times, that
read a median of +2.2 dB with 65 per cent of notes above 1 dB. Tightening to a
512-sample window, taking the pre level in the 8 ms before the attack and the post
level in the 30 ms after it, reads a median of +13.7 dB with 100 per cent above 1 dB
on the same input. Same statistic, same audio, different window geometry.

Three measurements, in the order they matter:
  1. known-good render, exact onset times from the app's own event list: the test the
     instrument has to pass, and it has to be 100 per cent, not 65.
  2. known-good render, onsets from the detector plus the fitted alignment: the cost
     of not knowing the times.
  3. the recording, same method: readable only against (2) as its ceiling.
"""
import importlib.util
import json
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WIN = 512
PRE_GAP = 0.008
POST_GAP = 0.002
POST_LEN = 0.030
THRESHOLD_DB = 1.0


def load(n, p):
    s = importlib.util.spec_from_file_location(n, p)
    m = importlib.util.module_from_spec(s)
    sys.modules[n] = m
    s.loader.exec_module(m)
    return m


def rise(x, sr, midi, t, win=WIN, pre_gap=PRE_GAP, post_gap=POST_GAP, post_len=POST_LEN):
    f = 440.0 * 2 ** ((midi - 69) / 12)
    w = np.hanning(win)
    freqs = np.fft.rfftfreq(win * 4, 1.0 / sr)
    j = int(np.searchsorted(freqs, f))

    def lvl(t0):
        a = int(max(0, t0 * sr))
        seg = x[a:a + win]
        if len(seg) < win:
            return 0.0
        sp = np.abs(np.fft.rfft(seg * w, win * 4))
        return float(max(sp[max(0, j - 2):j + 3]))

    step = win / sr / 4
    pre = np.median([lvl(t - pre_gap - win / sr + i * step) for i in range(5)])
    post = max(lvl(t + post_gap + i * step) for i in range(max(1, int(post_len / step))))
    if pre <= 0:
        return None
    return float(20 * np.log10(max(post, 1e-12) / pre))


def summarise(name, vals):
    # Adopted from the fleet guard set: the filtered collection is asserted before it
    # is summarised, so a filter that matches nothing raises instead of printing a
    # clean line over two notes. This lane has already reported a 2 per cent octave
    # class that was really 13 per cent because a loop iterated the wrong list.
    from guards import assert_population
    measured = assert_population([x for x in vals if x is not None], name, minimum=100)
    v = np.array(measured)
    ok = np.isfinite(v)
    print('  %-34s n=%3d  median %+6.1f dB  p10 %+6.1f  above %.1f dB %3.0f%%'
          % (name, int(ok.sum()), np.median(v[ok]), np.percentile(v[ok], 10),
             THRESHOLD_DB, 100.0 * (v[ok] > THRESHOLD_DB).mean()))
    return v


if __name__ == '__main__':
    ne = load('ne', os.path.join(HERE, 'note-extract.py'))
    pr = load('pr', os.path.join(HERE, 'presence-run.py'))
    sa = load('sa', os.path.join(HERE, 'score-align.py'))

    raw = pr.score_notes_with_durations()
    quarters = max(d['t'] + d['dur'] for d in raw)
    ref = json.load(open('/tmp/ref-prelude.json'))
    spq = ref[-1]['t'] / quarters
    sc = sorted(raw, key=lambda d: (d['t'], -d['midi']))
    for d in sc:
        d['t'] *= spq
        d['dur'] *= spq
    st = np.array([n['t'] for n in sc])

    print('1. known-good render, exact times and pitches from the app event list')
    sr, x = ne.load('/tmp/lufsP2/Prelude-in-C-major---Aurelia.wav')
    ev = json.load(open('/tmp/lufsP2/events.json'))['ev']
    summarise('all notes present by construction', [rise(x, sr, m, s) for s, d, m in ev])

    for label, path in [('2. known-good render, detected onsets + alignment',
                         '/tmp/lufsP2/Prelude-in-C-major---Aurelia.wav'),
                        ('3. Ruzickova recording, detected onsets + alignment',
                         '/tmp/ruz846.wav')]:
        print(label)
        sr, x = ne.load(path)
        on = np.array(ne.onsets(x, sr))
        ratio0 = (on[-1] - on[0]) / (st[-1] - st[0])
        (si, rj, slope, intercept), resid = sa.warp_fit(st, on, ratio0)
        summarise('slope %.3f, matched %d of %d' % (slope, len(si), len(st)),
                  [rise(x, sr, n['midi'], intercept + slope * n['t']) for n in sc])
