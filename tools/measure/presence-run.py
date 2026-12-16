#!/usr/bin/env python3
"""Presence of every score note in a recording, with its known holes printed.

For each score note: warp its score time to recording time with the straight-line
alignment, measure the paired rise at that pitch across that onset (control window
chosen to contain no other score onset), and record present/absent/refused.

Printed beside the result, every time:
  - the 13 per cent of notes with an octave sounding below them and the 7 per cent
    with a fifth, because those are the classes the instrument cannot resolve and a
    reader has to see their size next to the verdict
  - notes with no detected onset within half a note, which are a detection gap and
    not an absence
  - the number refused by the denominator floor

MEASURED, and it does not work on this material. 216 of 549 notes report present
(39%), 306 absent (56%), 27 with no detected onset (5%). The diagnostic says why:
the unpaired rise at the onset has median +1.3 dB and the control window, which
should be quiet, has median +1.2 dB. The onset rise is indistinguishable from the
background rise, so in a texture with a note every 0.227 s the statistic is not
isolating the onset at all. On the synthetic scenes the same statistic separated
an absent octave (-0.0 dB) from a played one (+23 dB at a twentieth amplitude), so
the failure is the material, not the arithmetic: the synthetic scenes had one note
sounding and this recording has two voices and a room.

The 27 notes with no detected onset are concentrated, not scattered: 14 of them are
in the last quarter of the piece, 9 in measure 34 alone, and 23 of 27 are in the
right hand. That is a specific detection failure in one passage, not a detector
floor, so it is a cause to find rather than a limit to report.

Threshold: 1.0 dB of paired rise. The floor measured absent cases at -0.0 to +0.5 dB
and a note at a twentieth of the bass amplitude at +1.2 dB, so 1.0 dB sits between
them. It is stated here and not tuned after seeing the result.
"""
import importlib.util
import json
import os
import re
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
THRESHOLD_DB = 1.0
HALF_NOTE_S = 0.114


def load(n, p):
    s = importlib.util.spec_from_file_location(n, p)
    m = importlib.util.module_from_spec(s)
    sys.modules[n] = m
    s.loader.exec_module(m)
    return m


def score_notes_with_durations(path='scores/prelude-c.musicxml'):
    xml = open(path).read()
    div = int(re.search(r'<divisions>(\d+)</divisions>', xml).group(1))
    notes = []
    for pid, body in re.findall(r'<part id="([^"]+)">(.*?)</part>', xml, re.S):
        t = 0.0
        prev = 0.0
        for mt in re.finditer(r'<measure[^>]*number="(\d+)"[^>]*>(.*?)</measure>', body, re.S):
            mnum = int(mt.group(1))
            for nt in re.finditer(r'<note\b[^>]*>(.*?)</note>', mt.group(2), re.S):
                b = nt.group(1)
                d = re.search(r'<duration>(\d+)</duration>', b)
                dur = int(d.group(1)) / div if d else 0.0
                if '<rest' in b:
                    t += dur
                    prev = t
                    continue
                p = re.search(r'<pitch>.*?<step>([A-G])</step>.*?(?:<alter>(-?\d+)</alter>)?'
                              r'.*?<octave>(\d)</octave>', b, re.S)
                if not p:
                    t += dur
                    continue
                base = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[p.group(1)]
                midi = 12 * (int(p.group(3)) + 1) + base + (int(p.group(2)) if p.group(2) else 0)
                if '<chord' in b:
                    notes.append({'t': prev, 'midi': midi, 'dur': dur, 'part': pid, 'measure': mnum})
                else:
                    notes.append({'t': t, 'midi': midi, 'dur': dur, 'part': pid, 'measure': mnum})
                    prev = t
                    t += dur
    return notes


