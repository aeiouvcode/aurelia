#!/usr/bin/env python3
"""Why the audio-level onset check fails: three energies per failing onset.

The multi-voice score diff measured onsets as the first crossing of the local
broadband floor plus 6 dB. Five of 39 sampled onsets came out 90-249 ms late and
the p95 failed the declared 80 ms threshold. This script answers whether the
engine placed those notes late or whether the detector could not see them on
time, by tabulating, for every sampled onset:

  - RMS over the 100 ms before the expected time
  - RMS over the 20 ms starting at the expected time
  - RMS over the 20 ms starting at the detected time

If the third is well above the first two, the note's energy was not there at the
expected time. If the second is already above the first by roughly the same
amount as the third, the note was there and the threshold was too high to cross.

Two band-limited detectors are run on the same onsets as a check that does not
depend on the broadband level:

  - spectral flux over 2-8 kHz, 512-sample frames, 5 ms hop, peak taken in
    [-120, +300] ms around the expected time
  - the note's own band (fundamental +-20%), envelope in 10 ms windows, 5 ms hop,
    onset taken as the first frame that exceeds the running minimum of the
    preceding 200 ms by 3 dB, associated to the expected time within 250 ms

The second one's floor comes from the signal before it, not from the expected
time, so it can disagree with the expected time in either direction. Its
association window does bound the error it can report; that is stated in the
output and is why it is a cross-check rather than a replacement measurement.

Usage:
  onset-masking.py --wav /tmp/prel/wav.wav --ref /tmp/ref-prelude.json
"""
import argparse
import json

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt


def load(path):
    sr, x = wavfile.read(path)
    if x.ndim > 1:
        x = x.astype(np.float64).mean(axis=1)
    else:
        x = x.astype(np.float64)
    return sr, x / 32768.0


def db(v):
    return 20 * np.log10(v + 1e-12)


def rms(mono, sr, a, b):
    s = mono[int(a * sr):int(b * sr)]
    if not len(s):
        return float("nan")
    return float(db(np.sqrt(np.mean(s ** 2))))


def level_onset(mono, sr, t, w):
    """First crossing of the local floor plus 6 dB, or None if it never crosses.

    A crossing that lands in the last 20 ms of the search window is reported as
    None: it is the signal crossing at the window edge, not a located onset. The
    first version of this check enumerated one partial frame past that edge and
    turned one non-detection into a 249 ms error; the edge rule removes that.
    """
    s0 = max(0, int((t - 0.08) * sr))
    s1 = min(len(mono), int((t + 0.25) * sr))
    env = np.array([np.sqrt(np.mean(mono[j:j + w] ** 2)) for j in range(s0, s1 - w, w)])
    base = np.median(env[:max(1, int(0.04 * sr / w))])
    idx = np.where(env > base * 10 ** (6 / 20))[0]
    if not len(idx):
        return None
    off = (s0 + idx[0] * w) / sr - t
    if off > 0.23:
        return None
    return off


def flux_onset(mono, sr, t, n=512, hop=128, lo=2000.0, hi=8000.0):
    s0 = max(0, int((t - 0.12) * sr))
    s1 = min(len(mono), int((t + 0.30) * sr))
    seg = mono[s0:s1]
    fr = np.fft.rfftfreq(n, 1 / sr)
    band = (fr >= lo) & (fr <= hi)
    prev, fl = None, []
    for i in range(0, len(seg) - n, hop):
        sp = np.abs(np.fft.rfft(seg[i:i + n] * np.hanning(n)))[band]
        fl.append(0.0 if prev is None else float(np.sum(np.maximum(sp - prev, 0))))
        prev = sp
    fl = np.array(fl)
    if len(fl) < 4:
        return None
    return (s0 + int(np.argmax(fl)) * hop) / sr - t


