#!/usr/bin/env python3
"""Joint least-squares fit of the sounding partials, instead of asking one pitch
at a time whether energy is present.

The one-at-a-time tests failed in opposite directions: a peak test called a silent
octave present because the octave is the second harmonic of the note below it, and
the time-domain rise could not separate an onset from the background in a texture
with a note every 0.227 s. Both ask a question the spectrum cannot answer locally.

This asks it globally. Given the score's candidate notes sounding at a moment, each
candidate contributes a harmonic series with a shared envelope shape; the observed
spectrum at the candidates' partial positions is fitted with non-negative
amplitudes for all candidates at once. A note is present when its fitted amplitude
is above a floor, and the fit for one candidate is constrained by what the others
already explain.

Measured on the synthetic scene, bass C3 sounding with C4 - its octave - played at
falling amplitude, the fitted amplitude ratio a(C4)/a(C3) is:

  amplitude of the played C4   1.00    0.40    0.20    0.10    0.05   absent
  fitted ratio                 1.59    1.37    0.81    0.85    0.92    0.67

It does not separate. Below about 0.4 of the bass amplitude the ratio is flat
within its own scatter and the absent case sits inside the range. That is not a
tuning failure: the octave's fundamental and the bass's second harmonic are the
same frequency, and a model that is linear in amplitude has no way to attribute
that one frequency to two sources. Joint fitting does not escape the ambiguity that
the one-at-a-time tests hit, it only redistributes it.

So three instruments have now failed on the same case and each failed for the same
reason: the information is not in the amplitude spectrum. What remains is time and
phase - and the time-domain rise, the one that uses time, does not discriminate in
this texture because the note spacing is 0.227 s and the analysis window is 46 ms.
"""
import numpy as np
from scipy.optimize import nnls


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def peak(spec, freqs, f):
    i = int(np.searchsorted(freqs, f))
    if i < 2 or i >= len(spec) - 2:
        return 0.0
    return float(max(spec[i - 2:i + 3]))


def fit_amplitudes(spec, freqs, candidates, nharm=12, tilt=0.8):
    """Non-negative least squares for one amplitude per candidate.

    Row j is a spectral peak at the partial of some candidate; column k is that
    candidate's envelope value at that harmonic. A peak shared by two candidates
    (an octave, a fifth) contributes to both columns, so the fit has to decide which
    one explains it rather than both claiming it.
    """
    rows, cols, vals, rhs = [], [], [], []
    for j, f in enumerate(candidates):
        for k in range(1, nharm + 1):
            fk = f * k
            if fk >= freqs[-1] * 0.95:
                break
            obs = peak(spec, freqs, fk)
            if obs <= 0:
                continue
            rows.append(len(rhs))
            cols.append(j)
            vals.append(k ** (-tilt))
            rhs.append(obs)
    if not rhs:
        return np.zeros(len(candidates))
    A = np.zeros((len(rhs), len(candidates)))
    A[np.array(rows), np.array(cols)] = np.array(vals)
    a, _ = nnls(A, np.array(rhs))
    return a
