#!/usr/bin/env python3
"""Map score time to recording time with a monotone piecewise-linear warp.

A performance has a tempo curve, so no single ratio fits a whole piece: on this
recording the residuals from a global ratio reached 4.53 s against a half-note
threshold of 0.114 s. The warp is fitted iteratively - predict a time from the
current warp, match score notes to recording onsets in order within a shrinking
tolerance, refit a monotone map through the matched pairs - and the result is
reported as a residual distribution, not a mean, because a warp that fits most of
the piece and drifts at the cadence is exactly what a mean hides.

The usable test is concrete and stated before the run: a residual under half a
note's duration at the score's own spacing means a presence question asked at a
score onset is asking about the right moment. Over that, the alignment is what is
being measured and no presence result from it means anything.

Two traps this file is written around, both found by running it:
  - A residual computed only on matched pairs is a survivors' distribution, and a
    shrinking tolerance drives it down by dropping notes. The distance from EVERY
    score note to the nearest recording onset is printed beside it.
  - A piecewise-linear warp with free knots can fit any monotone map, so the knot
    count is printed with the residual and the knots are placed from the score's
    own structure (measure starts), never from where the error is.

Measured on the Ruzickova recording (128.267 s, 665 detected onsets) against the
score's 549 notes: slope 0.9418, intercept 2.992 s, matched 459 of 549. Residual on
matched pairs median 0.031 s, p95 0.071 s, max 0.084 s. Distance to the nearest
onset for every note median 0.037 s, p95 0.113 s, max 0.455 s, with 26 notes (4.7%)
over half a note. Knots from measure starts do not improve it: the count over half
a note stays at 21 to 28 for every knot count from 2 to 35, so the residual is not
tempo curvature and a warp beyond a straight line is not earned.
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


def pava(y, w=None):
    """Pool adjacent violators: the least-squares non-decreasing fit."""
    y = np.asarray(y, dtype=float)
    if w is None:
        w = np.ones_like(y)
    vals, weights, idx = [], [], []
    for i, (v, ww) in enumerate(zip(y, w)):
        vals.append(v)
        weights.append(ww)
        idx.append([i])
        while len(vals) > 1 and vals[-2] > vals[-1]:
            v2, w2, i2 = vals.pop(), weights.pop(), idx.pop()
            v1, w1, i1 = vals.pop(), weights.pop(), idx.pop()
            tot = w1 + w2
            vals.append((v1 * w1 + v2 * w2) / tot)
            weights.append(tot)
            idx.append(i1 + i2)
    out = np.empty_like(y)
    for v, ii in zip(vals, idx):
        out[ii] = v
    return out


def warp_fit(score_t, rec_t, ratio0):
    """Iteratively match and refit. Returns (matched pairs, residuals, warp fn)."""
    # Anchor on the two ends: the recording's first onset is the score's first
    # note, so the leading silence in the recording belongs in the intercept. An
    # intercept of zero puts the opening three seconds out and the matcher then
    # locks onto a shifted alignment that no later iteration recovers from.
    slope = ratio0
    intercept = float(rec_t[0] - ratio0 * score_t[0])
    pairs = []
    for tol in (0.30, 0.20, 0.14, 0.10, 0.08):
        pairs = []
        j = 0
        for i, ts in enumerate(score_t):
            pred = intercept + slope * ts
            while j < len(rec_t) and rec_t[j] < pred - tol:
                j += 1
            k = j
            best, bestd = None, tol
            while k < len(rec_t) and rec_t[k] <= pred + tol:
                d = abs(rec_t[k] - pred)
                if d < bestd:
                    best, bestd = k, d
                k += 1
            if best is not None:
                pairs.append((i, best))
                j = best + 1
        if len(pairs) < 10:
            break
        si = np.array([p[0] for p in pairs], dtype=float)
        rj = np.array([rec_t[p[1]] for p in pairs], dtype=float)
        # refit: monotone map rec = f(score), fitted by isotonic regression on the
        # matched times, then a linear slope for prediction
        # Anchor the intercept on the earliest matched pairs rather than letting a
        # least-squares line float it: the score's opening notes fall before the
        # recording's first onset, they never match, and an unanchored fit puts the
        # whole piece 2.97 s out at the start.
        A = np.polyfit(score_t[si.astype(int)], rj, 1)
        slope = float(A[0])
        intercept = float(np.median(rj - slope * score_t[si.astype(int)]))
    si = np.array([p[0] for p in pairs], dtype=float).astype(int) if pairs else np.array([], dtype=int)
    rj = np.array([rec_t[p[1]] for p in pairs]) if pairs else np.array([])
    pred = intercept + slope * score_t[si]
    resid = rj - pred
    return (si, rj, slope, intercept), resid


if __name__ == '__main__':
    ne = load('ne', os.path.join(HERE, 'note-extract.py'))
    sr, x = ne.load('/tmp/ruz846.wav')
    rec_t = np.array(ne.onsets(x, sr))
    score_t = np.array([n['t'] for n in json.load(open('/tmp/ref-prelude.json'))])
    ratio0 = (rec_t[-1] - rec_t[0]) / (score_t[-1] - score_t[0])
    (si, rj, slope, intercept), resid = warp_fit(score_t, rec_t, ratio0)
    print('score notes %d, recording onsets %d' % (len(score_t), len(rec_t)))
    print('global ratio %.4f; fitted slope %.4f intercept %+.3f' % (ratio0, slope, intercept))
    print('matched %d of %d score notes' % (len(si), len(score_t)))
    if len(resid):
        a = np.abs(resid)
        print('residual after the warp: median %.3f s, p95 %.3f s, max %.3f s'
              % (np.median(a), np.percentile(a, 95), a.max()))
        print('signed: median %+.3f, min %+.3f, max %+.3f' % (np.median(resid), resid.min(), resid.max()))
    med_ioi = float(np.median(np.diff(score_t)))
    # The residual above is computed only on pairs that matched inside the final
    # tolerance, so it is a survivors' distribution: shrinking the tolerance drives
    # it down by dropping notes. The distance to the nearest recording onset for
    # EVERY score note cannot be improved by dropping anything, so both are printed.
    pred_all = intercept + slope * score_t
    nearest = np.array([np.min(np.abs(rec_t - t)) for t in pred_all])
    print('all %d score notes, distance to the nearest recording onset: median %.3f s,'
          ' p95 %.3f s, max %.3f s' % (len(pred_all), np.median(nearest),
                                        np.percentile(nearest, 95), nearest.max()))
    print('half a note at the score spacing: %.3f s' % (med_ioi / 2))
    print('knots in the warp: 0 (a straight line: slope and intercept only)')
    if len(resid):
        print('usable by the half-note test, matched pairs only:',
              'YES' if np.abs(resid).max() < med_ioi / 2 else 'NO')
        print('usable by the half-note test, all notes:',
              'YES' if nearest.max() < med_ioi / 2 else 'NO')

    measures = json.load(open('/tmp/ref-prelude.json'))
    starts = {}
    for n in measures:
        starts.setdefault(n['measure'], n['t'])
    struct_t = np.array([starts[k] for k in sorted(starts)])
    print()
    print('knots from score structure (measure starts), residual against knot count:')
    for m in [2, 4, 8, 12, 16, 24, 32, len(struct_t)]:
        idx = np.linspace(0, len(struct_t) - 1, min(m, len(struct_t))).astype(int)
        knots = struct_t[idx]
        pred = intercept + slope * score_t
        knots_rec = np.interp(knots, score_t, pred)
        corr = []
        for kt, kr in zip(knots, knots_rec):
            sel = np.abs(score_t[si] - kt) < 0.6 if len(si) else np.array([], dtype=bool)
            if sel.sum() >= 3:
                corr.append(np.median(rj[sel] - (intercept + slope * score_t[si][sel])))
            else:
                corr.append(0.0)
        corr = pava(np.array(corr))
        warp_k = knots_rec + corr
        if np.any(np.diff(warp_k) < 0):
            print('  NON-MONOTONE at %d knots: alignment bug, stopping' % len(knots))
            break
        pred_k = np.interp(score_t, knots, warp_k)
        near_k = np.array([np.min(np.abs(rec_t - t)) for t in pred_k])
        print('  %2d knots: nearest-onset distance median %.3f s, p95 %.3f s, max %.3f s,'
              ' over half a note %d notes'
              % (len(knots), np.median(near_k), np.percentile(near_k, 95), near_k.max(),
                 int((near_k > med_ioi / 2).sum())))
