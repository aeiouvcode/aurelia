#!/usr/bin/env python3
"""How often does a naive 'is there a peak at this pitch' test say yes?

BWV 846 as recorded is two-voice: a sustained bass under a broken-chord figure, so
a monophonic pitch tracker alternates between the voices and returns a sequence
belonging to neither (measured on the Ruzickova recording: 665 onsets for 549
score notes, and the first eight extracted pitches interleave C4 with C3).

The replacement question is per score note: is a partial at this pitch present at
this onset? Its failure mode is harmonic series inventing octaves and fifths that
were never played. This file measures that failure mode on a synthetic two-voice
case before any such test is trusted, by asking a naive version and reporting its
false-present and false-absent rates as the threshold moves.
"""
import numpy as np

SR = 22050


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def voice(midi, dur, start, sr=SR, nh=12, decay=3.0, tilt=0.8):
    t = np.arange(int(dur * sr)) / sr
    f = midi_hz(midi)
    w = sum(np.sin(2 * np.pi * f * h * t) / (h ** tilt) for h in range(1, nh + 1)
            if f * h < sr / 2 - 100)
    return start, w * np.exp(-t * decay)


def scene():
    total = 3.0
    x = np.zeros(int(total * SR))
    truth = []
    # sustained bass C3 under a C major arpeggio
    s, w = voice(48, 2.9, 0.05, decay=0.6)
    x[int(s * SR):int(s * SR) + len(w)] += w[:len(x) - int(s * SR)]
    truth.append((48, 0.05, True))
    for i, m in enumerate([60, 64, 67, 72, 60, 64, 67, 72]):
        s, w = voice(m, 0.45, 0.25 + i * 0.25)
        x[int(s * SR):int(s * SR) + len(w)] += w[:len(x) - int(s * SR)]
        truth.append((m, s, True))
    # decoys: not played, but harmonics of notes that were (76 = 2nd of E4,
    # 79 = 3rd of C4, 84 = 2nd of C5), and one that is neither (55 = G3)
    for m in [76, 79, 84, 55]:
        truth.append((m, 0.75, False))
    x += np.random.default_rng(5).normal(0, 1e-4, size=len(x))
    return x / np.abs(x).max(), truth


def peak_ratio(x, midi, onset, sr=SR, frame=0.060, offset=0.030):
    a = int((onset + offset) * sr)
    n = int(frame * sr)
    seg = x[a:a + n]
    if len(seg) < 256:
        return 0.0
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    freqs = np.fft.rfftfreq(len(seg), 1.0 / sr)
    f = midi_hz(midi)
    i = int(np.searchsorted(freqs, f))
    if i < 2 or i >= len(spec) - 2:
        return 0.0
    pk = max(spec[i - 2:i + 3])
    # local neighbourhood floor: median magnitude in +/- 6 semitones, excluding
    # the peak itself, so a bright spectrum does not read as a present note
    lo = int(np.searchsorted(freqs, f * 2 ** (-0.5)))
    hi = int(np.searchsorted(freqs, f * 2 ** (0.5)))
    nb = np.concatenate([spec[lo:i - 2], spec[i + 3:hi]])
    floor = np.median(nb) if len(nb) else 1e-9
    return float(pk / max(floor, 1e-12))


if __name__ == '__main__':
    x, truth = scene()
    rows = []
    for thr in [2, 3, 5, 8, 12, 20]:
        fp = sum(1 for m, t, present in truth if not present and peak_ratio(x, m, t) > thr)
        tp = sum(1 for m, t, present in truth if present and peak_ratio(x, m, t) > thr)
        decoys = sum(1 for m, t, present in truth if not present)
        real = sum(1 for m, t, present in truth if present)
        rows.append({'threshold': thr,
                     'present_found': '%d/%d' % (tp, real),
                     'decoys_wrongly_present': '%d/%d' % (fp, decoys)})
    for r in rows:
        print('threshold %5.1f  present found %-6s decoys wrongly present %-6s'
              % (r['threshold'], r['present_found'], r['decoys_wrongly_present']))
    print()
    print('per-query peak ratio (synthetic two-voice scene):')
    for m, t, present in truth:
        print('  midi %2d  %-8s ratio %8.2f' % (m, 'played' if present else 'DECOY',
                                                 peak_ratio(x, m, t)))
