#!/usr/bin/env python3
"""Delivered dynamic ratio per written dynamic pair, measured on a render.

The written dynamic of every note is read from the render's own event list, which
carries `vel` - the score's dynamic already resolved by the app's levelOf table.
It is NOT paired to the score's note order. An earlier version of this tool zipped
the event list with the score parser's note list, and the two are in different
orders (events are time-ordered, the parser walks the XML by part), so every pair
after the first gap compared unrelated notes. The self-test could not catch that
because it builds both lists itself. This version takes the dynamic from the event
and asserts that every event has one, so a list without `vel` fails loudly instead
of producing a plausible number.

The method is matched cells rather than a regression, because velocity in the
Lacrimosa is confounded with section and texture: notes are compared only where
pitch and duration are controlled by matching (pitch within 2 semitones, duration
within 0.25 s), and the delivered level of each note is measured from the render in
a band around that note's own fundamental.

  python3 cell-ratio.py --selftest
  python3 cell-ratio.py RENDER.wav EVENTS.json
"""
import argparse
import json
import sys
import numpy as np
from scipy.io import wavfile

WIN_S = 0.060

# The app's own table (js/app.js, levelOf). A note's `vel` is its written level times a
# humanisation factor measured at 0.950 to 0.956 across this score, so vel / 0.953
# recovers the level to within 0.3% and the tolerance below is 20x that.
LEVELS = {'ppp': .22, 'pp': .3, 'p': .42, 'mp': .54, 'mf': .66, 'f': .82, 'ff': .94, 'fff': 1.0}
HUMAN = 0.953
TOL = 0.02


def load(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float64).mean(axis=1) if x.ndim > 1 else x.astype(np.float64)
    if np.abs(x).max() > 1.5:
        x = x / 32768.0
    return sr, x


def note_level(x, sr, t, dur, midi):
    """RMS of the note's own pitch band across its sounding window."""
    f = 440.0 * 2 ** ((midi - 69) / 12)
    a = int(max(0, t * sr))
    n = int(max(WIN_S, min(dur, 0.4)) * sr)
    seg = x[a:a + n]
    if len(seg) < 256:
        return None
    w = np.hanning(len(seg))
    spec = np.abs(np.fft.rfft(seg * w))
    freqs = np.fft.rfftfreq(len(seg), 1.0 / sr)
    lo = np.searchsorted(freqs, f * 2 ** (-1 / 12.0))
    hi = np.searchsorted(freqs, f * 2 ** (1 / 12.0))
    band = spec[lo:max(hi, lo + 1)]
    return float(np.sqrt(np.mean(band ** 2))) if len(band) else None


def dynamic_of(vel):
    """The written dynamic name for an event's vel, or None if it is not exactly one.

    The humanisation factor is a jitter on the written level and its range differs by
    score: 0.950 to 0.956 on the Lacrimosa, 0.955 to 1.027 on the dynamics probe. So
    the mapping is a band, not a constant - an earlier version divided by a fixed
    0.953 and refused six of the probe's seventeen notes, which is the guard doing its
    job on a wrong assumption rather than on bad data. Adjacent levels are at least 27%
    apart, so a 0.93-to-1.05 band can only match one of them, and a vel that matches
    none or two is not a written dynamic.
    """
    if not isinstance(vel, (int, float)) or vel <= 0:
        return None
    hits = [(abs(np.log(vel / v)), k) for k, v in LEVELS.items() if 0.93 <= vel / v <= 1.05]
    if not hits:
        return None
    # nearest wins: at the edge of the band two levels can both be in range (a vel of
    # 0.945 is 1.006x ff and 0.945x fff), and the closer one is the written dynamic.
    return min(hits)[1]


def group_by_dynamic(events, x, sr):
    """Delivered level per event, grouped by the written dynamic on the event itself.

    Raises rather than returning a number if any event lacks a usable dynamic: a list
    that is missing `vel` is a list from the wrong place, and the failure mode this
    replaces was a plausible ratio computed from unrelated notes.
    """
    if not events:
        raise SystemExit('no events')
    missing = [i for i, e in enumerate(events) if not isinstance(e, dict) or 'vel' not in e]
    if missing:
        raise SystemExit('%d of %d events carry no vel (first at %d): refusing to pair by position'
                         % (len(missing), len(events), missing[0]))
    by, unknown = {}, 0
    for e in events:
        d = dynamic_of(e['vel'])
        if d is None:
            unknown += 1
            continue
        lv = note_level(x, sr, e['t'], e['dur'], e['pitch'])
        if lv:
            by.setdefault(d, []).append({'midi': e['pitch'], 'dur': e['dur'], 'level': lv})
    if unknown:
        raise SystemExit('%d events have a vel that matches no dynamic in the table' % unknown)
    return by


