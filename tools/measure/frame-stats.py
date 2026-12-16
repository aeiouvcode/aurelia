#!/usr/bin/env python3
"""The frame statistic every claim in docs/CANARIES.md uses, so it can be re-run.

  50 ms windows, hop 25 ms, hann, energy-weighted shares, and - the part that matters - a gate:
  frames within 30 dB of the 95th-percentile frame RMS. Without the gate a percentile over a real
  recording measures its room tone, which is how the reference's above-8 kHz p99 read 0.12 when its
  loud frames read 0.0006.

  usage: frame-stats.py FILE [FILE...]
"""
import sys
import numpy as np
from scipy.io import wavfile

def stats(path):
    sr, x = wavfile.read(path)
    mono = x.astype(np.float64)
    if mono.ndim > 1: mono = mono.mean(axis=1)
    mono = mono / (32768.0 if x.dtype == np.int16 else 1.0)
    mono = mono - mono.mean()
    n = int(0.05 * sr); hop = int(0.025 * sr)
    fr = np.fft.rfftfreq(n, 1 / sr)
    aud = fr >= 40; hi = fr > 8000; mid = (fr >= 2000) & (fr <= 8000)
    rms = []; h8 = []; m8 = []; cent = []
    for i in range(0, len(mono) - n, hop):
        seg = mono[i:i + n]
        r = np.sqrt(np.mean(seg ** 2)); rms.append(r)
        sp = np.abs(np.fft.rfft(seg * np.hanning(n))); p2 = sp ** 2
        te = p2[aud].sum()
        if te <= 0: h8.append(0.0); m8.append(0.0); cent.append(0.0); continue
        h8.append(p2[hi].sum() / te); m8.append(p2[mid].sum() / te)
        cent.append(float((fr[aud] * p2[aud]).sum() / te))
    rms = np.array(rms); h8 = np.array(h8); m8 = np.array(m8); cent = np.array(cent)
    gate = np.percentile(rms, 95) / 10 ** (30 / 20)
    k = rms >= gate
    return dict(frames=len(rms), loud=int(k.sum()),
                h8_p50=float(np.median(h8[k])), h8_p90=float(np.percentile(h8[k], 90)),
                h8_p99=float(np.percentile(h8[k], 99)), h8_max=float(h8[k].max()),
                over_005=int((h8[k] > 0.05).sum()), m8_p50=float(np.median(m8[k])),
                cent_p10=float(np.percentile(cent[k], 10)), cent_p50=float(np.median(cent[k])),
                cent_p90=float(np.percentile(cent[k], 90)))

for p in sys.argv[1:]:
    s = stats(p)
    print('%-34s loud %5d/%5d | >8k p50 %.5f p90 %.5f p99 %.4f max %.3f over0.05 %3d (%.2f%%) | 2-8k p50 %.4f | centroid %4.0f/%4.0f/%4.0f' % (
        p.split('/')[-1], s['loud'], s['frames'], s['h8_p50'], s['h8_p90'], s['h8_p99'], s['h8_max'],
        s['over_005'], 100 * s['over_005'] / max(1, s['loud']), s['m8_p50'], s['cent_p10'], s['cent_p50'], s['cent_p90']))
