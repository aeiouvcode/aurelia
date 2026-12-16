#!/usr/bin/env python3
"""Silence where the score says there should be sound.

Added after the structural probe: the engine's timeline was correct while 8 of 29 notes were missing and
4.35 s of the export sat at -43.8 dBFS. Every other check in this directory asks whether the notes that
sounded were in the right place; none asked whether a note sounded at all. This one does, and it needs no
prediction to catch the defect: give it the score's own note times and the rendered WAV.

For each expected note it measures RMS over the note's first 80 ms (starting 10 ms in, to clear the
attack). A note counts as silent when its level is more than --drop dB below the median of all the notes'
levels. The report is the count of silent notes, the longest consecutive run of them with its time span,
and the three quietest notes, so a partial failure is visible as well as a total one.

The threshold is a level relative to this render's own median, not an absolute one, because the export
normalises: an absolute floor would pass or fail depending on the piece's loudness rather than on whether
a note sounded.

usage:
  silence-check.py --wav OUT.wav --expected structure-expected.json
  silence-check.py --wav OUT.wav --expected structure-expected.json --drop 25
"""
import argparse
import json
import os
import sys

import numpy as np
from scipy.io import wavfile


def load(path):
    sr, x = wavfile.read(path)
    if x.ndim > 1:
        x = x.astype(np.float64).mean(axis=1)
    else:
        x = x.astype(np.float64)
    return sr, x / 32768.0


def rms_db(mono, sr, a, b):
    s = mono[max(0, int(a * sr)):min(len(mono), int(b * sr))]
    if not len(s):
        return float("nan")
    return float(20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-12))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wav", required=True)
    ap.add_argument("--expected", required=True, help="JSON with a notes list of {t, midi}")
    ap.add_argument("--drop", type=float, default=25.0,
                    help="dB below the median note level that counts as silence (default 25)")
    args = ap.parse_args()

    sr, mono = load(args.wav)
    doc = json.load(open(args.expected))
    notes = doc["notes"] if isinstance(doc, dict) else doc
    lv = [(n["t"], n["midi"], rms_db(mono, sr, n["t"] + 0.01, n["t"] + 0.08)) for n in notes]
    levels = np.array([x[2] for x in lv])
    med = float(np.median(levels))
    floor = med - args.drop
    silent = [x for x in lv if not (x[2] > floor)]

    runs, cur = [], []
    for x in lv:
        if not (x[2] > floor):
            cur.append(x)
        elif cur:
            runs.append(cur)
            cur = []
    if cur:
        runs.append(cur)
    longest = max(runs, key=len) if runs else []

    print("%s: %.2f s of audio, %d expected notes, median note level %.1f dBFS, floor %.1f dBFS"
          % (os.path.basename(args.wav), len(mono) / sr, len(lv), med, floor))
    print("silent notes: %d of %d" % (len(silent), len(lv)))
    if longest:
        print("longest run: %d notes from %.3f s to %.3f s (%.2f s of silence where the score has sound)"
              % (len(longest), longest[0][0], longest[-1][0], longest[-1][0] - longest[0][0]))
    else:
        print("longest run: none")
    print("quietest three: " + ", ".join("%.1f dBFS at %.2f s (midi %d)" % (x[2], x[0], x[1])
                                         for x in sorted(lv, key=lambda z: z[2])[:3]))
    return 0 if not silent else 1


if __name__ == "__main__":
    sys.exit(main())
