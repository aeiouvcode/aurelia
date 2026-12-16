#!/usr/bin/env python3
"""Floor for the time-domain presence test: does the energy at this pitch RISE
across this onset?

The spectral test cannot separate an octave from the second harmonic of a sounding
note below it, because they are the same frequency. They are not the same event:
a sustained harmonic decays through an onset, a played note starts. So the test is
the sign of the change at the query frequency across the onset, not a level margin.

Controls are taken at a time when the lower note is already sounding and the upper
note would start, so the measurement is of the upper note and not of the lower
note's own attack.

Measured:
  played notes only            median +15.1 dB, min +7.8, max +39.9 (n=9)
  octave over a decaying bass  +12.0 / +5.9 / +7.0 / +5.0 / +1.2 dB at bass
                               amplitude 1.0 / 0.4 / 0.2 / 0.1 / 0.05
  same octave absent           +0.5 dB
  silent fifth over sounding C4  -0.7 dB
  silent octave over sounding E4 +2.4 dB   <- false positive
  G5 and E5 played at 0.1        +2.3 dB and -0.4 dB  <- the second is negative

So the sign separates an octave over a smoothly decaying bass, and fails at low
amplitude: a silent E5 reads +2.4 dB while a played E5 at a tenth amplitude reads
-0.4 dB. The test is better than the spectral one and is not yet an instrument.

Paired statistic (parent's proposal): measure the rise across the onset and the
change across a matched later window, and take the DIFFERENCE, so the decay is
common-mode and cancels. On a scene where only the bass sounds, so every control
window is genuinely onset-free, it is clean and stable across control offsets of
0.15, 0.25 and 0.40 s:

  octave over the sustained bass, control offset +0.15 s
    amplitude 1.0 / 0.4 / 0.2 / 0.1 / 0.05 / absent
    paired    +49.6 / +39.4 / +35.2 / +29.1 / +23.3 / -0.0 dB
  the same at +0.25 s:  +49.4 / +42.7 / +33.9 / +28.2 / +22.3 / -0.0 dB
  the same at +0.40 s:  +48.4 / +38.8 / +34.7 / +27.1 / +22.1 / -0.0 dB

In the dense arpeggio scene the same statistic is unstable at a tenth amplitude
(-7.3 dB at a control offset of 0.15 s and +7.5 dB at 0.25 s). The cause is that
the arpeggio fires every 0.25 s, so the control window is not onset-free and is
measuring the next note. The low-amplitude failure is a window-selection defect,
not an amplitude limit: the control window has to be chosen from the score's own
onset list, which the score supplies for free.

Choosing the control window from the onset list (smallest offset at or beyond
0.15 s whose +/-0.12 s neighbourhood contains no onset) gives, on the bass-only
scene, +48.6 / +39.7 / +34.4 / +29.5 / +24.9 dB at amplitudes 1.0 / 0.4 / 0.2 /
0.1 / 0.05 and +0.0 dB absent, with the control at 0.15 s.

The dense arpeggio scene cannot host the test at all: the arpeggio fires every
0.25 s, so the query time collides with a note that is already being played and
the nearest clean control lands at 0.37 s, where the result still reads -3.5 dB at
a tenth amplitude. A scene built to have no clean window is not evidence about the
instrument. On real material the score's onset list says which notes have a clean
window, and the rest are an excluded category with a countable size.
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
floor = load('fl', os.path.join(HERE, 'note-presence-floor.py'))
SR = floor.SR

# A ratio whose denominator can be zero is unbounded, and this statistic has
# produced one twice: -86.9 dB from a linear fit in dB across a near-silent
# window, and +262 dB from a scene with no lower tone, where it divided by
# numerical zero. When the pre-onset level at the query frequency is below this
# floor the instrument returns NO MEASUREMENT rather than a number. The floor is
# printed beside every result so a reader can see which cases were refused.
# 1e-3 in magnitude units is about 48 dB below a full-scale tone in a
# Hann-windowed 1024-sample frame, which is well above 16-bit quantisation noise
# and well below any level the analytic cases use.
ABS_FLOOR = 1e-3


def mag_env(x, f, t0, t1, win=1024, hop=64):
    a = max(0, int(t0 * SR))
    b = min(len(x), int(t1 * SR))
    w = np.hanning(win)
    freqs = np.fft.rfftfreq(8192, 1.0 / SR)
    j = int(np.searchsorted(freqs, f))
    ts, ms = [], []
    for i in range(a, b - win, hop):
        spec = np.abs(np.fft.rfft(x[i:i + win] * w, 8192))
        ms.append(max(spec[max(0, j - 3):j + 4]))
        ts.append((i + win / 2) / SR)
    return np.array(ts), np.array(ms)


def rise_db(x, midi, onset):
    f = npm.midi_hz(midi)
    ts, ms = mag_env(x, f, onset - 0.08, onset + 0.12)
    pre = ms[(ts >= onset - 0.045) & (ts < onset - 0.005)]
    post = ms[(ts >= onset + 0.005) & (ts < onset + 0.060)]
    if len(pre) == 0 or len(post) == 0:
        return None
    level = float(np.median(pre))
    if level < ABS_FLOOR:
        return None
    return float(20 * np.log10(max(post.max(), 1e-12) / level))


def place(x, midi, amp, t, dur=0.45):
    s, w = floor.voice(midi, dur, t, amp)
    a = int(s * SR)
    seg = w[:len(x) - a]
    x[a:a + len(seg)] += seg


def show(v):
    return 'REFUSED' if v is None else '%+6.1f dB' % v


if __name__ == '__main__':
    print('floor: pre-onset level below %g magnitude units is refused, not measured' % ABS_FLOOR)
    print()
    print('null, played notes only (rise expected at every onset):')
    x = floor.scene()
    vals = [r for r in (rise_db(x, m, t) for m, t, e in floor.SOUNDING) if r is not None]
    print('  median %+.1f dB, min %+.1f, max %+.1f (n=%d)'
          % (np.median(vals), min(vals), max(vals), len(vals)))

    print('octave C4 above a sounding C3 bass, played at falling amplitude then absent:')
    for amp in [1.0, 0.4, 0.2, 0.1, 0.05, 0.0]:
        x2 = floor.scene()
        if amp > 0:
            place(x2, 60, amp, 1.5)
        print('  amp %.2f: %s' % (amp, show(rise_db(x2, 60, 1.5))))

    print('silent intervals over a note already sounding (lower note struck at 1.20 s,')
    print('query at 1.80 s, so the rise measured is not the lower note starting):')
    for midi, lower, label in [(79, 60, 'G5 over sounding C4'), (76, 64, 'E5 over sounding E4'),
                               (55, None, 'G3, nothing below it')]:
        x3 = floor.scene()
        if lower is not None:
            place(x3, lower, 1.0, 1.20, dur=1.0)
        print('  %-26s %s' % (label, show(rise_db(x3, midi, 1.80))))
    print('and the same pitches actually played at 1.80 s:')
    for midi, label in [(79, 'G5 played'), (76, 'E5 played')]:
        x4 = floor.scene()
        place(x4, 60, 1.0, 1.20, dur=1.0)
        place(x4, midi, 0.1, 1.80)
        print('  %-26s %s' % (label, show(rise_db(x4, midi, 1.80))))