if __name__ == '__main__':
    rf = load('rf', os.path.join(HERE, 'presence-rise-floor.py'))
    npm = load('npm', os.path.join(HERE, 'note-presence.py'))
    sa = load('sa', os.path.join(HERE, 'score-align.py'))
    ne = load('ne', os.path.join(HERE, 'note-extract.py'))

    sr, x = ne.load('/tmp/ruz846.wav')
    rec_t = np.array(ne.onsets(x, sr))
    # times and pitches come from the parsed score list the harness uses, in
    # seconds; durations come from the same XML in the same order. The duration
    # parse is in quarter-note units, so mixing the two put the slope 0.08 out.
    # One parse for everything: times, pitches and durations all come from the same
    # walk of the XML, so they share a timeline and a unit. Zipping the harness's
    # seconds list against a quarter-note duration list paired the wrong durations -
    # the harness interleaves the parts, the walk emits one part after the other -
    # and made the octave class read 2 per cent instead of 13.
    raw = score_notes_with_durations()
    quarters = max(d['t'] + d['dur'] for d in raw)
    ref = json.load(open('/tmp/ref-prelude.json'))
    sec_per_quarter = ref[-1]['t'] / quarters if quarters else 1.0
    sc = sorted(raw, key=lambda d: (d['t'], -d['midi']))
    for d in sc:
        d['t'] = d['t'] * sec_per_quarter
        d['dur'] = d['dur'] * sec_per_quarter
    st = np.array([n['t'] for n in sc])

    # straight-line alignment, refitted here so the run is self-contained
    ratio0 = (rec_t[-1] - rec_t[0]) / (st[-1] - st[0])
    (si, rj, slope, intercept), resid = sa.warp_fit(st, rec_t, ratio0)
    print('alignment: slope %.4f intercept %+.3f, matched %d of %d, residual max %.3f s'
          % (slope, intercept, len(si), len(st), np.abs(resid).max() if len(resid) else float('nan')))

    rec_onsets = intercept + slope * st  # every score onset in recording time

    # classes the instrument cannot resolve, computed from the score
    octave = np.zeros(len(sc), dtype=bool)
    fifth = np.zeros(len(sc), dtype=bool)
    for i, n in enumerate(sc):
        for j, m in enumerate(sc):
            if j == i or m['t'] > n['t'] + 1e-9 or m['t'] + m['dur'] <= n['t'] + 1e-9:
                continue
            if m['midi'] < n['midi']:
                if abs(n['midi'] - (m['midi'] + 12)) < 0.6:
                    octave[i] = True
                if abs(n['midi'] - (m['midi'] + 7)) < 0.6:
                    fifth[i] = True

    rises, verdict = [], []
    unpaired, ctrl = [], []
    refused = 0
    no_onset = 0
    for i, n in enumerate(sc):
        t_rec = intercept + slope * n['t']
        if np.min(np.abs(rec_t - t_rec)) > HALF_NOTE_S:
            no_onset += 1
            verdict.append('no-onset')
            rises.append(np.nan)
            unpaired.append(np.nan)
            ctrl.append(np.nan)
            continue
        # The control window spans about +/-0.06 s around its centre, so the search
        # is for the offset that puts the nearest other score onset as far away as
        # possible. Requiring a fully onset-free +/-0.12 s neighbourhood refused 94
        # per cent of notes, because the piece's notes are 0.227 s apart.
        cands = np.arange(0.12, 0.45, 0.005)
        dist = np.array([np.min(np.abs(rec_onsets - (t_rec + c))) for c in cands])
        best = int(np.argmax(dist))
        off = float(cands[best]) if dist[best] > 0.075 else None
        if off is None:
            refused += 1
            verdict.append('no-window')
            rises.append(np.nan)
            unpaired.append(np.nan)
            ctrl.append(np.nan)
            continue
        a = rf.rise_db(x, n['midi'], t_rec)
        b = rf.rise_db(x, n['midi'], t_rec + off)
        if a is None or b is None:
            refused += 1
            verdict.append('refused')
            rises.append(np.nan)
            unpaired.append(np.nan)
            ctrl.append(np.nan)
            continue
        paired = a - b
        rises.append(paired)
        unpaired.append(a)
        ctrl.append(b)
        verdict.append('present' if paired > THRESHOLD_DB else 'absent')

    rises = np.array(rises)
    verdict = np.array(verdict)
    n = len(sc)
    print()
    print('threshold %.1f dB of paired rise; %d score notes' % (THRESHOLD_DB, n))
    for v in ['present', 'absent', 'refused', 'no-window', 'no-onset']:
        k = int((verdict == v).sum())
        print('  %-9s %4d  %5.1f%%' % (v, k, 100.0 * k / n))
    ok = np.isfinite(rises)
    if ok.sum():
        print('  paired rise where measured: median %+.1f dB, p10 %+.1f, p90 %+.1f'
              % (np.median(rises[ok]), np.percentile(rises[ok], 10), np.percentile(rises[ok], 90)))
    unpaired = np.array(unpaired); ctrl = np.array(ctrl)
    ok2 = np.isfinite(unpaired)
    if ok2.sum():
        print()
        print('diagnostic, unpaired vs paired: if the unpaired statistic finds the notes')
        print('and the paired one does not, the control window is the problem.')
        print('  unpaired rise: median %+.1f dB, p10 %+.1f, p90 %+.1f, above %.1f dB: %d of %d'
              % (np.median(unpaired[ok2]), np.percentile(unpaired[ok2], 10),
                 np.percentile(unpaired[ok2], 90), THRESHOLD_DB,
                 int((unpaired[ok2] > THRESHOLD_DB).sum()), int(ok2.sum())))
        print('  control rise:  median %+.1f dB, p10 %+.1f, p90 %+.1f'
              % (np.median(ctrl[ok2]), np.percentile(ctrl[ok2], 10),
                 np.percentile(ctrl[ok2], 90)))
    print()
    print('known holes, printed beside the result:')
    print('  octave sounding below: %d notes (%.0f%%), of which reported present %d'
          % (octave.sum(), 100.0 * octave.mean(),
             int(((verdict == 'present') & octave).sum())))
    print('  fifth sounding below:  %d notes (%.0f%%), of which reported present %d'
          % (fifth.sum(), 100.0 * fifth.mean(),
             int(((verdict == 'present') & fifth).sum())))
    print('  no detected onset within half a note: %d notes (%.0f%%), reported as a'
          ' detection gap, not an absence' % (no_onset, 100.0 * no_onset / n))
    miss = np.where(verdict == 'no-onset')[0]
    if len(miss):
        print()
        print('are the undetected notes concentrated or scattered?')
        from collections import Counter
        by_measure = Counter(sc[i]['measure'] for i in miss)
        print('  measures containing one: %d of %d; most in one measure: %d (%s)'
              % (len(by_measure), len({n['measure'] for n in sc}), max(by_measure.values()),
                 'measure %d' % by_measure.most_common(1)[0][0]))
        print('  by part:', dict(Counter(sc[i].get('part') for i in miss)))
        regs = Counter('low' if sc[i]['midi'] < 55 else ('mid' if sc[i]['midi'] < 72 else 'high')
                       for i in miss)
        print('  by register:', dict(regs))
        qs = np.percentile(st, [10, 25, 50, 75, 90])
        print('  by position in the piece: first tenth %d, first quarter %d, first half %d,'
              ' last quarter %d'
              % (int((st[miss] <= qs[0]).sum()), int((st[miss] <= qs[1]).sum()),
                 int((st[miss] <= qs[2]).sum()), int((st[miss] >= qs[3]).sum())))
