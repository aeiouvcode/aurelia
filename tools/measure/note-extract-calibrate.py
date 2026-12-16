#!/usr/bin/env python3
"""Measure the floor of note-extract.py on input whose answer is known.

Nothing here reads a recording. It synthesises note sequences with known f0 and
durations, runs the extractor, and reports the error distribution, so the cents
and duration numbers reported later on real material arrive with a stated
resolution instead of being read as exact.

Two synthetic signals, because the floor on sines is not the floor on a
harpsichord: pure tones, and tones with a harmonic series. Noise cases are
included because a real recording has a floor of its own.

Notes are matched by nearest onset, not by position: when the count is wrong a
positional comparison scores noise, so cents statistics are computed only on
matched notes and the unmatched counts are reported separately.
"""
import importlib.util
import json
import os
import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('note_extract', os.path.join(HERE, 'note-extract.py'))
ne = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ne)

SR = 22050
MATCH_S = 0.080


def tone(f, dur, kind, rng):
    t = np.arange(int(dur * SR)) / SR
    env = np.exp(-t * 3.0)
    if kind == 'sine':
        w = np.sin(2 * np.pi * f * t)
    else:
        # harpsichord-like: many partials, upper ones louder than a piano's
        w = sum(np.sin(2 * np.pi * f * h * t + rng.uniform(0, 6.28)) / (h ** 0.7)
                for h in range(1, 13))
    return w * env


def make_seq(kind, seed, n=24, noise_db=None):
    rng = np.random.default_rng(seed)
    midis = rng.integers(45, 85, size=n)
    durs = rng.uniform(0.18, 0.45, size=n)
    gaps = rng.uniform(0.005, 0.020, size=n)
    segs, truth, t = [], [], 0.0
    for m, d, g in zip(midis, durs, gaps):
        f = 440.0 * 2 ** ((m - 69) / 12)
        segs.append(tone(f, d, kind, rng))
        segs.append(np.zeros(int(g * SR)))
        truth.append({'midi': float(m), 'onset_s': t, 'dur_s': d})
        t += d + g
    x = np.concatenate(segs)
    if noise_db is not None:
        p = np.mean(x ** 2)
        x = x + rng.normal(0, np.sqrt(p / (10 ** (noise_db / 10))), size=len(x))
    return x, truth


def run(kind, seed, noise_db=None):
    x, truth = make_seq(kind, seed, noise_db=noise_db)
    path = '/tmp/_cal_%s_%s_%s.wav' % (kind, seed, noise_db)
    wavfile.write(path, SR, (x / max(1e-9, np.abs(x).max()) * 32000).astype(np.int16))
    got = ne.extract(path)
    used = set()
    cents, dur_ratio, onset_err = [], [], []
    missing = 0
    for t in truth:
        best, bestd = None, 1e9
        for j, g in enumerate(got['notes']):
            if j in used:
                continue
            d = abs(g['onset_s'] - t['onset_s'])
            if d < bestd:
                best, bestd = j, d
        if best is None or bestd > MATCH_S:
            missing += 1
            continue
        used.add(best)
        g = got['notes'][best]
        cents.append((g['midi'] - t['midi']) * 100.0)
        onset_err.append((g['onset_s'] - t['onset_s']) * 1000.0)
        dur_ratio.append(g['dur_s'] / t['dur_s'])
    cents = np.abs(np.array(cents)) if cents else np.array([np.nan])
    dur_ratio = np.array(dur_ratio) if dur_ratio else np.array([np.nan])
    onset_err = np.array(onset_err) if onset_err else np.array([np.nan])
    return {
        'case': kind if noise_db is None else '%s+%ddB' % (kind, noise_db),
        'true_notes': len(truth),
        'found_notes': got['note_count'],
        'matched': len(used),
        'missing': missing,
        'extra': got['note_count'] - len(used),
        'cents_median': round(float(np.nanmedian(cents)), 2),
        'cents_p95': round(float(np.nanpercentile(cents, 95)), 2),
        'cents_max': round(float(np.nanmax(cents)), 2),
        'dur_ratio_median': round(float(np.nanmedian(dur_ratio)), 4),
        'dur_ratio_spread': round(float(np.nanmax(dur_ratio) - np.nanmin(dur_ratio)), 4),
        'onset_ms_median': round(float(np.nanmedian(onset_err)), 2),
        'onset_ms_p95': round(float(np.nanpercentile(np.abs(onset_err), 95)), 2),
    }


if __name__ == '__main__':
    print(json.dumps([run('sine', 1), run('harm', 2), run('harm', 3, noise_db=20),
                      run('harm', 4, noise_db=10)], indent=1))