def matched_ratio(levels_by_dyn, dyn_a, dyn_b):
    """Median delivered difference between two dynamic classes, over notes of the
    same pitch within 2 semitones and similar duration."""
    a = levels_by_dyn.get(dyn_a, [])
    b = levels_by_dyn.get(dyn_b, [])
    diffs = []
    for na in a:
        for nb in b:
            if abs(na['midi'] - nb['midi']) <= 2 and abs(na['dur'] - nb['dur']) <= 0.25:
                diffs.append(20 * np.log10(max(nb['level'], 1e-12) / max(na['level'], 1e-12)))
    return (float(np.median(diffs)) if diffs else None), len(diffs)


def report(by, pairs):
    print('  dynamic   notes')
    for k in sorted(by, key=lambda k: LEVELS.get(k, 0)):
        print('    %-4s  %6d' % (k, len(by[k])))
    for pa in pairs:
        if pa[0] not in by or pa[1] not in by:
            continue
        d, n = matched_ratio(by, pa[0], pa[1])
        if d is None:
            print('  %s -> %-3s  no matched pairs' % (pa[0], pa[1]))
            continue
        written = 20 * np.log10(LEVELS[pa[1]] / LEVELS[pa[0]])
        print('  %s -> %-3s  delivered %+5.2f dB  written %+5.2f dB  ratio %+.2f  over %d pairs'
              % (pa[0], pa[1], d, written, d / written, n))
    return 0


def synth(sr=22050, drop_vel=False, shuffle=False):
    """Synthetic cells whose delivered ratio is arithmetic: two levels, three pitches."""
    dur, gap = 0.30, 0.10
    plan = [(60, 'f'), (60, 'p'), (64, 'f'), (64, 'p'), (67, 'f'), (67, 'p')]
    x = np.zeros(int((dur + gap) * len(plan) * sr) + sr)
    events = []
    for i, (m, dyn) in enumerate(plan):
        t = i * (dur + gap)
        f = 440.0 * 2 ** ((m - 69) / 12)
        tt = np.arange(int(dur * sr)) / sr
        amp = LEVELS[dyn] / LEVELS['f']
        x[int(t * sr):int(t * sr) + len(tt)] += np.sin(2 * np.pi * f * tt) * np.exp(-tt * 2.0) * amp
        e = {'t': t, 'dur': dur, 'pitch': m, 'vel': LEVELS[dyn] * HUMAN}
        if drop_vel:
            del e['vel']
        events.append(e)
    if shuffle:
        events = events[::-1]
    wavfile.write('/tmp/_celltest.wav', sr, (x / np.abs(x).max() * 32000).astype(np.int16))
    return '/tmp/_celltest.wav', events


def selftest():
    ok = True
    sr, x = load(synth()[0])
    by = group_by_dynamic(synth()[1], x, sr)
    d, n = matched_ratio(by, 'p', 'f')
    written = 20 * np.log10(LEVELS['f'] / LEVELS['p'])
    expected = written  # the synthetic's delivered span IS the written span
    print('  value:   p->f delivered %+.2f dB over %d pairs (expected %+.2f, %d pairs)'
          % (d, n, expected, 3))
    if not (abs(d - expected) < 1.0 and n == 3):
        ok = False
        print('  value test FAILED')

    # The guard test: a list with no vel must fail loudly, not fall back to position.
    try:
        group_by_dynamic(synth(drop_vel=True)[1], x, sr)
    except SystemExit as e:
        print('  guard:   events without vel refused: %s' % str(e)[:60])
    else:
        ok = False
        print('  guard test FAILED: a list with no vel was accepted')

    # Order must not matter: the dynamic comes from the event, not from its index.
    by2 = group_by_dynamic(synth(shuffle=True)[1], x, sr)
    d2, n2 = matched_ratio(by2, 'p', 'f')
    print('  order:   shuffled list gives %+.2f dB over %d pairs' % (d2, n2))
    if not (abs(d2 - d) < 0.01 and n2 == n):
        ok = False
        print('  order test FAILED')

    print('  self-test %s' % ('passed' if ok else 'FAILED'))
    return 0 if ok else 1


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--selftest', action='store_true')
    ap.add_argument('render', nargs='?')
    ap.add_argument('events', nargs='?')
    a = ap.parse_args()
    if a.selftest:
        sys.exit(selftest())
    sr, x = load(a.render)
    ev = json.load(open(a.events))
    by = group_by_dynamic(ev, x, sr)
    print('render %.1f s, %d events' % (len(x) / sr, len(ev)))
    sys.exit(report(by, [('p', 'f'), ('p', 'mf'), ('mf', 'f')]))
