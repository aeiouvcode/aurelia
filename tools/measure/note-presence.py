#!/usr/bin/env python3
"""Score-informed note presence: is this note sounding at this moment?

The question is asked of one score note at a time. Its failure mode is a harmonic
series inventing a note, and the hardest case is a silent octave or fifth above a
present note, where the absent note's fundamental sits exactly on a partial of
the note below it. A magnitude test cannot do this: on the synthetic two-voice
scene a played E4 reads 5.9 against its local spectrum while the silent octave
above it reads 51.2 (tools/measure/presence-baseline.py), so the ranking inverts.

So two conditions, both required:
  1. the observed partial beats the local spectral median (it is there at all);
  2. the observed partial beats what the notes sounding below it predict for that
     frequency (it is not explained by them).
Condition 2 is the subtraction. The prediction comes from each lower sounding
note's own harmonic profile, fitted on the partials that are not at the query
frequency, so the query bin never predicts itself.
"""
import numpy as np

SR = 22050


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def spectrum(x, onset, sr=SR, frame=0.060, offset=0.030):
    a = int((onset + offset) * sr)
    n = int(frame * sr)
    seg = x[a:a + n]
    if len(seg) < 256:
        return None, None
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    freqs = np.fft.rfftfreq(len(seg), 1.0 / sr)
    return spec, freqs


def peak_at(spec, freqs, f):
    i = int(np.searchsorted(freqs, f))
    if i < 2 or i >= len(spec) - 2:
        return 0.0
    return float(max(spec[i - 2:i + 3]))


def local_median(spec, freqs, f):
    lo = int(np.searchsorted(freqs, f * 2 ** (-0.5)))
    hi = int(np.searchsorted(freqs, f * 2 ** (0.5)))
    i = int(np.searchsorted(freqs, f))
    nb = np.concatenate([spec[lo:max(lo, i - 2)], spec[i + 3:hi]])
    return float(np.median(nb)) if len(nb) else 0.0


def predict_at(spec, freqs, f_query, f_lower, guard_cents=40):
    """Magnitude that the note at f_lower predicts at f_query, from its own
    harmonic profile fitted on partials away from the query frequency."""
    a0 = peak_at(spec, freqs, f_lower)
    if a0 <= 0:
        return 0.0
    ks, ms = [], []
    for k in range(1, 13):
        fk = f_lower * k
        if fk > freqs[-1] * 0.95:
            break
        cents = abs(1200 * np.log2(fk / f_query))
        if cents < guard_cents:
            continue
        m = peak_at(spec, freqs, fk) / a0
        if m > 0:
            ks.append(np.log(k))
            ms.append(np.log(m))
    if len(ks) < 2:
        return 0.0
    slope, intercept = np.polyfit(ks, ms, 1)
    k_q = f_query / f_lower
    if k_q < 1.0:
        return 0.0
    return float(a0 * np.exp(intercept + slope * np.log(k_q)))


def presence(x, midi, onset, sounding, sr=SR, r_floor=2.0, r_resid=3.0):
    """sounding: list of (midi, onset, end) for every score note sounding at the
    query time, including the query itself. Only notes below the query predict."""
    spec, freqs = spectrum(x, onset, sr)
    if spec is None:
        return None
    f = midi_hz(midi)
    obs = peak_at(spec, freqs, f)
    floor = local_median(spec, freqs, f)
    pred = 0.0
    for m2, t2, e2 in sounding:
        if m2 >= midi:
            continue
        if t2 > onset + 0.020 or e2 < onset:
            continue
        pred += predict_at(spec, freqs, f, midi_hz(m2))
    cond_floor = obs / max(floor, 1e-12) if floor > 0 else float('inf')
    cond_resid = obs / pred if pred > 0 else float('inf')
    return {
        'midi': midi, 'onset': onset, 'observed': obs, 'floor': floor,
        'predicted': pred, 'over_floor': cond_floor, 'over_predicted': cond_resid,
        'present': bool(cond_floor > r_floor and cond_resid > r_resid),
    }