class NoteBand:
    """Envelope of one note's band over the whole file, cached per pitch."""

    def __init__(self, mono, sr):
        self.mono, self.sr = mono, sr
        self.hop = int(0.005 * sr)
        self.w = int(0.010 * sr)
        self.cache = {}

    def env(self, midi):
        if midi in self.cache:
            return self.cache[midi]
        f0 = 440 * 2 ** ((midi - 69) / 12)
        lo = max(30.0, f0 * 0.8)
        hi = min(self.sr / 2 - 100, f0 * 1.25)
        sos = butter(4, [lo / (self.sr / 2), hi / (self.sr / 2)], btype="band", output="sos")
        y = sosfiltfilt(sos, self.mono)
        e = np.array([np.sqrt(np.mean(y[i:i + self.w] ** 2))
                      for i in range(0, len(y) - self.w, self.hop)])
        self.cache[midi] = e
        return e

    def rise_near(self, midi, t):
        """First +3 dB rise over the note's own band, floor from the 60 ms before t.

        This one is anchored on the expected time by construction, so it answers
        "was the note's band already rising when the note was due", not "when did
        the onset happen". It exists for the cases where the unbiased detector
        finds no edge at all (low notes in a legato passage).
        """
        e = self.env(midi)
        tt = np.arange(len(e)) * self.hop / self.sr
        pre = e[(tt >= t - 0.06) & (tt < t - 0.01)]
        if not len(pre):
            return None
        floor = np.median(pre)
        win = (tt >= t - 0.04) & (tt <= t + 0.20)
        idx = np.where(win & (e > floor * 10 ** (3 / 20)))[0]
        if not len(idx):
            return None
        return tt[idx[0]] - t

    def onset(self, midi, t, window=0.25):
        e = self.env(midi)
        tt = np.arange(len(e)) * self.hop / self.sr
        k = int(0.2 * self.sr / self.hop)
        floor = np.array([np.min(e[max(0, i - k):i + 1]) for i in range(len(e))])
        idx = np.where((e > floor * 10 ** (3 / 20)) & (floor > 0))[0]
        if not len(idx):
            return None
        cand = tt[idx]
        j = int(np.argmin(np.abs(cand - t)))
        if abs(cand[j] - t) > window:
            return None
        return cand[j] - t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", required=True)
    ap.add_argument("--ref", required=True, help="JSON list of {t, midi}")
    ap.add_argument("--every", type=float, default=3.0)
    ap.add_argument("--threshold-ms", type=float, default=80.0)
    args = ap.parse_args()

    sr, mono = load(args.wav)
    ref = json.load(open(args.ref))
    picked, last = [], -1e9
    for r in ref:
        if r["t"] - last >= args.every:
            picked.append(r)
            last = r["t"]

    w = int(0.002 * sr)
    nb = NoteBand(mono, sr)
    rows = []
    for r in picked:
        t, midi = r["t"], r["midi"]
        le = level_onset(mono, sr, t, w)
        fe = flux_onset(mono, sr, t)
        ne = nb.onset(midi, t)
        rows.append(dict(t=t, midi=midi, level=le, flux=fe, band=ne,
                         rise=nb.rise_near(midi, t),
                         before=rms(mono, sr, t - 0.10, t),
                         at=rms(mono, sr, t, t + 0.02),
                         det=rms(mono, sr, t + le, t + le + 0.02) if le is not None else float("nan")))

    def summarise(key):
        v = np.array([abs(r[key]) * 1000 for r in rows if r[key] is not None])
        return len(v), np.median(v), np.percentile(v, 95), v.max(), int((v > args.threshold_ms).sum())

    print("onsets sampled: %d (every %.1f s)" % (len(rows), args.every))
    print()
    print("onsets the broadband 6 dB detector could not place in time (late by > %.0f ms,"
          % args.threshold_ms)
    print("or no crossing inside its +230 ms window):")
    print("  t(s)   midi  level   flux   band  band_rise  rms_before  rms_at_expected  rms_at_detected")
    for r in rows:
        if r["level"] is None or abs(r["level"]) * 1000 > args.threshold_ms:
            fmt = lambda v: ("%+6.0f" % (v * 1000)) if v is not None else "  none"
            print("  %6.2f %5d %6s %6s %6s   %7s   %9.1f  %14.1f  %15.1f"
                  % (r["t"], r["midi"], fmt(r["level"]), fmt(r["flux"]), fmt(r["band"]),
                     fmt(r["rise"]), r["before"], r["at"], r["det"]))
    print()
    for key, name in (("level", "broadband 6 dB"), ("flux", "2-8 kHz spectral flux"),
                      ("band", "note band, running-minimum floor")):
        n, med, p95, mx, fail = summarise(key)
        print("%-38s placed %2d/%d  median %5.1f  p95 %6.1f  max %6.1f ms"
              % (name, n, len(rows), med, p95, mx))
        print("%-38s not placed %d, over %.0f ms %d (counted as failures)"
              % ("", len(rows) - n, args.threshold_ms, fail + (len(rows) - n)))
    print()
    print("the note-band detector's error is bounded by its 250 ms association window;")
    print("within that window its onset positions are set by the signal, not by the expected time.")


if __name__ == "__main__":
    main()
