#!/usr/bin/env python3
"""Extract a note sequence (onset, f0, duration) from a monophonic-ish recording.

Prediction, committed before this file was written and before any run:

  On synthetic tones with known f0 the extractor should recover pitch to within
  +/-3 cents for pure sines and +/-8 cents for harmonic-rich or noisy tones, and
  onset times to within +/-5 ms of the true attack. On material whose notes are
  separated by more than 40 ms it should find the same number of notes it was
  given. If it misses those, the extractor is not fit for the BWV 846 comparison
  and the miss is reported as the finding.

Two stages:
  1. onsets: spectral flux on a short STFT, peak-picked against a threshold built
     from the local median and median absolute deviation, with a minimum
     inter-onset interval. The MAD term is what keeps a noisy floor from firing
     the detector continuously; a plain median threshold does not.
  2. f0 per note: YIN (cumulative mean normalised difference), evaluated on a
     frame taken after the attack so the attack transient is excluded.

Usage:
  note-extract.py INPUT.wav
"""
import json
import sys
import numpy as np
from scipy.io import wavfile

HOP = 128
WIN = 1024
MIN_IOI_S = 0.050
YIN_THRESH = 0.15


def load(path):
    sr, x = wavfile.read(path)
    if x.ndim > 1:
        x = x.astype(np.float64).mean(axis=1)
    else:
        x = x.astype(np.float64)
    if np.abs(x).max() > 1.5:
        x = x / 32768.0
    return sr, x


