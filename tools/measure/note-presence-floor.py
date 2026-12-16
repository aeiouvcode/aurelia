#!/usr/bin/env python3
"""Floor for the score-informed presence test, on two-voice scenes with known answers.

Prediction, stated before the run: the harmonic subtraction separates a silent
octave or fifth above a sounding note from a played one, so a threshold on
observed/predicted exists that admits played notes and rejects silent ones.

It does not hold for the octave. Measured below: an absent octave over a sounding
fundamental reads 1.95 while played notes read 0.97 to 6.36, and a played octave
at a tenth of the bass amplitude reads 0.90 - below the absent case. Fifths and
unrelated pitches do separate.

Partials are given random phases: with every note starting at phase zero the
partials of two notes cancel, and an earlier version of this scene reported a
quieter note reading lower than no note at all.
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


npm = load('npm', os.path.join(HERE, 'note-presence.py'))
SR = 22050
rng = np.random.default_rng(11)


def voice(midi, dur, start, amp=1.0, decay=3.0, tilt=0.8, nh=12):
    t = np.arange(int(dur * SR)) / SR
    f = npm.midi_hz(midi)
    w = sum(np.sin(2 * np.pi * f * h * t + rng.uniform(0, 6.283)) / (h ** tilt)
            for h in range(1, nh + 1) if f * h < SR / 2 - 100)
    return start, w * np.exp(-t * decay) * amp


def scene():
    x = np.zeros(int(3.0 * SR))

    def place(midi, amp, t, dur, decay=3.0):
        s, w = voice(midi, dur, t, amp, decay)
        a = int(s * SR)
        seg = w[:len(x) - a]
        x[a:a + len(seg)] += seg

    place(48, 1.0, 0.05, 2.9, decay=0.6)
    for i, m in enumerate([60, 64, 67, 72, 60, 64, 67, 72]):
        place(m, 1.0, 0.25 + i * 0.25, 0.45)
    x += np.random.default_rng(5).normal(0, 1e-4, size=len(x))
    return x / np.abs(x).max()


SOUNDING = [(48, 0.05, 3.0)] + [(m, 0.25 + i * 0.25, 0.25 + i * 0.25 + 0.45)
                                for i, m in enumerate([60, 64, 67, 72, 60, 64, 67, 72])]

if __name__ == '__main__':
    print('null test, played notes only (predicted ~1.0 if the envelope explains them):')
    x = scene()
    vals = []
    for m, t, e in SOUNDING:
        r = npm.presence(x, m, t, SOUNDING)
        if r and np.isfinite(r['over_predicted']):
            vals.append(r['over_predicted'])
    print('  played over_predicted: median %.2f  min %.2f  max %.2f  (n=%d)'
          % (np.median(vals), min(vals), max(vals), len(vals)))

    print()
    print('octave above a sounding bass, played at falling amplitudes then absent:')
    for amp in [1.0, 0.4, 0.2, 0.1, 0.0]:
        x2 = scene()
        if amp > 0:
            s, w = voice(60, 0.45, 1.5, amp)
            a = int(s * SR)
            seg = w[:len(x2) - a]
            x2[a:a + len(seg)] += seg
        r = npm.presence(x2, 60, 1.5, [(48, 0.05, 3.0)])
        print('  C4 amp %.1f: over_floor %6.1f  over_predicted %6.2f'
              % (amp, r['over_floor'], r['over_predicted']))

    print()
    print('other silent intervals over a sounding note:')
    for midi, lower, label in [(79, 60, 'G5 over sounding C4 (third harmonic)'),
                               (76, 64, 'E5 over sounding E4 (octave)'),
                               (55, None, 'G3, unrelated to anything played')]:
        x3 = scene()
        if lower is not None:
            s, w = voice(lower, 1.0, 1.5, 1.0)
            a = int(s * SR)
            seg = w[:len(x3) - a]
            x3[a:a + len(seg)] += seg
        r = npm.presence(x3, midi, 1.5, [(48, 0.05, 3.0), (60, 1.5, 2.5), (64, 1.5, 2.5)])
        print('  %-38s over_floor %6.1f  over_predicted %6.2f'
              % (label, r['over_floor'], r['over_predicted']))