def onsets(x, sr):
    n = WIN
    frames = 1 + (len(x) - n) // HOP
    if frames < 4:
        return np.array([])
    win = np.hanning(n)
    mags = np.empty((frames, n // 2 + 1))
    for i in range(frames):
        mags[i] = np.abs(np.fft.rfft(x[i * HOP:i * HOP + n] * win))
    lm = np.log1p(100.0 * mags)
    flux = np.zeros(frames)
    flux[1:] = np.maximum(lm[1:] - lm[:-1], 0.0).sum(axis=1)
    if flux.max() <= 0:
        return np.array([])
    flux /= flux.max()
    half = max(2, int(0.25 * sr / HOP))
    thresh = np.empty_like(flux)
    for i in range(frames):
        lo, hi = max(0, i - half), min(frames, i + half + 1)
        w = flux[lo:hi]
        med = np.median(w)
        mad = np.median(np.abs(w - med))
        thresh[i] = med + 6.0 * mad + 0.02
    cand = [i for i in range(1, frames - 1)
            if flux[i] > thresh[i] and flux[i] >= flux[i - 1] and flux[i] >= flux[i + 1]]
    min_gap = int(MIN_IOI_S * sr / HOP)
    picked = []
    for i in cand:
        if not picked or i - picked[-1] >= min_gap:
            picked.append(i)
        elif flux[i] > flux[picked[-1]]:
            picked[-1] = i
    # the flux peak lands where the attack has filled the analysis window, so the
    # frame index alone reads early by about half a window; report the window centre
    coarse = np.array([(p * HOP + WIN / 2) / sr for p in picked])
    return np.array([refine_onset(x, sr, t) for t in coarse])


def refine_onset(x, sr, t_coarse, half=0.060, frame=0.002, rise=0.25):
    """Pull an onset back onto the first rise of the raw energy envelope.

    The flux peak sits where the attack has filled the analysis window, which is
    a lag of about half a window plus the decay; the envelope crossing is the
    attack itself. Searching inside +/-60 ms of the coarse pick keeps this from
    locking onto the previous note.
    """
    a = int(max(0, (t_coarse - half) * sr))
    b = int(min(len(x), (t_coarse + half) * sr))
    if b - a < int(0.004 * sr):
        return float(t_coarse)
    fl = max(2, int(frame * sr))
    frames = (b - a) // fl
    if frames < 4:
        return float(t_coarse)
    env = np.array([np.sqrt(np.mean(x[a + i * fl:a + (i + 1) * fl] ** 2)) for i in range(frames)])
    base = np.median(env[:max(1, frames // 8)])
    peak = env.max()
    if peak <= base:
        return float(t_coarse)
    level = base + rise * (peak - base)
    idx = int(np.argmax(env > level))
    return float(a / sr + idx * fl / sr)


def yin_f0(seg, sr, fmin=55.0, fmax=2100.0):
    seg = np.asarray(seg, dtype=np.float64)
    seg = seg - seg.mean()
    if len(seg) < 64 or not np.any(seg):
        return None
    tau_min = max(2, int(sr / fmax))
    tau_max = min(int(sr / fmin), len(seg) // 2)
    if tau_max <= tau_min + 2:
        return None
    w = len(seg) - tau_max
    x0 = seg[:w]
    d = np.empty(tau_max + 1)
    d[:tau_min] = 0.0
    for tau in range(tau_min, tau_max + 1):
        diff = x0 - seg[tau:tau + w]
        d[tau] = float(np.dot(diff, diff))
    cum = np.cumsum(d[tau_min:tau_max + 1])
    cmnd = np.ones(tau_max + 1)
    with np.errstate(divide='ignore', invalid='ignore'):
        cmnd[tau_min:tau_max + 1] = d[tau_min:tau_max + 1] * np.arange(tau_min, tau_max + 1) / cum
    cmnd[~np.isfinite(cmnd)] = 1.0
    below = np.where(cmnd[tau_min:tau_max + 1] < YIN_THRESH)[0]
    if len(below) == 0:
        tau = tau_min + int(np.argmin(cmnd[tau_min:tau_max + 1]))
        if cmnd[tau] > 0.35:
            return None
    else:
        tau = tau_min + int(below[0])
        # walk to the local minimum of that dip
        while tau + 1 <= tau_max and cmnd[tau + 1] < cmnd[tau]:
            tau += 1
    if tau <= tau_min or tau >= tau_max:
        return sr / tau
    a, b, c = cmnd[tau - 1], cmnd[tau], cmnd[tau + 1]
    denom = (a - 2 * b + c)
    shift = 0.5 * (a - c) / denom if denom != 0 else 0.0
    return sr / (tau + shift)


def fundamental_mag(seg, sr, f0):
    """Magnitude of the partial at f0 itself (parabolic peak, 3-bin max)."""
    seg = np.asarray(seg, dtype=np.float64)
    seg = seg - seg.mean()
    if len(seg) < 256 or not np.any(seg) or f0 >= sr / 2 - 20:
        return 0.0
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg))))
    freqs = np.fft.rfftfreq(len(seg), 1.0 / sr)
    i = int(np.searchsorted(freqs, f0))
    if i < 1 or i >= len(spec) - 1:
        return 0.0
    return float(max(spec[i - 1], spec[i], spec[i + 1]))


def correct_octave(seg, sr, f0):
    """Choose among f0 and its octave relatives by which candidate has a
    fundamental partial actually present.

    YIN locks onto a period multiple on dense harmonic material (a harpsichord
    tone has plenty of partials to lock onto), and a harmonic-sum test does not
    fix it: for a pure sine the true f0 and f0/3 both occupy exactly one of the
    eight predicted partial positions, so they score identically. The fundamental
    itself is the discriminator - for a decaying harmonic series the partial at
    the true f0 is the strongest of the candidates - and the lowest candidate
    within 10% of the strongest is taken, so a genuine octave in the music is not
    collapsed upward.
    """
    cands = [f0 / 3.0, f0 / 2.0, f0, f0 * 2.0, f0 * 3.0]
    cands = [f for f in cands if 55.0 <= f <= 2100.0]
    if len(cands) < 2:
        return f0
    mags = [fundamental_mag(seg, sr, f) for f in cands]
    best = max(mags)
    if best <= 0:
        return f0
    for f, m in zip(cands, mags):
        if m >= 0.90 * best:
            return f
    return f0


def extract(path):
    sr, x = load(path)
    on = onsets(x, sr)
    notes = []
    for i, t in enumerate(on):
        end = on[i + 1] if i + 1 < len(on) else len(x) / sr
        start = t + 0.030
        length = min(0.12, max(0.05, end - t - 0.040))
        a = int(start * sr)
        n = int(length * sr)
        seg = x[a:a + n]
        f = yin_f0(seg, sr)
        if f is None:
            continue
        f = correct_octave(seg, sr, f)
        notes.append({
            'onset_s': round(float(t), 4),
            'dur_s': round(float(end - t), 4),
            'f0_hz': round(float(f), 2),
            'midi': round(float(69 + 12 * np.log2(f / 440.0)), 3),
        })
    return {'file': path, 'sample_rate': sr, 'note_count': len(notes), 'notes': notes}


if __name__ == '__main__':
    print(json.dumps(extract(sys.argv[1]), indent=1))
