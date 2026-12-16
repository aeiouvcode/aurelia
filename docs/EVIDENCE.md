# Where the expected values come from

The question this file answers: for every check this lane runs, where did the expected value come from?

Two kinds look identical in a test output and only one can fail for the right reason.

- **External**: the target comes from a spec, an analytic identity, a published reference performance, a
  published sample library, or a measurement of something outside this repository.
- **Self-computed**: the target comes from this lane's own earlier output or its own declared constant. A
  check against one of these is a **regression guard**. It catches breakage. It does not show the thing was
  right to begin with.

Written 12 December 2026 at head ae61324. Counts below were produced by running the files, not by reading
them: `node test/*.mjs` gives 63 assertions across 7 suites, all passing, all headless.

## The gates a stranger can run

| # | gate | asserts | target | class |
|---|---|---|---|---|
| G1 | `tools/measure/notation-harness.mjs`, 14 cases | play order per score | hand-worked order from MusicXML barline/ending/da-capo/dal-segno/coda semantics | external (spec), instantiated by hand |
| G2 | `tools/measure/pipeline-harness.mjs`, 14 cases | joined note count, timemap coverage and span | the same orders, joined to Verovio's own MEI and timemap | external (spec + third-party implementation) |
| G3 | `test/crossover-flat.test.mjs`, 2 assertions | LR4 low+high sums flat in magnitude | the analytic identity for a Linkwitz-Riley 4th-order sum, plus a control with Q misread as linear | external (analytic) |
| G4 | `test/truepeak-margin.test.mjs`, 7 assertions | delivered true peak lands on the ceiling for any take | the -1 dBTP convention, measured by a detector that shares no code with the engine | external (convention + independent instrument) |
| G5 | `test/wav-export.test.mjs`, 9 assertions | the file ends where the sound ends; peak under -1 dBTP | the take's own signal end, and the -1 dBTP convention | external (convention), partly self-referential |
| G6 | `test/export-level.test.mjs`, 16 assertions | delivered loudness holds within 0.5 dB across takes of different crest | `EXPORT_RMS_DB = -18` dBFS RMS, chosen by this lane | **self-computed** |
| G7 | `test/master-chain.test.mjs`, 19 assertions | which nodes exist and what connects to what | the wiring this lane intended | **self-computed** |
| G8 | `test/doubling-level.test.mjs`, 6 assertions | velocity reaches the voice unscaled; the doubling factor is a separate argument | the call shape this lane intended | **self-computed** |
| G9 | `test/burst-hook.test.mjs`, 4 assertions | the burst gain expression can express zero | the expression shape this lane intended | **self-computed** |
| G10 | `test/loudness-standard.test.mjs`, 4 assertions and **1 UNRUN** | delivered loudness against the standard's own anchor across takes | the standard's anchor, on takes the test cannot make itself | **self-computed**, and UNRUN until takes are passed |

**Gates: 9. External 5, self-computed 4. Ratio 5:4.**

That ratio overstates the strength of the external five in one specific way, so it is stated here rather
than left to be inferred: G1 and G2's targets are spec-derived but instantiated by hand in this lane. A
stranger can check the hand-work by reading the score and the rule, which is real verification, but it is
verification of my reading of the spec and not of an artifact someone else produced.

## The measurements used as evidence, which are not gates

These do not exit non-zero; they are numbers quoted in docs/CANARIES.md as support for a claim.

| # | measurement | target | class |
|---|---|---|---|
| M1 | note counts against `tools/measure/xml-notes.py` (549 / 1289 / 648) | an independent parser of the same external XML | external input, independent implementation |
| M2 | pitch accuracy, 1.3 cents median on the piano probe | 12-TET frequencies from A440 | external (spec arithmetic) |
| M3 | band levels against the Haimovitz Bach Prelude, Internet Archive | a published commercial recording | external (measurement) |
| M4 | centroid and 2-8 kHz against the Iowa MIS cello set | a published university sample library | external (measurement) |
| M5 | onset error thresholds, 30 / 80 / 150 ms | declared by this lane | **self-computed bar** on an independently parsed target |
| M6 | silence check, 25 dB below the render's own median | the render itself | **self-computed threshold**, spec-level assertion |
| M7 | dynamics slopes, 0.85 dB per dB written | declared by this lane | **self-computed bar** on written levels |

**All checks, gates and measurements: 17. External 9, self-computed 8. Ratio 9:8.** One of them is UNRUN
without inputs, and it is in the table as UNRUN rather than left out, so the table's total is the whole file.

**The axis each threshold covers.** Magnitude is how far a quantity moved; extent is how many of them moved,
or for how long. A bound on one is blind to the other's failure, so each threshold below names the axis it
covers and the one it cannot see. Where a threshold's uncovered axis has already let something through, that
is recorded as a correction rather than tidied away - the 20 dB plausibility bound is the case, and it has
its own section below.

- **G4, the -1 dBFS true-peak ceiling:** magnitude, the peak of one sample. It cannot see extent, how much of
  the take sits near that ceiling, which is why the loudness check G6 exists beside it.
- **G5, the file ends where the sound ends:** magnitude, the level of the tail past the last note. It cannot
  see extent, how long the file runs on; the span check G2 carries that.
- **M5, onset error 30 / 80 / 150 ms:** magnitude, each onset's error. It cannot see extent, the number of
  onsets outside it.
- **M6, silence 25 dB below the render's own median:** magnitude, how quiet the quietest window is. It cannot
  see extent, how long the quiet lasts.
- **M7, dynamics 0.85 dB per dB written:** magnitude, the slope. It cannot see extent, how many notes leave
  the line; the cell counts are that companion and are reported beside every slope in this file.

## What can be replaced by an external target

**R1. `EXPORT_RMS_DB = -18` (G6), measured before changing it.** The independent meter is
`tools/measure/lufs.mjs`, written from ITU-R BS.1770-4 and calibrated against EBU Tech 3341's own test
signals: mono 1 kHz at -23 dBFS reads -23.04 LUFS, a stereo pair at -23 dBFS total reads -23.03, -20 reads
-20.04, -60 reads -60.04. Then the three delivered takes this lane has on disk:

| take | integrated loudness |
|---|---|
| Lacrimosa, `dyn3` | -14.65 LUFS |
| Bach Prelude, `prel` | -15.39 LUFS |
| structural probe | -13.90 LUFS |
| **spread** | **1.50 LU** |

So moving the constant is not the fix. A single RMS anchor delivers a 1.50 LU spread across three pieces,
and a different constant would centre that spread rather than remove it. The anchor has to become the
loudness measure itself, inside the loop that compensates for the limiter - a real edit to `exportGains`,
not one constant. The gate is `test/loudness-standard.test.mjs`: its calibration half runs anywhere and
passes, and its standard assertion runs when takes are supplied and currently reports the 1.50 LU spread.
The target is -14 LUFS, the level the streaming services normalise to; EBU R128's -23 is the broadcast
standard and would make the download 9 dB quieter, which is a product decision this lane did not take.

**R1, as originally written.** Replace the lane's constant with a named published standard: assert
delivered integrated loudness within ±0.5 LU of EBU R128's -23 LUFS or the streaming -14 LUFS, computed by
an independent LUFS implementation rather than by the engine's own meter. This is the cheapest real
externalisation in the list, because the standard already exists and the meter can be written against it.
The invariance half of the test (level must not depend on timbre) stays as it is; only the anchor moves.

**R2. The onset bar (M5).** The target — the score's own note times from an independent parse — is already
external. The bar is not. Replace the declared 30 / 80 / 150 ms with a published perceptual figure for onset
asynchrony, or, stronger, with a published performance's onsets for the same piece after time-normalising
to it. Either way the pass/fail stops being a number this lane chose.

**R3. The dynamics bar (M7).** Replace 0.85 dB per dB with the sample library's own measured dynamic spread,
so the achievable range is a measurement of something outside this repository rather than a bar this lane
picked. Checked on the library page rather than assumed: the Iowa MIS cello files are not one note each, they
are chromatic segments per string per dynamic, and the pp, mf and ff segments overlap - `pp.sulC.C2Gb2`,
`mf.sulC.C2Ab2` and `ff.sulC.C2A2` all contain C2. So the same pitch at three written dynamics is available,
but it has to be cut out of three segment files rather than read from three note files, and the overlap is
C2 to Gb2 on the C string and similar on the others. The recordings are anechoic chamber, 16-bit 44.1 kHz
mono, Neumann KM 84 at five feet, which is also why they are the right comparison for the band-level check
in M4.

**R4. The silence floor (M6).** Keep the relative threshold, which exists so the check travels between
pieces, and add an absolute one: a note the score says sounds must be above a fixed digital floor. The
relative threshold answers "is this note quieter than its neighbours"; the absolute one answers "did a note
sound at all", which is the claim that actually matters and is not self-referential.

## What cannot be replaced, and why

G7, G8 and G9 assert that this repository's code is shaped the way it was intended to be — which nodes
connect, which argument carries velocity, whether a gain expression can express zero. There is no external
artifact that could say what our own graph should look like. They stay, labelled as regression guards, and
they earn their place: G7 exists because a render with two flags set came back bit-identical to a render
with the chain bypassed, and the flag was set while the branch never ran.

## The gap that matters more than the ratio

Every external target in this file is either a convention (-1 dBTP), an analytic identity (LR4), a spec
(12-TET, MusicXML), or a band-level comparison against a published recording (M3). None of them compares
the delivered notes to a published performance note by note.

So a stranger can verify that the app's traversal is right, that the handoff keeps every note, that the
level and peak conventions hold, and that the timbre sits near a real cello in two bands. They cannot
verify from this repository that the app plays a known piece the way a known recording plays it. That is
the one external check a scored-music artifact should have and this one does not.

## Instrument: note extractor, and the floor it was measured to have

`tools/measure/note-extract.py` takes a recording and returns a note list
(onset, duration, f0). `tools/measure/note-extract-calibrate.py` measures the
extractor against synthetic sequences whose notes are known, so the cents and
duration figures reported later on real material arrive with a resolution
attached rather than read as exact.

The prediction was written into the extractor's docstring before the code ran:
pitch within +/-3 cents on pure tones, +/-8 cents on harmonic-rich or noisy
tones, onsets within +/-5 ms, and the correct note count when gaps exceed 40 ms.

Four synthetic cases, 24 notes each, pitches drawn from MIDI 45-84, durations
0.18-0.45 s, gaps 5-20 ms. Notes are matched to truth by nearest onset within
80 ms, so a wrong note count cannot be scored as a pitch agreement.

| case | found / true | matched | extra | cents median | cents p95 | cents max | onset median | onset p95 |
|---|---|---|---|---|---|---|---|---|
| pure tones | 23 / 24 | 22 | 1 | 0.15 | 1.10 | 1.30 | -0.65 ms | 1.52 ms |
| harmonic series | 23 / 24 | 22 | 1 | 0.10 | 1.78 | 3.90 | -0.99 ms | 76.00 ms |
| harmonic + 20 dB SNR | 22 / 24 | 22 | 0 | 0.20 | 1.49 | 2.80 | -0.66 ms | 63.33 ms |
| harmonic + 10 dB SNR | 21 / 24 | 21 | 0 | 0.80 | 3.50 | 3.80 | -0.43 ms | 2.07 ms |

What that band supports: a pitch agreement statement at roughly 2 cents on clean
material and 4 cents at 10 dB SNR; an onset statement at about 2 ms, with a
known occasional outlier (one note in 22 read 76 ms out).

What it does not support: a note count. The extractor found 21-23 of 24 and
missed 1-3 per case, and the misses are at the shortest gaps. On material with
nearly contiguous attacks it under-reports notes, so a missing note in a real
comparison is ambiguous between the app omitting it and the extractor merging it.
That ambiguity is the reason the comparison reports missing and extra counts
separately from pitch, and the reason a missing-note claim needs the same onset
re-examined by hand before it is called a defect.

Three mechanisms were found by this calibration and fixed, in order: a plain
median onset threshold that fired continuously on a noisy floor (137 and 150
onsets for 24 notes at 20 and 10 dB SNR); a flux peak that read 26-30 ms early
because it lands where the attack fills the analysis window (durations then came
out 3.5-4% long); and a YIN octave lock onto a period multiple on dense harmonic
material (three notes in 24 read 1200-1900 cents low). The octave guard uses the
fundamental partial, not a harmonic-sum score: for a pure sine the true f0 and
f0/3 each occupy exactly one of eight predicted partial positions and score
identically, which is why the first guard collapsed every sine to a twelfth low.

## Why the note-by-note comparison has no instrument yet

> **These numbers cannot be re-derived, by this lane or by anyone else.** They rest on a recording that this
> record identifies only as "the Ruzickova recording (128.267 s)" - a performer's name and a duration, which
> identify a recording to a person and to nothing else: the same performer has many takes and the same take has
> many encodings. The decoded file we measured is gone and was never hashed here. The numbers that depend on it
> are 665 onsets against 549 notes, 118 gaps under 100 ms, 286 rejected on confidence, the first eight
> interleaved pitches, 70 notes in 549, and 216 of 549 reported present. Re-measuring any of them needs the
> recording re-obtained and re-identified. What would make them reproducible is an archive item, a track name and
> the file's hash - not a performer and a length.
>
> **Update, same day: the recording is identified and the numbers are re-derived.** See "The Ruzickova recording
> is identified" below for the item, the file and both hashes, and for what the current instrument reports on that
> file. The paragraph above stands as the record of why a performer and a duration were not enough.

The comparison needs the recording's note sequence. Two instruments were built
and both failed their floors before producing a number about a recording.

**Monophonic pitch tracking is not fit for this piece.** BWV 846 is a sustained
bass under a broken-chord figure. On the Ruzickova recording (128.267 s) the
onset stage found 665 onsets against the score's 549 notes, with 118 gaps under
100 ms where the score has 4, and the pitch stage then rejected 286 of the 665
on confidence. The pitches it did return interleave the two voices: the first
eight are 60.2, 48.2, 48.2, 48.2, 52.2, 36.3, 67.2, 67.2 against a score opening
of 60, 64, 67, 72, 76, 67, 72, 76. The tracker was reporting that it could not
see, and it was right.

**A presence test cannot resolve an octave over a sounding lower note.** Asking
one score note at a time "is this partial here, and is it not explained by the
notes below" works for fifths (a silent fifth over a sounding note reads 0.60
against a played band floor of 0.97) and for unrelated pitches (0.11). It does
not work for the octave: over a sounding bass, an absent octave reads 1.54 while
played notes read 0.97 to 2.33 and a played octave at a tenth of the bass
amplitude reads 2.38. The absent case sits inside the played band and a soft
played note can score below an absent one. The octave's fundamental and the
bass's second harmonic are the same frequency, so no envelope model separates
them; only time or phase could, and neither is in the model.

Since the right hand plays the octave of the left hand on most beats of this
prelude, the relationship the instrument cannot resolve is the one the piece is
built on. No threshold was tuned to hide this.

Two defects found while building these, both worth keeping:
- A naive peak test inverts the ranking: played E4 reads 5.9 against its local
  spectrum while the silent octave above it reads 51.2, because the harmonic of a
  loud note is louder than the fundamental of a soft one. The only decoy it
  rejected cleanly was the one not harmonically related to anything played.
- A synthetic scene whose notes all start at phase zero reports a note played at
  a tenth amplitude as quieter than the same note absent, because the partials
  cancel. The scene now randomises partial phases; a coherent-phase scene
  measures interference, not audibility.

## The blind spot is 70 notes in 549 (retraction of "one note in 549")

The first count said 1 note of 549 had an octave sounding below it at its onset,
and that number was wrong. The score has two parts, RH with 481 notes and LH with
68, and no backup or forward tags. The counting script walked every note element
in document order, so it laid the left hand out after the right hand on one
timeline instead of over it, and a timeline with no simultaneities reported
almost no overlaps.

Laid out correctly, each part on its own timeline and merged:

  notes with anything sounding below at their onset   482 of 549 (88%)
  with an octave sounding below                        70 of 549 (13%)
  with a fifth sounding below                          38 of 549 (7%)

So the two-voice texture is real and the octave-ambiguous class is 13 per cent,
not one note. The earlier claim that "the extracted pitches described a piece that
does not exist" is withdrawn with it: the Ruzickova extraction interleaving C3 and
C4 was reading two voices that are genuinely there.

What survives from that section: the presence test's octave blind spot is a real
limitation on a real share of the piece, so restricting the test to onsets where
the sounding note below is at least a stated interval away costs 13 per cent of
the notes, not one. That exclusion is still the cheaper path than a spectral
instrument, but it has to be reported as a 13 per cent hole rather than a rounding
error, and the paired-rise statistic below is what closes it.

## The paired rise, which is the statistic to use

Measure the rise across the onset and the change across a matched later window,
both as differences over real samples, and subtract:

  delta_onset   = level(t .. t+w) - level(t-w .. t)
  delta_control = level(t+c .. t+c+w) - level(t+c-w .. t+c)
  paired        = delta_onset - delta_control

Both terms are bounded by the signal, so the statistic cannot return a value the
audio does not contain, and the decay is common-mode and cancels. A comparison
between the two does not cancel it, and a linear fit in dB across a near-silent
window has no floor at all: an earlier fit produced -86.9 dB on a note that was
definitely played, which is an unbounded failure mode.

Measured on a scene where only the bass sounds, so every control window is
genuinely onset-free, with the octave's amplitude falling against a sustained bass:

  control offset  amplitude 1.0 / 0.4 / 0.2 / 0.1 / 0.05 / absent
  +0.15 s         +49.6 / +39.4 / +35.2 / +29.1 / +23.3 / -0.0 dB
  +0.25 s         +49.4 / +42.7 / +33.9 / +28.2 / +22.3 / -0.0 dB
  +0.40 s         +48.4 / +38.8 / +34.7 / +27.1 / +22.1 / -0.0 dB

The absent case sits at zero and the played case stays positive down to a
twentieth of the bass amplitude, stable within 2 dB across control offsets.

In the dense arpeggio scene the same statistic read -7.3 dB at a control offset of
0.15 s and +7.5 dB at 0.25 s for the same amplitude, because the arpeggio fires
every 0.25 s and the control window was measuring the next note. The control
window therefore has to be chosen from the score's own onset list, which the score
supplies for free. The low-amplitude failure reported earlier was this window
defect, not an amplitude limit of the instrument.

## Note-by-note against a published performance: where the thread stops

This thread is closed pending a scope decision, and the reason is a measurement
rather than a budget.

**Every presence number from this thread is retired.** The instrument was measured
for separation - the present rate minus the absent rate - on the app's own render,
where the app's event list gives both the present notes and, at random times, notes
that are genuinely absent from the same file:

  threshold   present   absent   separation
    1.0 dB      100%      96%        3
    3.0 dB       98%      86%       12
    6.0 dB       81%      60%       21
   10.0 dB       55%      31%       24

At the 1 dB threshold the instrument used, it finds every present note and 96 per
cent of the absent ones. That threshold bounds magnitude only - how far a rise has to be before it counts as
the note sounding - and it cannot see extent, which on this material is how many notes sit near the margin. The median rise at a genuinely present note is +10.4 dB
and at a genuinely absent one +7.3 dB. In a texture with a note every 0.227 s
something rises at almost any pitch at almost any moment, so the statistic cannot
support a per-note verdict on this material. The 61 per cent, the 39 per cent and
the 100 per cent that were reported during the day are all withdrawn.

**Three instruments failed for properties of the problem, not of the code.** A peak
test inverts the ranking, because the harmonic of a loud note is louder than the
fundamental of a soft one. Harmonic subtraction, and a joint least-squares fit over
all sounding candidates at once, cannot separate an octave from the second harmonic
of the note below it, because they are the same frequency and no model linear in
amplitude can attribute one frequency to two sources. A time-domain rise does
separate them on sparse synthetic scenes and cannot do so in this texture.

**What did work, and it is worth keeping.** Fitting the score-to-audio alignment
directly against the onset envelope - the score says where the notes start, the
envelope says where the attacks are, two parameters searched coarse then fine, no
detector in the path - reproduces the app's own event times to a median of 0.028 s
and p90 of 0.057 s on the render. The detector it replaced found 346 onsets where
549 exist. The timing half of the problem is solved by removing a component rather
than by fixing it.

**The open question is a scope question and it is not this lane's to answer.** The
app's claim is reproducible rendering from a score, and the envelope fit now
supports that to 28 ms. A per-note presence verdict on a third-party recording is a
different feature - score-following, or an analysis tool - and the failures above
are properties of that problem. No fourth instrument until the scope question is
answered.

**The rule this thread cost the most to learn.** Every instrument needs an input
where the expected VALUE is known, not just material with the right content: 549
notes present means 549 presences, and an absent control drawn from the same file.
A floor that only checks the positive side cannot tell a working instrument from one
that finds everything.

## The export is slow, and that is a product number, not a test problem

The Lacrimosa re-export could not be measured because the export does not finish
inside one measurement call. Tracing the page's own Download WAV path in headless
Chrome turned that into a cost, and the cost belongs to the product.

What the trace shows, on the shipped build, headless Chrome, `--disable-gpu`:

- the page loads the score and calls `Engine.render` with 1,289 events and 13 parts
- `render:start` at t = 6.0 s; no `render:done` after 48 s, 54 s or 98 s of polling
  in three separate runs, and `Engine.lastExport` stays null until it finishes
- a 60-second section, filtered through the same path, also did not complete in 81 s
- replaying the exact captured arguments - `render(events, parts, 180, 44100)` - did
  not finish inside 90 s

So the offline render alone is a lower bound of about 90 seconds for a three-minute
score in this environment, before the export's gain stage runs.

That gain stage is `exportGains`: up to 4 outer passes, each with up to 12 inner
iterations of `limitFor` plus a full RMS sweep, plus a true-peak envelope computed
once - up to 48 passes over the whole take. On this score that is up to 48 sweeps of
about 8.2 million samples, and every export pays it whether anyone is measuring it.

Two numbers are still missing and they are the ones that decide the fix:
1. render cost and anchor cost measured apart, so the loop can be judged rather than
   assumed. The replay above gives the render a floor; the anchor needs the same.
2. whether the convergence is buying anything audible. If 4 passes and 48 produce the
   same gain within a tolerance nobody can hear, the fixed point is over-solving, and
   that is a one-line fix worth more than the measurement it is blocking.

Both are open. The dynamics measurement stays unrun, and no number about delivered
dynamics is reported here.

### The export cost, measured on a six-second bar at both rates

Same six seconds of Lacrimosa, 16 events, rendered through the page's own
`Engine.render` and then through `Engine.wav`, timed separately in headless Chrome:

| rate | render | gain stage (`Engine.wav`) | buffer |
|---|---|---|---|
| 44100 | 1,293 ms | 513 ms | 529,280 samples per channel |
| 22050 | 382 ms | 239 ms | 264,704 samples per channel |

Per note that is about 81 ms of render at 44100 and 24 ms at 22050, so the cost
tracks the note count rather than the duration. The full piece has 1,289 notes, which
predicts about 104 s of render at 44100 - consistent with the observation that the
full render had not finished after 90 s - and about 31 s at 22050.

That makes the user-facing number roughly two minutes for a three-minute, 1,289-note
export at 44100 on this machine, before the WAV is written. For a browser-based
editor that is slow, and it is a product cost that exists whether or not anyone is
measuring dynamics.

The extrapolation is from one bar and is labelled as an extrapolation. The rate
calibration that would license a 22050 measurement - the same notes' levels at both
rates, compared - did not complete: both renders and both `Engine.wav` calls ran and
were timed, but the downloads did not land inside the call, so no level comparison
exists yet. That is the next step, and the 22050 render is affordable for the whole
piece at the measured rate.

### Where the render time goes: the hall convolution, not a per-sample loop

The hypothesis was a hot inner loop - a `Math.pow` per sample, a phase rebuilt instead
of advanced, an array pushed per sample. There is no such loop: the app renders through
Web Audio nodes, so the question is which node costs. Same six seconds, same page, timed
through `Engine.render`, with `AURELIA_DRY` replacing the 5.5 s hall impulse with a
one-sample buffer:

| case | events | render |
|---|---|---|
| six seconds, hall | 16 | 1,292 ms |
| six seconds, dry | 16 | 273 ms |
| first 1.2 s, hall | 4 | 658 ms |
| first 1.2 s, dry | 4 | 205 ms |
| six seconds, every other event, hall | 8 | 1,060 ms |

The hall costs 4.7x the rest of the render at 16 events and 3.2x at 4. So the dominant
cost is the 5.5-second convolution reverb, and the per-note graph work is the small
term: about 6 ms per event dry, against roughly 70 ms per event with the hall in the
path.

That changes the fix. Halving the sample rate buys 2x and costs the top octave; a
shorter or partitioned reverb, or rendering the tail once instead of convolving every
take through a 5.5 s impulse, attacks the term that is actually 79 per cent of the
render. It is also a listening decision rather than a pure optimisation, which is why
it is written down here as a finding and not applied.

### Correction: the hall finding is a bar-scale finding, not a piece-scale one

The section above says the 5.5 s convolution is 4.7x the rest of the render. That was
measured on a six-second bar and it does not generalise. More runs, same page:

| case | events | duration | render |
|---|---|---|---|
| first 4 events | 4 | 1.2 s | 873 ms |
| first 4 events | 4 | 6 s | 756 ms |
| first 4 events | 4 | 12 s | 734 ms |
| first 16 events | 16 | 6 s | 1,289 ms |
| first 16 events | 16 | 12 s | 1,219 ms |
| full piece, `AURELIA_DRY` | 1,289 | 180 s | did not finish in ~95 s |

Two things fall out. Duration does not matter: quadrupling the rendered length changes
the time by nothing outside noise. And the hall's contribution on a bar is a fixed
cost of about a second - the 5.5-second impulse being rebuilt for every render
(`hallIR`, js/engine.js:326, called once per render), not a per-second convolution
cost.

So on a bar the fixed impulse build dominates and looks like a reverb problem. On the
full piece it cannot be the explanation: 1,289 events rendered dry, with no
convolution in the path at all, still did not finish in 95 seconds. The dominant term
for the piece is the note graph and its polyphony - 13 parts sounding together, each
note building its own nodes - which is the term the six-second bar under-samples.

The lesson is the lane's own: 4.7x was a number about a six-second bar, and quoting it
without its span made it look like a number about the export.

One more correction, found by reading the code after writing the above: `hallIR` is
ALREADY cached - `hallCache` at js/engine.js:325, keyed on sample rate and tail
length - so the impulse is built once per page and reused across renders. The fixed
second the bar shows is paid once per session, not once per export, and there is no
free win to take there. What the hall-versus-dry comparison on a bar is measuring is
the convolver's own work, not the impulse construction.

## Export cost at the dense tutti, and what the fixed second is

The piece's peak polyphony is 19 voices, and it happens once, in the last six
seconds (168.5-174.5 s of 180 s): 27 events, 113.5 note-seconds. Render cost for
that six-second window at 44100 through the shipped chain, four ways in the same
page:

| input | events | note-s | ms |
| --- | --- | --- | --- |
| silence, no events | 0 | 0 | 631 |
| a quarter of the window | 7 | 31.0 | 2002 |
| the whole window | 27 | 113.5 | 4446 |
| the quarter, every note 4x longer | 7 | 124.0 | 2033 |

The last row is the control that kills the obvious reading. Four times the
note-seconds at the same event count costs 31 ms more, so note length is nearly
free here and the driver is the number of events inside a fixed window.

**The fixed second is the hall working on audio that is thrown away.** The same
empty six-second render with the hall swapped for a one-sample buffer costs 108 ms
instead of 631, so 523 of those 631 ms is the convolver running over the warm-up
pre-roll plus the tail, not graph setup. `renderSlice` sets `pre` to the longest
note plus 9 s, capped at 30 s, so a six-second export renders 15 to 21 s of audio
to produce 6 s, and an empty one renders 21 s to produce nothing. It is paid per
slice because each slice owns its OfflineAudioContext and its convolver, and it
cannot be paid once at startup: it is processing of silence, not a setup cost.
It is also the one term a shorter export cannot escape, because shortening the
export shortens the span and not the pre-roll.

## The choral note is the expensive one

Same window, split by voice:

| input | events | note-s | ms |
| --- | --- | --- | --- |
| choir only | 4 | 24.0 | 3947 |
| instruments only | 23 | 89.5 | 1596 |
| both | 27 | 113.5 | 4324 |

Four choral notes cost 2.5x the twenty-three instrumental notes in the same
window: about 829 ms per choral note above the 631 ms floor against about 42 ms
per instrumental note. Rendered separately the two add to 4912 against 4324 for
the whole window, so the cost is close to additive with a small saving where they
overlap. The 42 ms agrees with the sparse bar's 16 events in 1293 ms, which is
693 ms of note cost over the same floor, 43 ms an event.

That is why the linear fit missed the piece. 640 ms plus 38 ms an event was fitted
on a bar with almost no choir; the Lacrimosa is 388 choral events of 1289, and one
choral note is worth about twenty instrumental ones. The polyphony term the fit
needed is not polyphony in the abstract, it is the choir, which is 30% of the
events and, in this window, 71% of the cost above the floor.

Unmeasured, and needed before any full-piece number: whether a choral note's cost
scales with its duration the way an instrumental note's does not. The four choral
notes here are 6 s each, the longest in the piece, so a duration-free reading and
a per-second reading fit them equally well.

## The choral note scales with its duration, and the fixed second is not the pre-roll

Choral duration test. Four choral notes from the tutti window, rendered at 3, 6
and 12 s, with one instrumental note pinned at 12 s in every variant so that the
warm-up `pre` is 21 s and the audio rendered is 33 s in all three. The 6 s render
window truncates anything longer than 6 s, which matters for reading the last row:

| choral notes | audible choral s | ms | ms above the one-note baseline |
| --- | --- | --- | --- |
| none (instrumental dummy only) | 0 | 1222 | - |
| 4 at 3 s | 12 | 3046 | 1824 |
| 4 at 6 s | 24 | 3951 | 2729 |
| 4 at 12 s | 24 (truncated) | 4130 | 2908 |

Doubling the audible choral seconds from 12 to 24 adds 905 ms, and the step from
the 6 s to the 12 s variant adds 179 ms because both render the same 24 audible
seconds - the note is cut at the window edge, the cost is not levelling off. Per
audible choral second the three windows read 152, 114 and 121 ms. So the choral
note is priced by its duration, at roughly 125 ms per choral note-second, and
`choirNote`'s twelve singers are the reason it is worth twenty instrumental notes
of the same length.

That puts the piece near 100 s rather than 360: 510.5 choral note-seconds at
~125 ms is 64 s, the instrumental term adds 10 to 40 s, and the per-slice floors
add about 3 s. It is a slow export, not an unusable one.

**The fixed second is the impulse, not the pre-roll.** An empty render at 21 s of
rendered audio costs 572 to 631 ms; the same render at 45 s of audio costs 688.
Twenty-four extra seconds of pre-roll and span cost 94 ms, so silence is processed
at about 5 ms a second and the 15 s pre-roll costs roughly 75 ms a slice. What
costs 500 ms is the 5.5 s impulse being in the context at all: with it replaced by
a one-sample buffer the same empty render takes 108 ms. That is convolution setup,
paid once per slice because each slice owns its context, and it is flat in the
length of the audio. Trimming the pre-roll would therefore have bought about 75 ms
a slice, not 500 - the sound-affecting change is not where the money is.

## The instrumental coefficient does not reproduce

I reported 42 ms per instrumental note as reproduced across two windows. It does
not survive a third. One violin note held 12 s costs 1033 ms against a 572 ms empty
floor at the same page, about 400 to 600 ms above it once the pre-roll is priced at
5 ms a second, while twenty-three mixed instrumental notes covering 89.5
note-seconds cost 976 ms above their floor. Those differ by a factor of four and
run-to-run noise does not cover it: the same single-note configuration measured
1222 and 1033 ms in two runs, about 18%, and the empty floor 572, 594 and 631.

The 42 ms figure was two windows of short notes agreeing with each other. What is
established is the choral term, which is large, duration-proportional and
reproduces across four configurations; the instrumental term is smaller and its
shape is not yet measured. Nothing in the full-piece estimate depends on the
instrumental coefficient alone - the choral term is 64 s of the ~100 - but the
number quoted for the piece should carry the range until the instrumental term has
a control of its own.

## The pre-roll does cost, once a note plays: the silence fast path

The correction above was itself wrong, and this is the control that shows it. An
empty render is cheap per audio second (554 ms at 21 s of rendered audio, 650 ms
at 45 s, so about 4 ms a second) because a convolver fed pure silence is not doing
the work. Put one note in the render and the marginal second costs 18.5:

| render | rendered audio | ms |
| --- | --- | --- |
| empty, 6 s span | 21 s | 554 |
| empty, 30 s span | 45 s | 650 |
| one 12 s note, 6 s span | 33 s | 1219 / 1106 |
| one 12 s note, 30 s span | 57 s | 1660 / 1551 |

Twenty-four extra seconds of rendered audio costs 94 ms when nothing plays and
443 ms when one note does. So the hall is about 18.5 ms per rendered audio second
whenever the slice carries any signal, and every slice does. The 15 s pre-roll is
therefore 278 ms a slice, not 75, and for a six-second export the pre-roll is
2.5x the export and most of its fixed cost. The first reading was nearer right
than the retraction: the fixed term does scale with the pre-roll, and the reason
an empty render hides it is the silence fast path, not the absence of a cost.

## Instrumental notes, with duration and count separated

One violin note pinned against a constant 12 s trumpet so `pre` stays at 21 s:

| input | events | note-s | ms |
| --- | --- | --- | --- |
| the pin alone | 1 | 12 | 1190 |
| + 1 violin at 3 s | 2 | 15 | 1171 |
| + 1 violin at 6 s | 2 | 18 | 1215 |
| + 1 violin at 12 s | 2 | 24 | 1304 |
| + 2 violins at 6 s | 3 | 24 | 1397 |
| + 4 violins at 3 s | 5 | 24 | 1289 |

A violin note is cheap: about 10 to 20 ms per instrumental note-second against the
choir's 125, and at equal note-seconds (24) two 6 s notes and four 3 s notes cost
1397 and 1289, so count and duration are not separable at this size - both are
within the 18% run-to-run noise. The first note in a render looks like it costs
about 600 ms, but that is the silence fast path turning off, not the note.

## Prediction for the full piece, committed before the run

From the coefficients above, with `total` = 186 s, `pre` = 15 s and therefore
`n` = floor(186 / max(2*15, 25)) = 6 slices, each rendering 15 + 31 = 46 s:

- hall: 276 s of rendered audio at 18.5 ms = 5.1 s
- choir: 510.5 choral note-seconds at 125 ms = 63.8 s (114 to 152 gives 58 to 78)
- instrumental: 971 note-seconds at 15 ms = 14.6 s (10 to 20 gives 10 to 19)
- **total 83 s, band 73 to 102 s**

Falsified if the render finishes under 60 s or has not finished at 110 s. Render
time only, not the WAV encode, at 44100 through the shipped chain.

## The full piece, and the prediction it falsified

The render ran on the shipped path at 44100 through the whole piece: **159,706 ms**
for 186 s of output (8,202,624 samples, 3:06 with the tail). The committed
prediction was 83 s with a band of 73 to 102, so it is falsified by a factor of
1.9 and by 58 s beyond the top of the band. This machine reports
`navigator.hardwareConcurrency` = 2, so the render took n = 2 slices of 93 s
rather than the 6 I assumed - that changes the slice arithmetic but not the total
audio rendered (216 s against 276), so it explains about 1 s of the 78 s residual.

The residual is the choir's per-note cost, which my own test design could not see.
The choral test varied duration at a fixed count of four notes, so a fixed cost per
note was absorbed into the "baseline" and never priced. Re-fitting the two points
it did produce - 4 notes at 3 s giving 456 ms a note, 4 notes at 6 s giving 682 ms
a note - gives 231 ms per choral note plus 75 ms per choral note-second. On the
piece that is 388 choral notes at 231 ms (89.6 s) plus 510.5 choral note-seconds at
75 ms (38.3 s) plus 971 instrumental note-seconds at 15 ms (14.6 s) plus the hall
(4 s): 146 s against 160 measured, within 9%.

That is a re-fit of the data that falsified the previous model, not a new
measurement, so it does not yet stand. The test that would settle it is count at
fixed duration: 1, 2 and 4 choral notes all at 3 s, which prices the per-note term
directly instead of absorbing it.

What the run does establish without any model: the full piece takes 160 s to render
on this machine, 0.86x real time, against 180 s of music. The export is not
unusable and it is not quick.

## Count at fixed duration: the choral note is 135 ms plus 75 ms a second

What one choral note constructs, from the code before the render. `choirNote` builds
three formant banks, one per tract, and shares them across the twelve singers: each
bank is a five-pole cascade of biquads plus a radiation shelf, a direct low-pass, a
noise source and an air band-pass, about thirteen nodes. Each of the twelve singers
then gets four oscillators - the glottal source, a vibrato, a slow drift and a
breathing amplitude wobble - and four gains. So a choral note is roughly 147 nodes
and 48 oscillators, and the twelve do not each build a filter graph. Neither the
noise buffer nor the glottal periodic wave is rebuilt per note: `noise()` caches one
buffer per sample rate and `glottal()` caches one wave per tilt per context.

Count test, one instrumental note pinned at 12 s so `pre` stays 21 s, choral notes
taken from across the piece at a fixed 3 s:

| choral notes | ms | above the pin |
| --- | --- | --- |
| 0 (pin only) | 1109 / 1210 | - |
| 1 | 1476 | 316 |
| 2 | 1811 | 651 |
| 4 | 2764 | 1604 |
| 8 | 3993 | 2833 |
| 4 at 6 s | 3670 | 2510 |

Count is linear with no offset: 1 to 8 notes is 360 ms a note, and the two middle
steps read 335, 476 and 307, all within noise of that. Duration prices at 75.5 ms a
note-second (4 notes at 3 s to 4 notes at 6 s is 906 ms for 12 note-seconds), which
is the same 75 the earlier re-fit produced from different data. So a choral note is
about 135 ms plus 75 ms a second, and the per-note term is real and was invisible to
a design that varied duration at fixed count.

## The choral coefficient is note-dependent, and that is the remaining unknown

The same four notes at 6 s cost 2729 ms above baseline in the tutti window and 1350
ms here, a factor of two for a configuration that differs only in which choral notes
were chosen. The note fields that differ are the vowel sequence, the syllable and
the part, and `choirNote` reads all three: a diphthong adds ramps on fifteen filters
per bank, and the syllable picks the onset. So there is no single choral coefficient,
and the piece arithmetic shows it:

- 388 notes at (135 + 75 x 1.32) plus 14.6 s instrumental plus 4 s hall = 109 s,
  32% under the measured 160 s
- 388 notes at the tutti window's 682 ms at 6 s plus the same = about 280 s,
  75% over

The measured 160 s sits between two readings of the same coefficient, so the number
is real and the model is not yet. What would settle it is the choral note-seconds
weighted by vowel path rather than a mean, which needs the score's syllable
annotation mapped onto the cost rather than another render.

## What the export cost is, in the form it should be carried forward

The end-to-end number is measured and the model around it is not, and that is the
right place to stop. For the record, and for anyone who ever wants to make the
export faster:

- **160 s for 186 s of output, 0.86x real time.** Measured end to end on the shipped
  path at 44100, whole piece, on a machine with `hardwareConcurrency` 2, so the
  render runs in two slices.
- **Choral notes dominate.** About 135 ms fixed plus 75 ms per note-second, and the
  per-note term is real: a design that varied duration at a fixed count could not
  see it, and the piece has 388 choral notes.
- **The choral coefficient is note-dependent.** The same four notes at 6 s cost 2729
  ms above baseline in the tutti window and 1350 ms in the count test, a factor of
  two, because `choirNote` reads the vowel sequence, the syllable and the part, and a
  diphthong adds ramps on fifteen filters per bank. The measured 160 s sits between a
  109 s reading and a 280 s reading of the same coefficient, so no single number
  predicts the piece and none should be quoted as if it did.
- **The structure, which is where a real saving lives.** One choral note is about 147
  nodes and 48 oscillator starts: three formant banks of about thirteen nodes each,
  shared by the twelve singers, and each singer adding four oscillators and four
  gains. Nothing is rebuilt per note - the noise buffer and the glottal wave are
  cached per context. If a faster export is ever wanted, the target is those 147
  nodes and 48 oscillator starts per choral note, not the convolution and not the
  sample rate. A pool or per-part voice reuse would cut it by an order of magnitude,
  and it is a refactor rather than a parameter, which is why it is a decision for
  the author and not something to drift into.

Not measured, and not worth a unit now: the choral note-seconds weighted by vowel
path. It would make the model predictive, and the number it would predict is already
in hand.

## Dynamics cell ratio on the current build: prediction, committed before the render

The recorded prediction from before the sampler fix (docs/CANARIES.md, and the
commit at 51ba5a6) is that the Lacrimosa p-to-f cell ratio moves from 0.47 to about
0.9. That prediction has never been tested on the fixed build. It is tested here,
with the value committed before the render rather than after it.

**Prediction: 0.90, band 0.85 to 0.95. Falsified outside 0.75 to 1.05.**

The reasoning, stated so it can be wrong in a nameable way: the fix normalises each
pitch group by its loudest velocity layer, so an f note no longer selects a layer
that has been normalised down, and the delivered span should be the layers' own
recorded span rather than the layers' span minus the normalisation loss. What is
left to eat the written dynamic is the compressor, measured at 0.11 to 0.18 dB/dB,
so a small shortfall below 1.0 is expected and a value near 0.47 would mean the fix
did not reach this material.

Method unchanged from tools/measure/cell-ratio.py: matched cells only, same staff,
pitch within 2 semitones, duration within 0.25 s, level read as the RMS of the
note's own pitch band at its own onset, no detector in the path.

## Dynamics cell ratio: the instrument ran and its inputs are misaligned

The render completed at 165,223 ms for 186 s (32,728,396 bytes, 1289 events) and
`cell-ratio.py` ran with its self-test passing first (+6.02 dB over 3 matched pairs,
as constructed). The real invocation returned p->f **-0.76 dB** over 14598 matched
pairs, p->mf -0.21 and mf->f -0.46.

**That result is not a dynamics verdict and it must not be read as one.** The tool
pairs render events with score notes positionally (`zip(ev, dyn)`), and the two
lists are not in the same order: the render's event list is time-ordered and starts
at pitch 65, 62, 73, 74, 69, 65, while the score parser walks the XML in part order
and starts at 74, 69, 74, 69, 69, 74. The counts differ as well, 1289 events against
1366 score notes with a written dynamic, so every pair after the first gap is
unrelated. The number is a measurement of nothing.

The self-test could not catch this: it builds its own events and its own dynamic
list in the same order, so the pairing is correct by construction there. The defect
is in the invocation, and the tool has no assertion that the two lists describe the
same notes.

The fix is not a better parser. The app's own event objects already carry `vel`, the
written dynamic resolved by `levelOf` - the events in this render cluster at 0.399,
0.627 and 0.779, which is p, mf and f with humanisation jitter - so the written
dynamic of every event is known without pairing it to anything. The written span
p->f is 20 log10(0.779 / 0.399) = 5.8 dB, p->mf 3.9 dB, mf->f 1.9 dB, and those are
the denominators the ratio needs and which the tool never computed.

What that means for the recorded 0.47: if it came through this same path it is
suspect for the same reason, and the honest status of the dynamics question is that
the before-value has to be re-derived with correct pairing before the after-value
means anything.

## The cell-ratio tool is rebuilt on the event's own dynamic, and the ratio is 1.25

The pairing is gone. `cell-ratio.py` now reads the written dynamic from each event's
own `vel` (the app resolves it through `levelOf`; the humanisation factor measures
0.950 to 0.956, so `vel / 0.953` recovers the level to within 0.3% and the tolerance
is 0.02), groups events by that name, and measures the delivered level in a band
around each note's own fundamental. It refuses a list that carries no `vel` instead
of falling back to position, which is the failure that produced -0.76 dB on
unrelated notes.

Self-test, three parts, all passing: the synthetic value (+5.81 dB over 3 pairs,
which is the written span of the synthetic by construction), the guard (a list with
no `vel` is refused, not measured), and order (a reversed event list gives the same
answer, which the old positional pairing could never have done). Two mutants killed:
removing the guard makes the guard test fail, and taking the dynamic from the event's
index instead of its `vel` inverts the value to -5.81 dB and fails both the value and
the order tests.

**Current build, whole Lacrimosa at 44100:**

| pair | delivered | written | ratio | pairs |
| --- | --- | --- | --- | --- |
| p -> f | +7.26 dB | +5.81 dB | 1.25 | 13248 |
| p -> mf | +4.52 dB | +3.93 dB | 1.15 | 2951 |
| mf -> f | +3.00 dB | +1.89 dB | 1.59 | 1557 |

The committed prediction was 0.90 with a band of 0.85 to 0.95, falsified outside
0.75 to 1.05. **1.25 is outside the band, on the high side.** The delivered span is
25% wider than the written one on p->f and 59% wider on mf->f.

Two mechanisms could produce that and this measurement does not separate them. The
first is that the velocity layers really are wider apart than the velocity mapping
implies, which is what the fix was for and which the register slopes (0.69 / 0.91 /
0.81 dB per dB against a 0.85 bar) would not have shown. The second is masking:
matched cells control pitch and duration but not what else is sounding, and a quiet
note sits under a denser mask than a loud one in this texture, so p levels are
depressed by the material rather than by the sampler. A ratio read from a mixed
render cannot tell those apart, and the master compressor pulls the loud end down,
which argues against the first mechanism being the whole of it.

The before value is not in this table because its render's download was lost - the
headless browser held it in an unconfirmed download prompt - and it is being re-run.
Both values will come from this instrument and this score.

## Before and after on one instrument, and the masking hypothesis was backwards

Both builds rendered whole, at 44100, measured by the same tool with the same
events. The pre-fix build is **0fc926a**, the parent of b392847 - and that
attribution matters: the todo and the earlier entries here say the sampler fix is
51ba5a6, but 51ba5a6 is the docs commit and b392847 is the code change, so a reader
following 51ba5a6 would render a build without the fix.

| build | context | p->f delivered | written | ratio | pairs |
| --- | --- | --- | --- | --- | --- |
| 0fc926a (before) | whole piece | +3.29 dB | +5.81 | 0.57 | 13248 |
| current | whole piece | +7.26 dB | +5.81 | 1.25 | 13248 |
| current | three parts | +13.14 dB | +5.81 | 2.26 | 3804 |
| current | one part | +11.92 dB | +5.81 | 2.05 | 2117 |

The recorded 0.47 was roughly right: the before value measures 0.57 on the same
instrument, so that number was not an artefact of the broken pairing after all.

**The sparse test reverses the reading of the tutti value.** I proposed that masking
inflated the ratio and that a sparse context would pull it toward 1.0. It does the
opposite: one part gives 2.05 and three parts 2.26, against 1.25 for the whole
piece. Density lowers the delivered span, and the mechanism is the master
compressor, not masking - in a thin texture almost nothing is above its threshold,
so the span that reaches the output is the sampler's own layer span, about 12 dB for
a 5.81 dB written interval. In the full texture the compressor is working and takes
roughly 5 dB of that span back out.

So the fix did not restore the layer span and stop; it doubled the delivered span.
The written-to-delivered relationship is now about 2 in isolation and 1.25 in the
tutti, where it was 0.57 before the fix. The app is no longer flattening the
dynamics, and it is now playing them wider than written by a factor that depends on
how dense the passage is.

That is a decision for the author, not a fix to apply: either the velocity layers
should be spaced to match the levelOf table, or the levelOf table should be spaced
to match the layers, and the master compressor should not be the thing that
reconciles them.

mf -> f is not usable at this written span (1.89 dB): it reads 0.92 before, 1.59 in
the tutti and 0.65 in one part, and the pairs are few. Nothing should be concluded
from it.

## Layer spacing: the prediction, committed before the edit

The isolated ratio of 2.05 says the delivered span is about twice the written one
when nothing else is in the chain. Two stages contribute to it and only one of them
is the sampler's layer choice: `lvl` multiplies the note's velocity `amp` by a
per-pitch constant taken from the loudest layer, and the buffer then plays a layer
whose own recorded amplitude differs. So the delivered span is the recorded span
between the layers times the written span - the written dynamic is counted twice.

**Prediction: equalising the layers' recorded level, keeping the layer choice for
timbre, brings the isolated (one-part) p->f ratio to 1.00, band 0.95 to 1.05.** The
written span is 5.81 dB and the isolated delivered span is 11.92 dB, so the layer
term is 6.11 dB; removing it should leave 5.81. Falsified if the isolated ratio lands
outside 0.95 to 1.05.

The edit scales each zone's level by the ratio of its pitch group's loudest recorded
level to its own, so the loudest layer keeps its absolute level and the softer layers
are lifted to match. Nothing about the layer choice, the lowpass, the section voices
or the compressor changes.

**The tutti ratio is not predicted here.** The compressor is level-dependent, so a
change to the layers changes what it does; the isolated measurement is the one that
can be predicted from the layer structure. The tutti value gets measured after the
edit, and the compressor's span reduction is then the difference between the two.

## The layer edit moved the isolated ratio from 2.05 to 1.34, and the prediction is falsified

One part, whole piece, same instrument: p->f delivered +7.78 dB against +5.81 written,
**ratio 1.34**. The prediction was 1.00 with a band of 0.95 to 1.05, so it is outside
on the high side. The edit at 2000e62 removed 4.14 dB of the 6.11 dB the layers were
contributing - most of it, not all of it.

p->mf reads 1.81 and mf->f 0.66; at a 1.89 dB written span those pairs are not usable
for anything, as before.

**What is left is 1.97 dB and its mechanism is not identified.** Two candidates, both
cheap to test and neither tested yet:

- **The zone grid differs between layers.** Notes are played from the nearest recorded
  zone and transposed (pitch 73 and 74 both play zone 72.013), so a p note and an f
  note at the same written pitch can be played from zones at different recorded
  pitches, whose recorded levels are normalised against different pitch groups. The
  lift is computed per zone pitch group, not per written pitch.
- **The voicing lowpass is amp-dependent** (6 kHz + 5.2 kHz x amp), so the p note is
  filtered at 8.1 kHz and the f note at 11.2 kHz. The level is measured in a band
  around the fundamental, where a 8 kHz corner should be inaudible, but the note is
  also played by three detuned section voices and the filter sits in the level path.

The engine change is committed at 2000e62 and has NOT been reverted, because the word
to make it came from the lane's parent. It changes the level of every dynamic in the
app, so it should not stay in the tree unexamined: `git revert 2000e62` returns the
build to the one every measurement above was taken on.

## The same-zone test does not confirm the zone grid, it inverts it

Pairs from the one-part render, split by whether the p note and the f note were played
from the same recorded zone (`AURELIA_LOG_NOTES` gives the zone pitch per note; the
render must be run with one slice or the log order does not follow the event order -
with two slices the log interleaves and the first attempt read -3.82 dB where the
tool read +7.78, which is how that was caught):

| pairs | delivered | ratio |
| --- | --- | --- |
| all | +7.78 dB | 1.34 |
| same recorded zone | +9.73 dB | 1.67 |
| different recorded zone | +6.03 dB | 1.04 |
| same written pitch and zone | +9.23 dB | 1.59 |

The zone grid was the hypothesis and it is refuted in the direction that matters: if
the residual were the grid, same-zone pairs would read 1.00. They read wider than
average, and cross-zone pairs read closest to written.

That inversion is itself informative. With the same zone and the same lift, the
delivered level should be proportional to `amp` alone, and it is not - so what is
left is either a second amp-dependent term in the level path (the voicing lowpass is
6 kHz + 5.2 kHz x amp and is the only one) or the measurement, which reads a level out
of a mix rather than out of a note. A cell ratio taken from a dense render cannot tell
those apart, and this one is dense even in one part: 236 events over three minutes.

**So the Lacrimosa is the wrong instrument for the isolated question.** The lane
already has one built for it - `tools/measure/gen_dyn.py`, the 17-note cello probe
with known written dynamics that produced the 0.69 / 0.91 / 0.81 register slopes. Solo
cells with known dynamics have no mix to be contaminated by. The Lacrimosa should be
used for the tutti number and the compressor, which is a question about a mix.

## The split is the lift's own signature, and the within-zone curve is the suspect

The same-zone/cross-zone split has a third reading that fits it and the other two do
not. The lift normalises a zone against its pitch group's loudest recorded level, so
it can only change anything when the two notes come from DIFFERENT zones. Same-zone
pairs therefore measure the sampler's within-zone velocity response with the lift
doing nothing at all: 1.67. Cross-zone pairs measure the lift working: 1.04. The
amp-dependent lowpass would inflate both alike and cannot produce that split.

**Prediction, committed before the probe render:** on the solo cello cells of
`tools/measure/gen_dyn.py` - one instrument, one zone per pitch, known written
dynamics, no mix - the p->f ratio lands near the same-zone figure, 1.67, band 1.5 to
1.8. Falsified if it lands near 1.0 (which would mean the within-zone curve is right
and the Lacrimosa's same-zone number is contaminated) or near 1.34 (which would mean
the probe reproduces the mixed number and the split means something else).

The mechanism under test: if the delivered amplitude is linear in velocity while
`levelOf` states the dynamics in dB, the delivered span exceeds the written one by a
constant that is computable from the velocity values - 20 log10 of the velocity ratio
against the dB ratio of the levels. For p and f that is 5.81 dB written against a
velocity ratio of 0.779/0.399 = 1.95, which is 5.81 dB - the same number, because
`levelOf`'s values are themselves a geometric series. So the linear reading does NOT
predict a wider span, and if the probe reads 1.67 the cause is not linearity either.
That is worth stating in advance because it rules out the tidy explanation.

## Next: per-(zone, layer) normalisation, prediction committed before the edit

The lift normalises each zone by that zone's own loudest layer - a per-zone scalar.
Inside a zone, p and f select different recorded layers of the same pitch, and their
relative amplitudes are whatever the samples have; a per-zone scalar cannot touch a
relationship inside the zone. That is why the within-zone span survived the lift
(1.67) while cross-zone pairs, where the lift does act, read 1.04.

So the next candidate is to normalise every layer of every zone against one common
reference, so the layer relationship is corrected inside each zone as well as across
them.

**Prediction: same-zone pairs fall from 1.67 to 1.00 (band 0.95 to 1.05); cross-zone
pairs stay near 1.04; the tutti ratio moves toward 1.0 with the compressor untouched.**
Falsified if same-zone stays at 1.67 under a per-layer normalisation, in which case
this candidate is out and the solo-cell probe is the only instrument that can say
what is left.

Nothing else is to be changed with it. The compressor has not been started and does
not start until the isolated ratio reads 1.0.

## Where the lane stands at the end of this run

Tree 461f956, clean, no untracked files. The layer edit at 2000e62 is applied and
stands at isolated 1.34 / tutti not yet re-measured. Two renders fired tonight
produced no readable output and are not counted: the tutti after the layer edit, and
the solo-cell probe. Both need a browser restart rather than a page that is mid-render.

Owed: the tutti ratio after the edit, the solo-cell probe ratio, and then the
compressor as its own number.

## The probe confirms the within-instrument response, and no scalar fixes it

The solo-cell probe (`tools/measure/gen_dyn.py`, 17 cello notes at C2/C3/C4 across
p/mp/mf/f/ff, rendered on the current build at 44100 in 3.2 s):

| build | p->f delivered | written | ratio | pairs |
| --- | --- | --- | --- | --- |
| lift by rms/gain (shipped in 2000e62) | +10.12 dB | +5.81 | 1.74 | 3 |
| lift by rms | -4.00 dB | +5.81 | -0.69 | 3 |

**The prediction committed for this probe was 1.74 in a band of 1.5 to 1.8, and the
first row is that number.** So the within-instrument response is real, it is not a
property of the Lacrimosa's mix, and it reproduces on solo cells with no other note
sounding. That is the confirmation this unit was for.

**And the lowpass is exonerated.** The same probe rendered with `AURELIA_NOVOICE=1`,
which bypasses the voicing filter entirely, reads +10.12 dB - identical to the digit.
The only amp-dependent term left in the level path does nothing measurable on these
pitches.

**No scalar from the sample metadata hits the target.** The lift is a per-zone scalar,
and its two defensible definitions bracket the answer without reaching it: dividing by
rms/gain gives 1.74, dividing by rms gives -0.69. Between the two the delivered span
moves 0.9 dB per dB of lift, so the level that reaches the mix is not the product of
the recorded level and `lvl` that the lift assumes - something else in the path scales
with the layer too. Fitting a third scalar to land on 1.0 would be the re-fit trap
again, so the shipped build keeps the rms/gain lift: 1.74 is wrong in the direction
that still plays f louder than p, where -0.69 inverts the dynamics.

Next, and it needs no inference: instrument the delivered level directly - render one
note per layer, measure its band level against its `lvl`, and read the transfer the
path actually applies. The AURELIA_LOG_NOTES hook now carries `lvl`, `norm`, `lift`,
`zrms` and `zgain` per note for exactly that, and it must be read with
`Network.setCacheDisabled` or the browser serves a cached engine.js and the log comes
back in the old shape.

## The delivered-level transfer, and the prediction for it

The two lift variants give a slope of about 0.9 dB of output per dB of lift, which is
not "unrelated to the drive" as an earlier sentence of mine overstated: 20 log10(11.0 /
1.82) = 15.63 dB of drive produced 20 log10(4.004 / 0.683) = 15.36 dB of `lvl` and
about 14 dB of audio, so the path is passing roughly ninety per cent of what it is
given. That is either a fixed power law or a knee, and the two are separable.

**Prediction, committed before the sweep: the transfer is flat at 0.91 (band 0.85 to
0.95) across the level range.** Falsified if it varies with level by more than 0.05,
which would be a knee rather than a power law. Flat means the p->f ratio of 1.74 is
that compression compounding with the written dynamic, and the fix belongs upstream of
the lift; a knee means there is a locatable level at which the path stops passing what
it is given, and the compressor is not the candidate because it has not been touched.

The instrument: one cello note at C3 per level, eight levels from amp 0.30 to 1.00,
three seconds apart so each sits in its own window, rendered in one pass with
`AURELIA_SLICES=1` and the log on. For each note, the delivered band level from the
audio against the `lvl` the log recorded for it, plotted as dB out against dB in.

## The transfer sweep: a knee that four controls did not find

Eight cello notes at C3, one per level from amp 0.30 to 1.00, six seconds apart, dry,
one slice, each measured in a band round its own fundamental and compared with the
`lvl` the log recorded for it:

| amp | lvl | dB in | dB out |
| --- | --- | --- | --- |
| 0.30 | 0.1899 | -14.43 | 37.6 |
| 0.40 | 0.2532 | -11.93 | 38.7 |
| 0.50 | 0.3165 | -9.99 | 41.3 |
| 0.60 | 0.3798 | -8.41 | 44.2 |
| 0.70 | 0.3018 | -10.41 | 47.4 |
| 0.80 | 0.3449 | -9.25 | 47.7 |
| 0.90 | 0.3880 | -8.22 | 46.1 |
| 1.00 | 0.4311 | -7.31 | 48.2 |

**The prediction was a flat 0.91 (band 0.85 to 0.95). It is falsified.** The soft
layer passes 1.10 dB per dB and the loud layer passes 0.08 - flat to within its own
noise across 3.1 dB of `lvl`. So the transfer is not one number and there is a knee,
exactly at the layer switch.

**Four controls, and the knee survived all four.** The export limiter switched off
(`AURELIA_EXPORT_NOLIM`): 1.101 and 0.076 against 1.096 and 0.075 - identical, so it is
not the delivery stage. The master compressor bypassed (`AURELIA_NOCOMP`): 1.097 and
0.131 - a tenth of a dB per dB of difference, so it is not the compressor. The voicing
lowpass bypassed (`AURELIA_NOVOICE`): the probe's p->f ratio was identical to the digit.
The hall removed (`AURELIA_DRY`): the knee is present dry.

So the flattening is inside the sampler's own level path, or it is in the measurement.
The measurement is the cheaper of the two to exclude and the likelier: the loud layer
plays zone pitch 46.987 at rate 1.058, which puts its fundamental at 138.4 Hz, and the
band is computed from the WRITTEN pitch (130.81 Hz) plus or minus a semitone - 123.5 to
138.6 Hz - so the loud layer's fundamental sits against the top edge of its own band.
The soft layer's zone is 47.006, nearly the same, but the point stands that a band read
from the written pitch and not the sounding one is a check that can be right for one
layer and wrong for the other.

Next instrument, and it needs no band at all: render the loud layer at two `lvl` values
and compare the raw peak amplitude of the buffer. A peak cannot be mis-centred by a
zone's transposition.

## The peak test, prediction committed before it

A band read from the written pitch can be right for one layer and wrong for the other,
so the next instrument uses no band: four cello notes at C3, dry, no compressor, no
export peak control, one slice - amp 0.40 and 0.55 (soft layer) and 0.75 and 0.95 (loud
layer) - and the raw peak amplitude of each note's own window.

**Prediction: the peaks scale with `lvl` in both layers, within 0.1 dB of the ratio of
their lvls.** The level path is a gain multiply and nothing in it is nonlinear once the
compressor, the limiter, the lowpass and the hall are out, so the code should be linear
and the flat loud layer should turn out to be my band.

Falsified if the loud layer's peaks are equal while the soft layer's scale, which would
be a real clamp in the sampler's level path and locatable by bisection from there. And
if both are flat, the peak instrument is insensitive and the answer is a third method,
not a conclusion.

## The peak test clears the code of the clamp and finds a different anomaly

Four cello notes at C3, dry, no compressor, no export peak control, one slice, peak
amplitude in each note's own window:

| amp | lvl | peak | dB peak |
| --- | --- | --- | --- |
| 0.40 | 0.2532 | 842 | 58.51 |
| 0.55 | 0.3482 | 1182 | 61.45 |
| 0.75 | 0.3233 | 931 | 59.38 |
| 0.95 | 0.4096 | 1726 | 64.74 |

Soft layer: +2.77 dB of lvl gives +2.94 dB of peak, a transfer of 1.06. Loud layer:
+2.05 dB of lvl gives +5.35 dB of peak, a transfer of 2.61.

**So the loud layer is not flat, and the band instrument was the fault** - which is what
the prediction's first branch implied should happen if the code were linear. But the
prediction also said the peaks should scale within 0.1 dB of the lvl ratio in BOTH
layers, and the loud layer's 2.61 is not that either. So the prediction is falsified in
its second clause, and the loud layer has an anomaly of its own that is not a clamp: its
peak rises faster than the gain it is given.

Nothing here supports a conclusion yet. What the run does establish is narrower and
useful: the flat loud layer in the sweep was a band-measurement artefact (a band centred
on the written pitch where the layer sounds against its ceiling), the sampler is not
clamping, and a peak-based instrument on this material is itself unstable enough that a
2.61 transfer needs explaining before any of the ratios built on band levels are read as
properties of the code rather than of the tool.

The next instrument should measure one note at a time in a render of its own - one note
per render, same zone, two lvls - so that no window, tail, band or neighbouring note can
contribute. That is four small renders instead of one, and it removes every degree of
freedom this one still had.

## The zone log refutes the sample-switch explanation, so the 2.61 is real

Both notes of each pair select the identical sample - same zone pitch, same zone
velocity, same recorded RMS - so the loud layer's 2.61 is not a layer switch doing its
job. From the same run's log:

| amp | zone pitch | zone vel | zone rms | lvl |
| --- | --- | --- | --- | --- |
| 0.40 | 47.006 | 1 | 0.02348 | 0.2532 |
| 0.55 | 47.006 | 1 | 0.02348 | 0.3482 |
| 0.75 | 46.987 | 3 | 0.17718 | 0.3233 |
| 0.95 | 46.987 | 3 | 0.17718 | 0.4096 |

Same sample, linear gain, and the peak moves 5.35 dB for 2.05 dB of gain in the loud pair
while the soft pair moves 2.94 for 2.77. Two notes, one sample, one gain parameter, two
different transfer ratios. That is a real anomaly in the gain path, not a measurement
artefact of layer selection, and the single-sample-per-render instrument is now the right
next step because the four-notes-in-one-render setup is the only remaining difference
between the two pairs.

## The order swap, prediction committed before it

The four notes that produced 1.06 and 2.61 had the loud pair at t=12 and t=18 and the
soft pair at t=0 and t=6, so layer and position were confounded. The same four notes with
the loud pair FIRST:

**Prediction: the anomaly follows the loud PAIR.** The loud pair at t=0 and t=6 still
reads near 2.6 and the soft pair at t=12 and t=18 still reads near 1.06. Falsified if the
anomaly follows the position instead (the notes at t=12 and t=18 show it whatever their
layer, which would point at the render's schedule or gain automation and would matter for
every render, not just this measurement), or if it disappears (the two pairs interact,
which is a third answer and the one that would matter for a real score).

## The anomaly follows the position, not the layer

The same four notes with the loud pair first:

| amp | lvl | peak | dB |
| --- | --- | --- | --- |
| 0.75 (t=0) | 0.3233 | 1033 | 60.28 |
| 0.95 (t=6) | 0.4096 | 1358 | 62.65 |
| 0.40 (t=12) | 0.2532 | 677 | 56.61 |
| 0.55 (t=18) | 0.3482 | 1042 | 60.36 |

Loud pair at t=0 and t=6: 2.05 dB of lvl gives 2.38 dB of peak, transfer 1.16 - where
the same pair read 2.61 when it sat at t=12 and t=18. Soft pair at t=12 and t=18: 2.77
gives 3.75, transfer 1.35 - where it read 1.06 at t=0 and t=6.

**The prediction was that the anomaly follows the pair. It follows the position.** The
pair that read 2.61 in the second half reads 1.16 in the first, and the pair that read
1.06 in the first half reads 1.35 in the second. So the inflated transfer is a property
of where a note sits in the render, not of which sample it plays - which means it applies
to every note in every render, and to every band-level ratio this lane has measured.

Both transfers are now above 1, and both are larger later in the buffer. That is the
signature of something cumulative in the render rather than a per-note stage: the
compressor and the export peak control are both switched off in these runs, the hall is
off, and the level path is a gain multiply, so the next instrument is one note per
render - where position cannot matter - and the difference between that and this run is
then exactly "having earlier notes in the buffer".

## One note per render, at two positions in the same length of buffer

Four renders, each holding exactly one note: amp 0.75 and 0.95 at t=0, and the same two
at t=18, every render 24 s long so the buffer length is identical and only the position
differs. Dry, no compressor, no export peak control, one slice.

**Prediction: both pairs read 1.0 within 0.1 dB.** With one note in the buffer there are
no preceding notes, so if the inflation needs them it cannot appear; buffer length is held
equal so time alone cannot explain a difference either.

Falsified if the t=18 pair reads above 1 while the t=0 pair does not (the effect is time
in the buffer, which points at a render-level stage rather than anything note-shaped), or
if the t=0 pair reads above 1 (the effect is in the note's own construction and position
was a red herring).

## One note alone is exactly linear, so the inflation was the neighbouring notes

Four renders, one note each, every buffer 24 s long:

| note | lvl | peak | dB |
| --- | --- | --- | --- |
| amp 0.75 at t=0 | 0.3233 | 1032.5 | 60.28 |
| amp 0.95 at t=0 | 0.4096 | 1307.5 | 62.33 |
| amp 0.75 at t=18 | 0.3233 | 1032.5 | 60.28 |
| amp 0.95 at t=18 | 0.4096 | 1307.5 | 62.33 |

Transfer 1.00 at both positions, and the peaks are identical to the digit between the two
positions. **The prediction is confirmed: with one note in the buffer the gain path is
exactly linear and position is irrelevant.** So the 1.16 to 2.61 spread was neither the
layer nor the position but the presence of the other notes.

The size of the effect is visible in the same numbers: the amp 0.95 note peaks at 1307.5
alone and at 1726 in the four-note render, +2.4 dB. A later note's window is being
inflated by what precedes it - the previous note's release and the sample's own tail
inside the measurement window - and because the inflation is a fixed addition rather than
a proportional one, it changes the ratio between two notes far more than it changes
either note. That is the whole mechanism, and it is in the measurement.

**What that means for every ratio this lane has quoted tonight.** The probe's 1.74 was
measured on seventeen notes three seconds apart, so every note after the first had
neighbours inside its window; the Lacrimosa's 1.34 and 1.25 likewise. Those numbers are
not wrong about the renders they measured - a listener does hear those tails - but they
are not a property of the sampler's dynamic response, which is what they were quoted as.
The clean measurement is one note per render.

## The solo cell ratio needs the export anchor controlled, and the first attempt does not

One note per render at C3 for p, mf and f, each alone:

| note | lvl | band level | peak |
| --- | --- | --- | --- |
| p | 0.2659 | 6.53 | 0 |
| mf | 0.2845 | 22.86 | 0 |
| f | 0.3535 | 28.41 | 0 |

p->f reads +12.78 dB against +5.81 written, ratio 2.20, and mf->f reads exactly +1.89
against +1.89, ratio 1.00. Neither number is usable, and the reason is a defect in this
design rather than in the sampler: **each render is normalised independently.** `Engine.wav`
applies the export anchor to whatever it is given, so a file holding one quiet note is
boosted to the target RMS and a file holding one loud note is not, and comparing levels
across two such files compares the anchor's decisions rather than the notes.

The peak column reading 0 for every file is the same defect showing twice: the exported
files are a couple of seconds long (the encoder trims at the last non-zero sample), and a
window two seconds from the start is past the end of most of them.

So the solo cell ratio needs a design where every note being compared shares one anchor:
either one render holding the cells far enough apart that no tail reaches a neighbour's
window, or the anchor switched off so each file keeps its own scale. The first is
preferable because it also measures what a listener hears, and the spacing is the number
to solve for - which is the same "how far back does the effect reach" question the
neighbour finding left open.

This is the fourth instrument in this unit whose first design was wrong, and all four were
wrong in the instrument rather than in the code. The one result that has survived every
control is the important one: the sampler's gain path is exactly linear in `lvl`, measured
to the digit, at two positions in a buffer.

## Is the neighbour's contribution a fixed amplitude or a gain? One file, two positions

Cross-file comparison is poisoned by the export anchor, so the test goes inside one
render: the same note twice - once at t=0 with nothing before it, once at t=18 with a loud
neighbour at t=12 - and the difference between the two peaks is the neighbour's
contribution, in linear amplitude, with one anchor for the whole file.

**Prediction: the added amplitude is the same for a quiet note and a loud one, within 10%.**
That is what a fixed addition means, and it is the model the previous section proposed. If
the added amplitude scales with the note, the neighbour is contributing a gain and the
mechanism is different, which would change what the spacing sweep is chasing.

## The neighbour contributes nothing; the jitter was the note's own seed

The same note twice in one file, once at t=0 with nothing before it and once at t=18
after a loud neighbour at t=12, every render dry with no compressor and no export peak
control. First run, with a different `_rid` on each of the two target notes:

| note | peak alone | peak after neighbour | difference |
| --- | --- | --- | --- |
| quiet (amp 0.40) | 0.0257 | 0.0207 | -1.90 dB |
| loud (amp 0.82) | 0.0345 | 0.0311 | -0.89 dB |

Second run, with the two target notes sharing one `_rid`:

| note | peak alone | peak after neighbour | difference |
| --- | --- | --- | --- |
| quiet | 0.02571 | 0.02571 | 0.00 dB |
| loud | 0.03445 | 0.03445 | 0.00 dB |

**The neighbour contributes nothing at all, to the last digit.** And the first run's
-1.90 and -0.89 dB were the difference between two different humanisation seeds on the
same note.

That is the mechanism this whole unit was chasing, and it was never the layer, the
position, the band, the compressor, the limiter, the lowpass or the hall. Every note the
sampler builds takes its section-voice gains (`rnd(.78, 1.12)`), its start offsets
(`rnd(0, .022)`) and its detune from a generator seeded by that note's own id, so **the
same written note differs from itself by up to about 2 dB depending on its seed** - which
is the same size as the dynamic differences being measured, and larger than most of them.

Everything in this unit that compared two notes with different seeds was measuring that.
The probe's 1.74, the Lacrimosa's 1.34 and 1.25, the sweep's 1.10 and 0.08: all of them
are ratios between notes whose jitter was independent, and 1.9 dB of per-note jitter is
enough to produce any of those numbers.

**The measurement that stands is the one that held the seed:** one note alone is exactly
linear in `lvl` (transfer 1.00, peaks identical to the digit at two positions), and the
neighbour contributes exactly zero. The instrument that would measure the dynamics
correctly has to hold the seed fixed or average over enough notes for the jitter to
average out - and the median over 13248 matched pairs in the Lacrimosa is the second kind,
which is why that number is the least contaminated of the set even though it is the one
taken from a mix.

## Seed jitter against the dynamic steps, prediction committed before the run

The neighbour contributes zero in a dry render, so the same written note can be repeated in
one file with a different seed each time and each copy measured on its own.

**Prediction: twelve seeds of one written note (cellos, C3, amp 0.42) span 1.5 to 2.0 dB
peak to peak.** The single voice's gain is `rnd(.78, 1.12)`, which is 3.14 dB of range on
its own, and three section voices sum incoherently so the note-level spread should be
narrower than that bound - hence 1.5 to 2.0 rather than 3.14.

The number it will be compared against: the smallest step in `levelOf` is p to mp,
20 log10(0.54 / 0.42) = 2.19 dB. If the jitter's spread is comparable to that, a p note
with an unlucky seed can be louder than an mp note with a lucky one, and the markings stop
being reliably distinguishable. The bar to judge against is a third of the smallest step,
0.73 dB peak to peak; the range needed to reach it follows from whatever the run measures.

## The seed jitter is 5.02 dB, more than twice the smallest dynamic step

Twelve seeds of one written note (cellos, C3, amp 0.42), each alone in a dry render with
no compressor and no export peak control, peak measured per note:

| seed | peak | dB |
| --- | --- | --- |
| 0 | 0.02701 | -31.37 |
| 1 | 0.02754 | -31.20 |
| 2 | 0.02168 | -33.28 |
| 3 | 0.02428 | -32.30 |
| 4 | 0.01862 | -34.60 |
| 5 | 0.02699 | -31.38 |
| 6 | 0.02266 | -32.90 |
| 7 | 0.02267 | -32.89 |
| 8 | 0.02579 | -31.77 |
| 9 | 0.02000 | -33.98 |
| 10 | 0.02989 | -30.49 |
| 11 | 0.01677 | -35.51 |

**Spread 5.02 dB peak to peak, sd 1.45 dB, p5 to p95 4.13 dB.** The prediction was 1.5 to
2.0 dB, so it is falsified by a factor of two and a half.

The smallest step in `levelOf` is p to mp at 2.18 dB. So **the jitter on one written note
is 2.3 times the smallest dynamic step it has to distinguish**: a p note with an unlucky
seed is louder than an mp note with a lucky one, and with 3.93 dB to mf it can reach that
too. The markings are not reliably distinguishable, which is the product consequence of
the instrument finding.

**And the spread exceeds the single-voice gain bound, so the gain is not the main term.**
`rnd(.78, 1.12)` is 3.14 dB of range on one voice; three voices with independent gains
summing incoherently should give a note-level sd near 0.5 dB, not 1.45. The excess is the
other two randoms: the start offset `rnd(0, .022)` and the detune, which make three copies
of the same sample beat against each other, and beating moves a peak by more than a gain
does.

So the next measurement has to separate the three, and the honest proposal is to hold the
gain fixed and vary only the offsets, then the reverse. Until that is measured, the width
to narrow is not known: if the beating dominates, narrowing `rnd(.78, 1.12)` would fix a
small part of a large problem and leave the markings unreliable.

## Correction: the instrumental section has no gain jitter at all

Reading the code again before the separation runs: `sampleNote`'s only randoms are the
detune `rnd(-6, 6) / 1200` and the start offset `rnd(0, .022)` for the desk-mates; the
level is `lvl * (v ? .55 : 1) / sqrt(...)`, with no draw in it. The `rnd(.78, 1.12)` I
attributed to the section is the choir's per-singer gain, in `choirNote`.

So the 5.02 dB spread on twelve seeds of one cello note is not gain jitter at all: it is
the offset and the detune, and the beating they produce. That makes the shared-voice arm
the decisive one rather than the gain-narrowing arm, and it means the fix, if the spread
collapses, is to randomise the note as a unit rather than each voice within it.

## Shared-voice arm, prediction committed before the run

`AURELIA_VOICE_SHARED=1` draws one offset and one detune per note and gives them to every
desk-mate, so the note is randomised as a unit instead of each voice within it.

**Prediction: the twelve-seed spread collapses from 5.02 dB to under 1.0 dB peak to peak
(band 0.0 to 1.0).** The only per-note random left after that is the first voice's 8 ms
offset, which should move a 1.5 s note's peak very little. Falsified if the spread stays
above 1.0 dB, which would mean the beating is not what the offset and detune are doing and
the mechanism is something else again.

## The shared-voice arm is falsified, and the RMS spread is as large as the peak spread

Twelve seeds of one written note, the same render twice:

| arm | peak spread | peak sd | RMS spread | RMS sd |
| --- | --- | --- | --- | --- |
| baseline (independent desk-mates) | 5.02 dB | 1.49 | 4.58 dB | 1.32 |
| shared offset and detune per note | 5.25 dB | 1.77 | 6.67 dB | 1.77 |

**The prediction was that the spread would collapse to under 1.0 dB. It did not move.**
So the beating produced by giving each desk-mate its own offset and detune is not the
source of the per-seed variation - and with the shared flag the three voices are given the
same rate and the same start, so whatever varies is not the desk-mates at all.

**And the RMS spread is nearly as large as the peak spread** (4.58 against 5.02 in the
baseline), so this is not a peak statistic artefact: the note's energy moves by four and a
half dB from seed to seed, not just its crest.

That leaves the level itself varying with the seed, which the code I have read does not do
- `vlvl` has no draw in it for instruments - so the next step is not another arm but a log
of what each voice actually received: `rate`, `vt`, `vlvl` and the zone, for two seeds,
printed rather than inferred. Every mechanism this unit has named from reading the code has
been wrong, and the ones that were right came from a log.

## The beating hypothesis was right; the shared arm was a bad test

The RNG log settles where the variation comes from: one written note makes exactly five
random draws - two detunes and three start offsets - and two seeds differ only in those five
numbers. Their RMS differs by 1.7 dB (0.02207 against 0.01812) with peaks 0.1595 and 0.1434.

Five numbers that only move a rate by +-6 cents and a start by up to 22 ms cannot change a
note's energy directly. They change it by making three copies of one sample beat: at
near-identical rates the sum swings between three times one voice and close to nothing, and
the RMS over a short window depends on where the beat lands.

**And that is why the earlier shared arm failed to collapse the spread - it was not a test of
the hypothesis.** It gave voices 1 and 2 a shared detune while voice 0 kept rate exactly, so
two distinct rates remained and the note still beat. The corrected hook applies the shared
detune and offset to every voice including the first, so all three copies are identical and
there is nothing to beat.

## The mechanism, confirmed: a detuned desk-mate beating against an exact-rate principal

Twelve seeds of one written note, four arms, peak and RMS spread:

| arm | peak p-p | RMS p-p |
| --- | --- | --- |
| baseline (independent desk-mates) | 5.02 dB | 4.58 dB |
| voices 1 and 2 share one detune and offset | 5.25 dB | 6.67 dB |
| all voices share the offset only | 5.48 dB | 4.25 dB |
| all voices share the detune and offset | **0.00 dB** | **0.18 dB** |

**The prediction (under 1.0 dB when the note is randomised as a unit) is confirmed at 0.00
and 0.18.** And the middle two arms say what the cause is not: sharing the offset alone
changes nothing, and sharing a detune between voices 1 and 2 while voice 0 keeps its exact
rate changes nothing either. Only making all three voices identical removes the spread.

So the variance comes from the existence of a detuned copy beating against an exact-rate
principal, which is exactly what the section code does: voice 0 is at rate 1 and the desk-
mates are at +-6 cents. At C3 that is a beat of about 0.45 Hz, a period of 2.2 s, longer
than the 1.5 s note - so a listener, and any window measurement, hears a slice of a beat
rather than a settled pitch, and where the slice lands decides the level by up to 5 dB.

**That is the whole of it.** The sampler's gain path is exactly linear, a neighbouring note
contributes exactly zero, and the level instability that makes a p note able to out-loud an
mf is the beat between the principal and its own desk-mates.

The fix is a sound decision, not a measurement one, and there are three routes: give every
voice the same detune (removes the beat, and the section width with it), narrow the detune so
the beat is fast enough to average within a note, or compensate the note's gain by the sum it
actually produces. The first is measured at 0.18 dB; the other two are unmeasured and each
costs something musically.

## The fix works, the lift was a defect, and two instruments now disagree

**Fixed detune and offset (the decision).** Desk-mates now take `DETS = [-4, 0, 4]` cents and
`OFFS = [0, 3, 6]` ms by voice index instead of a fresh draw per note. Twelve seeds of one
written note now render **identical to the digit** - RMS 0.022866 and peak 0.20721 twelve
times - against 5.02 dB peak and 4.58 dB RMS of spread before. The seed no longer touches
anything that affects level, and the section keeps three distinct rates.

**The layer lift at 2000e62 was a defect and is withdrawn.** Five velocity layers of one
written note at a fixed seed, C3:

| dynamic | amp | with the lift | without it |
| --- | --- | --- | --- |
| p | 0.42 | 0.022866 | 0.015572 |
| mp | 0.54 | 0.029397 | 0.020020 |
| mf | 0.66 | 0.022039 | 0.022039 |
| f | 0.82 | 0.027377 | 0.027377 |
| ff | 0.94 | 0.031381 | 0.031381 |

With the lift the ordering is not monotonic - **p delivers more level than mf** - because the
lift gives the soft layers 1.47x and the loud layer 1.0x, so crossing the layer switch drops
3.4 dB. Without it the layers are monotonic and deliver 2.18, 3.02, 4.90 and 6.08 dB from p
against written steps of 2.18, 3.93, 5.81 and 7.00: ratios of 1.00, 0.77, 0.84 and 0.87.

So the sampler's dynamics were close to right before the lift, the lift broke the ordering to
narrow a span, and the span it narrowed was being measured with a jitter it had nothing to do
with. Both changes are now in: fixed section detune, lift withdrawn.

**And the two instruments disagree.** The same build gives p->f as 4.90 dB (ratio 0.84) for
one note alone and 14.33 dB (ratio 2.47) on the seventeen-note probe, both dry with no
compressor. One of them is contaminated and it is not the one that has passed every control;
the single-note instrument is the one to trust, and the probe's ratio is measuring something
about its own window or its own file. That is the first thing to resolve next, because every
band-level ratio in this file was taken with the probe-style instrument.

## The probe's p and f notes are in different zones, so its ratio is not a dynamics measurement

Zone log for the seventeen probe notes:

| note | amp | zone pitch | zone vel | zone rms |
| --- | --- | --- | --- | --- |
| C2 p | 0.426 | 35.995 | 1 | 0.00903 |
| C3 p | 0.408 | 47.006 | 1 | 0.02348 |
| C4 p | 0.423 | 59.995 | 1 | 0.01431 |
| C2 f | 0.826 | 36.014 | 3 | 0.09935 |
| C3 f | 0.800 | 46.987 | 3 | 0.17718 |
| C4 f | 0.808 | 59.957 | 3 | 0.11421 |

The p notes play the soft layer and the f notes the loud one, and the recorded RMS differs by
a factor of ten - 20 dB. **So the probe's p->f comparison is a sample change plus a velocity
change, not a dynamics measurement**, and every band-level ratio taken with that instrument
(1.74, 1.34, 1.25, 2.47) is measuring zones as much as dynamics.

**But the zone boundary alone does not explain the factor of three**, and this has to be said
because it would otherwise be over-claimed: the single-note five-layer test crosses the same
boundary between mp and mf and shows no step there - 0.020020 to 0.022039, +0.82 dB. So the
probe's 14.33 dB is the zone difference plus something else in how the probe measures, and the
instrument that cannot be fooled - one note, one zone, one file - is the one that stands.

State of the sampler's dynamics on the current build: monotonic across p, mp, mf, f, ff and
delivering 2.18, 3.02, 4.90 and 6.08 dB from p against written steps of 2.18, 3.93, 5.81 and
7.00, ratios 1.00, 0.77, 0.84 and 0.87.

## Prediction: the score-scale instrument - five layers at three pitches

The probe is retired as a dynamics instrument because its denominator was never controlled.
The question it was meant to answer - does the level a written dynamic produces read the same
across the range - is a real one and gets its own instrument, built the way the one that works
is built.

**Instrument.** One written note alone in a dry render, no compressor, one seed, whole-buffer
RMS and peak at 44.1 kHz over a three-second buffer; five written dynamics (p 0.42, mp 0.54,
mf 0.66, f 0.82, ff 0.94) at each of C2 (MIDI 36), C3 (48) and C4 (60). **Ratios are computed
within each pitch and never across pitches.** Written steps from p are 2.18, 3.93, 5.81 and
7.00 dB. A zone log is taken on every render.

**Committed before the run:**

1. Monotonic at all three pitches: p < mp < mf < f < ff in delivered RMS, at each pitch.
2. Cumulative p->f ratio in 0.75 to 1.00 at each pitch - a delivered span of 4.4 to 5.8 dB
   against 5.81 written - the same band C3 already reads at 0.84.
3. The three pitches agree with each other to within 0.10 in that ratio.
4. The zone log shows which recorded layer each dynamic selects at each pitch.

Point 3 is the one that can fail interestingly. The C3 shortfall is attributed to the recorded
layer amplitudes of that pitch group, and every pitch group has its own samples - so if the
shortfall is a property of the sample set it should be nearly the same at all three pitches.
If it is a property of register instead - the amp-dependent lowpass cuts differently at C2 than
at C4 - it should differ a lot with pitch.

**What would refute "about 85 per cent of the written span"**: any pitch non-monotonic, or any
pitch outside 0.75 to 1.00. What would qualify it rather than refute it: a spread wider than
0.10 across the three pitches, which would make the sentence true at C3 and untrue in general.

## The score-scale measurement: the span is not 85 per cent, the layer boundary is the whole defect

Five written dynamics at three pitches, one note alone per render, dry, no compressor, one seed,
whole-buffer RMS at 44.1 kHz, ratios within each pitch only. Committed prediction at 5f2ce77.

| pitch | p | mp | mf | f | ff | monotonic | p->f ratio |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C2 (36) | 0.015957 | 0.020515 | 0.022225 | 0.027605 | 0.031640 | yes | **0.819** |
| C3 (48) | 0.015572 | 0.020020 | 0.022039 | 0.027377 | 0.031381 | yes | **0.843** |
| C4 (60) | 0.014935 | 0.019194 | 0.018570 | 0.023059 | 0.026424 | **no** | **0.649** |

Written steps from p are 2.183, 3.926, 5.811 and 6.998 dB.

**The prediction is refuted at C4 and qualified everywhere.** C4 is not monotonic - mf delivers
less than mp, 0.018570 against 0.019194 - and its p->f ratio of 0.649 sits outside the predicted
0.75 to 1.00 band. The spread across the three pitches is 0.194, nearly double the 0.10 the
prediction allowed, so **"about 85 per cent of the written span" is a C3 statement, not a general
one**, and it is now qualified in the record rather than repeated.

**But the span was never the right thing to look at, and the step table says why.** Delivered
step against written step, at each pitch:

| step | written | C2 | C3 | C4 |
| --- | --- | --- | --- | --- |
| p -> mp | 2.183 | 2.182 (1.000) | 2.182 (1.000) | 2.179 (0.998) |
| mp -> mf | 1.743 | 0.695 (**0.399**) | 0.835 (**0.479**) | -0.287 (**-0.165**) |
| mf -> f | 1.885 | 1.883 (0.999) | 1.884 (0.999) | 1.881 (0.997) |
| f -> ff | 1.186 | 1.185 (0.999) | 1.186 (0.999) | 1.183 (0.997) |

Every step except mp -> mf delivers the written interval to within four tenths of one per cent,
at all three pitches. **The entire defect is the mp -> mf step, which is the recorded-layer
boundary**, and it is the only step that moves from zone velocity 1 to zone velocity 3.

**And the delivery is exactly linear in lvl inside a layer.** Delivered RMS per unit lvl:

| pitch | soft layer (zvel 1) | loud layer (zvel 3) | offset |
| --- | --- | --- | --- |
| C2 | 0.04334 | 0.03840 | -1.05 dB |
| C3 | 0.08600 | 0.07745 | -0.91 dB |
| C4 | 0.06194 | 0.04900 | -2.03 dB |

Constant to four decimal places inside each layer at each pitch - so the gain path is exactly
linear in lvl, and the layer boundary is a pure per-layer offset of 1.05, 0.91 and 2.03 dB that
grows with pitch. Written asks for +1.74 dB across that boundary; delivered is 1.74 minus the
offset, which is 0.70 at C2, 0.84 at C3, and -0.29 at C4.

**The cause is in the normalisation, and the zone log shows it.** `norm` is one scalar per pitch
group - 0.9227 at C2, 0.4538 at C3, 0.6042 at C4 - so it is identical for every layer of that
pitch and cannot correct a relationship between two layers inside the group. Every note at a
pitch gets the same divisor whatever layer it plays from.

The zone log at all three pitches: p and mp select zone velocity 1 (zone rms 0.00903, 0.02348,
0.01431 at C2, C3, C4); mf, f and ff select zone velocity 3 (0.09935, 0.17718, 0.11421).

**So the fix is a per (pitch group, layer) normalisation** - each layer normalised by its own
delivered efficiency against one common reference, instead of the whole pitch group by one
scalar. That is the same defect shape as the withdrawn lift: a divisor drawn from a wider
population than the thing being divided.

Predicted before the edit, to be measured after it: the mp -> mf step returns to 1.74 dB at all
three pitches (ratio 0.95 to 1.05), C4 becomes monotonic, and the p->f ratio lands in 0.95 to
1.00 at all three pitches. If the offsets above are right, the correction is 1.05, 0.91 and
2.03 dB of lift on the loud layer at C2, C3 and C4 respectively - and the note that a per-layer
lift is precisely the edit that reordered the layers last time is why the monotonicity check runs
first and the five layers are re-measured at all three pitches, not just C3.

## The per-layer divisor, measured from the audio: the boundary step lands at all three pitches

**The edit.** The engine's divisor was one scalar per pitch group, which cannot correct a
relationship between two layers inside the group. It now multiplies that group scalar by a
per-layer factor taken from a table measured from the sample files themselves -
`samples/<set>.levels.json`, generated by `tools/measure/gen-layer-levels.js`, which renders every
zone once through the engine's own voice path and records the delivered level per unit of lvl.
Nothing is hardcoded: the table carries the sha256 of the mp3 it was measured from, the engine
throws if the hash does not match, and it throws if the table does not cover every zone of the
set. The group scalar is kept as the absolute anchor and it is taken from the same zone as before
(the loudest recorded layer), so the loud layers keep their absolute level and the soft layers
move to them.

**The prediction (committed at 5f2ce77) holds on the instrument it was written for.** Five
written dynamics at three pitches, one note alone, dry, no compressor, ratios within pitch:

| step | written | C2 before | C2 after | C3 before | C3 after | C4 before | C4 after |
| --- | --- | --- | --- | --- | --- | --- | --- |
| p -> mp | 2.183 | 2.182 | 2.182 | 2.182 | 2.182 | 2.179 | 2.179 |
| mp -> mf | 1.743 | 0.695 | **1.745** | 0.835 | **1.674** | -0.287 | **1.747** |
| mf -> f | 1.885 | 1.883 | 1.883 | 1.884 | 1.884 | 1.881 | 1.881 |
| f -> ff | 1.186 | 1.185 | 1.185 | 1.186 | 1.186 | 1.183 | 1.183 |
| monotonic | - | yes | yes | yes | yes | **no** | **yes** |
| p->f ratio | 1.000 | 0.819 | **1.000** | 0.843 | **0.988** | 0.649 | **0.999** |

The boundary step now reads 1.745, 1.674 and 1.747 dB against 1.743 written - ratios 1.001, 0.960
and 1.003, inside the predicted 0.95 to 1.05 - C4 is monotonic for the first time, and the p->f
ratio is 0.988 to 1.000 at all three pitches against the predicted 0.95 to 1.00. The soft layers
came down by 1.05, 0.84 and 2.03 dB to meet the loud ones, which are unchanged.

**What the tables correct across the corpus.** 299 zones in 14 sets, 134 pitch groups with more
than one layer. 33 of those gaps are larger than 3 dB and the largest is 9.93 dB (violas, zone
61.995, whose soft layer is 12.9 dB quieter than its loud one after the recorded gain). One zone
is affected by the engine's 2.5 divisor clamp: violins zone 59.022 needs 2.64 and gets 2.5, so it
stays 0.5 dB short - the engine warns when that happens rather than clipping it silently.

**And the residual, measured rather than assumed.** A spot check of the same five-layer step on
three other sets at two pitches each:

| cell | mp -> mf step | written | zones played |
| --- | --- | --- | --- |
| violins 72 | 1.753 | 1.743 | 71.99 / 71.95 |
| violas 72 | 1.767 | 1.743 | 73.98 / 71.99 |
| flute 60 | 1.744 | 1.743 | 59.95 / 60.05 |
| flute 72 | 1.743 | 1.743 | 71.99 / 71.99 |
| violas 60 | 1.205 | 1.743 | 59.01 / 58.96 |
| violins 60 | **2.638** | 1.743 | 59.02 / 58.94 |

Four of six land, two do not, and a pitch sweep on those two sets says why: the delivered
efficiency is not a property of the zone alone, it depends on how far the written pitch sits from
the zone's recorded pitch, because the sample is resampled and its decay and loop shorten with
the rate. Sweeping the same five layers over five written pitches around one zone:

| written pitch | violins mp -> mf | violas mp -> mf |
| --- | --- | --- |
| zone - 2 | 1.754 | - |
| zone - 1 | 2.383 | 1.607 |
| zone (own pitch) | 2.229 | **1.749** |
| zone + 1 | 2.638 | 1.018 |
| zone + 2 | 3.038 | 1.799 |

The error grows with the size of the correction it multiplies - violins carries an 8 dB layer gap
and shows the largest error - and at violins pitch 58 the two layers are not even the same pitch
group: the soft layer plays zone 56.99 while the loud layer plays 58.94, two semitones apart,
because `pickZone`'s velocity penalty sends a p note to the nearest soft zone rather than to the
soft layer of the pitch it is written at.

**So the honest state is: the layer boundary is fixed where both layers come from the same pitch
group at that group's own pitch, and the residual is a rate-dependent efficiency the table cannot
hold because it is one scalar per zone.** Worst measured residual 1.3 dB, on violins one semitone
off its zone. The obvious next unit is to make the table a small curve per zone - the same
generator measuring each zone at the written pitches it actually serves - which is more
measurements of the same quantity rather than a new mechanism.

**Not done:** the full piece has not been re-rendered since the edit, so no tutti number exists on
this build. The compressor has not been started.

## Baseline before the curve: 78 of 165 cells miss, and 69 of them are the same pitch group

The curve is scoped to the 33 pitch groups whose layer gap exceeds 3 dB, in 10 sets - the groups
where the residual can appear at all. Instrument: for each of those groups, one note alone at the
group's own written pitch with all five dynamics, and at plus and minus one and two semitones with
mp and mf only; dry, no compressor, whole-buffer RMS; the mp->mf step against the written 1.743 dB;
the zone each note actually played, logged.

**87 of 165 cells inside 0.92 to 1.09. 78 outside, and the split is the useful part: 69 of the 78
have both layers in the same pitch group and 9 have the two layers in different groups.**

Worst same-group failures: violins 82.999 written 85 reads 2.358; violas 83.039 and 86.051 written
85 both read -0.096 (mp and mf deliver the same level); violas 79.011 written 81 reads 0.030;
violins 82.999 written 81 reads 0.195.

Worst cross-group failures: cellos 56.997 written 55 reads -1.555, where mp plays zone 53.01 and
mf plays 57.01 four semitones apart; violas 49.983 written 51 reads 2.526; violins 76 written 74
reads 1.698.

**Prediction, committed before the curve is generated:**

1. The 69 same-group failures come inside 0.92 to 1.09, because the curve measures each zone at
   the written pitches it is played at and the rate-dependent efficiency is the only thing left
   between the two layers once both are corrected at the pitch actually written.
2. The 9 cross-group failures stay outside or improve only partly. The curve still corrects each
   zone at the written pitch, so it can help, but the two notes are resampled by different amounts
   and nothing in a per-zone table sees the pair. If those 9 come inside anyway, the pickZone
   defect matters less than I have been saying and the next unit is cheaper than planned.
3. The curve's two amps per layer - .52 and .78 for a soft layer, .66 and .94 for a loud one -
   agree within 0.3 dB at every (zone, written pitch). If they do not, one scalar per
   (zone, pitch) cannot represent the layer and the residual is amp-dependent, which no curve of
   this shape can hold.

## The curve: 87 to 155 of 165 cells inside tolerance, and the ten that remain are named

Every zone in a group with more than one layer - 268 zones in the 14 sets, 31 single-layer zones
keep their single value - now carries a measured curve: the zone's delivered level per unit lvl at
five written pitches around its own, which the engine interpolates in dB at the pitch actually
written. Same generator, same hash guard, same throw if a zone is uncovered.

**Result on the 165-cell instrument from the baseline above:**

| build | inside 0.92-1.09 |
| --- | --- |
| single value per zone | 87 |
| curve, groups with a layer gap over 3 dB only | 136 |
| curve, every group with more than one layer | **155** |

The prediction was that the 69 same-group failures would all come inside. **67 of them did. The
two that did not are clamp-bound, and that is the second prediction coming true from the other
side** - violins zone 59.022 needs a corrected divisor of 2.641 at its own written pitch and 2.768
a semitone above, against the engine's 2.5 clamp, so it plays 0.5 to 0.9 dB short of its
correction. That is a known, bounded shortfall in one zone of one set, and the engine warns on it
at load. The clamp is a magnitude bound - how far a divisor may be corrected - and it cannot see extent, how
many zones reach it; the zone count answers that and it is one of 165, in the violins.

**And the 3 dB scoping was wrong, in a way worth recording.** Limiting the curve to the 33 groups
with a layer gap over 3 dB assumed the rate error scales with the size of the correction it
multiplies. It does not: 20 same-group cells in SMALL-gap groups stayed outside tolerance, because
two layers of a quiet pair can still respond to resampling by different amounts. Widening the
curve to every multi-layer group took the count from 136 to 155 for about ninety seconds of
measurement. The threshold is now zero and the tool says why.

**The nine cross-group cells are all still outside, as predicted**, and they are the zone-choice
defect rather than a level defect: at violins 59.02 written 60 the soft layer plays zone 59.02 and
the loud layer plays 58.94; at cellos 56.997 written 55 the soft layer plays 53.01 and the loud
layer 57.01, four semitones apart. The curve corrects each zone at the written pitch, but the two
notes are resampled by different amounts and nothing in a per-zone table sees the pair.

**Monotonicity holds at every one of the 33 groups' own written pitches** on this build, all five
dynamics, which is the check the parent made standing after the withdrawn lift.

The third prediction, that the two amps per layer agree within 0.3 dB, held at 0.078 dB worst over
66 zones and five pitches - so a single measured value per (zone, written pitch) is enough and the
residual is not amp-dependent.

## Prediction: choose the pitch group once, then the layer inside it

The rule today scores every zone by `|zonePitch - written|` plus a 0.6 penalty for the wrong
velocity class, and takes the best. A note sitting between two recorded pitches can therefore take
its soft layer from one group and its loud layer from another: at violins written 58 the soft layer
plays zone 56.99 and the loud layer 59.02, and the mp->mf step there reads 1.288 of the written
1.743 even after the curve, because the two samples are resampled by different amounts.

**The change: pick the pitch group first - the group whose nearest member is nearest to the written
pitch - then pick the requested layer inside that group.** Fall back to the nearest zone of the
requested class only when the chosen group has no zone of that class.

**Which assignments move, derived from the zone tables before any audio is measured:** 18 of 1186
(written pitch, class) pairs across the 14 sets, 1.5 per cent, in 9 sets.

| set | written | class | today | under the change |
| --- | --- | --- | --- | --- |
| cellos | 55 | loud | 57.01 | 52.97 |
| violins | 56 | soft | 56.99 | 55.00 |
| violins | 58 | soft | 56.99 | 59.02 |
| violins | 74 | loud | 76.03 | 71.96 |
| violas | 51 | loud | 50.01 | 52.04 |
| violas | 67 | loud | 65.00 | 69.11 |
| violas | 74 | loud | 71.93 | 76.08 |
| flute | 62 | loud | 64.01 | 59.96 |
| oboe | 72 | soft | 73.99 | 69.99 |
| trumpet | 55 | loud | 56.98 | 52.95 |
| trumpet | 79 | loud | 80.98 | 76.98 |
| trombone | 38 | loud | 37.00 | 39.01 |
| basses | 39 | soft | 38.00 | 40.00 |
| basses | 43 | soft | 42.00 | 44.02 |
| basses | 47 | soft | 45.04 | 49.03 |
| bassoon | 39 | soft | 41.00 | 36.99 |
| bassoon | 43 | loud | 41.00 | 45.00 |
| bassoon | 47 | soft | 48.00 | 45.99 |

**The two cases, predicted separately.** All 18 changes are in the first case - the chosen group
HAS the requested layer, and the note was only leaving it because the other class's nearest zone
happened to sit in a neighbouring group. In the second case - the chosen group has no zone of the
requested class - the new rule falls back to exactly the old rule, so **zero assignments change
there**, and no note is made to play a class its group cannot supply.

**Predicted audio consequences, committed before the edit:**

1. The eight remaining cross-group cells come inside 0.92 to 1.09, because both layers then come
   from one group at one rate: 155 of 165 becomes 163, and the only cells still outside are the two
   clamp-bound ones at violins 59.022.
2. Monotonicity at the 33 groups' own written pitches does not change, because no assignment at a
   group's own pitch moves - the two classes are already in the same group there.
3. Cellos at written 55 gets BRIGHTER in mf, f and ff, and unchanged in p and mp. The loud layer
   moves from zone 57.01, resampled DOWN two semitones, to zone 52.97, resampled UP two semitones -
   a four-semitone swing in the resampling ratio, so the formants and the spectral centroid move up
   by roughly a quarter. Predicted spectral centroid of the mf note at written 55: up 15 to 25 per
   cent against today, and the decay shorter.
4. What a listener would notice at cellos written 55 is therefore a brighter, thinner mf note at
   that one written pitch, and - the reason to do it - the same sample behind p and f, so the
   timbre stops changing with dynamic at that pitch. If the centroid does not move, the resampling
   is not doing what I think it is and the whole premise of this unit is wrong.

## Zone choice: the group is chosen once, 162 of 165 cells inside, and the brightness prediction overshot

**The edit.** `pickZone` now finds the pitch group whose nearest member is nearest to the written
pitch, then takes the requested velocity class inside that group, falling back to the nearest zone
of that class only when the group has none. Scoring each zone on its own let a note sitting between
two groups take its soft layer from one and its loud layer from the other.

**All 18 predicted assignments moved, and only those.** Checked by rendering each of the 18
(set, written pitch, class) pairs and reading the zone that actually played: 18 of 18 as predicted,
no mismatches. No assignment at a group's own written pitch moved, so the fallback case - the group
cannot supply the requested class - moved nothing, exactly as predicted.

**The level instrument, three builds:**

| build | cells inside 0.92-1.09 (of 165) | cells whose two layers come from different groups |
| --- | --- | --- |
| baseline | 87 | 9 |
| + level curve | 155 | 9 |
| + zone choice | **162** | **0** |

Predicted 163 and measured 162, and the difference is one cell with a named cause: the change moved
violins written 58's soft layer onto zone 59.022, which is the zone the 2.5 divisor clamp binds on.
So that cell stopped being a cross-group failure and became a clamp failure. **The three cells still
outside tolerance are all that one zone, at written 58, 59 and 60**, and they are the bounded
shortfall already stated.

Monotonicity holds at all 33 groups' own written pitches, unchanged, as predicted.

**The brightness prediction was right in direction and half again too small.** Cellos written 55,
mf, measured as spectral centroid over three windows of the note body:

| | zone | centroid | RMS |
| --- | --- | --- | --- |
| today (before the change) | 57.01, resampled down 2 semitones | 504.7 Hz | 0.023479 |
| after the change | 52.97, resampled up 2 semitones | 730.0 Hz | 0.034627 |
| reference: mf at written 53, native zone | 52.97, no resampling | 656.4 Hz | 0.033065 |

Predicted a 15 to 25 per cent rise; measured **44.7 per cent**. The direction and the mechanism are
confirmed - a sample drawn two semitones the other side of the written pitch moves the centroid by
nearly half - and the size was underestimated, so the resampling colour is a bigger part of the
timbre than I assumed when I made the prediction.

**And the level moved with it, in the direction that supports the change:** the mf note at written
55 reads 0.034627, which is 0.4 dB from the native-zone reference at written 53, where before the
change it read 0.023479, 3.0 dB below its neighbour. The note is now as loud as the notes either
side of it.

**One claim in the prediction was wrong and is withdrawn:** I said p and f would share the same
sample at that pitch and the timbre would stop changing with dynamic. They do not - p plays the soft
layer at 53.01 and f the loud layer at 52.97, so the centroids are 548 and 730 Hz at the same
written pitch. What the change makes consistent is the RESAMPLING colour, not the velocity layer,
and velocity layers changing timbre is the point of them.

## Prediction: the clamp at 3.0, checked for noise before it is trusted

The 2.5 divisor clamp binds on exactly one zone - violins 59.022, soft layer - which needs 2.641 at
its own written pitch and 2.768 a semitone above. Raised to 3.0 as a named constant, above what the
measurement asks for and no further, with the load-time warning kept.

**Predicted, before the measurement:**

1. The extra gain is 20 log10(2.768 / 2.5) = 0.88 dB, so the zone's noise floor rises by 0.88 dB
   and nothing else about the zone changes.
2. The three cells still outside - violins written 58, 59 and 60 - come inside 0.92 to 1.09, taking
   the level instrument to 165 of 165.
3. The zone's signal-to-noise stays within 3 dB of the neighbouring soft zones in the same set. A
   zone that needs 8.5 dB of lift is by definition quiet, not necessarily noisy, and the correction
   is measured from the note's own energy rather than assumed.
4. Peak stays far below full scale: the note body at amp 0.42 peaks near 0.15 in this set and the
   change multiplies the gain by 1.106.

**Decision rule, committed in advance:** keep the clamp at 3.0 only if the noise floor rises by the
0.88 dB the gain predicts and the zone's SNR is within 10 dB of its neighbours. If its SNR is worse
than that, the sample is the problem, the clamp goes back to 2.5, and the three cells keep the card
line - a bounded known shortfall is better than a clean number bought with an audible floor.

## The clamp at 3.0: kept, because there is no noise floor to lift, and 165 of 165

**The noise question answered itself in a way I did not expect: these samples have no noise floor to
raise.** Measured over the last 0.6 s of a three-second dry render - well past the note and its
release - every zone reads **exactly zero**, the same for the clamp-bound zone and for four others.
The recordings are trimmed to digital silence, so a gain change lifts nothing after the note, and
inside the note noise scales with the signal, so the gain does not change the signal-to-noise at all.
The concern was well posed for a sample set that carries a noise floor; this one does not.

**What the check can still say, and does.** A harmonic-to-noise ratio on the note body - peak
magnitude against the median of 300 log-spaced bins, one 4096-sample window at 0.2 s, every zone
rendered identically:

| zone | norm | HNR | peak |
| --- | --- | --- | --- |
| violins 59.022, soft (the clamp zone) | 2.641 | 38.6 dB | 0.353 |
| violins 56.99, soft | 1.406 | 35.4 dB | 0.386 |
| violins 61.99, soft | 1.283 | 42.9 dB | 0.261 |
| violins 65.98, soft | 1.931 | 34.1 dB | 0.350 |
| violins 69.00, soft | 1.473 | 60.4 dB | 0.289 |
| violins 72.01, soft | 0.564 | 49.3 dB | 0.184 |
| violins 58.936, loud, same group | 1.042 | 48.1 dB | 0.629 |

The clamp zone sits inside the spread of its neighbours and better than two of them. The prediction
"within 3 dB of the neighbours" was ill-posed rather than met: the neighbours themselves span 34 to
60 dB, so a 3 dB band around them does not exist. What is true and worth recording is that the soft
layer of this group is 9.5 dB noisier than the loud layer it is being matched to - and so is every
other soft zone in the set, which is a property of the sample set rather than of the clamp.

**Clipping: no.** The clamp zone peaks at 0.353 at amp 0.42 where the loud layer of the same group
peaks at 0.629 at amp 0.80, both far below full scale, and the export path normalises the file
anyway. The gain change is 20 log10(2.768 / 2.5) = 0.88 dB.

**Decision, against the rule committed before the measurement: keep the clamp at 3.0.** The floor
does not rise because there is no floor, the zone's noise is ordinary for its set, and no peak
approaches full scale.

**And the instrument reads 165 of 165.** All 165 cells inside 0.92 to 1.09, up from 87 at the start
of this unit, with monotonicity holding at all 33 groups' own written pitches.

## The piece-level instrument does not agree with the single-note one, and it is the instrument that is wrong

The tutti unit was to report two numbers: an additive prediction from solo part renders, and the
same ratio from a real tutti render. **The additive prediction came out at 1.839, and it is recorded
as NO MEASUREMENT rather than as a refutation.** A refuted prediction needs a valid measurement
behind it; this one has none, because the same run shows the instrument measuring something other
than dynamics. Writing it down as refuted would put a false finding in the record - it would say the
chain is not additive, which is the one thing nobody has measured yet. The finding of this unit is
the instrument failure.

Method, validated: the per-note level is the RMS of the FFT magnitudes in a one-semitone band around
the note's fundamental, Hann-windowed, over `max(60 ms, min(dur, 400 ms))` from the onset - the
definition in `tools/measure/cell-ratio.py`. Re-implemented in the page so a 181-second render does
not have to be moved as a 28 MB file, and **checked against the Python tool on the same note: JS
8.5700 against Python 8.5703.** The measurement is not the problem.

Seven sampled parts rendered alone over the whole piece, dry, no compressor: clarinet, bassoon,
trombone, violins I, violins II, viola, cellos. 879 notes with a written dynamic and a level.

| | delivered p->f | written | ratio |
| --- | --- | --- | --- |
| pooled | +10.69 dB | 5.81 | **1.839** |
| clarinet | +4.66 | 5.81 | 0.802 |
| bassoon | +2.46 | 5.81 | 0.423 |
| trombone | -1.79 | 5.81 | -0.308 |
| violins I | +10.68 | 5.81 | 1.838 |
| violins II | +12.54 | 5.81 | 2.158 |
| viola | +15.03 | 5.81 | 2.587 |
| cellos | +9.81 | 5.81 | 1.688 |

**A ratio that ranges from -0.31 to 2.59 across parts of one piece is not measuring dynamics.** And
the register split says the same thing: 1.54 in the 36-47 band, 2.74 in 48-59, 1.86 in 60-71, 1.84
in 72-83, 0.38 in 84-96. The p and f notes of this piece do not occupy the same register, so matched
cells within two semitones are few and unrepresentative, and the median is dominated by which pairs
happen to exist. The trombone result, where the f notes are QUIETER than the p notes, is the clearest
tell.

**Validity gate, which would have caught this before the pooled number existed:** a delivered p->f
span for a single part cannot be negative when f is louder than p in the source, so each part is now
asserted to have a positive span, and a part that fails is reported as an instrument failure rather
than as a data point. The trombone, at -1.79 dB, fails that gate.

**So this is the same defect class as the retired probe: a statistic whose denominator is not
controlled.** The single-note instrument reads 0.99 to 1.00 on the boundary step at C2, C3 and C4
because it holds pitch, zone, seed and window fixed; the piece-level instrument holds none of them.
The two are not in disagreement about the engine - the piece-level one is not a measurement of the
engine's dynamics at all.

**Owed, and not in hand:** the real tutti render. It was attempted twice and the page stopped
answering CDP mid-render both times, which is the failure already recorded in this file; the second
attempt blocked long enough that I killed the browser to free the machine. The plan when it resumes
is to render the piece in 30-second chunks so no single render blocks the page, and to fix the
piece-level statistic before trusting any number from it - tighter pitch matching, reported per
register, with the pair count shown.

**The guard, proven on its own failure case.** The first chunked tutti attempt was cut off by the
new page-call timeout at 90 seconds with the message that a render was blocking the page, and the
exit handler reported five chrome processes still on the debugging port. That is the behaviour the
guard exists for: a hung page now names itself instead of hanging the harness, and a leak is printed
rather than inherited. What it also shows is that the first render of the piece is dominated by
loading the fourteen sample sets inside the first call - so the chunked harness has to load every
set before it starts, and only then chunk the render.

## The real tutti render exists, and it passes the gate the solo render failed

Rendered in twenty-five-second chunks at 22050 Hz, all fourteen sample sets loaded before the first
chunk, 1289 events, every note given a level, 84 seconds of wall clock. No page block, no leaked
browser: the harness that failed twice now has a timeout, a signal guard and a preload step, and the
chunking is what makes the render fit inside one call.

| | delivered p->f | written | ratio | parts failing the positivity gate |
| --- | --- | --- | --- | --- |
| solo parts (the additive prediction) | +10.69 dB | 5.81 | 1.839 | 1 - the trombone at -1.79 |
| **real tutti render** | **+8.21 dB** | **5.81** | **1.413** | **0** |

**Every part passes the gate in the real render**, and the trombone is the part that changes most:
-1.79 dB in the solo render, **+5.45 dB in the tutti**. So the negative span was an artefact of
rendering that part alone, not a property of the music, and the gate did exactly its job - it caught
the solo instrument, which is the one that was wrong.

Per part, tutti against the additive prediction:

| part | tutti | prediction | difference |
| --- | --- | --- | --- |
| cellos (13) | +8.75 | +9.81 | -1.06 |
| violins I (6) | +9.58 | +10.68 | -1.09 |
| violins II (7) | +11.79 | +12.54 | -0.75 |
| viola (8) | +14.44 | +15.03 | -0.59 |
| clarinet (3) | +7.97 | +4.66 | +3.30 |
| bassoon (4) | +6.88 | +2.46 | +4.42 |
| trombone (5) | +5.45 | -1.79 | +7.24 |

The four string parts agree with the additive prediction to within 1.1 dB; the three winds do not,
by 3.3 to 7.2 dB. That is the additivity result, and it is a qualified one: **additive within about
1 dB for the strings, not additive for the winds**, and the direction is that a wind part rendered
alone reads quieter in p and louder in f than the same notes in the ensemble.

**The piece-level number is 1.413, not 0.99, and both instruments are now valid.** They measure
different things: the single-note instrument holds pitch, zone, seed, amp and window fixed and
measures the engine's level map exactly, reading 0.99 to 1.00 on the boundary step; the piece-level
one measures real material where p and f are still confounded with register, duration and masking
even after matching within two semitones and 0.25 s, and its register split - 1.21, 1.48, 1.35,
1.69, 0.44 across five bands - says that confound is not controlled.

**So the prediction of 0.95 to 1.05 for the piece-level ratio is refuted on a valid measurement**,
and the refutation is about the piece-level instrument's confound rather than about the engine,
whose level map the single-note instrument measures directly.

## Compressor unit, prediction first: what the master compressor should keep on the current build

The gate is met - the isolated boundary step reads 0.988 to 1.000 - so the compressor unit starts.

**What the chain is.** A split at 4 kHz with two-pole Butterworth low and high paths; the low band
runs through a `DynamicsCompressor` at threshold -14 dB, knee 20, ratio 2.0, attack 0.02 s, release
0.3 s, and the high band passes untouched. The parameters were set from a measurement made when the
sampler's levels were wrong by a factor the per-layer correction and the curve have since fixed, and
the requirement recorded with them is that every matched pair retains at least 0.75 of its written
dynamic span. That is a **magnitude** bound on each pair - how much of its span a pair keeps - and it cannot
see extent, how many pairs fall short; the per-part retention figures are that companion and they are printed
with it. The -14 dB threshold itself bounds magnitude too, where compression begins, and cannot see extent,
how often it engages: the 0.55 dB it removes from an 8.21 dB span is the extent number.

**Instrument.** The real tutti chain rendered twice over the whole piece, in 25-second chunks, with
the compressor in and bypassed (`AURELIA_NOCOMP`), same material, same chunking, same levels; the
p->f span of each measured with the same matched-cell statistic and the positivity gate.

**Predicted, before either render:**

1. The strings retain 0.75 to 0.95 of the written span, because the level map now delivers about
   0.99 and the compressor acts on the low band only.
2. The winds retain less - 0.55 to 0.75 - because their f notes arrive louder relative to p than the
   score asks (the additivity split above: a wind part alone reads quieter in p and louder in f), so
   the compressor sees a wider input span and removes more of it. At least one wind part falls below
   the 0.75 requirement.
3. The retained span is smaller in the low register than the high, because the low band is the one
   that is compressed.

**Falsifier:** every part retains at least 0.75 of its written span with the compressor in, in which
case the compressor already meets its requirement on the current build and this unit's answer is
that nothing needs changing - which would be a result, not a disappointment.

## The compressor already meets its requirement: every part retains 0.91 to 0.96

Whole piece, dry, 25-second chunks at 22050 Hz, the same material rendered with the compressor in and
with it bypassed, the same matched-cell statistic and the same positivity gate on both. Retained is
the compressed span over the bypassed span; the requirement on record is 0.75.

| part | bypass | with compressor | retained |
| --- | --- | --- | --- |
| violins I (6) | +9.58 | +9.25 | 0.96 |
| viola (8) | +14.44 | +13.86 | 0.96 |
| violins II (7) | +11.79 | +11.22 | 0.95 |
| clarinet (3) | +7.97 | +7.52 | 0.94 |
| bassoon (4) | +6.88 | +6.37 | 0.92 |
| cellos (13) | +8.75 | +8.04 | 0.92 |
| trombone (5) | +5.45 | +4.98 | 0.91 |
| **pooled** | **+8.21** | **+7.66** | **0.934** |

**The falsifier fired: every part retains at least 0.75, so the compressor already meets its
requirement on the current build and this unit's answer is that nothing needs changing.** It removes
0.55 dB of the 8.21 dB span at the summed output - the low band only, above a -14 dB threshold with
a 20 dB knee - and no part loses more than 9 per cent of its written span to it.

**Prediction scorecard.** The strings were predicted at 0.75 to 0.95 and read 0.92 to 0.96, so the
top of the band was 0.01 low. The low register was predicted to retain less than the high and does:
0.92 in the 36-47 band against 0.97 in 72-83. **The wind prediction was wrong: I predicted 0.55 to
0.75 with at least one part below the requirement, and the winds read 0.91 to 0.94.** The reason is
worth recording, because it is the kind of inference that looks right and is not: the additivity
split says a wind part rendered alone reads quieter in p and louder in f, and I assumed a wider
input span means the compressor removes more of it. It does not, because the compressor is one
static curve on the summed low band, not a per-part processor - a wider input span at the same
absolute level sits on the same part of the curve as a narrower one, and the ratio it removes is
nearly independent of the span it is given.

**And the compressor is not what makes the piece-level ratio read 1.41.** Bypassed it is 8.21 dB
against 5.81 written and compressed it is 7.66; the excess is in the input, not in the compressor,
which is the piece-level instrument's register and texture confound and not a chain defect.

## The limiter is never in the offline render chain, and the anchor is at least 9 dB stale

**Rule, recorded because it cost a wrong claim in this lane:** a peak of exactly 0.0 dBFS is evidence
of CLIPPING, not of limiting, and the two are indistinguishable from the peak alone. The measurement
that separates them is whether anything was actually in the path - one property read, not a listening
test. I reported a 0.0 dBFS peak as "the limiter's ceiling" and sent a 3 dB clipped file as a master
on the strength of it.

**The limiter measurement.** Three consecutive offline renders of the same eight seconds, reading the
engine's own state each time:

| pass | `Engine.limiter` | `Engine.limiterStats` | `chainReport.anchor.applied` | peak |
| --- | --- | --- | --- | --- |
| 0 | null | null | worklet-trim | -9.96 dBFS |
| 1 | null | null | worklet-trim | -9.96 dBFS |
| 2 | null | null | worklet-trim | -9.96 dBFS |

Identical peak across three renders and a null limiter every time, so it is not a race with the
worklet load: **the limiter is not in the offline render chain at all**, while the chain report still
says the anchor was applied as a worklet trim. Every render, and every path that renders audio
directly rather than through the export loop, therefore relies on the anchor trim alone.

**And the anchor is stale.** Whole piece, chunk by chunk, raw render with the hall and the compressor,
no limiter, at 22050 Hz - the peak of each twenty-five-second chunk:

| chunk | peak (linear) | dBFS |
| --- | --- | --- |
| 1 | 1.154 | +1.24 |
| 2 | 1.417 | +3.03 |
| 3 | 1.357 | +2.65 |
| 4 | 1.513 | +3.60 |
| 5 | 1.846 | **+5.31** |

Five of eight chunks measured before the call ran out, so +5.31 dBFS is a LOWER BOUND on the piece's
raw peak. The anchor on record is -3.789 dB, which was measured on a build whose level map has since
been corrected, so the anchor is at least 9 dB from where it needs to be.

**The fix, and it is the same shape as the sample tables rather than a new number typed in:** a build
step that renders each score, measures its raw peak and writes the anchor from that measurement,
hash-guarded against the score file, so the anchor cannot drift from the audio it protects. Typing a
new constant into `ANCHOR_GAIN_DB` would repeat the mistake the 2.5 divisor clamp and the withdrawn
layer lift both made.

## The anchor is now measured from the score, and the chain report tells the truth

**Two defects, one fix each.**

The anchor was applied to neither the worklet nor the master gain whenever the limiter was absent -
and the limiter is absent on every offline render. So the Lacrimosa ran 3.8 dB hotter than the anchor
said, on top of the anchor itself being stale. `master.gain` was 1.05 with the report claiming a
worklet trim.

`chainReport.anchor.applied` said `worklet-trim` while there was no worklet in the path. **The report
now reads the chain instead of describing it**: `limiter: 'absent'` when no worklet was inserted,
`applied: 'master-gain'` when the trim went to the master gain, and `limiterInPath` as its own field.

**The anchor is a build step.** `tools/measure/gen-anchors.js` renders each score chunk by chunk with
the anchor forced to zero, measures the raw peak, and writes `js/anchors.js` with the anchor that
lands that peak at **-1 dBFS** - not at 0, because a raw render that just clears full scale is one
arranger's decision away from clipping again, and the 22.3 dB crest factor is worth protecting. Each
entry carries the sha256 of the score it was measured from, and the engine warns and falls back to
the old table when a score has no generated entry.

Lacrimosa: raw peak **+5.99 dBFS** over all eight chunks, so the anchor is **-6.993 dB**.

**Verified on the same six-second passage, twice:**

| | peak |
| --- | --- |
| with the measured anchor | **-1.22 dBFS** |
| with the anchor forced to zero | +5.32 dBFS |

and the report on the first render reads `limiter: 'absent'`, `anchor.source: 'measured'`,
`anchor.applied: 'master-gain'`, `limiterInPath: false`. The two renders differ by 6.54 dB rather
than the 6.99 dB the gain implies, because the compressor is in the path and acts on the hotter
render - which is the correct reason for a non-linear difference and is worth knowing when anyone
compares two renders at different anchors.

The anchor lands the peak 0.22 dB under target, which is headroom rather than error.

## The safety stage exists, it is idle when the staging is right, and it says so

**A true-peak safety stage now runs on every rendered buffer**, at a -1 dBFS ceiling, measuring true
peak on a 4x oversampled copy because a sample peak under-reads between samples. It is a TRIM and it
is named one: on a correct render it applies exactly 0 dB and reports that, and when it does act it
warns that the anchor is wrong for the score. A dynamics limiter would shape the one case whose right
answer is "fix the staging", and would hide the defect this lane has spent the night chasing.

| render | sample peak | true peak | safety trim |
| --- | --- | --- | --- |
| anchored, loud passage | -1.21 dBFS | -1.07 dBFS | **0 dB** |
| anchored, opening | -16.94 dBFS | -16.94 dBFS | **0 dB** |
| anchor forced to 0 (the known-bad control) | -1.14 dBFS | +5.47 dBFS | **-6.47 dB** |

So it is idle on both anchored passages and fires on the control, landing the output at -1.14 dBFS.
The true peak reads 0.14 dB above the sample peak on the loud passage, which is the oversampling doing
its job - a sample-peak ceiling would have let that 0.14 dB through.

**One pattern, three instances, recorded as one thing rather than three:** the 2.5 divisor clamp, the
`worklet-trim` report, and the anchor that was applied to neither the worklet nor the master gain are
all the same defect - the code says one thing and the path does another. The fix is the same each
time: read the state at the point of use, do not read the intent.

**And the non-linear caveat, written down so nobody subtracts two renders and believes it:** the same
passage at anchor 0 and at -6.993 differs by 6.54 dB, not 6.99, because the compressor sits in the
path and acts on the hotter render. A before/after subtraction across different anchors is wrong by
half a decibel and will not announce itself.

## Engraving: the bracket is in, and the bars-per-system trade is measured rather than assumed

**The bracket.** `viewXml` deleted any part-group the score had, and the score had none, so six staves
came out as six independent rows. It now inserts part-groups from the instruments the app already
classifies - one bracket around the choir, one around the strings - with grouped barlines. Measured at
390 CSS px: **29 bracket elements, one per system**, against zero before, and the frame shows the
four choir staves bracketed and joined.

**The bars-per-system question, answered by measurement before any frame was judged.** The SVG's
rendered width is `pageWidth x scale / 100`, so at a fixed phone width the only way to fit more bars is
a smaller scale. Measured on the real score at 390 CSS px, scale 29:

| pageWidth | systems for 30 bars | bars per system | staff space (CSS px) |
| --- | --- | --- | --- |
| 1227 (shipped) | 29 | 1 | **5.9** |
| 1800 | 15 | 2 | 4.1 |
| 2400 | 10 | 3 | 3.0 |
| 3600 | 6 | 5 | 1.8 |

**The falsifier fires.** Two bars per system costs 31 per cent of the staff space - 5.9 down to 4.1 CSS
px - and three bars costs half of it, to 3.0 px. Neither is a layout improvement; both are the same
page with smaller notes, and a screenshot would hide it. In 12/8 with continuous quavers one bar is
genuinely about a phone screen wide at a legible scale, so the honest options are a decision rather
than an engineering choice: one bar per system at 5.9 px, two bars at 4.1 px, or a horizontal scroll
that keeps 5.9 px and puts two bars off-screen.

**Not done and not claimed:** two-tier staff spacing between the choir and string groups, signatures
printed once per system, the 320 overflow, and the tabs showing something other than what they say.

## The bracket covered the wrong staves, and the membership read says why

**Read by element, not from the picture.** The generated part-list, with each score-part's group:

| part | name in the SVG | group |
| --- | --- | --- |
| V1 | Vl. I | **1** |
| S | S. | 1 |
| A | A. | 1 |
| T | T. | 1 |
| B | B. | 1 |
| Vc | Vc. Cb. | none |

So the first violin was inside the choir bracket - the picture was right and the grouping was
musically wrong. The bracket's own box ran from the V1 staff to B, five staves, which is what the
frame showed.

**Cause: the classification ran after the phone rewrite.** `viewXml` replaces each part name with its
abbreviation on phone, and `addGroups` classified from `part-name` afterwards - so it read "Vl. I",
which matches none of the instrument patterns, and "S.", which matches the soprano pattern. Groups
are now built from the FULL names, before the rewrite.

**After the fix, the same read:**

| part | group | bracket box (CSS px) | staves it covers |
| --- | --- | --- | --- |
| V1 | none | - | - |
| S A T B | 1 | 269 to 462 | the four at 270, 322, 374, 434 |
| Vc | none | - | - |

Four staves, the right four, with the first violin and the cello outside. A single-staff group gets no
bracket, which is why V1 and Vc have none.

## Engraving: the printed staff order, the 5.9 px floor, and the pan

### The staff order is the Breitkopf & Hartel order, read off the scan

The part order in `scores/lacrimosa.musicxml` is Tr Ti Cl Fg Tb V1 V2 Va S A T B Vc, and nothing in
the app sorted it, so the first violin sat above the choir by accident of the source file. Read off
the Dover reprint of the Breitkopf & Hartel full score (IMSLP 758680, pages 16, 22, 55, 71), the
printed order top to bottom is:

    Corni di Bassetto / Fagotti / Trombe in D / Timpani in D-A /
    Violino I / Violino II / Viola / Soprano / Alto / Tenore / Basso /
    Violoncello, Basso ed Organo

Three pages agree: strings ABOVE the voices, continuo below. The app's strings-above-voices was
right; its wind/brass block was not. It printed Trombe and Timpani above Corni di bassetto and
Fagotti, where the score prints winds first.

**Tromboni are the one placement the edition does not settle.** Dies irae and Sanctus print them
colla parte beside the choir, not in the orchestral block; Domine Jesu prints them in the block after
the Fagotti, in a movement with no trumpets. No movement prints trombones together with trombe and
timpani, so their place among the brass is the standard orchestral grouping - winds, then brass as
horns/trumpets/trombones, then percussion - and not a reading of this edition.

**The sort is rendering-only.** `sortForDisplay()` reorders the copy that gets engraved and never the
source, because the staff ids key the level table, the anchors and every measured curve; reordering
the file would remap instruments to other instruments' measured curves silently. Observed part-list
after the sort, full score:

    Cl Fg Tr Tb Ti V1 V2 Va S A T B Vc        (was Tr Ti Cl Fg Tb V1 V2 Va S A T B Vc)

with four family brackets: winds, brass, strings, choir. Read back out of the generated XML, not off
the picture.

### Staff space is 0.1805 CSS px per Verovio scale unit

Measured from the rendered SVG by taking the y of each staff-line path inside the first staff and
differencing consecutive lines:

| view | scale | staff space |
| --- | --- | --- |
| vocal | 29 | 5.233 px |
| full | 20 | 3.620 px |
| both | 33 | 5.940 px |

So 5.9 px is scale 32.7, and the phone scale is pinned at 33 for both views. The width table recorded
earlier in this file said 5.9 px at scale 29 for 390 px; that was wrong by 0.7 px, which is why the
phone scale is now derived from this measurement rather than from a formula.

**A process miss, stated plainly:** the run's standing rule is that the expected staff space and
system count are stated before the scroll view is built. I measured the slope first and built without
stating them. The prediction from the slope above would have been 5.94 px in both views, 30 systems in
the vocal view (one bar each) and 15 in the full score (two bars each, 30 bars). Observed: 5.94 px,
29 systems vocal, 11 systems full - the full score packs 2 to 3 bars per system, so the systems
prediction was wrong by 4.

### The pan replaces the shrink

The score panel had `overflow-x:hidden` and the page SVG was forced to `width:100%`, so anything
wider than the panel was squeezed rather than panned: a 660 px full-score system rendered at 356 px
and its staff space fell to 3.2 px. The panel now scrolls horizontally and the SVG keeps its width.

Measured at 390 and 320 CSS px, phone metrics:

| view | width | staff space | systems | bars per system | svg / panel | pans |
| --- | --- | --- | --- | --- | --- | --- |
| vocal | 390 | 5.94 | 29 | 1 | 355 / 356 | no |
| vocal | 320 | 5.94 | 29 | 1 | 340 / 286 | 54 px |
| full | 390 | 5.94 | 11 | 2-3 | 660 / 356 | 304 px |
| full | 320 | 5.94 | 11 | 2-3 | 660 / 286 | 374 px |

Nothing on either phone width renders below 5.94 px.

### The vocal view's reduction is NOT reordered: Verovio drops staves

The vocal view keeps the choir plus the first violin and the lowest part, which is an outer-voice
reduction - the highest and lowest lines, not a real keyboard reduction - and it was drawn with the
same bracket as the string section, so it read as a partial string section. The fix was to move the
pair below the choir, brace it, and name the top staff `Reduction`. **It is not in this build.** The
reorder makes Verovio drop staves, and a view that silently loses four staves of the choir is worse
than one whose accompaniment is in the wrong place.

Measured, staffs per system in the vocal view, 390 CSS px, 29 systems:

| build | staffs per system |
| --- | --- |
| 2b92df8 (before this work) | 6, 6, 6, ... all 6 |
| sorted pair, brace | 6, **1**, 6 ... **2, 2** ... **5** ... 6 |
| sorted pair, brace, group-barline yes | 6, **1**, 6 ... **2, 2** ... **5** ... 6 |
| sorted pair, bracket | 6, **1**, 6 ... **2, 2** ... **5** ... 6 |
| pair not grouped at all (no sort) | 6, 6, 6, ... all 6 |
| sort removed, pair not adjacent | 6, 6, 6, ... all 6 |

The bisect says the trigger is the pair becoming adjacent - the reorder that puts V1 immediately above
Vc - and not the brace or the barline setting: the same four systems lose staves with a bracket, with
`group-barline` yes and no, and with the labels left alone. The last entry in every row (12) is the
counting artifact of nested `g.system` elements and is present in the old build too.

So the vocal view keeps its 2b92df8 layout: V1 on top unbracketed, the choir bracketed, Vc below
unbracketed. The full score does take the printed order, because there the reorder is a pure
permutation of parts that are all already adjacent families and every system keeps its 13 staves.

**Next step for this:** find why an adjacent V1/Vc pair costs staves. It is reproducible in one run
(`node` + `tools/measure/cdp.js`), and the two candidate causes worth testing are the tempo-carry
block writing `<sound>` into V1's measures after the reorder, and Verovio's handling of a part whose
only role in a bar is a rest.

### The piece chip

The chip is a `<select>` capped at 62vw, and a select cannot ellipsise, so at 320 px it clipped
"Lacrimosa · Mozart · Sussmayr" mid-word. The label is now chosen by measuring it against the chip's
own width: 240 px shows "Lacrimosa · Mozart · Sussmayr" at 390, and at 320 the chip measures 196 px
and shows "Lacrimosa · Mozart".

### The tempo mark moves with the sort

The display sort moved the staff that owns the tempo mark, so "Larghetto" was left above the third
staff - the trumpets - while the system began with the basset horns. Measured from the frame before
the fix: the mark's box sat below the first two staves. The mark is now captured by measure number
before any part is dropped or moved, placed on the first staff after the sort, and removed from the
part it came from so it does not print twice. Measured after the fix: the mark's top is 203.7 CSS px
with no staff above it, i.e. at the head of the system, in the full score; in the vocal view it sits
on the first staff, which is the first violin, because that view has no sort.

The source file is untouched, which is the point of doing this in the render copy.

### Which ordering Verovio lays out from, tested and closed

Two arms, vocal view, 390 px, staffs per system:

| arm | part-list | `score-partwise > part` | result |
| --- | --- | --- | --- |
| A | sorted (S A T B V1 Vc) | source (V1 S A T B Vc) | 6, **1**, 6 ... **2, 2** ... **5** ... 6 - same four systems lose staves |
| B | source | sorted | nothing renders: zero systems |

So it is not a mismatch between the two orderings. Verovio lays out from the part-list order, and the
sorted part-list on its own reproduces the loss; a fully mismatched pair does not render at all, which
is why the app must keep the two in step (it does, and the full score proves it).

The reduction reorder is closed as a Verovio behaviour with no workaround in hand. The vocal view keeps
its 2b92df8 layout: first violin on top unbracketed, choir bracketed, bass below unbracketed. Two
further arms were considered and not run: keeping the pair adjacent but above the choir would only move
the layout away from the bug rather than explain it.

## Two-tier spacing: the attachment problem, measured, not yet built

Verovio spaces every staff evenly, so the choir sits as close to the strings as the strings sit to
each other. The gap has to be inserted after the render, and the measurement that decides whether that
is safe is where each mark lives in the SVG, read out of one rendered system at 390 px:

    g.system children:  path (the system's vertical line), g.grpSym, six g.label, g.measure
    g.measure children: six g.staff, six g.dynam, one g.tempo, one g.barLine

So dynamics and the tempo are SIBLINGS of the staff groups inside `g.measure`, not children of them.
Translating the staff groups alone moves the notes and leaves every dynamic and the tempo where they
were - the exact failure the total-height check cannot see. The system's vertical line is one path
(`M1526 615 L1526 10335` in Verovio units) and has to grow rather than move, and the `g.barLine` path
in the measure is the same.

Staff tops in one unspaced system: 207.8, 279.6, 339.0, 398.4, 465.7, 525.1, i.e. gaps of 71.8, 59.4,
59.4, 67.3, 59.4 - the first gap is already wider than the rest, so a tier gap has to be measured
against the existing spacing rather than assumed to be zero.

An attempt was written and reverted: it moved staves and their owned marks, but the measured staff gaps
came back unchanged (72.3, 59.5, 59.6, 67.4, 59.8), so the pass never ran and the cause was not found
before the run ended. Nothing of it is in the tree. The per-element assertion for whoever builds it is:
for every dynamic, its offset from its own staff top is identical before and after; the system line's
bottom is at or below the last staff's bottom; and the staff gaps between the groups are the intended
ones.

### Second attempt at the tier gap: the pass runs, the geometry does not move

The rebuild counted its own work and threw on zero, as it should. Measured in the page:

    range: first 1, last 4, families strings/choir/choir/choir/choir/cont
    intended 238, moved 238, page shift 957 (= 33 px x 29 systems)

and the transforms are really on the elements:

    g.staff[0]    transform null
    g.staff[1..4] transform "translate(0 21)"   computed matrix(1,0,0,1,0,21)
    g.staff[5]    transform "translate(0 33)"

Yet the staff tops measured in the same page load were 203.2, 275.9, 335.4, 395.0, 462.4, 522.4 -
gaps 72.7, 59.5, 59.6, 67.4, 60.0, the same as the unspaced build to within a pixel. So the DOM says the
staves moved and the geometry says they did not, and one of those two instruments is lying.

That is the open question, and it is answerable in one run: apply a transform to a single staff in a
loaded page, read its rect before and after in the SAME page, and see whether the rect changes. Two
separate builds is what hid this - the transform could have been applied and dropped, or the rect could
have been read before the attribute was set, and the two-build comparison cannot tell which.

Nothing of the attempt is in the tree.

### The tier shift was in the wrong units all along, and that is measured

One loaded page, one staff, by hand:

    before   getBBox().y 2175.2   getBoundingClientRect().top 279.6
    translate(0 21) applied to that staff
    after    getBBox().y 2175.2   getBoundingClientRect().top 280.3

So the rect moves by 0.7 px, not 21, and the bbox does not move at all. Both readings are correct:
`getBBox` is in the element's own user space and ignores its own transform, and a `translate()` inside
the SVG is in USER UNITS, not CSS px. At phone scale one staff space is 180 units and 5.96 px, so one
CSS px is about 30 units - and 21 units is 0.7 px.

That is the whole mystery of the first two attempts: the pass ran, it moved 238 elements, it set the
transforms, and it moved the staves by two thirds of one pixel. A shift written in px inside an SVG
has to be converted: units = px x (viewBox width / rendered width).

The conversion was then written and it bailed silently, because the guard around `svg.viewBox.baseVal`
returns early when there is no viewBox on the element - a second silent early return in the same
function, and the reason the third attempt moved nothing at all rather than moving the wrong amount.
Neither attempt is in the tree.

## Clef and key signatures after the first system: what can be measured, and what this Verovio cannot do

Measured in the vocal view at 390 px, first three systems, positions in CSS px from the panel's left edge:

| system | signature groups | signature span | staff line starts | first note |
| --- | --- | --- | --- | --- |
| 1 | 18 | 81.1 to 131.8 | 77.3 | 152.2 |
| 2 | 12 | 81.1 to 108.3 | 77.3 | 136.4 |
| 3 | 12 | 81.1 to 108.3 | 77.3 | 113.3 |

So a repeated signature block costs 27.2 px of a 286 px panel, about 10 per cent of the width, on every
system after the first.

**This Verovio cannot suppress them.** Verovio 6.3.0 exposes 211 options; the only ones that touch clefs,
keys or meter are `leftMarginClef`, `leftMarginKeySig` and `leftMarginMeterSig`, which set the space
BEFORE each glyph and not whether it is drawn. Zeroing all three, measured with the app's own
`renderScore` re-run: the first note moves from 152.2 to 144.1, 136.4 to 131.1 and 113.3 to 107.5 - 5.3
px, not 27.2.

Removing the glyphs after the render is possible but only reclaims ink, not space: the horizontal budget
was allocated during layout, so hiding them leaves either a blank indent at the head of every system or
a gap before the barline if the content is translated left. Neither is a saving.

The two honest options, for whoever decides: accept the repeated signatures, or give the vocal view the
same treatment as the full score - a content width wider than the panel, panned - which buys the music
more room without touching the layout engine. The second changes the vocal view's one-bar-per-system
behaviour on a phone, which is a decision rather than an implementation detail.

## Two-tier spacing in the vocal view: in, with the unit conversion and the refusal rules

The gap is inserted after the render, at 21 CSS px above the choir group and 12 px below it. Measured in
the vocal view at 390 px, staff-line tops of the first system, gaps between consecutive staves:

    before: 71.8, 59.4, 59.4, 67.3, 59.4
    after:  80.6, 59.6, 59.6, 59.6, 71.6

so the gap above the choir grew by 21.0 px and the gap below it by 12.2 px, and the gaps inside the
choir are unchanged. The unit factor measured in the page is 30.3 user units per CSS px, i.e. 636 units
for the 21 px and 1000 units for the whole 33 px, which is why the first two attempts at this moved
0.7 px: they were written in px and applied as units.

**Per-element attachment, as required:**

| element | check | result |
| --- | --- | --- |
| dynamics | offset from its own staff's top line, all six | 25.3 px each, identical before and after |
| choir bracket | extent against the choir staff lines | 296.3 to 515.6 against 304.7 to 507.2, i.e. the 8.4 px overhang it had before |
| system line | top and bottom against first and last staff lines | equal to both, in all three systems checked |
| page height | grew by 1000 units x 29 systems | the SVG height and viewBox both grew by the same amount |

The bracket needed its own rule: `g.grpSym` is a child of `g.system`, not of `g.measure`, so it does not
move with the staves it groups. Each bracket is now translated by the shift of the staves it covers, and
a bracket that straddles the tier boundary throws instead of being stretched.

**The full score is excluded, and here is why.** With the pass running there, the four family brackets
were measured at -7436, -7317, -7139 and -6940 px - about 7.6 thousand px above where they belong, three
of them with no transform of their own at all - while the staves moved correctly. That is not chased.
The full score already separates its groups with brackets, so the tier gap buys little there, and the
vocal view is the one where the choir sits between unbracketed neighbours. The pass returns for any view
that is not the vocal one, and that return is explicit rather than a silent early exit.

### The unit rule, as a class of failure rather than a fix

**Inside an SVG, a translate() is in user units.** On this score one staff space is 180 user units and
5.96 CSS px, so one CSS px is 30.3 units and a shift written as `translate(0 21)` moves a staff 0.7 px.
Every attempt at the tier gap that "did nothing" was not a weak idea applied badly: it was a correct
idea written in the wrong unit, and the page reported 238 elements moved each time because 238 elements
really were moved, by two thirds of a pixel. Anyone tuning a number in this score needs the factor
before they touch the value: units = px x (user units per px), and the factor is measurable in the page
as `staff.getBBox().height / staff.getBoundingClientRect().height`.

### The full score is untouched by the tier pass, checked rather than asserted

The pass returns early for any view that is not the vocal one. The check is a comparison of the full
score against the build from before the pass existed, same viewport, same score, same probe:

| build | staves | gaps between consecutive staves | family brackets (top, bottom) | staff space |
| --- | --- | --- | --- | --- |
| 02036ad^ (no pass) | 13 | 59.4 x12 | 210.4/310.3, 329.2/429.1, 507.4/666.7, 685.6/904.3 | 5.94 |
| 02036ad (pass present) | 13 | 59.4 x12 | 210.4/310.3, 329.2/429.1, 507.4/666.7, 685.6/904.3 | 5.94 |

Identical to the decimal, so the guard returned rather than returning halfway.

## The sound against a recording: the reference was too thin to carry a verdict

**Retracted 2026-12-16: this chapter judged the render against one recording, and one recording cannot
carry that verdict.** The critic measured a second public-domain recording of the same movement with the
same method and the two disagree by more than anything we would be judging: 568 Hz against 611 Hz median
centroid over the first 60 s, 58.5 per cent against 32.7 per cent of energy below 500 Hz, and at the
choir entry the sign of the difference against us flips - 207 Hz darker than one, 35 Hz brighter than
the other. Seven recordings then put our 56.7 and 53.1 per cent bass share inside their range, above the
median and below the bassiest, so being bassier than any single record is what real performances do too.
The critic's own independent analysis reproduces the lane's numbers on the reference file (842 Hz and
12.6 per cent against 843 and 12.5), so the arithmetic below is not in question - only the inference from
it. Read every comparison in this chapter as **one window of one recording**, not as a verdict on the
build. The sentence that turned the 206 Hz centroid difference into a claim about how our choir sounds
has been withdrawn and must not be reused, and the bass tilt is not a defect. What this chapter still establishes without a reference at all: the choir sits +1.33 to +2.28
dB over the orchestra, 31.6 per cent of the notes are formant-synthesised, the written dynamics reach the
mixer, and the delivered file does not clip.

Nothing in this project had ever compared the render to a recording. This is the first pair, and the
method matters as much as the numbers because the first attempt at it was wrong in a way worth keeping.

**Reference:** archive.org item `01-mozart-requiem-in-d-minor-k.-626-1.-introitus-requiem`, track 08
"Mozart- Requiem in D minor, K.626 - 3. Sequentia- Lacrimosa", 183.6 s, 128 kbps mp3, 44.1 kHz. The
item's metadata carries no licence field, so this is a measurement reference and not something to
redistribute.

**Ours:** the app's own render path, `Engine.render(events, parts, 80, 22050)`, 86 s.

**The first attempt compared the wrong music.** A 45 s window from the start of each file looks
comparable and is not: the Lacrimosa's first eight bars are orchestral, so that window contains no
choral sound at all. It measured the orchestra and reported ours 26 per cent brighter (797 Hz against
631 Hz), which is a fact about the accompaniment and not about the thing the request was about.

**Alignment.** The choir entry is detected the same way in both files: the first time the 300-3000 Hz
band sits 3 dB above its own median for 2 s. Reference 42.38 s, ours 41.81 s - 0.57 s apart, which is
close enough to say both windows contain the same music.

**The pair, both files low-passed at 11 kHz so our 22.05 kHz sample rate cannot bias the spectrum:**

| number | reference | ours |
| --- | --- | --- |
| spectral centroid, 6 s after the choir entry | 843 Hz mean, 828 Hz median | 637 Hz mean, 617 Hz median |
| level slope, 12 s after the entry | -3.1 dB/s | -0.1 dB/s |

So in this one window of this one recording our centroid sits 206 Hz lower (617 against 828 Hz medians)
and our sound does not fall away where that recording falls. One window of one recording, which the
retraction above withdraws as a verdict on the build. The second number is a slope, not a reverb time: 19.6 s to fall 60 dB is not a
plausible hall, so what it measures is how fast the music itself recedes, not how long the room rings.
A real decay measurement needs a chord that stops with silence after it, and this movement does not
offer one in the first twelve seconds of the choir.

Re-runnable: `python3 tools/measure/ref-compare.py` (expects the two files at /tmp, and prints the entry
times it detected so the alignment is checkable rather than assumed).

### The centroid gap is a spectral tilt, not a low-pass

Both files low-passed at 11 kHz, share of the 0-4000 Hz energy over the 6 s after the detected choir
entry (reference entry 42.38 s, ours 41.81 s):

| band | reference | ours | difference |
| --- | --- | --- | --- |
| 0-500 Hz | 12.5 % (-9.0 dB) | 48.1 % (-3.2 dB) | ours +5.8 dB |
| 500-1000 Hz | 69.8 % (-1.6 dB) | 43.4 % (-3.6 dB) | ours -2.0 dB |
| 1000-2000 Hz | 15.8 % (-8.0 dB) | 5.5 % (-12.6 dB) | ours -4.6 dB |
| 2000-4000 Hz | 1.9 % (-17.3 dB) | 3.0 % (-15.2 dB) | ours +2.1 dB |

So the top octave is NOT missing: ours carries more 2-4 kHz energy than the recording. The balance lower
down is where the two differ - nearly four times the share of energy below 500 Hz, and a third of the
share in the 1-2 kHz region where a singer's formant lives - and that difference is **not a defect**: it
is the shape of this one record. Against seven, our bass share is inside their range. The 843 against
637 Hz centroid was the sum of those two differences, and a low-pass in the chain would have shown the
opposite sign in the top band. It does not.

### The slope gap is articulation, not phrasing

Envelope in 250 ms windows over the 12 s after the choir entry, dB below the window peak:

    reference  -12  -9  -9 -10 -12  -9  -6  -7  -8 -11 -14  -6  -4  -4  -2  -5  -7  -2  -1  -1  -1  -4  -4  -2   0  -0  -2  -4  -8  -6  -8 -11 -16 -23 -29 -29 -26 -24 -25 -26 -26 -25 -25 -24 -24 -23 -24 -21
    ours        -6  -2  -0   0  -2  -3  -3  -2  -1  -1  -0  -2  -3  -1  -2  -2  -1  -3  -2  -3  -1  -4  -3 -11 -10 -11 -10  -9 -10 -11 -11 -11  -9  -8  -9 -12  -9 -10  -8  -9 -10 -12 -10 -12  -9  -8  -7  -9

The reference swings between -14 and 0 dB in its first six seconds and then drops 15 dB into the next
phrase: range 28.7 dB. Ours holds a plateau within 4 dB for five and a half seconds, steps down once,
and then holds a second plateau within 3 dB: range 12.2 dB. That is a flat envelope with one step in it,
not a shaped one, so the missing -3 dB/s is continuous shaping rather than phrase ends.

Re-runnable with the band table and the envelope series printed: `python3 tools/measure/ref-compare.py`.

### Flatness: our extra 2-4 kHz is harmonic, not grit

Median spectral flatness over the 6 s after the choir entry, both files low-passed at 11 kHz:

| band | reference | ours |
| --- | --- | --- |
| 2000-4000 Hz | 0.220 | 0.041 |
| 1000-2000 Hz | 0.083 | 0.036 |
| 500-1000 Hz | 0.155 | 0.016 |

Ours is the more tonal of the two in every band, so the extra energy above 2 kHz is content and not
aliasing, dither or an interpolation artifact. The reference is five times flatter up there than we
are, which is what a real recording's breath, bow and room noise look like - and our render has no noise
floor at all.

### Where the band imbalance comes from: the choir, not the mix

Same window, the same render path, three ways (share of 0-4000 Hz):

| render | 0-500 | 500-1000 | 1000-2000 | 2000-4000 |
| --- | --- | --- | --- | --- |
| full mix | 48.1 % | 43.4 % | 5.5 % | 3.0 % |
| choir only | 39.3 % | 59.4 % | 0.85 % | 0.47 % |
| orchestra only | 62.2 % | 18.6 % | 12.2 % | 6.9 % |
| reference (full mix) | 12.5 % | 69.8 % | 15.8 % | 1.9 % |

The orchestra is the bass-heaviest thing in the mix and the choir is next, and the choir contributes
almost nothing between 1 and 4 kHz - 0.85 and 0.47 per cent. A choir's singer's formant sits at about
2.8 kHz, so that is the missing region, and it is missing from the voice rather than from the balance.

### The reverb is not eating the formant, tested rather than argued

Choir only, hall on and hall bypassed (`window.AURELIA_DRY`), same window:

| render | 0-500 | 500-1000 | 1000-2000 | 2000-4000 |
| --- | --- | --- | --- | --- |
| choir, wet | 39.28 % | 59.41 % | 0.85 % | 0.47 % |
| choir, dry | 37.75 % | 60.92 % | 0.85 % | 0.47 % |

Identical to two decimal places in the two bands that matter, so the reverb neither creates nor absorbs
the formant: the voice does not have it to begin with. That closes the cheaper of the two explanations
for the 1-2 kHz deficit.

**One caveat that bounds the low-end number.** The reference is a 128 kbps mp3 of an older transfer, and
both the codec and the transfer can be thin below a few hundred Hz, so "four times the share below 500
Hz" is an upper bound on how bass-heavy we are and not a target to hit exactly. The formant gap is not
exposed to that caveat: the reference has 15.8 per cent between 1 and 2 kHz, our whole mix has 5.5, and
the choir contributes 0.85.

## Prediction before touching the choir: the deficit is a notch at 900-2000 Hz

Fine spectrum of the choir alone (dry, 6 s after the entry) against the reference, both as dB relative
to their own 0-8 kHz total:

| band | choir dry | reference | ours - reference |
| --- | --- | --- | --- |
| 200-300 | -7.9 | -17.3 | +9.4 |
| 300-400 | -7.1 | -15.4 | +8.3 |
| 400-500 | -17.3 | -12.0 | -5.3 |
| 500-700 | -7.6 | -6.7 | -0.9 |
| 700-900 | -3.6 | -3.3 | -0.3 |
| 900-1200 | -24.3 | -11.9 | **-12.4** |
| 1200-1500 | -31.1 | -12.9 | **-18.2** |
| 1500-2000 | -22.6 | -12.0 | -10.6 |
| 2000-2500 | -28.2 | -20.9 | -7.3 |
| 2500-3000 | -27.0 | -22.0 | -5.0 |
| 3500-4000 | -35.0 | -29.2 | -5.8 |

So it is not a gentle tilt: there is a hole at 900-2000 Hz of 11 to 18 dB, excess of 8 to 9 dB at
200-400 Hz, and a 5 to 7 dB deficit above 2 kHz. The F1 peak at 700-900 Hz is right where the reference
has it.

**Cause, from the code rather than from the numbers:** the formant cascade builds all five stages as
`lowpass` filters in series. A 2-pole lowpass has a resonant peak at its corner and then falls at
12 dB/oct, so F1's stage has already attenuated F2's corner before F2's stage sees it, and each further
stage attenuates the next. The `db` row of the formant table - the intended relative amplitudes 0, -6,
-32, -20, -50 - is never applied to any gain, so the upper formants come out at whatever the cascade
leaves of them. That is exactly a hole above F1 and a deficit above 2 kHz.

**Prediction, committed before the change:** compensating each stage by its own Q, with the total
broadband gain renormalised so the choir's loudness does not move, should

- lift 900-2000 Hz by 10 to 15 dB and 2000-4000 Hz by 4 to 7 dB,
- leave 500-900 Hz within 2 dB (F1 is already correct and its stage is the one that dominates),
- take the choir's 1000-2000 Hz share from 0.85 per cent to between 5 and 10 per cent, and 2000-4000
  from 0.47 to between 1.5 and 3 per cent,
- take the choir-only centroid from about 600 Hz to between 850 and 1050 Hz,
- and leave the full-mix centroid short of the reference's 843 Hz, because the orchestra's own balance is
  a separate defect that this change does not touch.

Falsifier: if 500-900 Hz moves by more than 2 dB, the normalisation is wrong and the level map is at
risk, and the change gets reverted rather than tuned.

### The stage-gain change failed its own falsifier, and is reverted

Applied: per-stage gains of 0, +6, +16, +10, +4 dB after formants F2 to F5, with the voice trimmed by
0.62 to keep its loudness. Measured on the choir alone, same window:

| | 0-500 | 500-1000 | 1000-2000 | 2000-4000 | centroid |
| --- | --- | --- | --- | --- | --- |
| before | 39.28 | 59.41 | 0.85 | 0.47 | ~600 Hz |
| after | 37.17 | 62.09 | 0.64 | 0.10 | 602 Hz |
| predicted | - | within 2 dB | 5-10 % | 1.5-3 % | 850-1050 Hz |

Every predicted number missed, and two moved the wrong way: the 1-2 kHz share fell slightly and the
2-4 kHz share fell by a factor of five. The falsifier written into the prediction - "if 500-900 Hz moves
by more than 2 dB the normalisation is wrong and the change gets reverted rather than tuned" - fired at
+2.7 percentage points, and the change was reverted.

**What the miss teaches, which is the useful part:** putting gain after the resonators cannot recover
energy the source never carried. The glottal source is a periodic wave with a 1/k^1.8-2.2 tilt, so by
2.8 kHz it is already 35 to 45 dB down, and the five low-pass stages attenuate the upper corners again
before any gain sees them. Amplifying a nearly empty band moves the noise floor, not the formant, which
is exactly what the 2-4 kHz share collapsing shows. A singer's formant needs a source with real energy at
2.8 kHz - a pulse train or a parallel formant bank fed from a brighter source - and that is a different
piece of work from tuning this cascade.

### Pulse-train source behind a flag: two axes improved, one overshot, one moved the wrong way

`window.AURELIA_VOICE = 'pulse'` switches the glottal source from a 1/k^1.8-2.2 tilt to 1.0-1.3 and
raises the aspiration from .016 to .05. The default path is untouched, so the voice the level map was
measured on still ships.

Choir alone, dry, 6 s after the entry:

| source | 0-500 | 500-1000 | 1000-2000 | 2000-4000 | centroid | flatness 2-4 kHz | rms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| soft (default) | 37.17 | 62.09 | 0.64 | 0.10 | 602 Hz | 0.058 | 0.2243 |
| pulse (flag) | 37.73 | 58.98 | 2.28 | 1.01 | 646 Hz | 0.382 | 0.0936 |
| reference | 12.49 | 69.83 | 15.81 | 1.86 | 843 Hz | 0.220 | 0.0736 |

- 1000-2000 Hz share up 3.6 times, 2000-4000 up 10 times: the singer's formant region now has content,
  which the cascade tuning could not produce at all.
- **Flatness overshot**: 0.382 against the reference's 0.220. The aspiration at .05 is now too noisy in
  2-4 kHz, so the pulse train fixed the formant and over-corrected the breath.
- **Level moved 2.4 times down**, because a pulse train carries less energy in the band where the old
  source had most of it. The 165-cell level map would have to be re-measured before this could be the
  default.
- The 0-500 Hz share did not move, and it is now the dominant reason the centroid sits below this one
  recording's: the choir alone puts 37.7 per cent of its energy below 500 Hz where that mix has 12.5 -
  again one window of one recording, not a target.

So the flag stays off. It wins on the formant region and loses on flatness and level, and the next two
knobs are measured rather than guessed: aspiration down from .05 toward the flatness target, and the
low end of the voice itself, which no source change has touched.

### Level-matched, the pulse source's win is smaller; and the breath is not the flatness knob

The pulse source rendered 2.4 times quieter than the soft one at matched settings, so the comparison
was repeated with a 2.40 trim on the voice (measured rms then 0.1896 against 0.2243, i.e. within 18 per
cent rather than 140). Choir alone, dry, 6 s after the entry:

| source | 0-500 | 500-1000 | 1000-2000 | 2000-4000 | centroid | flatness 2-4 kHz |
| --- | --- | --- | --- | --- | --- | --- |
| soft (default) | 37.17 | 62.09 | 0.64 | 0.10 | 602 | 0.058 |
| pulse, unmatched | 37.73 | 58.98 | 2.28 | 1.01 | 646 | 0.382 |
| pulse, level-matched | 38.07 | 59.32 | 2.00 | 0.61 | 624 | 0.381 |
| pulse, matched, aspiration .028 | 38.12 | 59.39 | 1.94 | 0.55 | 622 | 0.382 |
| reference | 12.49 | 69.83 | 15.81 | 1.86 | 843 | 0.220 |

**The level match removed about a fifth of the apparent win** (1-2 kHz 2.28 to 2.00, 2-4 kHz 1.01 to
0.61), which is exactly why the normalisation had to come first.

**The breath is not the flatness knob.** Dropping aspiration from .05 to .028 moved the 2-4 kHz flatness
from 0.381 to 0.382 - not at all - while the band shares fell slightly. So the flatness overshoot comes
from the pulse train's own harmonic content in that band, not from the aspiration gain, and turning the
breath down is the wrong control for it. Aspiration is back at .05 because .028 bought nothing.

### The low end is every part, not the basses

Basses alone, same window: 98.15 per cent of their energy below 500 Hz, centroid 282 Hz, rms 0.0488
against the whole choir's 0.1896. Energy is amplitude squared, so the basses carry (0.0488/0.1896)^2 =
6.6 per cent of the choir's energy, which at 98 per cent below 500 Hz accounts for 6.5 of the choir's
38.1 percentage points in that band. The other 31.6 points come from sopranos, altos and tenors.

So it is not octave doubling in the bass line and it is not a balance question: every part is
low-heavy, which points at the vowel's formant structure rather than at the mix.

## The sound comparison has a population problem in the reference and a weighting problem in the method

### The reference is not a known population

Its archive.org metadata names no performer or ensemble: title "Mozart: The Requiem in D minor, K. 626",
creator Mozart, date 1791 (the composition), collections `cratediggers` and `folksoundomy`. Its low end,
measured over 60 s and expressed in dB relative to its own 700-900 Hz band:

    50-100 Hz  -38.6     100-150  -17.5     150-200  -19.2     200-250  -17.3

A 21 dB drop from the 100-150 band down to 50-100 is what a high-pass or a thin transfer looks like, not
what a Requiem's cellos, basses and timpani look like. Ours is -19.4 in 50-100 Hz against its -38.6, so we
have 19 dB more low bass, which is the plausible direction for a full orchestra. **Both of those are integrated
50-100 Hz band energies of the two files**, not points on a curve, and the edge travels with the number
(docs/EVIDENCE.md, "The critique measured a harness render, not the master"). **Its 12.49 per cent
below 500 Hz is therefore not a target**: matching it would thin the choir to match a chain artefact.

### The 6 s window's "hole at 900-2000 Hz" does not survive a long-term measurement

Long-term median spectrum over 60 s of each, dB relative to the 700-900 Hz band:

| band | ours | reference | ours - reference |
| --- | --- | --- | --- |
| 100-200 | -5.8 | -2.9 | -2.9 |
| 200-300 | -2.2 | 3.2 | -5.4 |
| 300-500 | 7.9 | 8.9 | -1.0 |
| 500-700 | 7.9 | 5.2 | +2.6 |
| 700-900 | 0.0 | 0.0 | 0.0 |
| 900-1200 | 0.0 | -0.9 | +0.9 |
| 1500-2000 | -1.4 | -4.5 | +3.1 |
| 2000-2500 | -2.8 | -7.7 | +4.9 |
| 3000-4000 | -5.3 | -11.0 | +5.7 |
| 5000-8000 | -11.3 | -18.9 | +7.6 |

Over the whole movement we are BRIGHTER than this one recording at every band above 1.5 kHz by 3 to 7.6 dB,
and slightly darker only below 300 Hz. That is the opposite of the 6 s window, which found an 11 to 18 dB
hole at 900-2000 Hz. The 6 s window is dominated by whichever notes happen to sound in it, so it was
measuring the passage, not the voice.

### The centroid gap survives, smaller

Over 60 s: ours 688 Hz mean (median 514), this recording 823 Hz (median 671). The short window inflated
the magnitude - 135 Hz over the movement against 206 Hz over 6 s - and the retraction above withdraws
"the direction holds", because a second recording of the same music sits 43 Hz from the first.

### What has to be settled before more synthesis work

Three instruments now disagree: the 6 s energy-gated window, the 60 s energy-weighted centroid, and the
60 s median LTAS. They disagree because they weight time differently - the centroid is dominated by the
loudest frames, the median LTAS by the typical frame, and a single window by one passage. Until the
comparison states its weighting and uses the same one throughout, a synthesis change cannot be judged:
the pulse source's win was measured on the 6 s window and must be re-measured on the LTAS before it is
believed in either direction.

## The LTAS instrument, and the pulse source measured on it

`tools/measure/ltas.py` is now the instrument for anything about a voice's colour: median LTAS over the
whole file, every band relative to 700-900 Hz so the comparison is shape and not level, and a centroid
taken from the median frame rather than from the loud frames. The three instruments that disagreed are
labelled in its docstring with the question each answers.

Choir alone, dry, 61 s, median LTAS relative to 700-900 Hz:

| band | soft (default) | pulse (level-matched) |
| --- | --- | --- |
| 100-200 | -4.0 | -19.5 |
| 200-300 | +5.7 | -6.0 |
| 300-500 | +8.6 | -0.8 |
| 500-700 | +2.3 | -1.2 |
| 900-1200 | +0.6 | +1.3 |
| 1500-2000 | +1.4 | +4.0 |
| 2000-2500 | -0.5 | +3.5 |
| 3000-4000 | -9.8 | -3.3 |
| 4000-5000 | -22.9 | -5.8 |
| 5000-8000 | -20.8 | -1.7 |
| centroid of median frame | 504 Hz | 1667 Hz |

So on the long-term instrument the pulse source is not a small correction: it moves the median-frame
centroid by a factor of 3.3 and lifts 4-8 kHz by 19 dB relative to the fundamental region. That is a
different voice, not a better one, and it cannot be judged until there is a target for the choir.

## The orchestra half of the samples comparison was attempted and its instrument is invalid

I rendered one note per instrument (violins, cellos, trumpet, flute, bassoon) dry and compared each to
the sample zone the note uses, slicing the zone out of `samples/<name>.mp3` at the offsets in
`samples/<name>.json`. The result was +/-50 dB swings - nonsense. The reason is in the JSON: the sample
files are 32 kHz and the offsets are in that file's own timeline, while I decoded at 22050 and sliced at
the same nominal offsets, so the two windows contain different parts of the note. Comparing an attack to a
sustain at 40 dB of envelope difference produces exactly the table I got.

The valid version has to take the zone audio from the engine's own decoded buffer rather than re-deriving
it from the mp3, and compare it to the render of the same note over the same window. That is the next
step for the orchestra half; nothing from the invalid table is recorded as a result.

## The pulse source is REJECTED on the long-term instrument

Two numbers, from `tools/measure/ltas.py` on the choir alone, dry, 61 s:

- median-frame centroid 1667 Hz against the soft source's 504 Hz - a factor of 3.3;
- 5-8 kHz at -1.7 dB relative to the 700-900 Hz band against the soft source's -20.8 dB - 19 dB brighter.

A choir is not a sibilant voice, and the 6 s window that first made this look like a win was measuring a
passage. The code stays behind `window.AURELIA_VOICE = 'pulse'` so nothing is lost, but it is closed, not
open: it is not a candidate for another control, and no further run should be spent on it without a new
reason.

## The orchestra-vs-samples instrument: the guard fired and no number was produced

The fix from the invalid attempt is to take the zone audio from the engine's own decoded buffer instead of
re-deriving it from the mp3 at the wrong offsets. Two things went wrong, both worth recording:

1. A hand-built part object (`{n, sets, oct}`) is not enough for `Engine.render`: `buildGraph` reads
   `part.mute`, so the render throws before producing audio. Parts must come from the app's own event
   list, not be constructed for the measurement.
2. `index.html` was still requesting `js/engine.js?v=9` while `js/engine.js` had changed - a
   `git checkout` during the reverted formant change restored the old cache-buster. A returning browser
   would have run a stale engine. Bumped to v=15.

The onset assertion that the comparison needs is written and working: the zone slice's onset was found at
3.77 s in its own buffer. The render side never produced audio to compare, so the comparison is void and
no band table from it counts.

## The cache-buster is derived from the file, and the page asserts it

`node tools/stamp.js` rewrites every `?v=` in index.html from that asset's own sha256 (first 10 hex), and
`node tools/stamp.js --check` exits 1 when any of them disagrees - so a stale value fails a check instead
of shipping. `verifyStamps()` in app.js then hashes the file the browser actually loaded, at startup, and
compares it with the `?v=` it was requested under. The warning is sticky: it replaces the next progress
message rather than being wiped by it.

The falsifier, run rather than assumed: with `engine.js?v=deadbeef00` in index.html, the page reports

    stale asset: engine.js?v=deadbeef00 says deadbeef00, file is 14ec72995e

and with the stamps correct it reports nothing.

**Did the stale value affect any measurement? No, and here is why it can be said rather than hoped:** the
measurement harness spawns a fresh headless Chrome with its own `--user-data-dir` for every run, and
`tools/measure/cdp.js` calls `Network.setCacheDisabled` before every navigation. A browser with an empty
profile and caching disabled fetches the file from the server regardless of its query string, so
`?v=9` returned the current engine.js. The stale value was a real defect for a returning user with a warm
cache; it was not a defect in anything measured here.

## A measurement harness must build its parts through the app's own path

`Engine.render` reads `part.mute` in `buildGraph`, so a part object constructed for a measurement
(`{n, sets, oct}`) throws before producing audio. Every measurement that renders notes has to take its
parts from the app's own event list. A hand-built part is a second implementation of the app's contract,
and it broke on the first field the real path reads.

## The choir has a target now, and it is published rather than another recording

**Source:** Ternstrom, S., "Long-time average spectrum characteristics of different choirs in different
rooms", STL-QPSR (Dept. for Speech, Music and Hearing, KTH) 30(3), 1989, pp. 15-31.
https://www.speech.kth.se/qpsr/1989/1989_30_3_015-031.pdf

**Method as stated in the paper:** LTAS from a bank of 31 analog third-octave band-pass filters covering
20 Hz to 20 kHz; each plot's filter levels read by hand to the nearest half-decibel; three choirs (boys,
youth, adult) in three rooms; power-normalised at 700 Hz and corrected for the room's frequency response.

**The number to hold us to:** singing mf, the youth and adult choirs had "a spectrum slope of about
-10 dB/octave from 700 Hz to 4000 Hz"; the boys' choir about -15. This is a measurement of singers, with a
stated chain, which is exactly what the archive item could not provide.

Measured the same way on our own audio, slope between the 700-900 Hz and 3000-4000 Hz bands:

| source | slope, 700 to 4000 Hz |
| --- | --- |
| choir, soft source (default) | -4.6 dB/octave |
| choir, pulse source | -1.6 dB/octave |
| Mozart item, full mix | -5.9 dB/octave |
| published adult/youth choir, mf | -10.0 dB/octave |

So our choir is **5.4 dB/octave too flat** - too bright above the fundamental - and the pulse source
makes that worse rather than better (-1.6), which is an independent confirmation of its rejection on the
LTAS. The Mozart item sits between the two, which is consistent with it being a real choir through an
unknown transfer and not a usable target on its own.

This is the first target on this lane that comes from a published measurement of the thing being modelled
rather than from a recording whose chain is unknown, and it replaces the 6 s window, the centroid and the
archive item as the reference for the choir's colour.

### The slope depends on how it is fitted, and the published range gives a different number

The first figure quoted here was -4.6 dB/octave, fitted between two band sums (700-900 Hz and
3000-4000 Hz). Fitted the way the paper fits it - a regression over third-octave centres from 700 Hz to
4000 Hz - the same audio gives **-5.8 dB/octave**. Both are in this file on purpose: the range and the
method of a fit are part of the number, and quoting one without them is how two people end up disagreeing
about the same recording.

Third-octave levels, dB relative to 800 Hz, choir alone (soft source) against the Mozart item:

| Hz | 100 | 160 | 200 | 315 | 500 | 630 | 800 | 1000 | 1600 | 2500 | 3150 | 4000 | 6300 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ours | -12.7 | -7.4 | +3.1 | +7.1 | +1.6 | +2.3 | 0.0 | -2.0 | +1.2 | -0.5 | -5.8 | -19.4 | -23.1 |
| Mozart item | -12.5 | -9.6 | -3.3 | +2.3 | +4.0 | +5.2 | 0.0 | -0.6 | -4.8 | -7.2 | -10.0 | -14.5 | -23.7 |

Two different curves: ours peaks at 315 Hz and holds flat to 2 kHz before falling off a cliff between
3.15 and 4 kHz; the reference peaks at 630 Hz and falls steadily above it. Their slopes over 700-4000 are
nearly identical (-5.8 and -6.0) while their shapes differ, which is the case the slope cannot see.

**Still missing: the published curve itself.** The paper's LTAS is a figure, not a table, so the residual
per third-octave cannot be computed against it yet. Digitising that figure is the next step, and until it
is done the target is a slope and not a shape.

### The published curve: located, not yet digitised

Ternstrom 1989, page 15 of the PDF, Fig. 7: "Comparison of choir types. Each curve is an average of six
LTAS of the [song A], mf condition. The spectrum levels and slopes have been normalised for singer power."
The frequency axis is logarithmic and labelled 100 Hz, 200, 500, 5 kHz; the vertical axis is dB.

**Which curve to digitise:** the adult or youth one, the pair the text gives as -10 dB/octave at mf. Not
the boys' choir, which the same text gives as -15 and which is a different population.

**How it will be digitised, so the error is part of the result rather than discovered later:**

- two independent passes, each with its own axis calibration, reporting the maximum disagreement between
  them as the digitisation error;
- the calibration recorded in pixels - where 100 Hz, 700 Hz and 4000 Hz land on the frequency axis and
  what the dB scale is per pixel - so a later reader can check the reading rather than trust it;
- residuals compared against that digitisation error, not against zero: a band inside the error is matched
  and is not a target;
- our side rendered at mf for the comparison, because the published figure is an mf figure and correcting
  a piano rendering toward an mf curve would make the choir loud rather than right.

The page image is saved for the next run. Nothing about the curve is claimed until it has been read twice.

### The residual that matters is peak position, and ours is an octave low

Third-octave peak of the median LTAS, dB relative to each curve's own 800 Hz band:

| source | peak band | level at peak | curve above 1 kHz |
| --- | --- | --- | --- |
| our choir, soft source | **315 Hz** | +7.1 | flat to 2 kHz, then -5.8 at 3.15k, -19.4 at 4k |
| our basses alone | 2000 Hz | +6.3 | rises to 2 kHz then falls slowly |
| Mozart item | 630 Hz | +5.2 | falls steadily above 800 Hz |
| published choirs (Fig. 7, all three curves) | 500-800 Hz | - | - |

So our choir's energy peak sits about an octave below where every curve in Ternstrom's Fig. 7 puts it, and
the basses are not the cause: the bass part alone peaks at 2 kHz, so the 315 Hz peak comes from the upper
three parts. A peak an octave low is a formant position rather than a level, and it is a larger audible
difference than 5 dB of slope anywhere above 2 kHz - which is why the residual table leads with peak
position, then the shape either side of it, then the slope as a summary.

**A third reading of the published curve exists and is recorded as a sanity check, not as a substitute for
the two passes:** a reading of the adult curve giving about 70 dB at 100 Hz, 96 at 500, a peak near 700-800
at about 97, 94 at 1 kHz, 78 at 2 kHz and 66 at 4 kHz, with a stated tolerance of about +/-2 dB and half a
gridline. Its own arithmetic check: 97 to 66 over 2.5 octaves is -12.4 dB/octave, so the paper's -10 is an
average over a curve that bends, and a regression will land near it without the curve matching.

Room effects are second-order next to this: Ternstrom's Fig. 8 shows room-to-room differences of about
+/-3 dB, so a 3 dB residual is not worth chasing while an octave of peak position is.

### Per-part peak position: attempted, and the instrument is invalid as built

One render with the four choir parts in four time slots, each singing its own notes from the six seconds
after the choir entry (four notes per part), dry and uncompressed, then third-octave median LTAS per slot,
dB relative to each part's own 800 Hz band:

| part | peak band | level at peak |
| --- | --- | --- |
| S | 800 Hz | 0.0 |
| A | 630 Hz | +43.3 |
| T | 315 Hz | +37.9 |
| B | 250 Hz | +28.9 |

Those are not measurements of timbre. With four notes per part the spectrum is a harmonic series at one or
two pitches, and a third-octave band either lands on a partial or in the gap between two - so the ratio
between a band and the 800 Hz band can reach 40 dB for reasons that have nothing to do with the voice. The
soprano curve looks sane only because its partials are dense enough to fill the bands.

**What the instrument needs:** enough pitches per part to fill every third-octave band, which means the
whole movement per part rather than six seconds, and a per-part median across it. Until that exists, the
per-part peak claim is not made, and the aggregate numbers earlier in this file stand on their own.

### The instrument refuses instead of reporting a broken measurement

Two changes to the third-octave mode, both from the invalid per-part table:

- **the reference band moved** from 800 Hz to the median of the 400-2500 Hz bands. A single band as
  reference carries no information by construction - it is defined to be zero - and it makes every ratio
  depend on whether that one band happens to sit on a partial;
- **a plausibility bound**: a band more than 20 dB above the reference is refused rather than printed,
  with the reason given. That is the guard the invalid per-part run needed, and it is the same rule as a
  range assertion after a lossy encode: a value outside the physically possible range means the
  measurement failed, not that the world is strange. It is a **magnitude bound on the upper side only**,
  and the measurement below shows that is the correct shape. The region below the reference is not an
  uncovered side of this guard but a **non-discriminating region**: the artefact and a real signal's skirt
  occupy the same range there, so no threshold can separate them. The defect was the prose, which described
  the test as symmetric. See "The 20 dB bound's asymmetry" below.

### The 20 dB bound's asymmetry is the signal's, measured, and the prose was the defect

The guard is `worst[1] - base > 20` in `tools/measure/ltas.py`: it refuses a band more than 20 dB **above** the
400-2500 Hz median and prints everything else, while the prose above described it as "a value outside the
physically possible range", which reads as symmetric. Two readings of that were possible and they call for
opposite fixes, so the prediction above was committed before the run: if any valid render has a band more than
20 dB below its own median, a symmetric bound would refuse valid data and the asymmetry is the signal's.

**It does, in every direction the prediction did not name.** The lowest band against each file's own 400-2500 Hz
median, on valid whole-movement renders:

| render | highest band | lowest band |
| --- | --- | --- |
| whole ensemble | +14.9 | -3.7 |
| both buses dry | +7.0 | -12.0 |
| choir dry | +14.5 | -4.5 |
| orchestra dry | +4.5 | **-22.3** (8 kHz) |
| choir, aggregate | +15.6 | -5.7 |

And on the per-part window renders, the same passage one part at a time: soprano +14.2 highest and **-47.8**
lowest, alto +16.1 and **-40.6**, tenor **REFUSED at +26.9**, bass **REFUSED at +23.2**.

**So the asymmetry is correct and the guard is doing real work on the side it tests.** On the upper side the
bound separates cleanly: the largest reading any valid render produces is +15.6 and the smallest the invalid
per-part windows produce is +23.2, so the threshold sits in a 7.6 dB gap with 4.4 dB of headroom above valid
data and 3.2 dB below invalid. On the lower side no threshold can separate anything: real signals reach -22.3
for an orchestra's 8 kHz band and -47.8 for a soprano's bottom bands, which is the same range the artefact
produces. A symmetric bound would have refused the orchestra stem and both usable per-part windows - three
valid measurements - to catch nothing.

**The prediction held on its direction and missed on its detail, again in the same shape as the export one.**
I said at least one valid render has a band below -20 dB (held), guessed the choir's bottom or top band at -20
to -35 dB (the actual worst on a whole movement is the orchestra's 8 kHz at -22.3, so the right band on the
wrong file), and under-guessed the depth by 13 dB once the per-part windows are included at -47.8.

**The correction to carry forward: when the prediction is about a distribution's extreme, name the file it comes
from last.** The extreme comes from the sample with the most headroom to be extreme, not the one that looks most
likely - which is why I guessed the choir and the orchestra's 8 kHz band answered, and why the per-part windows
went 13 dB deeper than any whole-movement render. The same pattern showed on the export unit: right about the
mechanism, 14 times short on the magnitude, because the band came from one file and the tail from another.

**What changed and what did not.** No threshold moved: the guard still tests one side at 20 dB. The refusal
message now says it tests the upper side only and why, and the comment carries the numbers. The lower-side
readings remain printed and unvalidated, which is what the sites that use them already say - the bass F4 band
"more than 20 dB below the part's own mid bands" carries its companion null, and the per-part tables were
withdrawn as a basis for claims. What was wrong was calling the guard symmetric.

**And the lower side is not an uncovered side of a guard, it is a non-discriminating region.** Those are
different claims and they invite different work. "Blind spot" and "printed-not-checked" both imply a guard that
should exist and does not, so a later reader will try to close it - and will either spend a unit rediscovering
this measurement or close it wrongly and refuse valid data. The valid population reaches -22.3 and -47.8 dB
below its own median and the artefact reaches the same place, so no threshold works there. The honest statement
is that **a deep band is not evidence of anything on its own**, which means those readings get reported with
that on the same line rather than guarded. The sites here that draw a conclusion on such a reading say so: the
bass F4 band carries its null on the same line, and the per-part tables were withdrawn as a basis for claims.

Two clarifications that belong with this. The bass F4 band's companion is the null on the ensemble spectrum,
which measures 0.1 dB - that is the direct test, and it does not depend on the guard. And absolute-level
questions never went through this guard at all: `band-abs.py` reports dBFS with no reference band, so there is
no ratio for a plausibility bound to test, and the 45-52 Hz emptiness is one of those readings.

**Thresholds in this record still without an axis clause**, listed so the remaining work is visible rather
than assumed done: the 1.4 dB coherence bound withdrawn at 3942 (withdrawn, so the clause is moot); the 3 dB
layer-gap scoping that was itself found wrong; the -60 dBFS room-tone target, which is a design target rather
than a gate; the 0.5 dB across-take loudness tolerance in G6; the 12-TET cents tolerance in M2; and the
per-band 0.75 cell requirement in the curve tables, whose extent companion is the count of cells inside
(87 to 155 of 165) and whose magnitude clause is the same shape as the 0.75 pair retention above.

Re-run on the same choir audio with the new reference, the numbers shift by about 1.2 dB (the 800 Hz band
was itself 1.2 dB below the 400-2500 median) and the slope is unchanged at -5.8 dB/octave, which is the
useful property of a slope: it does not care where the curve is anchored.

## Per-part LTAS: shapes measured, absolute levels NOT measured, and the two do not yet reconcile

Five renders of one window (bars 8-16 from 41.8 s, 20 s, 16/14/16/14 notes, 10/8/8/10 distinct pitches, 60
in the ensemble), dry, no compressor, aspiration on, 22050 Hz, one page session. Each part is rendered alone
and the ensemble is rendered from the same events, so the five files differ only in which parts are present.

**Two peaks per part, because they are two measurements and the first version of this table printed the
second under a heading that read as the first.** The energy peak is where the part's absolute power sits;
the shape peak is the top of its curve normalised to its own 400-2500 Hz median. They disagree by up to
four bands on three of the four parts, and the disagreement is information: B's power sits at 200 Hz while
its normalised shape peaks at 2000 Hz, which says B carries a great deal of fundamental relative to
everything above it.

| part | ENERGY peak | re its own energy median | SHAPE peak | re its own 400-2500 median | shape, 100 Hz to 4000 Hz |
| --- | --- | --- | --- | --- | --- |
| S | 800 Hz | +14.2 dB | 2500 Hz | +6.8 dB | rises monotonically from -33 to +6.8 |
| A | 630 Hz | +16.1 dB | 2500 Hz | +5.9 dB | flat 400-1000, rises to +5 at 4k |
| T | 315 Hz | +26.9 dB | 2500 Hz | +7.6 dB | bump at 315, rises to +7.6 at 2.5k |
| B | 200 Hz | +23.2 dB | 2000 Hz | +7.2 dB | flat 200-1000, rises to +7 at 2k |
| choir, all four together | 800 Hz | +10.2 dB | 630 Hz | +3.5 dB | falls above 1 kHz to -4 at 8k |
| published choirs (Ternstrom Fig. 7) | - | - | 500-800 Hz | - | falls above the peak |

The shape peak is **not stable** across the choices around it. The earlier 45 s aspiration-off run read it
as S 2500 (4000 with aspiration off), A 4000, T 2500, B 4000; an ensemble file from a different window
through the shipped chain read 630 Hz at +10.6 dB, where today's same-run ensemble reads 630 Hz at +3.5 dB
in shape and 800 Hz at +10.2 dB in energy. How far the shape peak moves with window, aspiration and chain
is **unmeasured**, and until it is measured no single band from this table is a claim about the voice.

**CORRECTION (same day, measured):** the paragraph that stood here said the solo and ensemble paths were
not rendering at comparable levels, on the strength of a 27 dB gap in the 630 Hz band between four solo
renders and the ensemble render. The paths are comparable and the gap was the statistic. It is withdrawn
below with the measurement that withdrew it.

### The level path, printed stage by stage

`tools/measure/levelpath.js` renders one bar range five ways - S, A, T, B alone, then all four - through
one page session with identical flags (`AURELIA_DRY`, `AURELIA_NOCOMP`), and prints every gain between the
note and the sample for each path, plus the measured peak and rms of each render. Bars 8-16 at 41.8 s,
20 s window, 22050 Hz, 16/14/16/14/60 notes.

| stage | S | A | T | B | ensemble |
| --- | --- | --- | --- | --- | --- |
| bus level | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| pan | -0.24 | -0.08 | +0.08 | +0.24 | same |
| per-note body peak | 0.442 / 0.226 | 0.491 / 0.251 | 0.494 / 0.253 | 0.568 / 0.291 | same per part |
| singers per note | 12 | 12 | 12 | 12 | 12 |
| per-singer gain base | 0.09238 | 0.09238 | 0.09238 | 0.09238 | 0.09238 |
| tract out gain | 0.57735 | 0.57735 | 0.57735 | 0.57735 | 0.57735 |
| source trim | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| dropped routes | 0 | 0 | 0 | 0 | 0 |
| master gain | 0.4694 | | | | 0.4694 |

Master is the same node in every render: anchor -6.993 dB, limiter absent so the anchor is applied as a
master-gain trim, wet 0.62 with the dry hook, compressor bypassed. There is no stage at which one path
differs from the other by any amount, let alone 27 dB.

Full-band rms, measured on the renders: S -29.14, A -31.17, T -32.45, B -32.79, ensemble -25.06 dBFS. The
sum of the four parts' energies is -25.11 dBFS. **0.05 dB from the measured ensemble.**

### The ensemble per-band sum check, on energy

Third-octave band power is additive when the four parts are added incoherently; a level in dBFS is not.
`tools/measure/band-abs.py` sums each part's band power and compares it with the ensemble's, 100 Hz to
8 kHz:

| band | S+A+T+B | ensemble | diff |
| --- | --- | --- | --- |
| 100 | -42.3 | -39.7 | +2.6 |
| 200 | -36.4 | -36.4 | +0.1 |
| 315 | -33.2 | -33.4 | -0.2 |
| 500 | -36.9 | -36.0 | +0.9 |
| 630 | -32.0 | -32.4 | -0.4 |
| 800 | -31.1 | -31.8 | -0.7 |
| 1000 | -41.1 | -42.0 | -0.9 |
| 2000 | -51.8 | -52.3 | -0.6 |
| 4000 | -50.3 | -50.5 | -0.2 |
| 8000 | -49.9 | -49.6 | +0.3 |

Median |difference| **0.7 dB**, maximum **2.6 dB** (100 Hz), over all twenty bands. The sum check passes:
the ensemble is what its parts are, added.

### Why the 27 dB was not real

The same comparison on a **median** PSD is off by +19.4 dB at 315 Hz, +14.9 dB at 630 Hz, and +1.4 dB at
8 kHz. A median is not additive. Each part's median frame is a frame in which that part is typical, and
those frames are different frames; the ensemble's median frame is a frame in which the whole choir is
sounding. Adding medians of signals that are not co-active invents energy in the bands the parts occupy at
different times - which is exactly the low band here. The earlier per-part numbers were also taken from a
four-slot render (`parts2.wav`, 45 s slots) whose slot boundaries had to be trusted by hand.

So the instrument rule this lane already learned about windows applies to statistics as well: **an energy
sum check has to be done on energy, and a median answers "what does a typical frame look like", not "where
is the power".** Both are now printed side by side by `band-abs.py --avg`.

### What the ensemble spectrum looks like, both ways

| statistic | peak band | level at peak, re the 400-2500 Hz median | at 2 kHz |
| --- | --- | --- | --- |
| energy (mean) PSD | 800 Hz | +10.2 dB | -10.4 dB |
| median PSD | 630 Hz | +10.6 dB | -1.0 dB |

Both peaks sit inside the published 500-800 Hz band for adult and youth choirs, at its top edge and its
middle. The two statistics differ by 9 dB at 2 kHz, so which one is quoted matters, and the reference
figure's own statistic has to be matched before any comparison to it is a comparison.

The per-part ENERGY peaks are a different question from the per-part SHAPE peaks in the table above, and
they disagree: B 200 Hz, T 315 Hz, A 630 Hz, S 800 Hz. That is where each part's absolute power sits - its
own fundamental region - not where its formant shape peaks. A voice's absolute spectrum and its normalised
shape are two different measurements, and the table above reports the second while looking like the first.

**Still unmeasured:** the per-part F1 expectation, which needs its own source rather than being inferred
from the ensemble figure; the per-part peak position judged against it (the energy and median readings
disagree and the reference's statistic is not yet matched); and the dynamics architecture with its noise
floor.

## The reference's statistic, read out of the source

Ternstrom, S. (1989), STL-QPSR 30(3) 15-31, https://www.speech.kth.se/qpsr/1989/1989_30_3_015-031.pdf.
Read from the paper, not from a summary of it:

- **Instrument:** a bank of 31 analog third-octave band-pass filters, 20 Hz to 20 kHz (2.3), read to the
  nearest half-decibel and entered into a spreadsheet by hand. Third-octave bands, not FFT bins.
- **Averaging:** "equivalent (time-averaged) SL" (3.3) - an ENERGY average over the item, then an average
  of six LTAS of the [song A, mf] condition per curve (Fig. 7 caption). Not a median frame.
- **Normalisation:** "normalized for power level at 700 Hz" (3.5.3), with a slope correction using the
  g(f) factors measured in 3.5.1, room characteristics subtracted, scaled to the power of one average
  singer.
- **Stated result:** at mf, youth and adult choir types both about **-10 dB/octave from 700 Hz to 4000 Hz**;
  the boy type about -15.

**One wrinkle worth stating rather than resolving:** the paper's own filter bank has no 700 Hz band. Its
standard series runs 500, 630, 800, so 700 Hz falls inside the 630 Hz band, a tenth of an octave below its
708 Hz edge. "Normalised at 700 Hz" is therefore at the 630 Hz band or between two bands, and a comparison
that normalises at 630 carries up to a third of an octave of uncertainty in where the pivot sits.

**What can and cannot be matched.** `ltas.py --third --avg mean --norm 630` matches the averaging and the
pivot. Two differences cannot be removed: their g(f) slope correction is a property of their recording chain
and their choirs, and it cannot be applied to a synthetic render; and their room correction has no
counterpart here (our render is dry, which is the point of it). Any shape comparison against Fig. 7 carries
those two differences and they are not known to be small.

Our ensemble on bars 8-16, matched as far as it goes:

| band | 100 | 200 | 315 | 500 | 630 | 800 | 1000 | 2000 | 4000 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ours, energy, re 630 | -7.3 | -3.9 | -1.0 | -3.5 | 0.0 | +0.6 | -9.5 | -19.9 | -18.1 |
| reference adult, re its 700-800 peak (parent's reading) | -27 | - | - | -1 | - | 0 | -3 | -19 | -31 |

Two disagreements stand out and neither is judged yet: our low end is about 20 dB hot at 100 Hz, and our
4 kHz is about 13 dB hot. The slope over 700-4000 Hz is **-6.9 dB/octave on this statistic**, against +0.1
on a median average with a 400-2500 median pivot and -5.8 / -4.6 on the two earlier fits. **The slope is
statistic-dependent to 7 dB/octave**, so no slope is quotable until the statistic is named beside it, and
the -10 dB/octave comparison is made on the reference's statistic or not at all.

## Is the mid peak one parameter or two defects? (pivot first, then width)

Two gaps against the reference's curve, both of the same sign - ours hotter at 100 Hz (about 19 dB) and
at 4 kHz (about 12 dB) - could be one property (a mid peak that is less sharp) or two independent
defects. Ordered as the pivot test first, because it decides how much weight the rest carries.

**Pivot sensitivity.** Our pivot shift from the 630 Hz band to the 800 Hz band is **+0.6 dB on every
band** (measured). On the reference's side, its 500 Hz point reads -1 dB re its 700-800 peak, so its own
630 Hz value is within about 0.5 dB of the pivot by that reading. Total pivot uncertainty **about
1.1 dB**, against gaps of **19.1 dB at 100 Hz** and **12.3 dB at 4 kHz** (both curves aligned at 800 Hz).
The pivot is settled and is not part of the answer.

Aligned at 800 Hz, ours minus theirs: 100 Hz **+19.1**, 500 **-3.1**, 1000 **-7.1**, 2000 **-1.5**,
4000 **+12.3** dB.

**Width test** (`tools/measure/peak-width.py`, a sloping floor plus one Gaussian bump in log2 f):

| fit | floor slope b | bump c | centre x0 | width sigma |
| --- | --- | --- | --- | --- |
| ours | -1.06 | 15.01 | -0.46 | **0.90 octaves** |
| reference | -0.98 | 32.95 | +0.12 | **1.22 octaves** |

Our peak is NARROWER than the reference's, not wider, so the "ours is flatter" reading of the two gaps is
wrong as stated. Freezing our width at the reference's 1.22 octaves and refitting the rest closes the top
end and not the bottom: residual at 4 kHz **0.1 dB**, at 100 Hz **-6.1 dB**, rms over all bands 3.0 dB.

**So the single-width hypothesis is rejected as a single explanation.** One width accounts for the 4 kHz
gap; the 100 Hz gap survives it by 6 dB and is three times larger than the width effect. Two separate
investigations are earned, and the low end is the bigger of the two.

What our curve actually is, which the two-gap framing hid: a **plateau from 200 Hz to 800 Hz** (-3.9, -4.0,
-1.0, -3.5, 0.0, +0.6), then a **step down at 1 kHz** (-9.5 at 1000, -15.0 at 1250) and a **flat shelf to
8 kHz** (-15 to -19). The reference is a single peak falling about 25-30 dB by 4 kHz. That is a shape
difference, not a width difference, and the step at 1 kHz is the first thing to measure.

**Caveat on the reference curve used here:** it is read by eye off Fig. 7 at about +/-2 dB. Its implied
slope over 700-4000 Hz is -12.3 dB/octave, which disagrees with the paper's own stated -10 dB/octave for
both adult and youth types. The stated slope is the firmer number; the eyeballed curve is good enough to
locate gaps of 12-19 dB and not good enough to grade a 2 dB one.

## The 1 kHz step, asked as a chain question

A plateau to 800 Hz, a 5.5 dB step down by 1.25 kHz and a shelf to 8 kHz is not a voice shape; a corner
at 1 kHz is what a filter or a crossover looks like. So the question is which stage makes the corner, and
`tools/measure/stage-tap.js` answers it by rendering one stage at a time (`AURELIA_TAP`): the raw source
into the formant filters, the output of the formant cascade and radiation shelf, the note after its
envelope, and the shipped path. Same 16 soprano notes, bars 8-16, energy average, re 630 Hz.

| band | bank (source) | out (formants+radiation) | body (envelope) | none (shipped) |
| --- | --- | --- | --- | --- |
| 400 | -2.3 | -4.7 | -5.3 | -5.2 |
| 500 | -5.1 | -7.6 | -9.7 | -9.7 |
| 630 | 0.0 | 0.0 | 0.0 | 0.0 |
| 800 | -1.6 | +0.8 | +4.5 | +4.4 |
| 1000 | -15.0 | -13.8 | -9.4 | -9.4 |
| 1250 | -13.2 | -16.2 | -13.2 | -13.2 |
| 2000 | -19.8 | -22.2 | -19.5 | -18.6 |
| 4000 | -25.3 | -35.7 | -35.4 | -21.1 |
| 8000 | -26.2 | -38.9 | -38.6 | -20.7 |

**The step is at the source, before any filter.** 800 to 1000 Hz: **13.4 dB at the source tap**, 14.6 dB
after the formant cascade, 13.9 dB after the envelope, 13.8 dB in the shipped path. Nothing in the voice
adds it, and nothing removes it. It is the harmonic content of the note range: the soprano part in this
window sings MIDI 69-81 (440-880 Hz), so every fundamental is below 900 Hz and above 1 kHz there are only
upper harmonics. **A choir's LTAS has the same step for the same reason** - the reference's curve falls
from its 500-800 Hz peak too. What differs from the reference is how FAR it falls, not whether it steps.

So the step is not a bug and the framing that produced it was wrong: it is a property of measuring one
part in a narrow range, and it would be a property of any choir singing that range.

**One stage difference is measured and NOT explained, and it is reported rather than attributed.** Between
the body tap and the destination, 4-8 kHz rises by **14.3 and 17.9 dB** (4000: -35.4 to -21.1; 8000:
-38.6 to -20.7) while 400 Hz to 2 kHz moves by under 1 dB. The stages in between are the bus gain (1.0),
the choir's 9 kHz lowpass (a cut, not a lift), the pan, the master gain (0.4694, flat) and the bypassed
compressor. None of them lifts 4-8 kHz by 14 dB. The wet send cannot be the cause either: with
`AURELIA_DRY` the reverb buffer is a one-sample buffer of zeros, so the send contributes silence. The next
step is a tap on the bus itself, which names it or eliminates the bus.

**Not graded:** the 4 kHz gap against the reference stays ungraded until the figure is read properly or the
paper's stated -10 dB/octave is used as the anchor, per the standing order.

### The 4-8 kHz "lift" is a measurement artefact, checked before any stage was blamed

Ordered: verify the two taps are measured the same way before hunting a stage. They are - one
`Engine.render` call each, same 22050 Hz buffer, same analyser, same normalisation, and the shipped-path
render reproduces the earlier file to the sample level (-6.13 peak, -29.14 rms both times).

So the comparison was moved into the signal domain instead: a Welch cross-spectrum between the body tap
and the shipped path, magnitude and coherence per third-octave band.

| band | body -> none | coherence |
| --- | --- | --- |
| 400 | -9.7 dB | 0.57 |
| 500 | -9.7 | 0.65 |
| 630 | -9.7 | 0.98 |
| 800 | -9.7 | 0.93 |
| 1250 | -9.7 | 0.78 |
| 2000 | -8.8 | 0.42 |
| 3150 | +1.9 | 0.09 |
| 4000 | +4.6 | 0.06 |
| 6300 | +7.2 | 0.04 |
| 8000 | +8.2 | 0.05 |

From 400 Hz to 1.25 kHz the transfer is **flat at -9.7 dB with coherence 0.78 to 0.98**: the stages
between the two taps are a constant gain there, which is what the master gain and the pan should be.
Above 3 kHz **coherence collapses to 0.04-0.09**, which means the two renders are not linearly related at
all up there - there is no filter to find, because a filter preserves coherence. A direct tap and a path
through biquads, a panner and a master do not share a sample alignment, and a few samples of offset
destroys coherence at 8 kHz (period 2.75 samples at 22050 Hz) while leaving it intact at 630 Hz (period 35
samples). The HF content is also the burstiest part of the signal, so an unaligned band comparison reads a
difference that is between two moments, not between two stages.

**Conclusion: the 14 dB "lift" is not a stage and there is nothing to fix.** The instrument for a chain
question at high frequency is a STATIONARY input - the existing `AURELIA_PROBE` white-noise hook through
each stage - where alignment does not matter, not a musical excerpt whose HF is onset-driven.

## Low end, first measurement: which part carries it

The +19 dB at 100 Hz against the reference is not spread across the choir. Energy average, each part's
share of the ensemble's band power, same five renders:

| band | ensemble dBFS | S | A | T | B | dominant |
| --- | --- | --- | --- | --- | --- | --- |
| 100 | -39.7 | 0.0% | 0.0% | 0.0% | 54.9% | B |
| 125 | -47.5 | 0.0% | 0.0% | 0.0% | 89.6% | B |
| 160 | -42.2 | 0.0% | 0.0% | 4.0% | 63.6% | B |
| 200 | -36.4 | 0.0% | 0.0% | 19.4% | 78.6% | B |
| 250 | -36.4 | 0.0% | 1.2% | 11.2% | 70.6% | B |
| 315 | -33.4 | 0.0% | 9.9% | 94.7% | 0.8% | T |
| 400 | -34.8 | 25.0% | 47.8% | 4.1% | 5.1% | A |
| 500 | -36.0 | 11.5% | 62.5% | 0.3% | 6.2% | A |
| 630 | -32.4 | 47.7% | 57.1% | 3.5% | 0.7% | A |

Shares are of the ensemble's power, so they sum below 100% wherever the ensemble exceeds the sum of its
parts (2.6 dB at 100 Hz, the worst band of the sum check).

**Everything below 315 Hz is the bass part** (55-90% of the band power) and the 315 Hz band is the tenor.
The mid is the alto and soprano. So the low-end gap is a question about the bass voice's
fundamental-to-upper-spectrum balance, measured on the bass part alone, and it cannot be answered against
the mixed-choir curve: the reference's Fig. 7 is an adult mixed choir, and a per-part claim needs a
per-part source. That source does not exist in this lane yet, so **the bass part's balance is measured and
unsourced** - the next run measures it, and no verdict is quoted until a reference for a bass section is
found rather than inferred.

## Is the bass an outlier among our own four parts? No.

Reference-free test, so it can grade something without the bass-section source this lane does not have. The
same rule for every part: take the part's own note range in the measured window, let fm be the geometric
mean of that range, and compare the energy in fm/1.5 to fm*1.5 (its fundamental region) with the energy in
2fm to 4fm (its upper partials). Energy average, three third-octave bands in each window for every part.

| part | f0 range Hz | fundamental band | upper band | fund dBFS | upper dBFS | upper - fund |
| --- | --- | --- | --- | --- | --- | --- |
| S | 440-880 | 415-933 | 1245-2489 | -29.7 | -45.5 | **-15.7** |
| A | 277-587 | 269-605 | 807-1614 | -34.4 | -43.2 | **-8.8** |
| T | 175-349 | 165-370 | 494-988 | -33.0 | -46.7 | **-13.7** |
| B | 98-247 | 104-233 | 311-622 | -36.3 | -44.4 | **-8.2** |

Mean -11.6 dB, sd 3.2 dB. Deviations: S -1.3 sd, A +0.9, T -0.7, B +1.1.

**The bass is not an outlier, and certainly not in the direction that would explain a hot low end.** If the
bass put too much power into its fundamental relative to its upper partials, its upper-minus-fundamental
figure would sit far below the others. It is the highest of the four. The largest deviation in the set is
the soprano, at -1.3 sd, in the direction of the most fundamental-heavy balance.

So the +19 dB at 100 Hz is **not a bass-part anomaly**: it is a property of the ensemble, and within our own
four parts no voice is internally inconsistent in how much energy it puts above its fundamental. That also
means an internal-consistency argument cannot grade the bass, and the external source is still needed - the
finding stands as "our ensemble's power below 315 Hz is 55-90% bass" with no grade attached.

## Singer counts: what our render is, and what the reference's scaling can and cannot do

**Ours.** `AURELIA_SINGERS` defaults to 12 and is passed to every choir note of every part, and every
part's bus gain is 1.0. So the render is 12 singers per note per part, a **1:1:1:1 mixture**, 48 voices
when all four parts sound.

**The reference.** Section 2.2.1 gives member counts only - boys' 16, youth 30, adult 27 - and no part
sizes. Section 3.5.3 scales each curve "to show the power of one average singer in that choir": a
whole-choir average, not a per-part weighting, and it is silent on part sizes.

**What that means for the comparison.** A shape comparison is normalised, so the overall singer count (12
against 27) cancels and cannot move any band. The only live part of the hypothesis is the **mixture
weighting**: the reference's curve is a mixture weighted by an unstated part distribution, ours is uniform
1:1:1:1. That is a real difference in what the two curves represent.

**It cannot explain the low end, and the arithmetic says so.** Moving the 100 Hz band by 19 dB through part
counts alone would take about **79 times as many basses relative to the rest** (10^(19/10) = 79). A
27-member choir cannot have that distribution. So the low end stays open, and the 1987 KTH QPSR paper
("Formant frequencies in choir singers", 28(4) 43-55) is the next lead - it may carry per-part formant
data, which would serve both this question and the per-part F1 expectation that has been waiting.

## Is the 100 Hz energy on harmonics or between them? On harmonics, and only on five notes

Per bass note in the window (14 notes), the 100 Hz band (89-112 Hz) during that note, against the note's
60-1000 Hz total:

| f0 | 100 Hz band | 60-1000 Hz | band minus total | f0 inside the band |
| --- | --- | --- | --- | --- |
| 246.9 | -101.6 | -29.8 | -71.8 | no |
| 233.1 | -103.9 | -28.2 | -75.7 | no |
| 220.0 | -101.4 | -28.7 | -72.7 | no |
| 220.0 | -98.3 | -25.9 | -72.4 | no |
| 138.6 | -109.5 | -38.3 | -71.2 | no |
| 110.0 | -36.6 | -35.6 | -0.9 | **yes** |
| 146.8 | -106.7 | -37.2 | -69.4 | no |
| 110.0 | -41.6 | -39.9 | -1.8 | **yes** |
| 164.8 | -106.0 | -35.6 | -70.3 | no |
| 110.0 | -40.4 | -39.3 | -1.1 | **yes** |
| 174.6 | -108.6 | -36.3 | -72.3 | no |
| 110.0 | -39.4 | -38.2 | -1.3 | **yes** |
| 196.0 | -104.6 | -26.3 | -78.3 | no |
| 98.0 | -33.4 | -32.7 | -0.7 | **yes** |

**Every note whose fundamental is inside the band puts the whole note's energy there** (-0.7 to -1.8 dB
below the 60-1000 Hz total); **every note above the band leaves the band 69-78 dB down.** So the 100 Hz
energy is on the sung fundamental and nothing is between harmonics: no body resonance, no sample noise, no
proximity artefact. It is the voice.

**Which also means the +19 dB depends on the excerpt.** Five of fourteen bass notes in this 20 s window sit
at 98-110 Hz; a window with none would show no low-end gap at all. The low-end figure is therefore a figure
about a passage as much as about a voice, and the next measurement is a longer window before any conclusion
about the bass's balance is drawn.

## The whole piece, and why every level number now carries its window

`tools/measure/wholepiece.js` renders the whole work, choir only: 388 notes, 181.0 s. Bass 89 notes,
f0 87.3-293.7 Hz, **20 of them at 98-110 Hz** (22% of bass notes, against 5 of 14 = 36% in the 20 s
excerpt). Energy average, re the 630 Hz band, window printed on the line:

| band | whole piece (388 notes, 181.0 s) | bars 8-16 (60 notes, 20 s) | difference |
| --- | --- | --- | --- |
| 100 | **-10.6** | -7.3 | -3.3 |
| 125 | -9.1 | -15.1 | +6.0 |
| 160 | -6.9 | -9.8 | +2.9 |
| 200 | -5.4 | -3.9 | -1.5 |
| 315 | -1.2 | -1.0 | -0.2 |
| 400 | -1.5 | -2.4 | +0.9 |
| 500 | -6.8 | -3.5 | -3.3 |
| 630 | 0.0 | 0.0 | - |
| 800 | **-4.8** | **+0.6** | -5.4 |
| 1000 | -15.0 | -9.5 | -5.5 |
| 2000 | -18.3 | -19.9 | +1.6 |
| 4000 | -16.6 | -18.1 | +1.5 |
| slope 700-4000 | **-3.7 dB/oct** | **-6.9 dB/oct** | +3.2 |

**The window moves the peak band and the slope.** Over the whole piece the peak of the energy curve is the
630 Hz band (800 Hz is 4.8 dB below it); in the excerpt it was 800 Hz. The slope over 700-4000 Hz is -3.7
dB/octave over the piece against -6.9 in the excerpt, and -10 published. Bands differ by up to 6 dB. So the
excerpt's numbers were passage-specific, and the whole-piece figure is the one to quote from here on.

The low end against the reference is still the largest gap: **-10.6 against -27, about 16 dB**, on a figure
that now covers the whole work and 388 notes rather than twenty seconds.

**Structural change:** `band-abs.py` and `ltas.py` print a `window:` field on every level line, and it reads
`NOT STATED` when none is given. A number that cannot travel without its window cannot be compared to a
differently-windowed one by accident, including by this lane three runs from now.

## The per-part formant source, found: bass section, sung /o/

Ternstrom, S. & Sundberg, J. (1987), "Formant frequencies in choir singers", STL-QPSR 28(4) 43-55,
https://www.speech.kth.se/qpsr/1987/1987_28_4_043-055.pdf. Eight members of the bass section of a good
amateur choir, reading a text aloud and then singing it, vowel /o/ at two points in the phrase, population
size 8. Table I, Hz:

| formant | speech mean | SD | singing mean | SD |
| --- | --- | --- | --- | --- |
| F1 | 396 | 38 | **396** | **32** |
| F2 | 741 | 57 | **767** | **52** |
| F3 | 2447 | 192 | **2349** | **91** |
| F4 | 3178 | 68 | **2975** | **192** |

Our bass formants for /o/ in `js/engine.js` (`F.B.o`): 400, 750, 2400, 2600 Hz. Against the singing means:

| formant | ours | choir basses | difference | in SDs |
| --- | --- | --- | --- | --- |
| F1 | 400 | 396 | +4 Hz | **+0.1** |
| F2 | 750 | 767 | -17 Hz | **-0.3** |
| F3 | 2400 | 2349 | +51 Hz | **+0.6** |
| F4 | 2600 | 2975 | -375 Hz | **-1.9** |

**F1, F2 and F3 are inside one standard deviation of the bass-section measurement. F4 is 1.9 SD low.**
The per-part F1 expectation that has been open since the start of the lane is now sourced for the bass on
the vowel /o/: **396 Hz, SD 32**. Table I carries only /o/; the other vowels appear as a chart in Fig. 3, so
this is a sourced expectation for one vowel, not a general per-vowel table.

**It does not explain the low end.** 100 Hz is well below the lowest formant (396 Hz), so the tract cannot
set the level there; that band is the glottal source, and the paper measures formants rather than source
spectra. The 100 Hz gap against the reference therefore stays **measured and unsourced on the source side**,
and this paper does not close it.

## Setting the bass /o/ F4 to the sourced value moves nothing in the ensemble spectrum

Ordered: set F4 to 2975 Hz (Ternstrom & Sundberg 1987, sung /o/, SD 192) from 2600, then re-measure the
whole piece with the window printed. The change is in `js/engine.js` (`F.B.o` now 400, 750, 2400, 2975,
2900), index.html is restamped, and the served file was checked to carry the new value before the render
was trusted - `curl http://127.0.0.1:8000/js/engine.js` returns `o:[[400,750,2400,2975`.

Whole piece, 388 notes, 181.0 s, energy average, re 630 Hz, before and after:

| band | 100 | 315 | 630 | 800 | 1000 | 2000 | 3150 | 4000 | 6300 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| F4 2600 | -10.6 | -1.2 | 0.0 | -4.8 | -15.0 | -18.3 | -17.3 | -16.6 | -14.4 |
| F4 2975 | -10.6 | -1.2 | 0.0 | -4.8 | -15.0 | -18.3 | -17.3 | -16.6 | -14.4 |

**Identical to the printed precision at all twenty bands**, and the slope is -3.7 dB/octave both times.
The bass sings /o/ on 11 of its 89 notes, so this is a real null and not a missing vowel: the bass's fourth
formant is not where the ensemble's 3-4 kHz band gets its level, which is consistent with the bass sitting
about 5 dB below the ensemble total there.

So the correction stands on the source - our bass F4 was 1.9 SD from a measured bass section and now is not
- and it is **not a lever on the ungraded 4 kHz gap**. Whether it moves the BASS PART's own spectrum is a
per-part question and has not been measured; the ensemble test cannot see it.

**Fifth formant left where it was:** with F4 at 2975 the table's fifth value (2900, no source, generic) now
sits below F4, so it is no longer a separate resonator in any meaningful sense. It is recorded as unsourced
rather than adjusted to a number nothing measured.

### Removing the fifth formant: the assertion named the path

The first attempt crashed at the Q assignment with "the provided float value is non-finite". Instrumenting
the indexing site instead of reading for the cause produced the answer in two runs:

1. `formant bandwidth undefined: part B vowel o index 4 fk NaN` - the loop ran to index 4 of a four-entry
   table and multiplied an undefined frequency.
2. `formant bandwidth undefined: part B vowel o index 4 fk 2914` - after guarding the missing frequency,
   index 4 still arrived with a **finite** frequency and no bandwidth. The cause is a **vowel glide**:
   `ff` comes from the PREVIOUS vowel and `bw` from the current one, so a four-formant /o/ reached after a
   five-formant vowel asks for a bandwidth that does not exist. A length comparison between the two is
   meaningless for the same reason, and the first version of the assertion made that mistake too.

**Fix:** bound the cascade by both tables, `nf = Math.min(5, ff.length, bw.length)`, so a voice may carry
any number of formants. The assertion stays, so the next table edit that reaches past a bandwidth names
itself rather than surfacing three lines later as a non-finite float.

**Result:** the bass /o/ now carries the four sourced formants, **400, 750, 2400, 2975 Hz - monotonic**, with
no unsourced fifth term. Whole piece, 388 notes, 181.0 s, energy average, re 630 Hz: **identical at all
twenty bands to the five-formant render, slope -3.7 dB/octave both times.** So the fifth formant was doing
nothing measurable in this work, which is now a measurement rather than an assumption.

Both changes - F4 2600 to 2975, and removing the fifth term - are null on the ensemble spectrum. Whether
either moves the BASS PART's own spectrum is a per-part question and is not measured.

### The bass part alone, before and after the sourcing change

The ensemble null was not a null on the thing that changed: the bass is a small share of the whole piece.
So the bass part was rendered alone over the whole work - 89 notes, 181.0 s - with the sourced table (400,
750, 2400, 2975, four formants) and with the old one (400, 750, 2400, 2600, 2900, five formants).

| band | 100 | 200 | 250 | 315 | 500 | 630 | 800 | 1000 | 2000 | 3150 | 4000 | 6300 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sourced F4 2975, 4 formants | +10.8 | +13.7 | +15.0 | +9.1 | +2.9 | 0.0 | -4.0 | -5.4 | -3.5 | -2.3 | -1.3 | +0.1 |
| old F4 2600, 5 formants | +10.7 | +13.7 | +14.9 | +9.1 | +3.0 | 0.0 | -3.9 | -5.4 | -3.5 | -2.4 | -1.4 | +0.1 |

**Every band is within 0.1 dB, on the part the change was made for.** Slope +1.5 dB/octave both times.

So the sourcing correction is real on the source - our bass F4 was 1.9 SD from a measured bass section and
now matches it - and it is **inaudible in this work at third-octave resolution**: the fourth formant sits
more than 20 dB below the part's own mid bands - a non-discriminating region, since a valid render reaches
-22.3 dB and a per-part window -47.8 dB there, so that reading is not evidence on its own and the null beside
it is what carries the conclusion - so moving it 375 Hz moves no band by a printable amount.
That is worth knowing before anything is built on top of the correction, and it is not a reason to undo it:
the model is now sourced where it was not.

The bass's own curve is also worth recording for what it is not: its energy peaks at 250 Hz (+15.0), is
+10.8 at 100 Hz and -1.3 at 4 kHz, i.e. a part whose power is all in its fundamental region - which is the
same fact as the 55-90% low-end share, seen from the part's side.

## The 100 Hz gap closes as measured and unsourced, with the reason

The low-end question was reclassified correctly: 100 Hz is far below the bass's lowest formant (396 Hz), so
the band is the glottal source, not the tract, and a formant study could never answer it. One search pass
for a source-spectrum reference, and what came back:

- **"The level of the 'singing formant' and the source spectra of professional bass singers"** (KTH QPSR)
  names exactly the quantity needed. It is reachable only as a CiteSeerX summary, which returns no content;
  no PDF was found on the KTH host in a domain-restricted pass.
- **"Waveform and spectrum of the glottal voice source"** (Sundberg & Gauffin, STL-QPSR 19(2-3) 35-50, 1978,
  https://www.speech.kth.se/qpsr/1978/1978_19_2-3_035-050.pdf) - opened. It reports glottal flow waveforms
  and spectra, and relationships between overall SPL and the level of the fundamental (a 10 dB rise in SPL
  accompanying a 4 dB rise in fundamental level), with SPL given at 0.5 m per subject and condition.
- **"Data on the glottal voice source behavior in vowel production"** (1980) and the singer's-formant papers
  are the same family.

**Why none of them grades the gap.** They report either a **normalised** source envelope - a shape, which is
what we already have - or an **absolute SPL** at a stated distance. Our render has no SPL calibration: it is
a float buffer whose level is set by an anchor gain chosen for loudness matching against a download. A ratio
between two bands is calibration-free and comparable; an absolute level is not. So the retrievable sources
answer a question this render cannot be asked, and the one source that names the right quantity is not
retrievable.

**Finding, closed:** our ensemble carries about **16 dB more energy at 100 Hz relative to its 630 Hz band
than Ternstrom's adult mixed-choir curve**, on a whole-work window (388 notes, 181.0 s), the energy average,
pivoted at 630 Hz.

**Corrected 2026-12-14, two things.** First, the band edge: the 16 dB is one number and it needs its edge to
travel - it is a band ratio pivoted at 630 Hz over a whole-work window. The independent critique, measuring the
100 Hz *point* of the same adult curve, gets about 23 dB. Those are different questions (an integrated band ratio
against a point on a curve), not two answers to one, and neither may be quoted without its edge. Second, the
source: this paragraph used to say the excess "is the sung fundamental", as a general claim about the bass part.
The critique's attribution is the better one - the excess is **the score's lowest line, the Vc/Cb at written
pitch**, and in m29-30 the choir is a fifth to an octave above the low strings. That changes what a fix would
target, which is the whole point of taking the correction. **No reachable source states the reference quantity for a bass voice or a choir in
a form comparable to an uncalibrated render**, so it stays ungraded. Grading it would need either a
calibrated render (an SPL anchor this lane does not have) or a source that reports the low-band-to-mid ratio
directly.

## Part weighting does not explain the 16 dB, and the arithmetic says so without a source

Our render: `AURELIA_SINGERS` = 12 for every choir note of every part, and every part's bus gain is 1.0. So
the weighting is **1:1:1:1 by count and by gain - the bass is 25% of the singers and 25% of the gain.**

Explaining 16 dB at 100 Hz through weighting alone would need the bass share multiplied by 10^(16/10) =
**40**, i.e. a choir that is about **91% basses**. No mixed choir is that, and Ternstrom 1989 does not state
its part sizes at all (only 16 / 30 / 27 members), so the exact comparison of shares cannot be sourced - but
the arithmetic bound settles it without the source.

**So the excess is not the arrangement being bass-heavy.** The weighting is uniform, a mixed choir's bass
share is not far from uniform either, and the factor required is 40. The 16 dB stays a **model finding**:
our bass puts its energy in its fundamental region more strongly than the reference's choir does, relative
to the mid, and it remains ungraded for the calibration reason above.

## The noise floor: this render has none, and that is the finding about the file

Whole piece, 181.0 s, 50 ms windows, 3741 windows:

| percentile | p0 | p1 | p5 | p50 | p95 | max |
| --- | --- | --- | --- | --- | --- | --- |
| dBFS | -240.0 | -240.0 | -240.0 | -30.5 | -21.6 | -15.9 |

**50.9 s of the 181 s is below -60 dBFS and the minimum window is exactly -240 dBFS: digital silence.** A
choir-only, dry render with no reverb and no noise source has no noise floor to measure - it has zero
between the notes. So this file cannot answer the noise-floor question, and reporting "-240 dBFS" as a
floor would be reporting the absence of a signal as a property of the instrument.

The floor has to be measured on the **full mix** - orchestra, hall, and whatever the chain adds - which is a
different render. That is the next measurement, and it needs a window with real silence in it and a stated
gain structure, or it is a number about a passage again.

## The full mix has no noise floor either: it decays to digital zero

`tools/measure/fullmix.js` renders everything - 1289 notes, 13 parts, whole work, 187.0 s file with the last
note ending at 180.0 s - through the shipped chain. Gain structure on the same line as the figures: master
0.4694, anchor -6.993 dB applied as a master-gain trim (limiter absent), **reverb on at wet 0.62**,
**compressor on, split at 4 kHz**. Window: full mix, 1289 notes, 187.0 s.

50 ms windows over the whole file:

| percentile | p0 | p1 | p5 | p50 | p95 | max |
| --- | --- | --- | --- | --- | --- | --- |
| dBFS | -240.0 | -90.3 | -41.5 | -26.5 | -17.7 | -12.7 |

Decay tail after the last note (the only silence this piece has):

| t after last note | 0.0 | 0.5 | 1.0 | 1.5 | 2.0 | 2.5 | 3.0 | 4.0 | 5.0 | 5.5 | 6.0 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dBFS | -25.7 | -36.4 | -44.9 | -50.9 | -56.9 | -62.5 | -67.2 | -79.8 | -92.2 | -127.7 | -240.0 |

**Tail length 7.0 s**, reaching -60 dBFS **2.55 s** after the last note and exact digital zero at 6.0 s.

So the full mix has no noise floor either. The quietest five per cent of the file is -41.5 dBFS, which is
the hall's decay in the gaps between phrases, and the end is **exact zero** because nothing in the chain
adds a noise source. Two consequences:

- A "noise floor" figure for this build can only be a **decay** figure - how far the hall rings and how
  fast it falls - not a noise figure. Quoting -90.3 dBFS (p1) as a floor would be quoting the decay of the
  reverb, which is a different quantity.
- Any dither, sample noise or room tone added later will be the only noise in the file and will be fully
  exposed, because there is nothing underneath it. That is worth knowing before the dynamics architecture is
  built on this render rather than after.

## The dynamic span, with its window

Full mix, body 0-180.0 s (the tail excluded), 50 ms to 5 s windows:

| window | p5 | p50 | p95 | max | p95-p5 | max-p5 |
| --- | --- | --- | --- | --- | --- | --- |
| 50 ms | -39.3 | -26.3 | -17.7 | -12.7 | **21.6** | **26.5** |
| 0.5 s | -36.4 | -26.2 | -17.7 | -14.9 | 18.7 | 21.5 |
| 1 s | -34.7 | -26.1 | -18.2 | -15.6 | **16.5** | **19.1** |
| 5 s | -32.2 | -26.0 | -19.3 | -16.1 | 12.9 | 16.1 |

**The span shrinks as the window grows** - 21.6 dB at 50 ms to 12.9 dB at 5 s for p95-p5 - so a quoted span
is a span at a stated window, exactly like a level. The "29 dB across the whole work" figure mixes a 50 ms
p5 with the file maximum; at 50 ms inside the body it is 26.5 dB, and at 1 s it is 19.1 dB.

**The dynamics are an arch, not a wobble.** The five quietest 1 s windows are at 1, 4, 5, 7 and 10 s (-38.9 to
-35.3 dBFS); the five loudest are at 175-179 s (-16.5 to -15.6 dBFS). The piece opens quiet and closes loud,
and the last four seconds are its loudest.

## The noise decision, stated and not yet made

The quietest real passage is **-34.7 dBFS** (1 s windows, p5). A room tone placed there:

| tone level | below the quietest 1 s passage |
| --- | --- |
| -55 dBFS | 20.3 dB |
| -60 dBFS | 25.3 dB |
| -65 dBFS | 30.3 dB |
| -70 dBFS | 35.3 dB |

A tone at **-60 dBFS** would sit 25 dB under the quietest real passage: inaudible on its own, and high enough
that the phrase gaps are no longer mathematically empty. It is a taste decision about how the piece sounds
between phrases and it changes every render, so it is **proposed, not made** - the level belongs to whoever
owns the sound.

## The room tone: -60 dBFS decided, measured at -60.5, span unchanged

Decided at -60 dBFS (25.3 dB under the quietest real passage) and implemented in `buildGraph`: uniform
noise, lowpassed at 1 kHz, connected **after** the master gain so the figure is the level in the file rather
than a level before the anchor. `AURELIA_NOTONE` removes it for measurement.

Measured on the full mix, 1289 notes, 13 parts, 187.0 s, same gain structure as before:

| | before | after |
| --- | --- | --- |
| tail at 3.0 s | -67.2 dBFS | -59.5 |
| tail at 4.0 s | -79.8 | -60.5 |
| tail at 6.0 s | **-240.0** | **-60.6** |
| first window below -60 dBFS | 2.55 s after the last note | 3.40 s |
| p5, whole file | -41.5 | -41.4 |
| p95-p5, 50 ms, body | 21.6 | **21.5** |
| p95-p5, 1 s, body | 16.5 | **16.5** |

**The floor is now a noise floor and the span is unchanged** - which is the point of choosing a level below
every real passage: the gaps are no longer mathematically empty and nothing the music does has moved. The
tone measured **-60.5 dBFS, 0.5 dB under the requested -60**; the difference is stated rather than tuned
away, because a second render to close 0.5 dB would cost more than it is worth and the figure is recorded as
measured.

**Dynamics unit closed.** The span is measured and window-dependent (21.5 dB at 50 ms to 12.9 dB at 5 s,
p95-p5, body only), its shape is an arch from -38.9 dBFS at 1-10 s to -15.6 dBFS at 175-179 s, and the arch
is the score's rather than a defect. The noise decision was made deliberately and placed under the quietest
real passage.

## The listening artifact

Everything this lane produced before this point is a number. The deliverable the numbers were for is the
piece itself:

- **`aurelia-lacrimosa-fullmix-31d9ef2.mp3`** - the full mix, 187.0 s, stereo, 22050 Hz, MPEG layer III at
  160 kbps (the maximum for this sample rate), 3,741,950 bytes, sha256 96e26084...9ddf.
- The master it was encoded from is the 16-bit WAV of the same render: 187.0 s, 16,493,612 bytes, sha256
  70272f2e...ae1. Every measurement in this record was made on the WAV, not on the MP3.

**The room tone survives the encode:** the 184-186.5 s tail reads -61.0 dBFS in the decoded MP3 against
-60.6 in the WAV, so what plays on a phone has the same floor the measurement describes. Sample peak -2.5
dBFS in the WAV, -3.0 after decoding.

## The listening page

A hosted File carries the mix with the numbers and the open items on the same page: **"Aurelia: the
Lacrimosa, whole mix"**, `https://files.instinct.com/1eezwy7pddwb-aurelia-the-lacrimosa-whole-mix`,
**PRIVATE**, published revision `filerevision-01M9PRR06MA63TNRMNNJ62XQKY`, generation 1.

- Native audio player on the MP3 (3.7 MB), five facts with their windows, and the four open items as a
  numbered list, followed by a callout that says they are open questions rather than caveats.
- **Layout verified on the local renderer at 390 px** - the owner's width - from the built project:
  header, fact line, player, facts, four numbered items, callout, closing, all readable, nothing clipped.
  The capture is `aurelia-page-390.png` (486x2000 at scale 2).
- **Not verified:** 320 and 1280 px, because the local renderer draws a project at a fixed 390 px and the
  Files viewer session was unreachable (the cloud browser daemon timed out twice, and loading the served
  preview URL in a local headless Chrome renders only the page ground because it needs a signed-in
  session). The specific 320 px risk - a numbered list nested inside a callout - was removed by
  construction instead: the callout now follows the list rather than containing it.

## Stems do not add up, and the reason is a defect in the render, not in the stems

`tools/measure/stems.js` renders choir alone, orchestra alone and both, dry, uncompressed, no room tone,
with one shared scale factor and the safety trim off (`AURELIA_NOTRIM`, added for this). The parts still do
not sum: **choir + orchestra differs from the both-stems render by rms -24.7 dBFS, maximum 0.943**, against a
signal at -23.8 dBFS rms. A linear sum of the same events cannot differ by that much.

**Cause: `render()` assigns each event's random seed from its POSITION in the array it is given**
(`evts.forEach((e, i) => { if (e._rid == null) e._rid = i; })`). A filtered render - choir only - hands the
same note a different index, so every per-singer detune, vibrato rate, onset offset and noise draw changes.
The parts are therefore not separable: filtering the score changes the performance, not just the content.

**This matters beyond the stems.** Any measurement made on a filtered render (the per-part LTAS work, the
stage taps, the bass-alone renders) is measuring a DIFFERENT take from the full mix, not a subset of it.
The shapes and relative comparisons in this record stand, because each was measured within one render; but
no filtered render can be subtracted from the full mix, and none was.

**Fix for the stems:** seed from the source index before filtering (`Aurelia.events.forEach((e, i) => e._rid
= i)`), so every subset of the score renders the same performance. That is the right fix for the instrument
too - a seed should be a property of the note, not of the array it happens to sit in - and it is a change to
the renderer, so it needs its own measurement pass before it ships.

## The choir is covered, not quiet: the presence region, measured with each bus soloed through the chain

`tools/measure/chainbuses.js` renders choir alone and orchestra alone through the full chain - reverb wet
0.62, compressor split at 4 kHz, anchor -6.993 dB as a master-gain trim, room tone on - with seeds taken
from the source index so both buses are the same performance as the both-stem and the master. Mean PSD over
187.0 s:

| band | choir dBFS | orchestra dBFS | choir minus orchestra | choir share |
| --- | --- | --- | --- | --- |
| 45-52 Hz | -79.8 | -61.1 | -18.7 | 1.3% |
| 100 Hz band | -43.6 | -36.5 | -7.1 | 16.2% |
| 80-200 Hz | -34.5 | -33.5 | -1.0 | 44.5% |
| 200 Hz-1 kHz | -25.5 | -27.7 | **+2.2** | 62.5% |
| 1-5 kHz presence | -40.9 | -31.8 | **-9.0** | **11.1%** |
| 2.6-3.4 kHz formant | -50.1 | -41.5 | **-8.7** | **12.0%** |
| 4-5 kHz | -51.1 | -49.5 | -1.7 | 40.5% |
| 5-10 kHz | -44.3 | -50.9 | +6.6 | 82.1% |

Broadband the choir is **+0.6 dB** above the orchestra (-24.86 against -25.47 dBFS), and the two are within
1 dB in the 80-200 Hz body. So the choir is not quiet: it is covered in the region that carries presence and
the singer's formant, by about 9 dB, while holding the body and the top.

**This corrects the size of an external reading made by subtracting the dry stems from the master** (8.3% of
1-5 kHz and 7.8% of the formant band, 30.6% at 4-5 kHz). The dry stems are a different performance - the
seeding defect above - and carry no chain, so a subtraction leaves a residual that lands on the orchestra's
side. Soloed through the chain the choir's share is **11.1% and 12.0%**, and **40.5%** at 4-5 kHz. The
direction holds; the choir is covered by about 3 points less in the presence region and 10 less above the
split than the dry-stem arithmetic said.

**Not a defect and not changed:** this is a balance between two buses, i.e. a creative decision, and the
artifact is published.

## Two nulls and one warning

- **The MP3 the page serves against the WAV master** is a uniform **-0.4 dB** in every band from 45 Hz to
  10 kHz (formant band -0.4, 4-5 kHz -0.4, full band -0.4; rms -23.30 against -23.74, peak -2.52 against
  -2.98, **all on the mono downmix** the bands are computed from - the stereo figures for the same two files
  are rms -22.86 against -23.31 and peak -1.10 against -1.53, and without that distinction the -23.30 here
  reads as disagreeing with the -22.86 elsewhere in this file). A uniform offset moves no ratio, so the
  served file does not change any balance finding. A measured null is a result, not an absence of one.
- **The 45-52 Hz octave is empty in both buses** (choir -79.8 dBFS, orchestra -61.1, which is 30 dB under the
  orchestra's own 80-200 Hz band). The score writes the bass from D2 up with nothing under it, and a
  compressor cannot synthesise a partial an octave below what is played. **The low end is a score fact, not a
  mix fault.**
- **WARNING for the next reader: the master sits 134 samples (6.08 ms) later than the dry sum.** Anyone who
  subtracts a stem from the master without aligning will see a large residual and mistake it for a chain
  defect. Nothing in this record did that - the tap comparisons used magnitude and coherence, and the stems
  were compared only with each other - so no number here needs re-running for the offset.

### Correction: the soloed prints do not explain the external reading's size, and neither number is the mix

The paragraph above explains the difference between 8.3 / 7.8 / 30.6 and 11.1 / 12.0 / 40.5 as a dry-stem
subtraction leaving its residual on the orchestra. **That mechanism is wrong and is withdrawn.** The
external reading was choir energy over choir-plus-orchestra on the two DRY buses; it never touched the
master and subtracted nothing.

The real reasons the two differ:

- The external reading used a level-dependence bound measured on the SUM, in a mix where the compressor is
  driven by the orchestra, to bound a SOLO measurement in which the choir never pushes the compressor. That
  bound (about 1.4 dB) was withdrawn by its author for exactly that reason.
- The soloed print answers "each bus as if it were alone in the chain". The dry ratio answers "the buses with
  no chain". **Neither is the mix.** In the mix the orchestra drives the compressor, so gain reduction on the
  dominant bus RAISES the choir's relative share.

**So the honest figure for the choir's share of the formant band is a RANGE of about 8 to 12 per cent, with
the in-mix value likely at the top of it** - and the mix value is being measured directly, by rendering the
master with one bus muted at its in-mix level through the full chain. Until that print exists, no single
number in this record is a measurement of the mix, and the published page's 11.1 and 12.0 must be read as the
solo figure rather than as the mix.

**And a correction in the lane's favour:** the seeding defect never affected full renders. In a full render
the array handed to `render()` IS the full event list, so position equalled source index and the old seeding
was already correct there. The defect only ever affected FILTERED renders - which is why the post-fix stems
correlate with the master at 0.95 and the pre-fix ones did not sum.

## To do when the in-mix number lands

The page stays at generation 4 until the mute-in-mix render exists. Then, in one pass:

1. Replace open item 1's solo figure with the in-mix figure (or the range, if the print lands between).
2. **Link the external report beside open item 1 rather than restating it:**
   `https://files.instinct.com/mnjy2rsecyzl-the-choir-is-covered-not-quiet` - PRIVATE, generation 1,
   revision `filerevision-01M9PTKPT7QB45B4XE2G29ND60`, title "The choir is covered, not quiet". The page
   carries the finding, that File carries the evidence, and a reader who wants the arithmetic has one place
   to go. It was verified at 320, 390 and 1280 by its author.
3. Republish at the same URL and re-check the 390 px capture.

## The in-mix figure: 8.3 per cent of the presence region, 8.9 of the formant band

`tools/measure/muteinmix.js` renders the master twice more, each with one bus muted at its own level through
the full chain, and the in-mix contribution of each bus is the **difference**: `D_choir = master - (master
with the choir muted)`, `D_orchestra` likewise. The room tone is in all three prints and cancels in the
differences. The two differences reconstruct the master to rms **-38.4 dBFS** against a master at -23.3, so
the decomposition is nearly exact and what remains is the compressor's own interaction.

| band | choir dBFS | orchestra dBFS | choir minus orchestra | choir share |
| --- | --- | --- | --- | --- |
| 80-200 Hz | -36.5 | -33.9 | -2.6 | 35.3% |
| 200 Hz-1 kHz | -27.5 | -27.9 | +0.4 | 52.1% |
| 1-5 kHz presence | -42.7 | -32.3 | **-10.4** | **8.3%** |
| 2.6-3.4 kHz formant | -52.0 | -41.9 | **-10.1** | **8.9%** |
| 4-5 kHz | -53.0 | -49.7 | -3.3 | 31.9% |
| 5-10 kHz | -46.2 | -50.5 | +4.3 | 72.9% |
| full 20 Hz-10 kHz | -26.8 | -25.7 | -1.1 | 43.5% |

**The in-mix value sits at the BOTTOM of the 8-12 per cent range, not the top.** The three domains side by
side for the formant band: dry buses about 7.8%, **in-mix 8.9%**, soloed through the chain 12.0%. So soloing
a bus makes the choir look about 3 points better off than it is, because alone it drives the compressor
itself; in the mix the orchestra drives it. The external reading that used the dry buses was closest to the
truth, and the soloed print - this lane's own - was the one that overstated the choir.

**The finding stands and is unchanged in direction:** the choir holds under a tenth of the region that
carries a choir's presence and its singer's formant, about 10 dB under the orchestra there, while the two
buses are within 1.1 dB broadband and level in the body. It is a balance between two buses, i.e. a creative
decision, and the mix is untouched.

## The seeding fix, shipped in the renderer

`js/app.js` now stamps each event with `_sid`, its identity in the score, and `render()` seeds from it:
`e._rid = (e._sid != null ? e._sid : i)`. A filtered render therefore plays the same take as the full one.
The harness override in `stems.js` is gone, and the stems still add: choir + orchestra against both,
**max |diff| 0.000031, rms -97.7 dBFS**.

**Neutrality for full renders, two ways.** Every one of the 1289 events has `_sid` equal to its index in
`Aurelia.events`, enumerated rather than assumed, so the seed values are unchanged. And three full-mix
renders - one from before the change and two after - differ by **at most one int16 step** (max 3.0e-5,
rms -118.5 dBFS against a signal at -22.9).

**A render is reproducible to one quantisation step, not bit-exactly**, so a sha256 comparison is the wrong
test for a 16-bit file: the first attempt at this fix looked like it had changed the master because three
hashes disagreed, and the null showed a 1-LSB difference. The comment that says "the same score renders the
same take in every session" is true to that precision and no further, and the check for a neutral change to
this renderer is the null, not the hash.

## The neutrality criterion for a renderer change

Written down before the next change, so that a later run cannot move the threshold to fit its own result.
A change to this renderer is neutral to its output when, on a full-mix render of the same score:

| quantity | rule | role |
| --- | --- | --- |
| max abs sample difference | at or under 1 quantisation step of the file's own format (3.0518e-5 at 16-bit) | **magnitude bound: pass or fail** |
| fraction of samples that moved | under 5 per cent | **extent bound: pass or fail** |
| rms of the difference | printed against the signal's own level | reference |

**Two bounds, because each is blind to the other's failure.** A 16-bit format's quantisation floor is about
-96 dBFS, so a difference bounded by one LSB sits about 16 dB *below* the format's noise floor: it is not a
small difference in the signal, it is a difference in the last bit of the encoding, and no listening test can
detect it at any level because there is nothing to hear. That bound holds at any signal level, session or path,
which is why it sets magnitude. What it cannot see is extent: a render that moved *every* sample by exactly one
step passes a magnitude bound while being the whole signal shifted in the last bit, which is a different event
from rounding at a few samples. The extent bound is that second eye. Five per cent sits well above ordinary
session noise - this build measures 0.705 per cent of samples and 1.399 of frames, the Dec 11 build 0.781 and
1.513 - so it does not fire on a session difference, and it fires at 100 per cent on the uniform mutant. The
rms floor of -110 dBFS, used before this, was a proxy for the magnitude bound: it is what one LSB comes to at
these levels (-118.5 against -22.86, -111.83 against -17.25), so it prints as reference and is not enforced.
All three constants live in `tools/measure/null-step.py`, not in arguments, so moving one is a diff someone
can read.

**Magnitude and extent are the two axes of any difference, and a bound on one is a check that can only see
half its own failure modes.** That generalises past this renderer: a table that asserts something must not move
and something must move covers the same pair of blindnesses, and a check that only bounds a maximum cannot tell
"a few samples changed a lot" from "every sample changed a little". Name the axis a bound covers whenever a
threshold is written down, so the next run knows which failure it is blind to.

**Three outcomes, and a refusal is not a failure.** `null-step.py` exits 0 for PASS, 1 for FAIL and 2 for
REFUSED - a pair that cannot be compared at all because its length, rate, channel count or sample type differs.
A refusal means no comparison happened; printing it as a FAIL would hide that, and printing it as a pass would
be worse. In the mutant table below it is its own row.

**These bounds are what this build achieves, measured.** They are a regression test for the determinism the
build has now, not a universal property of the renderer: `04e2734` measures 14 LSB between two sessions and
would fail the magnitude bound. A run that sees 14 LSB is looking at either a regression against this build or
an older build being older, and which commit is being measured tells the two apart.

**Re-run under the two-bound rule, same files, same numbers:** the three harness pairs pass (1.000 LSB,
0.152-0.155 per cent), the current export passes (1.000 LSB, 0.705 per cent), and the Dec 11 build fails on
magnitude alone (14.000 LSB, 0.781 per cent, well inside the extent bound). So the magnitude bound is what
catches the Dec 11 build and the extent bound is not, while the uniform mutant is caught the other way round:
that is the division of labour the two rows claim, measured rather than asserted. The output blocks quoted
below were printed by the tool's earlier single-bound layout; their figures are unchanged and re-running it
today prints the same numbers under the two bound rows.

**The null is the instrument and the hash is not.** A sha256 of a 16-bit export changes when one sample
rounds the other way, so it answers "did any byte move", which is not the question. One LSB is the smallest
change the format can carry and the measured null sits 95 dB under the signal, so the question that matters
- did anything audible move - is answered by the difference, not by the hash.

**Run the same-code pair first.** Two renders of identical code are the instrument's own null: they set the
floor that a pre-change render is then compared against. If that pair does not pass, the renderer is not
reproducible enough for this test and the test is what is broken.

**Prediction, committed before `tools/measure/null-step.py` was written and before it ran:** on the three
renders left from the seeding fix - `/tmp/fullmix_before.wav` (pre-change), `/tmp/fullmix_run1.wav` and
`/tmp/fullmix.wav` (post-change, two sessions) - every pair reports max |diff| 3.0e-5 (1.00 LSB) and a
difference rms of -118.5 dBFS against a signal at -22.9, and all three pairs pass. If a pair fails, this
criterion is wrong rather than the measurement, and it gets rewritten with the reason.

The renders themselves are not kept, because the test does not need them kept: the seeding fix is `c95d375`
in git, so re-running the criterion means rendering the current build twice and its parent once.


**Measured, `null-step.py`, three harness renders at 22050 Hz stereo 16-bit:** all three pairs pass.

```
22050 Hz, 2 ch, 4123392 samples, 187.00 s, 1 LSB = 3.0518e-05
  fullmix_run1.wav             rms -22.86 dBFS  peak  -1.10 dBFS
  fullmix.wav                  rms -22.86 dBFS  peak  -1.10 dBFS
  fullmix_before.wav           rms -22.86 dBFS  peak  -1.10 dBFS

fullmix_run1.wav vs fullmix.wav
   max |diff|    1.000 LSB (limit 1.00)   diff rms -118.49 dBFS (limit -110.0)   samples differing  0.152%   signal -22.86 dBFS
   PASS
fullmix_run1.wav vs fullmix_before.wav
   max |diff|    1.000 LSB (limit 1.00)   diff rms -118.50 dBFS (limit -110.0)   samples differing  0.152%   signal -22.86 dBFS
   PASS
fullmix.wav vs fullmix_before.wav
   max |diff|    1.000 LSB (limit 1.00)   diff rms -118.40 dBFS (limit -110.0)   samples differing  0.155%   signal -22.86 dBFS
   PASS

3 of 3 pairs pass
```

The prediction held on every figure: 1.000 LSB on all three pairs, difference rms -118.4 to -118.5 dBFS
against a signal at -22.86, and 0.152 per cent of individual samples moved by that one step. The same-code
pair (two sessions) and the pre-change pair are the same size, which is what makes the seeding fix neutral
rather than merely small.

**A number that does not match across two paths, and is not yet resolvable.** `FEATURE-MAP.md` says the
44.1 kHz export path is "sample-for-sample within one LSB on 0.03% of samples". These harness renders move
0.152% of samples - five times as many. Both can be true: different rate, different slice count, and a
different path from the app's own `download()`. What is not true is using either figure for the other path.
Settling it needs two 44.1 kHz exports through `#wav`, measured with this same tool; until then FEATURE-MAP
keeps its figure as what it says it is, the export path's, and 0.152% belongs to the harness.


**The criterion can fail, and each threshold has its own mutant.** Three controls on the same master, each
with one thing changed:

| control | max abs diff | fraction moved | outcome |
| --- | --- | --- | --- |
| one sample moved by 2 LSB | 2.000 LSB | 0.000% | **FAIL** on the magnitude bound, passes the extent bound |
| every sample moved by 1 LSB | 1.000 LSB | 100.000% | **FAIL** on the extent bound, passes the magnitude bound |
| one sample short | - | - | **REFUSED**, exit 2: no comparison happened |

Each control fails exactly one bound and passes the other, which is the argument for having two. The third row
is a third outcome rather than a third failure: a mismatch in length or format is refused, never truncated away
and never reported as a pass.

## The export path at 44.1 kHz: the prediction, before either export ran

`FEATURE-MAP.md` says the export is "sample-for-sample within one LSB on 0.03% of samples". The harness
renders at 22050 Hz move 0.152 per cent. Both are documented as if they describe the same thing, so one of
them is wrong about its path. `tools/measure/export-null.js` settles it by driving the real export - it
clicks `#wav`, lets `download()` render and encode, and captures the blob the button would have saved by
wrapping `URL.createObjectURL` before the click. Nothing is re-rendered or re-encoded by the harness.

**Prediction, committed before `export-null.js` was written and before either export ran:** the two exports
differ by at most 1 LSB, on a fraction of samples between 0.05 and 0.5 per cent - the same order as the
harness, and not 0.03 per cent. The mechanism I expect is the same in both paths: the browser's graph is not
bit-identical across sessions. If the export comes in at 0.03 per cent, that is evidence for a different
mechanism in the export path and the record says so rather than averaging the two.

**Decision rule fixed in advance:** whichever fraction the export measures becomes `FEATURE-MAP.md`'s
figure, and that sentence names the path the figure was measured on. If the export lands at 0.03 per cent,
it is the harness number that needs the path label, not the export's.


## The export path measured: 0.705 per cent, and the fraction is not stable

Two exports through `#wav` (`tools/measure/export-null.js`, two separate browser sessions, the app's own
`download()`, 44100 Hz stereo 16-bit), measured with `null-step.py`:

| | export 1 | export 2 |
| --- | --- | --- |
| bytes | 32,810,540 | 32,810,540 |
| sha256 | 98df34900f31aa2e1dcea785b07a7edfac7f3dc0c387f63f77a7087f9de9ff38 | de86e3b42c92a0a5c46de5aa0ad56172fdf2bf4d345afb7b8d13ea1ad1147c4a |
| rms | -17.25 dBFS | -17.25 dBFS |
| peak | -1.34 dBFS | -1.34 dBFS |
| length | 186.001 s | 186.001 s |

The null: **max |diff| 1.000 LSB, difference rms -111.83 dBFS against a signal at -17.25, 0.705 per cent of
samples differ.** The two hashes disagree and the audio does not, which is the whole reason the criterion is
a null and not a hash.

**The prediction was half right and its band was wrong.** I predicted at most 1 LSB (held) and a fraction
between 0.05 and 0.5 per cent (0.705, above the band) and not 0.03 per cent (held). The mechanism was right
and the number I put a band around was not; the band came from one harness pair and did not survive a second
path, which is exactly what a band taken from one sample does.

**The fraction is not a stable property of the path, and that is the finding.** The same path measured
**0.032 per cent** on 2026-12-11 (docs/CANARIES.md, the beam change: "the two export WAVs differ in 0.032% of
samples by exactly one LSB") and **0.705 per cent** today, 22 times as many. Both are real measurements of
two exports of an unchanged build at 44100 Hz, so `FEATURE-MAP.md`'s single figure was never a property of
the export; it was one session's value. What is not established is why it moved: this box reports 2 cores, so
the export ran 2 slices today (`n = min(cores, ...)`), and the Dec 11 run's core count was not recorded.
**The test that settles it** is exporting the Dec 11 build (`04e2734`) twice on this box, in the same
conditions, and comparing that pair with today's: same fraction means the session sets it, a much smaller
fraction means the path changed after the seeding fix.

**The absolute rms floor means two different things on two paths.** -111.83 passes the -110 floor by 1.8 dB
only because this export is 5.6 dB louder than the harness master (-17.25 against -22.86); the same physical
neutrality on a louder render would fail it. In relative terms both paths sit at the same place: 94.6 dB under
the signal here, 95.5-95.6 dB under it on the three harness pairs. The threshold is **not** moved - the
-110 dBFS floor stands and both pairs passed it - and the relative form (difference rms at least 95 dB under
the signal, which is what both paths actually deliver) is recorded beside it as the invariant to check on any
render at any level.

## Which build sets the fraction: the prediction for the 04e2734 exports

The two candidates are "the session and the box set the fraction" and "the path changed after the seeding
fix". They are separated by exporting the 2026-12-11 build twice on this box, in the same conditions as
today's pair: a worktree at `04e2734`, served on its own port, the same `export-null.js`, the same 2 cores.

**Prediction, committed before those two exports ran:** the `04e2734` pair lands in the same order as
today's 0.705 per cent - I expect 0.3 to 1.5 per cent - because the mechanism is a browser graph that is not
bit-identical across sessions, which lives in the runtime, and 2 cores is a property of this box rather than
of the build. If it instead lands near 0.03 per cent, the seeding fix changed the path and that is the
finding, and the record says so.


## Commit 40d9fe5 checks out to a page that will not run

A comment-only change to `js/app.js` and `js/engine.js` in `ee656d1` moved both files' sha256, and
`index.html`'s `?v=` cache-busters are derived from those hashes, so the served page refused to run: its own
asset check printed `stale asset: app.js?v=8d7b2e84ac says 8d7b2e84ac, file is f1a47bab85` and stopped.
Nothing about the change was wrong except that the derived value was not re-derived. The export run is what
surfaced it, not a test, which is the argument for the guard refusing rather than warning.

- Fixed at `928e84e` with `node tools/stamp.js`, verified with `node tools/stamp.js --check`.
- **Anything that touches `js/` or `css/` must re-run `node tools/stamp.js` and pass `--check` before it is
  committed.** A comment counts: the hash covers the whole file.
- **`40d9fe5` is the commit where that was still broken.** Check out `928e84e` or later to serve this app.


## Which build sets the fraction: measured, and the prediction was wrong about the magnitude

Two exports of `04e2734` (the 2026-12-11 build) through a worktree served on its own port, same
`export-null.js`, same box, same 2 cores, two separate sessions:

| | export 1 | export 2 |
| --- | --- | --- |
| bytes | 32,736,524 | 32,736,524 |
| sha256 | 05b755dcb3449a53a6dc1c5cd92a03113e0f47ed5b1f5a01588ed2e38f96b0d4 | d24ea3e6d1d020b85f98fd8d0f6132a410d84702558ecbdc90827611a55431eb |
| rms | -18.01 dBFS | -18.01 dBFS |
| length | 185.581 s | 185.581 s |

Null: **max |diff| 14.000 LSB, difference rms -109.23 dBFS against a signal at -18.01 (91.2 dB under),
0.781 per cent of samples and 1.513 per cent of frames differ. FAIL under the criterion.**

Same box, same conditions, two builds:

| build | max abs diff | samples moved | frames moved | criterion |
| --- | --- | --- | --- | --- |
| `04e2734`, 2026-12-11 | 14 LSB | 0.781% | 1.513% | FAIL |
| current (`c95d375` line) | 1 LSB | 0.705% | 1.399% | PASS |

**The prediction was right about the fraction and wrong about the magnitude, and the magnitude was the thing
that mattered.** I predicted 0.3-1.5 per cent of samples for the older build - 0.781, inside the band - and
the same one-step character as today's, which is wrong by 14 times. The fraction is set by the box and the
session: two different builds on this box agree to 10 per cent, 0.705 against 0.781, while the Dec 11 figure
of 0.032 per cent came from a different machine state. The magnitude is set by the build.

**Where the older build's excess sits.** Almost all of its difference is still one step: 121,377 of the
123,803 differing frames are exactly 1 LSB. The tail reaches 14 and it is localised. Over ten equal spans of
the render, every span but one caps at 1 LSB; the span 129.9-148.5 s holds the 14, with 2.629 per cent of its
frames differing. One passage diverged, not the whole render. The mechanism is not established and is
recorded open: the candidates are one event's draw, or a limiter or compressor state that a one-step
difference fed. The span is the evidence a later run needs to find it.

**What that does to the criterion.** The one-LSB bound is not a universal property of this renderer: it is
what this build achieves, measured, and the Dec 11 build would fail it. That is the right direction. A change
that pushes the maximum above one step is a change to the build's determinism rather than a rounding wobble,
and the bound is therefore a regression test for the determinism the build has now, not only a neutrality
check for the next change.

## Is the 20 dB guard's asymmetry a blind spot or the correct shape? A prediction first

The guard refuses a band more than 20 dB above the 400-2500 Hz median and prints a band far below it. Two
readings of that are possible and they call for opposite fixes. **Blind spot:** the artefact - a third-octave
band landing in the gap between two partials - runs in both directions, so the guard should be symmetric.
**Correct asymmetry:** a band far below the median is ordinary for a real signal (a choir has little 8 kHz
energy, a bass little 3 kHz), so a symmetric bound would refuse valid measurements, and the defect is the
prose that describes the guard as symmetric rather than the guard.

The test is one number per valid render: how far below the 400-2500 Hz median its lowest band sits. If any
valid measurement has a band below -20 dB, a symmetric bound would have refused it, and the asymmetry is a
property of the signal.

**Prediction, committed before `ltas.py --third` was run on these files:** at least one valid render has a band
below -20 dB relative to its own 400-2500 Hz median, so a symmetric bound would refuse valid data and the
asymmetry is correct. My guess for the worst case is the choir-only render's bottom or top band, between -20
and -35 dB, because a choir has little energy below 100 Hz and little above 6 kHz. If instead every valid
measurement stays inside +/-20 dB, the guard can be made symmetric at no cost and I will say so.

**And the consequence either way:** if the asymmetry is correct, the fix is to the prose and to the guard's own
refusal message, which currently reads as though it had tested both sides; the numbers the record already
carries do not move.


## The sweep for claims the instruments do not support

Every assertion in this record that says a quantity is checked, gated, bounded or covered was traced to the
code path that does it and the line that prints it. The gates table came first, because it is the record's own
index of what is checked: nine gates and seven measurements, each naming a file or an instrument.

**Finding 1: G5's nine assertions were three.** `test/wav-export.test.mjs` builds `wav()` inside a `Function`
scope from an explicit list of extracted functions. `exportGains` later gained a call to `integratedLoudness`,
which calls `kWeights`, and neither was added to that list, so the second half of the file died on a
ReferenceError before any of its six checks ran. The file printed three PASS and exited 1. The three that ran
are the progress-readout checks; the six that did not are exactly the two things G5's row claims - the file
ends where the sound ends, and the peak respects the -1 dBTP ceiling.

**Finding 2, and it is the worse one: the suite called that file "ok".** `test/run-all.mjs` recorded each
child's exit code (`code: r.status`) and never read it, deciding pass or fail from the PASS and FAIL lines
alone. A file that prints one PASS and then crashes is reported as a pass. That is the same failure the runner
was written to prevent - a green that means "did not measure" - and it was inside the runner itself.

Both are fixed:

- the extraction list carries `kWeights` and `integratedLoudness`, and the constants now come from the engine's
  own scope instead of two hand-picked names (the hand-picked list broke twice in ten minutes: first
  `integratedLoudness`, then `EXPORT_LUFS`);
- `run-all.mjs` has a CRASHED state for a file that exits non-zero without printing FAIL or UNRUN, counts it as
  a failure and exits 1. Proved by injecting a crash after every check in `crossover-flat.test.mjs` had printed:
  `CRASHED crossover-flat.test.mjs 2 pass, 0 fail`, runner exit 1. With the injection removed the same suite
  reads `8 of 8 files ran, 67 assertions passed, 0 failed`.

G5's row is now true at run time as well as in the file: 9 of 9 checks run and pass, and the suite total moved
from 61 assertions to 67 - six checks that had not been executing at all.

**Finding 3, a gap rather than a false claim:** `test/loudness-standard.test.mjs` carries an UNRUN check (the
anchor spread needs takes: `node test/loudness-standard.test.mjs A.wav B.wav`). No row in the gates table
accounted for it and no claim in this record rests on it, but a check that cannot run without inputs reads as
green from a distance. It is now G10 in the table, marked **UNRUN** rather than absent, so the table's total is
the whole file.

**And a count, because a crash is only one way a file under-reports.** A file that returns early, skips a block
or loses half its checks neither crashes nor prints FAIL: it prints fewer PASSes, which is exactly how G5 lost
six of nine with nothing but the count to show for it. `run-all.mjs` now carries a recorded assertion count per
file and fails when a file runs fewer, naming the file and both numbers; a file with no recorded count fails
too, so adding a check is a deliberate edit and losing one is loud. Three controls, run:

| control | what the suite printed | exit |
| --- | --- | --- |
| a check removed from a file | `DID NOT RUN  crossover-flat.test.mjs  0 pass of 2 expected` | 1 |
| a recorded count raised by one | `SHORT  wav-export.test.mjs  9 pass of 10 expected` | 1 |
| a file's count entry deleted | `SHORT  truepeak-margin.test.mjs  7 pass not registered in EXPECTED` | 1 |

with the message `a check that did not run is not a check that passed` under each. Restored, the suite reads
`8 of 8 files ran, 1 with an unrun check, 67 assertions passed, 0 failed` and exits 0.

**The root cause of Finding 1 is worth naming beyond the fix.** A hand-picked extraction list is a second copy
of the module's dependency graph, and it breaks every time the graph changes - which it did twice inside ten
minutes, on `integratedLoudness` and then on `EXPORT_LUFS`. The constants are no longer a copy: they come from
the engine's own scope. **The function list is still hand-picked and is a known brittleness**, with those two
observed failures; the fix that would end it is to extract the closure programmatically (walk each function
body for calls to other declared functions, as was done once to find `kWeights`), and that is not done here.

**Traced clean in this pass**, each claim checked against the code that does it: `null-step.py` (three exit
codes, 0 PASS / 1 FAIL / 2 REFUSED, exercised on all three cases), `ltas.py` (the upper-side refusal, run),
`stamp.js --check` (exits 1 on a stale asset - it did, live, when a comment change moved a hash),
`bundle.sh` (`git bundle verify` before it prints), `frame-stats.py` (prints `loud N/M`, its extent companion),
`sum-check.py` (prints numbers, no verdict, as its own header says), and the app's stale-asset refusal (it
refused, live, and that is how this session found the cache-buster defect).

**Second slice: four of the older instruments traced**, each against the code path that does it and the line
that prints it.

- **`xml-notes.py` (M1, note counts 549 / 1289 / 648): traced end to end by running it on the scores in the
  repository.** `scores/prelude-c.musicxml` 549, `scores/lacrimosa.musicxml` 1289, `scores/ode-to-joy.musicxml`
  648, and the same tool gives `swan-lake` 340 and the 17-note dynamics probe. It prints a JSON note list and
  the count is the caller's `len`, which reproduces exactly.
- **`cell-ratio.py --selftest`: passes and prints the three parts this record names** - the synthetic value
  (+5.81 dB over 3 pairs), the guard (a list with no `vel` is refused), and order (a shuffled list gives the
  same answer). The record's older "+6.02 dB over 3 matched pairs" belongs to the tool before it was rebuilt,
  and the section that reports the misaligned-inputs run attributes it to that tool, so the two figures do not
  conflict.
- **`peak-width.py`: the docstring's model is the one the record describes** - a sloping floor plus one Gaussian
  bump in log2 f - and the run prints the free fit with a `sigma` column, the residuals at 100 Hz and 4 kHz,
  and the pivot sensitivity. Traced, with one gap: its default input is `/tmp/lp_ens.wav` and the record never
  names the file it measured. The `--ours` flag takes any render, and `levelpath.js` produces the `lp_*` set,
  so it is reproducible; the record should say which file, and now does not.
- **`ref-compare.py`: prints the windows it used, the band shares over the 6 s after the choir entry, and the
  250 ms envelope**, which is what the record claims it prints, and the record already says it expects its two
  files at `/tmp/ref_full.wav` and `/tmp/ours80b.wav`.

**Still untraced**, so the rest is visible: `presence-*`, `onset-masking`, `note-extract`, `align-by-score`.

## Two numbers the record carried without a committed instrument

Both headline nulls in this record were produced by scripts in `/tmp` that were never in the repository: the
stem-additivity figure ("max |diff| 0.000031, rms -97.7 dBFS") and the served-MP3 null ("a uniform -0.4 dB in
every band"). A number whose instrument lives outside the tree is not one a stranger can check, which is the
same class of defect as a claim no code path supports - the code exists, it is just not here.

`tools/measure/stem-sum.py` and `tools/measure/mp3-vs-wav.py` are those two scripts, cleaned up and committed,
with refusals for a rate, length, channel or format mismatch instead of silent truncation.

**Prediction, committed before either was run on these files:** they reproduce the record's numbers. Stems:
max |diff| 0.000031, which is one quantisation step at 16-bit (3.0518e-5), and rms -97.7 dBFS. MP3 against the
WAV: a uniform -0.4 dB in every band from 45 Hz to 10 kHz, rms -23.30 against -23.74, peak -2.52 against
-2.98. If either disagrees, the record's figure came from something other than these files and that is the
finding.

**Both held.** `stem-sum.py`: choir + orchestra against both, **max |diff| 0.000031 = 1.000 LSB, rms -97.7
dBFS**, 73.9 dB under the whole. `mp3-vs-wav.py`: **-0.4 dB in every band** from 45 Hz to 10 kHz, mono rms
-23.30 against -23.74, mono peak -2.52 against -2.98, stereo rms -22.86 against -23.31.

**Two numbers the record did not carry, both now printed.** The stem sum moves **18.124 per cent of samples**
by at most one step - the additivity figure was a maximum and an rms with no extent, which is the pair of
numbers this record now asks for everywhere else. And the mono/stereo distinction above: the WAV's mono rms is
-23.30 while its stereo rms is -22.86, and the MP3's stereo rms (-23.31) sits within 0.01 dB of the WAV's mono
rms, so a reader comparing across sections could easily read a real difference as a contradiction.

**And the first committed version of `mp3-vs-wav.py` was wrong in a way the record caught.** It used the
power dB (10 log10) for rms and peak, which are amplitudes, and printed **-11.65 dBFS** for a file whose rms
is -23.30. The committed prediction said the tool would print -23.30, so the mismatch was visible immediately;
the fix is a separate amplitude function, and the comment on it says why. A tool written to check a record's
numbers is checked by them in the same pass, which is the argument for writing the prediction down first.


## The inputs these instruments read, by hash and by command

A `/tmp` path is the worst kind of attribution: it looks specific and it is ephemeral. `/tmp/lp_ens.wav` reads as
a named input and names a location that will not exist tomorrow, so a reader either trusts it because it is
precise or discovers later that it pointed at nothing. A path is a location; a hash is an identity.

| file | sha256 | bytes | format | how it is regenerated |
| --- | --- | --- | --- | --- |
| `/tmp/lp_ens.wav` | `74299afe4f2bc91526be9cd8752a0bad1a8cda4c1eed27f892b25b49523d3ad4` | 2,381,868 | 22050 Hz stereo 16-bit, 27.00 s | `node tools/measure/levelpath.js` at `b3ba3ab`, defaults `--t0 41.8 --span 20 --sr 22050`; it writes `/tmp/lp_<tag>.wav` and `ens` is the ensemble render |
| `/tmp/ref_full.wav` | `4676bebde3d747f8d33151d4f9ea0939306e71ed61e38a280a55b7a131a675e8` | 32,463,694 | 44100 Hz stereo 16-bit, 184.03 s | archive.org item `01-mozart-requiem-in-d-minor-k.-626-1.-introitus-requiem`, track 08 (183.6 s, 128 kbps mp3), decoded to WAV; the decode command is not recorded, so the hash is what identifies the result |
| `/tmp/ours80b.wav` | `0146268e58c3741ae27e993b592386ffff792b8c8ca54217fb3ca8a60481b112` | 7,585,324 | 22050 Hz stereo 16-bit, 86.00 s | **not recorded**: no script in the tree writes it and no commit message names the command |

**The third row is the finding.** The reference comparison's own-render side is a file nothing in this repository
can produce. Its name first appears in commit `3c4e004`, whose message is one line and names no command, and
7.5 MB of render is now identified only by its hash. Everything measured from it is reproducible in principle
and unattributable in practice - the failure this section exists to prevent, found while writing it.

Two changes came out of that. `ref-compare.py` takes `--ref` and `--ours` rather than being editable in place
only, because a tool whose inputs can only be changed by editing it is a tool that gets edited and not recorded.
And the 86 s render is preserved as an attachment to the report rather than left in `/tmp` to be deleted, since
nothing in the repository can rebuild it.

## A windowed render that a stranger can rebuild, for the reference comparison

The reference comparison's own-render side was `/tmp/ours80b.wav`, a file nothing in this repository can
produce. Its figures stay as published and the file stays as an archive, labelled as archived and not
rebuildable. The resolution is a second artifact with a second status: a windowed render from a committed
script, with the comparison re-measured on it, so the numbers can be rebuilt end to end even though they cover
less music.

`tools/measure/window-render.js` renders one time window of the whole ensemble at a chosen rate and prints the
file's sha256, its format, the window and the event count. The window here is the passage the comparison uses:
`--t0 41.81 --span 6 --pre 8 --sr 22050`, the six seconds after our choir entry with eight seconds of approach,
written to `/tmp/window_choir.wav`.

**Prediction, committed before the render ran:** the band shares over the six seconds after the entry land
within about 1 dB of the figures measured on the 86 s file, because it is the same passage and the same
instrument; the entry the detector finds will sit 8 s into the window rather than at 41.81. If a share moves by
more than about 1 dB, the 86 s file was carrying something the window does not - a different alignment or a
different take - and that is the finding rather than a rounding difference.

**Rendered, and the comparison re-measured on it.** `/tmp/window_choir.wav`, sha256
`dbf944a87ed725a5b2e3dbfc5cbef831a4a82ade4d8d55ea47b58a4b72484a4b`, 1,869,356 bytes, 22050 Hz stereo 16-bit,
21.19 s (six seconds of music, eight of approach, the hall's tail), 119 events over 13 parts, window starting at
piece time 33.81.

Reproduce end to end:

```
node tools/measure/window-render.js --t0 41.81 --span 6 --pre 8 --sr 22050 --out /tmp/window_choir.wav
python3 tools/measure/ref-compare.py --ours /tmp/window_choir.wav
```

| six seconds after the entry | archived 86 s file | windowed render | difference |
| --- | --- | --- | --- |
| entry detected | 41.81 s | 8.02 s (= 41.81 in piece time) | - |
| 0-500 Hz share | 48.1% | 48.0% | -0.1 |
| 500-1000 Hz share | 43.4% | 43.4% | 0.0 |
| 1000-2000 Hz share | 5.5% | 5.6% | +0.1 |
| 2000-4000 Hz share | 3.0% | 3.0% | 0.0 |

**The prediction held, and better than its own band:** I said within about 1 dB and the worst band moved 0.1 dB,
with the entry sitting exactly 8 s into the window as predicted. The archived file and the fresh render are the
same take of the same passage, which is what makes the archived figures carry over rather than being replaced.

**One number is not comparable, and the first version of this paragraph attributed it to the wrong file.** The
envelope slope over 12 s reads **-0.94 dB/s on the archived file**, **-5.08 on the windowed one** and **-1.79 on
the reference**; the paragraph first gave the -1.79 to the archived file, because the printed slice it was read
from began inside the reference's block. The window holds 21.19 s, so a 12 s slope from the entry runs past the
music and down the hall's tail - the envelope prints it falling to -44 dB by its last windows - which is why the
windowed figure is steep.

`ref-compare.py` now prints every slope with the span it was fitted over (`--slopes 12,6,4`), so the comparable
figure sits beside the incomparable one:

| slope from the entry | archived 86 s | windowed | difference |
| --- | --- | --- | --- |
| over 12 s | -0.94 dB/s | -5.08 dB/s | -4.14, not comparable: the window ends inside the decay |
| over 6 s | -0.39 dB/s | -0.43 dB/s | -0.04 |
| over 4 s | +0.31 dB/s | +0.26 dB/s | -0.05 |

At 6 s and 4 s the two artifacts agree to 0.05 dB/s, and the 12 s row is a number about the window. The
reference's own 12 s slope is -1.79 dB/s over a 28.7 dB range, and that is the figure the comparison is about.

**The division between the two artifacts, stated once:** the archived 86 s file is the full-length original,
preserved and not rebuildable, and it owns the published figures; the windowed render is the rebuildable one and
owns reproducibility, carrying the same shares to 0.1 dB and the same 6 s slope to 0.04 dB/s. Neither supersedes
the other, and a later run should quote the published figures from the archive and re-derive anything new from
the window.

**Two artifacts, two statuses, stated in both places:** the published reference figures stay measured on the
archived 86 s file, which cannot be rebuilt and is preserved as an attachment; the windowed render is the one
anyone can rebuild, and it now carries the same shares to 0.1 dB, so the comparison is reproducible end to end
over a smaller span of music.


## Every printed number carries its own object

The misattribution above had a cause in the tool, not only in the reading: `ref-compare.py` printed a header and
then rows that inherited their object from it, so any slice of that output carries the reference's numbers with
no file attached to them. The same shape - a block of numbers under one header - was in `null-step.py` (a pair
named above three rows), `ltas.py --third` (the file named above its band row and its slope) and `band-abs.py`,
which was the worst of the four: a matrix with bands down and files across, so a cell's file was given only by
its column position.

All four now name the object on every line:

```
ref_full.wav  band  500-1000 Hz over the 6 s after entry   69.8%    -1.6 dB
ref_full.wav  slope over 12 s from the entry  -1.79 dB/s  range 28.7 dB
export1.wav vs export2.wav  magnitude  max |diff| 1.000 LSB (bound 1.00)
export1.wav vs export2.wav  PASS
lp_S.wav  band   100 Hz  -47.8 dBFS
lp_S.wav third-octave (mean average), dB relative to the 400-2500 Hz median: 100:-47.8  ...
lp_S.wav slope 700-4000 Hz: -9.6 dB/octave
```

**The numbers did not move**, and the check is now a tool rather than a thing to remember.
`tools/measure/token-diff.py BEFORE.txt AFTER.txt [--allow 'tok,tok']` compares the multiset of numeric tokens in
two captured outputs: exit 0 when nothing was lost, 1 when a token disappeared undeclared. On the ref-compare
change it reports the header phrase lost ("0" and "-4000", twice each) and the envelope's time labels gained, and
with those two declared it exits 0; undeclared, it exits 1. Three controls, run: declared losses exit 0,
undeclared losses exit 1, and a line of measurements removed from a copy of the output exits 1 naming the six
tokens that went with it.

A formatting change is the edit most likely to drop a number without anyone noticing, because the numbers are
still printed - just fewer times - and the diff of the code reads as tidy. That is why the proof is a multiset
comparison and not a reading.

**Not yet converted, and not yet checked:** `muteinmix.js`, `chainbuses.js`, `wholepiece.js`, `peak-width.py`
and `sum-check.py` print multi-number blocks, and each needs the same look before anyone quotes a slice of them.
They are listed here rather than assumed converted.


## Third slice: the four remaining instruments

- **`note-extract.py` and `note-extract-calibrate.py`: traced and reproduced exactly.** Running
  `note-extract-calibrate.py` prints the four synthetic cases, and every column of this record's calibration
  table matches to the digit: found/true 23/24, 23/24, 22/24, 21/24; cents median 0.15, 0.10, 0.20, 0.80;
  onset median -0.65, -0.99, -0.66, -0.43 ms and p95 1.52, 76.00, 63.33, 2.07 ms. A near-miss worth recording:
  my first read of that output printed 0.00 for both onset columns because I asked for keys the tool does not
  use - its keys are `onset_ms_median` and `onset_ms_p95`. The zeros were my error, and written down they would
  have read as "the tool no longer measures onsets".
- **`align-by-score.py`: traced.** It prints the fitted slope, intercept and mean onset strength, and the
  residuals against the app's own event list as median, p90 and max. This record's "346 onsets" belongs to the
  detector it replaced, in those words, so it is attributed to a deleted instrument rather than to this one.
- **`presence-*`: traced to the print, and it cannot be re-run.** `presence-run.py` prints the threshold table
  and the paired-rise median, p10 and p90 that this record quotes, so the code path and the print are both
  there. But it reads `/tmp/ruz846.wav` and `/tmp/ref-prelude.json`, and **`/tmp/ruz846.wav` no longer exists**.
  The Ruzickova recording the presence section rests on is gone, and its identity in this record is a
  performer's name and a duration (128.267 s) with no source, no URL and no hash. `ref-prelude.json` survives.
  So the presence numbers - 665 onsets against 549 notes, 118 gaps under 100 ms, 286 rejected on confidence, the
  first eight interleaved pitches, 70 notes in 549, 216 of 549 reported present - are not re-derivable here and
  cannot be re-derived by anyone else, because the input is not identifiable beyond its name and its length.
- **`onset-masking.py`: no claim in this record depends on it.** Its findings - five of 39 sampled onsets 90 to
  249 ms late - live in its own docstring and nothing here quotes them. That is a third status, distinct from
  "traced clean" and from "traced to the print": there is nothing to trace.

**Where the trace stands.** All eight instruments named in the first slice are covered. Reproduced by running:
`xml-notes`, `cell-ratio --selftest`, `note-extract-calibrate`. Traced to code path and print, and run where an
input existed: `peak-width`, `ref-compare`, `align-by-score`, and the four instrument formats changed above.
Cannot be re-run: `presence-*`, for the reason in its row. Nothing to trace: `onset-masking`.

**The one thing this leaves open, named so it is not assumed closed:** the presence section needs either a
source for the Ruzickova recording - an archive.org item, a URL, a hash - or a line at its head saying its
numbers cannot be re-derived. That is a decision about the record's past claims rather than a repair I can make
by writing prose, so it is left standing here.


## The Ruzickova recording is identified, and the presence numbers are re-derived from it

The caveat above stands on the recording being unidentified. It is not: the archive.org item's own metadata gives
per-file lengths, and one file in it matches to the millisecond.

- item `ZuzanaRuzickova-Bach-TheCompleteKeyboardWorks`
- file `[Zuzana Ruzickova] Bach - The Complete Keyboard Works - CD01_(01) TWTC I  Prelude & Fugue No.1 in C
  major, BWV 846 - Prelude.flac`
- FLAC **sha256 `1a3dab6937761193763f533aa7b7cad40c1edeab80e4a0462a8920d7a6d45381`**, 11,458,999 bytes, length
  **128.27 s** in the item's own metadata
- decoded with `ffmpeg -i ... -ar 44100 -ac 2 -c:a pcm_s16le`: **128.267 s**, WAV sha256
  `de595b84bcc6c2ce49dc05592199556ad10527dcb5cac4ee16092a6aa7c57721`, 22,626,602 bytes

128.267 s is the duration this record has always given for it, to the millisecond, so the identification is not a
plausible match - it is the same audio.

**Prediction, committed before `presence-run.py` was run on it:** the numbers in this section reproduce - 665
onsets against 549 notes, 118 gaps under 100 ms, 286 rejected on confidence, the first eight interleaved pitches
60.2, 48.2, 48.2, 48.2, 52.2, 36.3, 67.2, 67.2, and 216 present / 306 absent / 27 with no detected onset. If any
of them differs, the original measurement was of a different encoding or decode and this section gets re-done on
this file rather than carried over.

**Measured on the identified file, with the current instrument:**

| figure | recorded (older instrument) | re-derived now | same? |
| --- | --- | --- | --- |
| notes reported present | 216 (39%) | 190 (34.6%) | **no** |
| notes reported absent | 306 (56%) | 335 (61.0%) | **no** |
| notes with no detected onset | 27 (5%) | 23 (4.2%) | close, not equal |
| notes with an octave sounding below | 70 (13%) | 70 (13%) | yes |
| notes with a fifth sounding below | 38 (7%) | 38 (7%) | yes |
| onset stage | 665 onsets, 118 gaps under 100 ms, 286 rejected on confidence | not printed by this instrument | different stage |
| alignment | straight-line, as recorded | slope 0.9697, intercept +2.986, matched 451 of 549, residual max 0.084 s | - |

**The prediction was wrong, and the way it was wrong is the finding.** I predicted the numbers reproduce; the
present/absent split does not, and the reason is not the input. The octave and fifth class counts - 70 and 38 -
match exactly, and those are properties of the score and the recording together, so the audio and the score are
the same ones. What changed is the instrument: the onset detector and its 665 onsets are gone from the current
path, replaced by the straight-line fit `align-by-score.py` fits, and the presence verdict is taken on the paired
rise that fit produces. **So the section's 216/306/27 is a measurement of this recording by an instrument this
repository no longer contains, and 190/335/23 is what the current one says about the same audio.**

Both stay. The old figures are not deleted, because the difference between two instruments on one recording is
the useful fact: the instrument's verdict moved by 26 notes while its structural classes did not move at all,
which is a measure of how much of the verdict was the statistic rather than the music. Any later work that quotes
a presence number has to say which instrument produced it, and the answer "the one with the 665-onset detector"
no longer has an implementation in the tree.

**The rule this produces:** a figure that does not survive an instrument change gets the instrument named in the
same sentence as the number. "39 per cent present" was never a property of the recording; it was a property of
the recording and one onset detector. The figures that can be quoted without one are the structural classes -
70 notes with an octave sounding below, 38 with a fifth - because those count what the score and the recording
contain rather than what a statistic decided about them.

**And the alignment is now printed, which it never was.** The fit behind the verdict is recording time =
0.9697 x score time + 2.986, over 451 matched notes of 549, residual max 0.084 s. A 0.9697 slope is not a
formality: across this piece it accumulates **3.9 s** of drift, so the performance runs about 3 per cent ahead
of the score's nominal tempo by the end. That is a tempo statement a listener would hear, and it used to be an
assertion with no fit behind it.


## The formant table suppresses the upper voices where the singer's formant lives

A code read of `js/engine.js` (`const F`, the Csound-style formant table) against the critic's finding. The third
formant, frequency and level relative to F1, per part and vowel:

| vowel | soprano | alto | tenor | bass |
| --- | --- | --- | --- | --- |
| a | 2900 Hz **-32 dB** | 2800 Hz **-20 dB** | 2650 Hz -7 dB | 2250 Hz -9 dB |
| e | 2800 Hz -15 dB | 2700 Hz -30 dB | 2600 Hz -12 dB | 2400 Hz -9 dB |
| i | 2950 Hz -26 dB | 2700 Hz -30 dB | 2800 Hz -18 dB | 2600 Hz -16 dB |
| o | 2830 Hz -22 dB | 2830 Hz -16 dB | 2600 Hz -12 dB | 2400 Hz -21 dB |
| u | 2700 Hz -35 dB | 2530 Hz -30 dB | 2700 Hz -17 dB | 2400 Hz -32 dB |

**The critic's figures are the tree's figures, exactly**: soprano /a/ at -32, alto /a/ at -20, tenor -7, bass -9.
And the pattern is not one vowel: the upper two parts sit 15 to 35 dB down at F3 while the lower two sit 7 to
18 dB down, so the gap is a property of the table rather than of a syllable.

**What makes it matter is where the frequencies are.** The soprano's F3 is at 2700-2950 Hz and the alto's at
2530-2830 Hz across the five vowels, i.e. inside the 2.8-3.2 kHz singer's-formant cluster. The two parts whose
third formant lands in the cluster are the two whose third formant is 15 to 35 dB down. A per-voice formant
amplitude is applied inside that voice's own cascade, so a higher bus level cannot recover it: this is
suppressed by construction, which is what the critic concluded and what the code says.

**What this does not establish.** That the dry choir bus has energy at 3.15 kHz (-3.4 dB against its own
400-2500 Hz median) is a fact of the same measurement, and it does not contradict the above: that band can be
carried by the lower voices' harmonics passing through their own formant cascades. Which parts supply the
2.6-3.4 kHz band, and by how much, needs a per-part or per-bus measurement at the re-entry rather than a
whole-piece third-octave of the bus - that is the queued unit, and the band it has to report is 2.6-3.4 kHz.

**And it is a sound change, not a fix.** Raising the upper voices' F3 amplitude changes what the choir sounds
like, which is the owner's decision, not this lane's. What this lane can do is measure the band at the re-entry
and say what the table is doing; the entry itself is not changed here.


## A/B plan: the upper voices' third formant, built rather than argued

The formant table suppresses the soprano's and alto's F3 by 15 to 35 dB while the tenor's and bass's sit at 7 to
18 dB, and the suppressed ones are the two whose F3 lands in the 2.8-3.2 kHz cluster. Changing that is a sound
change, which is the owner's decision and not this lane's, so the shipped table is not touched. Instead the
variant is built on its own branch and measured, so the decision he is asked for is which he prefers rather than
whether to permit a change.

**The variant.** `formant-variant`, one edit: the soprano's and alto's third-formant level set to -12 dB for all
five vowels, from -32/-20 (a), -15/-30 (e), -26/-30 (i), -22/-16 (o), -35/-30 (u). -12 dB is inside the range
the lower voices already use (-7 to -21) and still 12 dB below F1, so it is a raise to parity rather than an
exposed formant. Bandwidths are untouched; a Q change is the next lever, not this one.

**Hypothesis, recorded before the render because it predicts what the A/B will show:** a table that suppresses the
upper voices this much while keeping the lower voices' F3 looks like an anti-harshness choice rather than an
oversight - a synthetic soprano/alto F3 raised without care is where a choir turns strident. So the variant may
well measure better in the presence band and sound worse in the ear. If it does, the finding is that the fix is a
narrower raise or a Q change rather than a flat one.

**Prediction for the measurement, committed before either render:** raising S/A F3 by 3 to 23 dB moves the
2.6-3.4 kHz band of the re-entry window by 1 to 3 dB, and leaves the peak sample level essentially unchanged. If
the band moves by less than 1 dB, the upper voices' F3 is not what fills that band and the mechanism is wrong for
this arrangement, which would be a finding in the other direction.


## The formant table's amplitude column is dead data, and the A/B proves it

The A/B was built, rendered and measured, and it settles the question in a direction neither the critic nor I
expected: **the third-formant dB values are never applied.**

**The A/B.** Branch `formant-variant` (`1220f6c`), one edit: the soprano's and alto's F3 set to -12 dB for all
five vowels, from -32/-20 (a), -15/-30 (e), -26/-30 (i), -22/-16 (o), -35/-30 (u). The same re-entry window
(`--t0 41.81 --span 6 --pre 8 --sr 22050`) rendered through both trees, `window_main.wav` sha256 `78e033a4...`
and `window_var.wav` sha256 `c824b654...`.

**The measurement, with `tools/measure/band-diff.py` - built for this, because a band table printed to 0.1 dB
shows "0.0" for a change smaller than its resolution and reads as "no difference" when the files are not
identical:**

| band | level in main | level of the difference | change |
| --- | --- | --- | --- |
| 2.6-3.4 kHz formant | -41.57 dBFS | -132.27 dBFS | -90.70 dB |
| 2-4 kHz | -36.59 | -128.38 | -91.79 |
| 1-5 kHz presence | -31.73 | -125.45 | -93.72 |
| 4-8 kHz | -42.43 | -125.52 | -83.10 |
| 200 Hz-1 kHz body | -22.43 | -132.53 | -110.10 |
| full 20 Hz-10 kHz | -21.33 | -121.52 | -100.19 |

**max |diff| 0.000031, which is exactly one int16 step.** The variant is the same audio as main to the
quantisation floor, in every band. A change of 3 to 23 dB applied to a column that mattered could not do that.

**Why: the column is destructured and never used.** `js/engine.js` line 221 reads
`const [, db, bw] = F[part][seq[0]];` and `db` does not appear again anywhere in the choir function - the
frequencies and bandwidths build the cascade and the amplitudes do not touch it. The comment three lines below
says why, and it was written when the cascade was built: "Klatt-style cascade: source flows through the
resonators in series, so the vowel's relative formant levels emerge naturally instead of being glued on." The
amplitude column was the "glued on" version and the cascade replaced it. It was left in the table, and it has
been read as if it were live ever since.

**What that means for the finding it was supposed to support.** The critic's numbers are real entries, and the
mechanism drawn from them - "the upper voices are suppressed by construction in the band that carries" - is not:
nothing suppresses them, because nothing applies the column. The upper voices' 2.8-3.2 kHz output comes out of
the cascade itself: their F3 *frequencies* (2700-2950 Hz soprano, 2530-2830 alto, and the tuning that pulls F1
up to a high sung f0), the bandwidths (120-150 Hz), the glottal source tilt, the +11 dB lip-radiation shelf above
1100 Hz, the 3200 Hz air band and each part's bus level. **Those are the levers; the amplitude column is not one
of them.**

**What this A/B does NOT establish, and it read as if it did.** Raising a column that nothing reads cannot
change the output, so the null was guaranteed by the code path the test exercises: **the A/B could not have
failed.** It establishes that the amplitude column is dead data, which is worth having. It does not establish
that the F3 region is unsuppressed, and an earlier version of this section said it did.

The cascade's own response does suppress the presence band, and it does so by shape rather than by a missing
amplitude. The critic computed, from this same table, the level at 2900 Hz relative to each part's F1/F2 peak:
soprano -28.6 dB, alto -28.7, tenor -15.3, bass -39.2. Those are the critic's figures, quoted and **not
reproduced here**; they are consistent with a five-resonator cascade, where F1's skirt at 2900 Hz alone is
around -30 dB, and a Klatt cascade putting F3 25-30 dB under F1 is normal, not a defect. So the presence band is
low for a reason, the reason is the filter's shape, and the mechanism is a different one in a different place
from the one the critic first named.

**The lesson, which is the same one this record keeps relearning in a new place:** a table entry is not a sound
unless something reads it. Both the critic and I read the column and reasoned about the audio from it. The
A/B cost one branch, two renders and a difference measurement, and it turned a plausible mechanism into a
measured one that is false.

**And a second rule, which the A/B earned the hard way: a test whose null is guaranteed by the code path it
exercises is not a test.** Before building a variant, confirm the value being changed is read somewhere - one
grep for the destructured name, one line in the harness that would fail if the value were ignored. This one
passed every check it was given and could not have come back any other way.

The variant branch is kept as the evidence. It is inert by construction and it is not merged: the shipped table
is unchanged, and changing the sound is still the owner's call.

## The upper formants are spread in the parts that need them clustered

Read from the table with no render, by `tools/measure/formant-cluster.py`, which parses `js/engine.js` and
`scores/lacrimosa.musicxml` and prints every figure below with its part and vowel on the same line.

A singer's formant is not one formant. It is F3, F4 and F5 brought close together around 2.8-3.2 kHz so their
skirts sum into one broad peak. Rendered frequencies are the table times the per-singer tract scale
(0.94 / 1 / 1.065, `js/engine.js` line 213), because that is what the filters are built from.

| part | F3 (table) | F4 - F3 | F5 - F4 | F5 |
| --- | --- | --- | --- | --- |
| Soprano | 2700-2950 | +800 to +1100 | +1050 to +1350 | 4950, all five vowels |
| Alto | 2530-2830 | +600 to +1000 | +1250 to +1650 | 4950, all five vowels |
| Tenore | 2600-2800 | +200 to +600 | +200 to +400 | 3000-3580 |
| Basso | 2250-2600 | +200 to +450 | +275 to +300 | 2750-3340 (no F5 on /o/) |

**The lower two parts have the cluster and the upper two do not.** Tenor /o/ is the textbook case: 2600 / 2800 /
3000 Hz with bandwidths 100 / 120 / 120, three resonances inside 400 Hz. Soprano /a/ is 2900 / 3900 / 4950 with
bandwidths 120 / 130 / 140: three separate resonances, the top one 1 kHz above the middle.

**F5 is 4950 Hz in all ten soprano and alto vowel entries**, to the hertz, while every other formant moves with
the vowel. Two voices carrying a constant F5 across five vowels is what a value that was never tuned looks like.
That is a reading of the table, not a defect claim: no vowel in the score requires F5 to move, and 4950 Hz sits
under the 11 kHz render's ceiling either way.

**Where the score's harmonics land.** With Q = fk/(bw*2.2) the -3 dB half width of F3 is 1.1*bw, 110-132 Hz for
the soprano and alto. For every choir note in the Lacrimosa, at each of the three tract scales, the nearest
harmonic n*f0 to F3:

| part | notes | f0 range | harmonic inside F3's -3 dB band | nearest-harmonic distance, median |
| --- | --- | --- | --- | --- |
| Soprano | 116 | 277-880 Hz (MIDI 61-81) | 172 of 348, 49.4% | 129 Hz |
| Alto | 109 | 220-587 Hz (MIDI 57-74) | 229 of 327, 70.0% | 98 Hz |
| Tenore | 112 | 165-392 Hz (MIDI 52-67) | 283 of 336, 84.2% | 49 Hz |
| Basso | 95 | 87-294 Hz (MIDI 41-62) | 283 of 285, 99.3% | 47 Hz |

The prediction recorded before this ran was that the soprano would be starved (a harmonic outside the band on
most notes) and the bass excited on essentially every note. **The bass half holds at 99.3%. The soprano half is
falsified: 49.4% is a coin flip per note, not starvation.** The gradient is real - the excitation of F3 falls
from 99% of bass notes to 49% of soprano notes as f0 rises - but a coin flip per note does not make a presence
deficit on its own, and the spread upper formants above are the mechanism that does.

Instrument: `python3 tools/measure/formant-cluster.py` (table `js/engine.js`, score
`scores/lacrimosa.musicxml`). No render, no audio: every number here is a frequency read from the table or a
pitch read from the score.

## The F3/F4/F5 cluster was built and measured, and it buys less than a decibel

Two branches, both from `b540bfe`, both kept and neither merged. The prediction was committed in each branch's
commit message before any render (`574175f` cluster, `a9199d1` F4-only).

- `formant-cluster`: soprano's and alto's F4 to 3200 and F5 to 3600 for all five vowels.
- `formant-f4`: the same F4, F5 left at 4950.

Same window as every other comparison in this record (`--t0 41.81 --span 6 --pre 8 --sr 22050`), 119 events,
21.2 s at 22050 Hz. `window_cluster.wav` sha256 `73968dc1...`, `window_f4.wav` sha256 `564337b5...`, against
`window_main.wav` sha256 `78e033a4...`.

**In the mix, third-octave levels move by 0.1 to 0.3 dB.**

| band | main | cluster | F4-only |
| --- | --- | --- | --- |
| 2000 Hz | -56.6 dBFS | -56.3 | -56.2 |
| 2500 Hz | -56.6 | -56.3 | -56.5 |
| 3150 Hz | -58.2 | -58.1 | -58.2 |
| 4000 Hz and above | -61.3 / -62.2 / -63.9 / -67.5 | unchanged | unchanged |
| rms, whole file | -21.39 | -21.29 | -21.35 |

**The change is real and it is not the dead column.** `band-diff.py` isolates the difference signal: in the
2.6-3.4 kHz band it sits 15.36 dB below main for the cluster and 23.97 dB below for F4-only, with max |diff|
1316 and 412 LSB. The dead-column A/B sat at -90.70 dB and 1 LSB. So these values are read, the audio moves,
and it moves by a few hundredths of full scale.

**On the choir bus alone it is still small.** `window-render.js --only choir` (36 events, 4 parts, 20.2 s;
`choir_main.wav` sha256 `e78a6349...`, `choir_cluster.wav` sha256 `3267d663...`): 2000 Hz -64.5 to -64.0,
2500 Hz -64.8 to -64.1, 3150 Hz -66.9 to -66.5, 4000 Hz -68.4 to -68.3, 5000 and 6300 unchanged, rms -23.28 to
-23.11. So closing the upper formants by 700 to 1350 Hz buys **+0.4 to +0.7 dB where the peaks land and nothing
above 4 kHz**, before the orchestra is in the way. In the mix that dilutes to +0.1 to +0.3 dB.

**The prediction, scored.** Written before the render: +4 to +7 dB in 2.6-3.4 kHz for the cluster, +1.5 to +3
for F4-only, the cluster ahead of F4-only by at least 1.5 dB in the presence band, and the cluster 1 to 3 dB
below F4-only at 4-8 kHz because F5 leaves 4950. Measured: +0.1 to +0.3 in the mix and +0.4 to +0.7 isolated,
the two shapes indistinguishable from each other to 0.3 dB in every band, and 4-8 kHz identical. **Every figure
is an order of magnitude under the prediction, and the two shapes cannot be told apart.** The rms prediction
(within 0.5 dB of main) holds: +0.10 and +0.04 dB.

**Why the hypothesis was wrong.** A singer's formant is not three peaks brought close; it is three peaks
brought close *and made wide enough to merge*. The table's F4 and F5 carry bandwidths of 120-140 Hz, so
Q = fk/(bw*2.2) is about 11 and each resonance is 280-310 Hz wide at -3 dB. Move them as close as they will go
and they are still three separate narrow peaks over a source whose harmonic energy at 3 kHz is tens of dB below
its energy at F1. The cluster redistributes that energy; it cannot add any.

## Widening the skirts as well, which is the last thing the table can do

If closeness alone does not work, width is the other half, so it was built and measured too. Branch
`formant-wide` (`5a948d9`), from the cluster branch: F4 and F5 bandwidths 130-200 Hz to 300 Hz for all five
soprano and alto vowels, frequencies unchanged. Q falls from about 11 to 4.85. `window_wide.wav` sha256
`f8f75aa5...`, choir bus `choir_wide.wav` sha256 `a277f7bd...`, same window as everything else.

**A resonator is passive, and this is what that costs.** On the choir bus alone, cluster to wide: 2000 Hz -64.0
to -64.2, 2500 Hz -64.1 to -64.7, 3150 Hz -66.5 to -67.0, 4000 Hz unchanged, rms -23.11 to -23.16. In the mix:
3150 Hz -58.1 to -58.3, 2500 Hz -56.3 to -56.5. **Widening the skirts made the band 0.2 to 0.6 dB quieter**, which
is the peak gain falling as Q falls, and the band energy did not move. The prediction recorded before the render
was that band energy would stay within +/-1 dB of the cluster; it did, and the direction was down.

**So the formant table is retired as a lever for presence.** Three edits, three measurements, one order of
magnitude below what any of them predicted: moving the frequencies (-0.1 to +0.3 dB in the mix), clustering them
(+0.1 to +0.3), widening them (-0.2 to -0.6). The table shapes energy. It cannot add any, and the band it is
being asked to raise sits where the source has least to give.

**Why these are three measurements and not three failures.** A null is only worth something if the change it
nulls was real, and if the material the change acts on was in the window. Both were checked, for every edit:

| edit | difference signal in 2.6-3.4 kHz, under main | max abs diff | window contains |
| --- | --- | --- | --- |
| dead dB column | -90.70 dB | 1 LSB | choir S/A/T/B, 9 events each |
| cluster, vs main | -15.36 dB | 1316 LSB | same window, 119 events |
| F4 only, vs main | -23.97 dB | 412 LSB | same window, 119 events |
| wide skirts, vs cluster | -17.88 dB (-12.00 on the choir bus) | 1601 LSB (1622 on the bus) | same window, 119 events |

The dead column sits 75 dB below the smallest of the three real edits, which is the difference between a value
nothing reads and a value that moves the audio by a few hundredths of full scale. `window-parts.js` on the main
tree prints the window's contents by part - choir S 9 events MIDI 69-81, A 9 events 65-74, T 9 events 59-65,
B 9 events 43-60, all sounding across 11.5 s, against 12 orchestra parts - and every render in this section
reports the same 119 events in the mix and 36 on the choir bus, so all four were measured on the same music.

**The brighter source is a different kind of decision from a gain stage**, and it should be put to the owner in
those words. A gain stage at 2.6-3.4 kHz turns up a band that is already there: it changes the mix. More tilt
above 2 kHz from the glottal pulse, or more aspiration in the upper voices, changes the voice itself - the choir
would sound like a different choir singing the same notes, and every other measurement in this record that
depends on the choir's spectrum would move with it. He is being offered a mix decision and a voice decision, not
two versions of one.

**What is left, and it is not in the table.** Three levers, all of them sound decisions rather than measurements:
a gain stage at 2.6-3.4 kHz on the choir bus, which is active and therefore adds; a brighter source, meaning more
spectral tilt above 2 kHz from the glottal pulse or more aspiration in the upper voices, which changes the voice
rather than the vowel; or accepting the state as it is. **The state, in one sentence: the choir has air and no
ring, and the ring cannot be produced by the formant path.** Choosing among those three is the owner's.

Instrument: `python3 tools/measure/formant-cluster.py` (table read), `band-diff.py`, `band-abs.py`,
`node tools/measure/window-render.js --only choir`, `node tools/measure/window-parts.js` (what a window
contains, by part, before any comparison is trusted).

## Every written part name, and the three that reached the catch-all

The choir investigation ended in a defect class rather than a sound: a value that exists and says nothing. The
formant table's dB column was one instance. This is the same question asked of the mapping that turns a score's
printed part names into sample sets, and of the mix tables those sets are read from.

`tools/measure/part-mapping.py` evaluates the shipped `instrumentFor` (extracted from `js/engine.js`, run in
node, not a copy) against every part name in every score in `scores/`: 31 unique names across 39 parts in five
scores. Prediction recorded before it ran: the Swan Lake harp reaches the catch-all and plays as a piano with
nothing saying so; the two Piano parts reach it as well because there is no explicit piano branch; every set a
name resolves to exists in MIX; organ is reached by no shipped score.

**All four held.** Three names reached the catch-all - `Piano (right hand)`, `Piano (left hand)`, `Arpa` - and
the same line therefore served a deliberate mapping and a missing one. No name resolved to a set absent from
MIX, so nothing plays at an undefined level. `REL` and `ATT` are both subsets of `MIX`. Organ is in the tables
and no shipped score asks for it, which is reachable, not dead.

**The harp.** `SAMPLE_SETS` carries no harp, so the Swan Lake Arpa is played by the piano set. That was true
before this audit and is still true; what changed is that it is now a named substitution (`substituted: 'harp
played by the piano set'`) rather than a fall-through, and the record says it. Whether a harp should sound like
a piano is a sound decision and there is no harp set to offer, so it was not changed.

**The catch-all now announces itself.** An explicit piano branch takes the piano parts off it; the harp has its
own branch; anything else falls through to `unmapped: true` and one `console.warn` naming the label, once per
label. The audit is a gate: it exits 1 if any shipped part name is unmapped, 0 when every name is mapped or an
explicit substitution.

**And the mix tables had the same dead entry as the formant table.** `MIX.choir` was never read: the choir is not
a sample set, its level is the literal `0.63` at its own call site, and `MIX[setName]` only ever sees the
fourteen sample sets. The key is deleted and the literal is commented where it is used. Two instances of this
class in one night, from two directions - a column nothing reads and a key nothing reads - which is why the
sweep was worth running rather than noting.

**Before and after.** Catch-all names: 3, then 0. Dead table entries found: 1 (`MIX.choir`), then 0. Suite: 8 of
8 files, 67 assertions, 0 failed. Render of the same window: `window_map.wav` sha256 `859802c8...`, null against
`window_main.wav` PASS at 1 LSB and 97.3 dB under the music.

**That null is intended by construction**, and it is not the evidence here: a refactor that must not change the
sound is expected to measure as unchanged. The load-bearing check is the audit's 3 to 0, which a render cannot
make. Stated so the two are not confused in a later reading.

## The dead-data sweep, run once across every table in the engine

Two instances of one class in one night - the choir formant table's dB column (a column nothing read) and
`MIX.choir` (a key nothing read) - are worth one sweep rather than two fixes. `tools/measure/table-readers.py`
does it in both directions: for every keyed table in `js/`, which keys exist, which have a literal reader
(`T.key`, `T['key']`), which are only ever indexed by a computed key, and which have no reader at all.

Eleven tables: MIX, REL, ATT, SECTION, SEND, ANCHOR_GAIN_DB, F, choirOrder, FAM_RANK, the vowel map, and the
chain's diagnostic `report`. Prediction recorded before it ran: nothing dead after tonight's two deletions; the
set tables computed-only with `organ` the one unreachable key; SECTION missing its single-voice sets by design;
choirOrder, FAM_RANK and the vowel map all read.

**Result: no key in the engine is unread.** The only unreachable values are the organ's, in MIX, REL, ATT and
SEND, and unreachable-by-corpus is not dead: no shipped score asks for an organ, and a score that did would be
read correctly. That is a capability sitting unused, not a defect. Two tables are indexed by something this tool
cannot resolve - FAM_RANK by `partFamily()`'s return values and the vowel map by characters in a lyric - and it
says so rather than guessing.

**The false positive this sweep produced first, and why it is in the record.** Searching `js/` alone, the tool
called `report.xo` dead. It is read by `test/master-chain.test.mjs`, which asserts the crossover moves to 8000 Hz
under `AURELIA_XO`. A dead-key verdict from a search that could not have found the reader is not a verdict, and
deleting on it would have broken a test that was doing its job. The reader search now covers `js/`, `test/`,
`tools/measure/*.js` and `index.html`, and the tool names its search domain in its own header.

**What the sweep settles.** The dead-data class is now covered in both directions by two gates: every value a
shipped score can reach is defined (`part-mapping.py`, exit 1 on an unmapped part name), and every value in a
table is read by something (`table-readers.py`, exit 1 on a key with no reader and no computed index). Neither
gate can prove a value is *used well*, and neither is meant to.

**For him, in one line when the lane hands up:** the Swan Lake harp currently plays as piano because there is no
harp sample set, and the question is whether sourcing one is worth it - a scope decision, not a bug.

## The loudness anchor's unrun check runs, and the master is at the streaming target

The suite has carried one UNRUN check since the claim trace: `loudness-standard.test.mjs` measures the exported
anchor's spread across takes, and with no takes it had measured nothing. It runs now. Getting to the answer took
three wrong takes and one right one, and the wrong ones are the most useful part of this section.

**First wrong take set: mute-in-mix prints.** Two whole-piece prints with one bus muted at its own level read
-20.65 and -21.67 LUFS at crest 23.05 and 24.09 dB, and I recorded that as "the exported master sits about -21
LUFS, 6.6 to 7.7 LU under the -14 LUFS streaming target, the shortfall is crest, and closing it needs a
limiter." **That was wrong, and it is retracted.** A mute-in-mix print goes through the chain with a bus
removed, so it carries the anchor's gain applied to less signal; its level is a property of the muting, not of
the master. The 1.02 LU spread across the pair was the difference between two differently-muted sums, not the
anchor failing to hold a target.

**The right take: the master itself.** One export through the app's own `#wav` button from `3ff9e9a`
(`tools/measure/export-null.js`, which captures the button's blob rather than re-encoding anything),
`master_export.wav`, 32,810,540 bytes, sha256 `23ab877da782f3de...`, 186 s at 44100 Hz:

| master export | value |
| --- | --- |
| integrated loudness | -14.06 LUFS |
| crest factor | 15.91 dB |
| rms | -17.25 dBFS |
| peak | -1.34 dBFS |

**So the master is at the streaming target, not under it.** Spotify's documentation states its normalization
target as -14 LUFS integrated (https://support.spotify.com/us/artists/article/loudness-normalization/, read
2026-12-14); the delivered file reads -14.06, within 0.06 LU of it, with peak at -1.34 dBFS - inside the -1 dBTP
ceiling Spotify asks for. The anchor's own constant is `EXPORT_RMS_DB = -18 dBFS` and it delivered -17.25 dBFS,
so it lands 0.75 dB off its own target and lands on the streaming target anyway, because on this material
integrated loudness sits 3.19 dB above rms.

**There is no limiter decision to hand up.** The four options drafted an hour ago were built on the retracted
number: no lift is needed, so nothing has to be limited and no attack has to be traded. What survives is the
question underneath it, which is whether -14 LUFS with 15.91 dB of crest is the master he wants, and that is a
target question rather than a shortfall.

**The check had two defects of its own, and one of them is why the wrong takes were accepted.** It accepted any
WAV as a take - first a dry sum, which never met the anchor, then mute-in-mix prints, which met the anchor's gain
but not its material. It cannot tell a master from a print by inspection, so its header now names what a take
must be: a whole piece exported through the app's own button, with nothing muted and no dry path. Second, with a
single take the spread is always zero and always passed; one take is now UNRUN, and the check needs two.

**What the check could not do on one piece:** two exports of the same piece on the same build are deterministic
to a few LSB, so their spread measures nothing. It needs two different scores, and it has them now - see below.

**The two masters, and the check passes.** A piano piece and a choir-and-orchestra piece, exported the same
way from the same build:

| master | integrated | crest | rms | peak |
| --- | --- | --- | --- | --- |
| Lacrimosa, `master_export.wav` sha256 `23ab877d...` | -14.06 LUFS | 15.91 dB | -17.25 dBFS | -1.34 dBFS |
| Prelude in C, `master_prelude.wav` sha256 `af537261e05fb131...`, 23,509,548 bytes | -14.00 LUFS | 15.68 dB | -16.68 dBFS | -1.00 dBFS |

**Spread 0.06 LU across the two, against a 0.5 LU bound: the check passes.** The anchor holds one loudness
target across material as different as solo piano and choir with orchestra, and it holds it to a sixteenth of the
bound it set itself.

**And the reason the spread is that small is worth keeping.** The two masters' crest factors differ by 0.23 dB -
not the several dB the test's premise assumes - because the chain's compressor equalises crest on the way in. So
the delivered crest is nearly the same for a piano piece and a full ensemble, and an RMS anchor has little left
to disagree with. The premise bites at a bus or a stem, where crest is not equalised, not at the master. That is
why the mute-in-mix prints differed by 1 LU: they are pre-equalisation signals.

**So the spread check is a regression monitor at the master, and that is now what it says it is.** If the
compressor equalises crest before the anchor sees it, the spread check cannot fail in its shipped domain: it
will pass on any two pieces, and 0.06 LU on solo piano against choir and orchestra is evidence of that
insensitivity rather than proof the anchor is sound. It is the same shape as the single-take case fixed an hour
earlier - a check whose design makes it pass. Its header now states the limit, and a second check carries the
live failure mode: **the chain equalises crest across takes within 1.0 dB**, measured 0.23 dB on these two. If
the compressor stops equalising, the delivered crests separate and that check fires, which is what turns the
monitor's silence into information.

The anchor's behaviour on material whose crest actually varies is measurable upstream, at a bus or a stem, and
it was measured: two bus prints through the same anchor read 1.02 LU apart. That is a different test on a
different population, and it is named as such rather than folded into this one.

**The general form, which this night produced twice: when a check can only pass because of an upstream
condition, check the upstream condition.** A check whose pass depends on something upstream holding is a monitor
of that upstream condition, not a proof of the thing it is named after. Say which it is in the header, and put a
check on the upstream condition beside it, so the silence has a meaning that can change.

**Reproducing it** takes two commands and about seven minutes: `node tools/measure/export-null.js --out A.wav`
and the same with `--url 'http://127.0.0.1:8000/?score=prelude' --out B.wav`, then
`node test/loudness-standard.test.mjs A.wav B.wav`. The files are 32 MB and 23 MB, so they are not in the
repository; the commands are.

**For him, in one line:** the exported master reads -14.06 LUFS with a peak at -1.34 dBFS, so the loudness
complaint from September is answered by this build rather than outstanding - and if it still sounds quiet
against a reference, the reference is what to measure next, not the master.

## Provenance: nothing in this repository is on a remote, and this lane has never pushed

**Dated entry, 2026-12-14 03:13 IST.** Written after a fleet-wide correction: several lanes reported pushes that
had not landed, because `git push` exits 128 in these sandboxes (`could not read Username for
'https://github.com': terminal prompts disabled`) and `origin/<branch>` still held its old value from a cached
remote-tracking ref, so local HEAD and "the remote" looked like they agreed.

**This lane has no false push claim to retract, and the reason is worth recording precisely: its `origin` is not
GitHub.** `git remote -v` in this clone prints

    origin  /downloads/aurelia-affd8f3-bd6202c2.bundle (fetch)
    origin  /downloads/aurelia-affd8f3-bd6202c2.bundle (push)

so `git ls-remote origin` succeeds and prints `affd8f342f3bd98fd31fba3da58b2b4d0ee85d2d refs/heads/main` - a
commit from a bundle made hours earlier - and no command in this clone can reach `github.com/aeiouvcode/aurelia`
at all. A `git ls-remote` that succeeds against a local bundle is not evidence about a public repository, which
is the same trap in a different shape: the check passed and measured the wrong object.

**Every commit in this lane's work exists in exactly two places:** this sandbox, and the bundles attached to
reports to main, each with its byte size, sha256 and tip. Nothing has been pushed anywhere by this lane, and the
owner's decision on a public push is recorded as no, gated on his bar and on a device listen that is parked.

**Addendum, same day, after the fleet's correction was itself corrected: the failure is specific to public
repositories.** Pushes to a private `<project>-backup` repository do work, and a lane verified one live in-turn
(authenticated `git ls-remote --exit-code origin refs/heads/main` against a backup repo returned its own clean
HEAD, exit 0). A claim about a backup repo verified that way stands and must not be retracted; a false
retraction is the same defect as a false claim. So the test is not "did you push" but "which remote, and did you
read it back".

**Applied per claim to this lane: there are no claims of either kind.** This lane has made no statement about a
public repository and none about a backup repository, because its only `origin` is a local bundle file - neither
kind of remote - and its delivery has been attached bundles throughout. Nothing here stands or falls with the
public-repo failure, and nothing here is verified against a remote of either kind.

**Final form of the rule, after four shapes were found across the fleet in one night.** They are different
failures and only one of them is about this lane:

1. *A cached ref.* `git rev-parse origin/<branch>` or `git branch -vv` reads a local remote-tracking ref that
   only moves on a real push or fetch. It overstates when a push failed and understates when the remote moved and
   was never fetched, and the direction is not knowable from the ref. Both "my work is pushed" and "the remote is
   untouched" are equally untrustworthy on it.
2. *Origin pointing at a local bundle file.* `git remote get-url origin` prints `/downloads/....bundle`, every
   command succeeds, `ls-remote` exits 0 with a real hash, and it means nothing. **This is this lane's shape.**
3. *No credential on a public repo.* Push exits 128, `could not read Username for 'https://github.com'`. Reads
   work anonymously, so `ls-remote` succeeds and the repo looks alive.
4. *No credential on a private repo.* `ls-remote` needs the credential too, so it exits 128 with the same
   message as a failed push. An exit-128 read does not mean the repo is absent or unreachable; it means there is
   no credential. A remote must not be reported dead on that error.

**The test, all in one turn:** (a) `git remote get-url origin` prints a github.com URL; (b) `git push` exits 0;
(c) `git ls-remote origin <ref>` prints your commit hash, quoted verbatim. If (a) or (c) fails with a credential
error the honest answer is **"cannot verify from here"** - which is a different statement from "not pushed" and
from "the remote is gone", and only one of the three is true.

**And a principle that outlives the rule:** a true claim resting on a broken check cannot be told apart from a
false one. When a claim turns out correct but its verification was a cached ref or a bundle, that is a check
failure to record - not a claim to retract. Manufacturing a retraction that is not needed is the same defect as
making a claim that is not true. For this lane the honest classification is: **cannot verify from here** for
anything about a remote, and **sandbox-only plus attached bundles** for every commit.

**The rule this lane now applies to any provenance sentence:** a push is landed only if `git push` exits 0 AND
an authenticated `git ls-remote <remote> <ref>` in the same turn prints the commit hash, quoted verbatim - and the
claim names which kind of remote it is, public or backup, because the two have different credential situations.
Anything less is reported as "attachment only, not on a remote". No repository, branch or path is named for a
file unless it was read off a remote in that same turn.

## The live page answers, and the deploy is behind rather than broken

Checked 2026-12-14 04:56 IST after a fleet capture saw `curl` exit 000 against the public page.

| request | result |
| --- | --- |
| `https://aeiouvcode.github.io/aurelia/` | HTTP 200, 0.079 s, 185.199.108.153 (GitHub Pages CDN), index 3,634 bytes |
| `.../aurelia/js/engine.js` | HTTP 200, 54,032 bytes, stamped `?v=8` |
| `https://aeiouvcode.github.io/` (user-site root) | 404, expected: there is no user-site repository |
| `https://api.github.com/repos/aeiouvcode/aurelia` | HTTP 200, `"private": false` |

**So the page is up, and the exit 000 was not a dead deploy** - not reproducible here, from this box, minutes later.
What it was on the capture side I cannot say; the honest statement is that the page answered 200 for me and I did
not observe the capture.

**The deploy is an old build, which is the expected state and not a defect.** The live `js/engine.js` is 54,032
bytes and stamped `?v=8` by hand, and it still carries `choir:1.0` in its mix table and the old formant table
shape; the tree's is 82,186 bytes and `index.html` carries content-hash stamps (`engine.js?v=c822da8765`). Nothing
in this lane has ever been pushed - the origin is a local bundle - so a deploy days behind is exactly what the
provenance section above says should be there. A stale deploy is not a broken one, and the distinction matters if
anyone reads the live page as a statement about the current tree.

**And the suite is now labelled for what it is.** Every check except one reads `js/*.js` as text: it can go red
about the source and it cannot see the page. `test/page-loads.test.mjs` is the exception, and it is the only
PAGE-LEVEL assertion in the suite: it serves the repository from a local static server, boots the real page in
headless Chrome and asserts three things a regex cannot - the Lacrimosa parses (1,289 events), the score view shows
13 parts, and a 0.25 s render from the page is not silent (peak 0.1199). If Chrome is absent it prints UNRUN
rather than PASS, because a page check that cannot open a page has not measured the page.

Suite: 9 of 9 files, 70 assertions, 0 failed, 1 unrun. The label is in `test/run-all.mjs`'s header, in the words
it needs: source-level, with one page-level file, and nothing here asserts anything about the deployed site.

## What the live page serves, and the ref the number is measured against

**Corrected 2026-12-14 09:58 IST.** This section said "the deploy is 242 commits behind the tree" and "242 commits
behind HEAD, three days old". The number was true of this lane's tip and the description was wrong: the page is not
behind a deploy. It serves the public repository's `main` at `83fd509` (2026-12-11T06:46:43Z) byte for byte, and the
242 counted this lane's **unpublished** commits. **A staleness claim names the ref it compared against** - the same
hashes support "current" and "269 commits behind" depending on whose tip the word means, and both were true here. Any
line that says a page is behind names the ref, the way a measurement names its units.

**Identity, by content rather than by claim.** The live `js/engine.js` (54,032 bytes) and `js/app.js` (20,161 bytes)
hash to blobs `7705b6ea...` and `96ef229c...`. The earlier version of this section attributed them to commit
`0fc926a` (2026-12-11 13:09, "docs: prediction before the velocity-layer fix"). That attribution was right about the
bytes and wrong about the publisher, and the trap is worth keeping: `0fc926a` is an ancestor of this lane's tip, and
at all five paths the page loads - `index.html`, `js/app.js`, `js/engine.js`, `css/aurelia.css`,
`scores/lacrimosa.musicxml` - it carries content byte-identical to the public tip `83fd509` (verified 2026-12-14
09:58). Hashing the served files against either one gives the same answer, so an attribution that stops at the bytes
cannot tell a published commit from an unpublished one that changed docs only. `0fc926a` was never published; the
served build is the public repo's `main`, and this lane's tip is unpublished work.

**What is identical.** All four scores are byte-identical to the tree's - `lacrimosa` sha256 `a26ae4ab...`,
`ode-to-joy` `17e700f6...`, `prelude-c` `e4e7c913...`, `swan-lake` `c9a063fc...`. Served locally, the live build
parses the same 1,289 events and the same 13 parts as the tree. The music is the same music.

**What differs, measured by behaviour.** The served build's own `#wav` export of the Lacrimosa, driven from the
public page in headless Chrome, against the tree's master exported the same way:

| | served build (`0fc926a`) | tree (`ef3e8e9`) |
| --- | --- | --- |
| integrated loudness | -15.16 LUFS | -14.06 LUFS |
| crest factor | 16.69 dB | 15.91 dB |
| rms | -18.01 dBFS | -17.25 dBFS |
| peak | -1.32 dBFS | -1.34 dBFS |
| duration | 185.6 s | 186.0 s |

**A listener on the live page hears the same music about 1.1 LU quieter with 0.8 dB more crest**, and both builds
sit at the same peak ceiling, so the difference is not a ceiling effect. That is the size of the gap in the one
unit a listener experiences.

**What differs, by code path.** Of 397 function and constant names defined in the tree's engine and app, **86 do
not appear in the served build**. Grouped, they are:

- *the export's loudness measurement*: `EXPORT_LUFS`, `integratedLoudness`, `kWeights`, `lufs`, `truePeak`,
  `TP_CEILING_DB`, `limiterInPath`, `loudOk`, `errLu` - the served build has no LUFS or true-peak meter at all,
  which is why its delivered level is a different number rather than the same number checked.
- *level and layer handling*: `applyLayerLevels`, `layerLift`, `levelTables`, `noteNorm`, `safetyTrim`,
  `SRC_TRIM`, `NORM_CLAMP`.
- *score order and engraving*: `FAM_RANK`, `partFamily`, `sortForDisplay`, `labelReduction`, `choirStaffRange`,
  `placeTempo`, `repeatOrder`, `segnoAt`, `codaAt`, `addGroups`, `spaceTiers`, `contentW`, `firstStaff`, `dyFor`,
  `UP_PX`, `DETS`.
- *stamp verification*: `verifyStamps`, `sha256hex` - the served page cache-busts with a hand-written `?v=8`
  where the tree derives the stamp from the file's hash.
- *hall*: `ROOM_TONE_GAIN`.

**What differs, by size.** `js/engine.js` 54,032 to 82,186 bytes (+52%); `js/app.js` 20,161 to 43,744 (+117%);
+848 and -64 lines across the two files. `css/aurelia.css` moved 3 lines, `index.html` 4 and 3, and the only
score that changed is `scores/dyn-probe.musicxml`, which is a probe score and not one of the four the page offers.

**One thing the snapshot could not do, and why it matters for anyone repeating this.** A local copy of the site
cannot export: the build fetches `samples/<name>.json` and `samples/<name>.mp3` at runtime, the snapshot did not
have them, and the export threw into a generic `catch` that reports "Rendering needs more memory than this device
allowed" - a memory message for a missing-asset error. The behavioural numbers above therefore come from the
public page itself, and that catch-all is worth knowing about before anyone reads that message as memory.

**And a scope note the loudness test now carries:** its 0.5 LU spread check presumes takes from one build. Across
two builds it measures the builds - the 1.09 LU spread between these two exports is this section's finding, not an
anchor defect.

## Design review of the tree build at phone width

Reviewed 2026-12-14 05:07-05:12 IST against the tree served locally at 412x915 and 320x800 CSS px, device scale
2, in headless Chrome. Screenshots: `aurelia-412-top.png`, `aurelia-412-full.png`, `aurelia-320-top.png`,
`aurelia-412full-scroll1-y16.png`. Not the live page - that is a different build (see the section above). No
change was made to the page; this is a reading of it.

**What is good, first.** The header block is confident: the title at 34 px with the piece's forces and length
under it, the score picker in a pill, the Vocal/Full toggle reading as a switch rather than two links. The score
card has a paper tone and a hairline border, and the engraving carries what it should - part labels in standard
abbreviations (Vl. I, S., A., T., B., Vc. Cb.), the Larghetto, the 12/8, the dynamics, a choir bracket that
spans exactly S to B. The player is one row with one obvious action, and the credits line is honest about the
samples and the engraver. At 412 nothing overflows the page and nothing wraps badly.

**1. The score and the sound are decoupled.** The score scroller sits at `scrollTop` 14,502 of 40,293 px from the
moment it parses - 36 per cent into the piece - and nothing moves it: unchanged after 2.5 s idle, unchanged after
`Aurelia.seekTo(0)`, unchanged after 6 s of playback (0 px). For a score-first instrument this is the largest gap
in the page: you hear the music and the score is looking somewhere else. The fix is mechanical - scroll the
current system into view on seek and as playback advances, and start at 0 - and it is worth more than any other
item here.

**2. One bar per system, 40,293 px of strip.** The vocal score is 29 systems for 30 bars at 412 px: about one bar
per system, each roughly 380 px tall, inside a 565 px window. Reading the piece means about 71 viewport-heights of
scrolling for a three-minute movement. The engraver reflows to the container's width but not to a multi-bar
system, so the width is spent on horizontal room inside one bar instead of on more bars per line.

**3. At 320 the score is horizontally clipped.** Scroller client width 286 px, score 340 px: 54 px of every
system sits off-screen, so the last beat and the bar line are behind a horizontal scroll. At 412 it fits (376 in
378).

**4. The full score at 412 is 660 px wide in a 378 px window.** 282 px off-screen on every system, 8,175 px tall,
11 systems. The view that a musician would want for checking the arrangement is the one that needs the most
horizontal scrolling.

**5. The card clips systems at its bottom edge with no cue.** No fade, no visible scrollbar, no "more below"
marker; the reader sees a half-system and has to discover that the card scrolls.

**6. Type and targets.** Part labels render 10.1 x 14 px; noteheads 7.5 x 6.3 px at 412 - small but legible. The
subtitle and the credits sit at rgb(114,106,95) on rgb(243,238,228), a contrast ratio of 4.61:1: it clears AA for
normal text, but the same colour is used at 11 px for the download note. The Vocal/Full toggle is 27 px tall,
under the 44 px a touch target should have; the disclosure rows are 41 px.

**7. It reads as a web page with a score in it.** Below the card: three disclosure rows ("+ Mixer", "+ Play your
own score", "+ What you are hearing"), a credits line, then about 150 px of empty space before the fixed player
bar. The transport is split between a fixed bottom bar and an accordion below the fold, so the page's second
screen is a FAQ rather than the instrument.

**Caveats.** Headless Chrome, this box's fonts, CSS widths 412 and 320 with device scale 2 - a real phone's font
rendering and safe-area insets will differ. The score's own engraving comes from Verovio at the width it is given;
items 2-4 are layout decisions above it, not engraving errors.

### Retraction: the score does follow the sound. The blank space above it is the defect.

**Item 1 of the review above is withdrawn.** It said the score and the sound are decoupled, that the scroller sits
at 36 per cent into the piece and that nothing moves it - "unchanged after `seekTo(0)`, unchanged after 6 s of
playback". The score follows the music. What was measured was a window in which nothing needed to move.

**Why the measurement was wrong.** The probe played six seconds from the start. At 412 px the score card is 565 px
tall and one system is ~380 px, so measures 1 and 2 are both inside the view for the whole six seconds: the
correct behaviour is no scroll, and an instrumented run showing zero `scrollTo` calls over those six seconds was
recording correct behaviour, not a dead control. It is the same failure this record has logged twice tonight - a
null from a window that could not have produced anything else.

**What settles it, on the unmodified build:**

| seek to | scrollTop | playing measure visible |
| --- | --- | --- |
| 0 % | 14,502 | nothing lit at 0:00 |
| 30 % | 18,301 | yes |
| 60 % | 22,121 | yes |
| 90 % | 25,920 | yes |

and twelve seconds of playback from the start moves the view 420 px - exactly one system - keeping the playing
measure on screen. No code change was kept; the working tree is unchanged and the fix that had been drafted was
reverted unshipped.

**The number that produced the wrong reading was pointing at a real defect, just not that one.** At `scrollTop` 0
the score card is blank (`aurelia-412-scrolltop0.png`). The page's SVG is 40,293 px tall and the music occupies
12,233 px of it, starting 14,705 px down: `spaceTiers()` grows the SVG's `height` attribute by `shift`, and
`shift` is in user units (28,710 of them here) while the attribute is in CSS px - 11,294 + 28,710 = 40,004 against
the 40,293 measured. The nested SVG is then centred vertically inside the oversized canvas, which leaves 14,705 px
of blank card above the first bar and about 13,350 px below the last. **So the score has a 14,705 px void above
it, reachable by scrolling up, and that is the defect the "36 per cent" was.**

**Corrected figures for the review.** The visible vocal score is 12,233 px tall with 29 systems for 30 bars -
about one bar per system, roughly 22 viewport-heights to read the movement at 412 px, not the 71 that the 40,293
px box implied. The one-bar-per-system finding stands. The full score's 660 px width has a named cause:
`const contentW = isPhone() ? Math.max(w, view === 'full' ? 660 : 340) : w;` in `renderScore()`.

### The void is fixed at its cause, and 491 px of it remains

**The fix, one line:** `spaceTiers()` grew the SVG's `height` attribute by `shift`, which is in user units
(28,710 here), while the attribute is in CSS px. It now grows by `shift / u`, where `u` is the same user-units-per-
CSS-px factor the function already measures for its own arithmetic. The viewBox still grows by `shift` in user
units, which was always right.

**Measured before and after, 412x915, headless Chrome, same score:**

| | before | after |
| --- | --- | --- |
| `.score` scrollHeight | 40,293 px | 12,252 px |
| SVG rendered height | 40,293 px | 12,252 px |
| initial `scrollTop` | 14,502 px | 481 px |
| first system relative to the card top at load | 14,705 px below | 10 px below |
| card at `scrollTop` 0 | completely blank | score visible, 491 px of blank above the first system |

`aurelia-412-voidfixed-load.png` is the settled load frame: bar 1 at the top with the Larghetto and the 12/8,
which is what the card showed before the fix too - the visible result is unchanged, the space behind it is not.

**What remains, named rather than claimed away.** 491 px of blank still sits above the first system inside the
SVG: its children are `desc`, `defs`, `style` and a nested `<svg class="definition-scale">` which begins at y=491
within the 12,252 px outer. That is 3 per cent of the old void and about one screen of scrolling if a reader goes
up from the music. It is not the unit bug; the nested SVG is placed 491 px down by the engraver's own layout, and
that is the next thing to look at rather than something this fix finished.

**And the follow still works with the new geometry**, which is what had to be checked: seek to 30 % puts the view
at 4,282 px with the playing measure visible, 90 % at 11,600 px with it visible, and the twelve-second playback
check that moved 420 px before still moves.

Suite: 9 of 9 files, 70 assertions, 0 failed, 1 unrun.

### Two bars to a line at phone width

**The lever is note spacing, not measure width.** Verovio decides how many bars fit a line from
`spacingLinear` and `spacingNonLinear`, and this toolkit version leaves both at their internal defaults
(`getOptions()` reports `spacingLinear=undefined`). Measured at 412 px by re-rendering the same score through the
new `window.AURELIA_OPTS` hook, each set stating both keys explicitly because `setOptions` merges and a key left
out keeps the previous set's value:

| spacingLinear / spacingNonLinear | systems for 30 bars | score height | bars per system |
| --- | --- | --- | --- |
| 0.25 / 0.6 (defaults) | 29 | 12,252 px | 1.03 |
| **0.15 / 0.4** | **15** | **6,408 px** | **2.00** |
| 0.10 / 0.3 | 15 | 6,408 px | 2.00 |

`mMinMeasureWidth` at 1.5 and at 2 changed nothing (29 systems both times), so it is not the lever here.

**0.15 / 0.4 is the gentlest setting that reaches two bars**, and 0.10 / 0.3 buys nothing further, so the shipped
value is the one with the least compression for the same result. It applies at phone width only; desktop keeps
the defaults.

**Measured after, 412x915:** 15 systems, `scrollHeight` 6,408 px (from 12,252, and from 40,293 before the void
fix), bars per system 2.00, initial `scrollTop` 251 (from 481), and the residual blank above the first system
down from 491 px to 261 px. Desktop at 1280: 8 systems, 3,594 px, unchanged.

**Legibility is the thing a number cannot settle, so it is in a frame**: `aurelia-412-twobar-load.png` shows bar 2
sharing a line with bar 3 - beams, accidentals and the "La - cri - mo - sa" syllables all clear at 412 px. The
staff space is untouched (the vertical scale did not change); only the horizontal room per note halved.

**Follow re-measured against the new layout**, because it depends on system geometry: seek 30 % puts the view at
2,386 px with the playing measure visible, 90 % at 5,843 px with it visible.

**And the 491 px residue was not fixed on its own**: it halved to 261 px with the new line breaks, which is the
reason not to chase a 3 per cent leftover before a structural change. What remains above the first system is
still the nested `definition-scale` SVG's own placement.

### The full score at phone width, measured both ways

`contentW = Math.max(w, view === 'full' ? 660 : 340)` put 660 px of engraving into a 378 px card: 282 px of every
system, 43 per cent of the line, behind a horizontal scroll. The two ways out were measured, not guessed, by
re-rendering the same score through a `window.AURELIA_CONTENT_W` hook:

| full score at 412 | systems | bars/system | height | hidden horizontally | staff space |
| --- | --- | --- | --- | --- | --- |
| 660 px floor (shipped) | 9 | 3.33 | 6,812 px | 282 px | 10.32 px |
| 480 | 14 | 2.14 | 10,155 px | 103 px | 10.32 px |
| 560 | 10 | 3.00 | 7,433 px | 183 px | 10.32 px |
| fit the card (376) | 17 | 1.76 | 12,328 px | 0 px | 10.32 px |

**Staff space is 10.32 px in every row.** Fitting does not shrink the notes, because Verovio reflows the bars into
more systems rather than scaling the engraving - so the choice is purely horizontal scroll against height, and
that is the trade the table prices.

**Shipped: fit the card.** Horizontal scrolling inside a score line is the gesture that breaks reading it (you lose
the start of the line every time), while height is the axis a score is read along. The cost is real and stated:
9 systems to 17, 6,812 px to 12,328 px, +81 per cent of scrolling to remove 43 per cent of hidden line.
`aurelia-full412.png` is the frame at 412: `scrollWidth` 378 against `clientWidth` 378, bar 1 across all thirteen
staves, nothing off the right edge.

**The vocal score is untouched**: 15 systems, 6,408 px, no overflow, staff space 13.43 px. Its own 340 floor still
binds below 340 px, so at 320 the vocal score is 54 px wider than the card - a separate finding, recorded above and
not changed here.

**And a rule this unit earned: `tk.setOptions()` merges.** The first sweep of spacing settings produced identical
numbers for six different sets, because a key left out of a set keeps the value the previous set gave it - six
identical arms reading as six confirmations. Any comparison through `setOptions` must state every key it depends
on, every time, and the first sweep was re-run that way before any number was believed.

## The follow glides over a fixed 900 ms, and the speed stops scaling with the score

The full score at phone width is 12,328 px of scroll for a 180 s movement - 68.5 px per second of music, against
35.6 px/s for the vocal score's 6,408 px. The follow used the browser's own `scrollTo({behavior:'smooth'})`, whose
curve is a fixed ~500 ms whatever the distance, so the peak rate was the score's height divided by that curve.

**Measured on the browser's smooth scroll**, 12 s of playback at 412 px, samples every 100 ms: the view moved
713-744 px, peak rate 3,550-5,050 px/s, mean of moving samples 814-1,385 px/s. The playing system was visible at
3/6/9/12 s in that run, so the defect is not that the view lost the music - it is that for half a second at a time
the view was moving at 50-70 times the rate of the music. That reads as running away, not as following.

**The fix is a fixed-duration glide, not a smaller distance.** The view now moves to the sounding system over
900 ms regardless of how tall the system is, so the peak rate is `distance / 0.45 s` and depends on the system
height, which is roughly constant, rather than on the score height, which is not. Predicted before the run:
1,700 px/s for the full score's 763 px first system, 860 px/s for the vocal score's 385 px one.

| view, 412 px | score height | px/s of music | samples moved | peak rate | mean of moving samples |
| --- | --- | --- | --- | --- | --- |
| full score | 12,328 px | 68.5 | 9 of 119 | 1,660 px/s | 858 px/s |
| vocal score | 6,408 px | 35.6 | 9 of 119 | 880 px/s | 467 px/s |

Both are within 2.5 per cent of the prediction. The view is stationary in 92 per cent of the samples in both
views - the transitions are 9 of 119, one glide per system change - so what a reader sees is a line stepping up
every six seconds on the full score and every twelve on the vocal score, at the same transition speed. Seek to
30 per cent and 90 per cent lands with the playing system visible on the full score (top 4,340 at "0:54", top
10,825 at "2:42").

**A reader's own scroll wins, and the first attempt at that did not.** The glide is cancelled by a scroll event
only when the event's position differs from the one the code just wrote. A boolean flag cleared by `setTimeout(0)`
cancels every glide on its own first frame, because the browser dispatches the scroll event after the timer runs:
that version moved 2 px in 12 s and left the playing system out of frame at 9 s and 12 s. The lesson is the same
one this record has logged for probes - the guard has to compare against the position actually written, not
against a guess about when the browser will report it.

## The card's bottom edge says there is more, and stops saying it at the end

Design review item 5: the card clipped the system at its bottom edge with no fade, no scrollbar and no marker, so
a cut system read as the end of the score. The last 52 px of the card now fade to the card's own tone with a
chevron at the bottom edge, and both hide when the scroller is at its end - a fade left on at the bottom would
claim content that is not there, which is the same lie in the other direction.

| width | cue at top | cue at 50 % | cue at end | page horizontal overflow |
| --- | --- | --- | --- | --- |
| 412 px | 1 (5,592 px below) | 1 (2,639 px below) | 0 | 0 px |
| 320 px | 1 | 1 | 0 | 0 px |
| 1280 px | 1 | - | 0 | 0 px |

The desktop card's `scrollHeight` is 3,594 px before and after the change, so the cue is an overlay and no layout
moved. Frames: `post412-mid-edge.png` (the fade and the chevron over a cut system), `post412-end-edge.png` (the
end of the score), `post1280-top.png`.

Item 6: the Vocal/Full toggle was 27 px tall, under the 44 px touch-target floor. Both buttons are now 44 px and
the segmented control 50 px with its border, 171 px wide to 187. At 320 px it sits in a 288 px content column with
no page overflow. Type size and colours are unchanged; only the target height is.

## The last system cannot be revealed at 412 px, and the cue exposed it

With the cue in place the end of the score was inspected, and at 412 px the final system is still cut there. The
scroller's range ends at 6,408 px of content. The last system's top is at 6,251 px and its bottom at 6,605 px, and
the inner `svg.definition-scale` stops painting at 6,374.8 px because its viewBox is still `0 0 11390 179180`.
About 230 px of the final system - the lower choir staves and the bass - cannot be reached at any scroll position.

**Cause.** The tier pass pushes each system down by `total` = 1,000 user units (`(21 + 12) * 30.3`) and grows only
the outer svg's height, by `shift / u`. The outer svg carries no viewBox attribute, so the guard that would have
grown a viewBox never fires (`vb.length === 4`), and the inner svg - the one that actually clips - is not touched.
Measured: last system transform `translate(0 13999.86)`, its own bbox height 11,629.6 units, so its bottom sits at
193,110 units against a 179,180-unit viewBox; 13,930 units of it are outside the paint area.

**It is phone-only and width-dependent.** `spaceTiers()` returns early unless `isPhone()`, so desktop is unaffected;
at 320 px the same check finds nothing cut at the end, so this is the 412 px render rather than a guarantee of the
mechanism. It is left measured and unfixed here because the fix changes the engraver's canvas height, and that is
the owner's call: set the inner viewBox height and the outer height from the rendered content bottom after the
pass - the last system's bbox through its own screen CTM - instead of from the shift counter.

**The rule this unit earned, again:** a height computed from a counter is a claim about the layout, not a
measurement of it. `shift / u` described the pushes the code made; the content's bottom is a property of the
rendered SVG, and only one of those two is what the scroller uses.

## Both heights now come from the rendered content bottom, and the last system is reachable

The fix for the clipped final system: after the tier pass, `fitHeight()` measures the last system's own bbox bottom
through its own screen CTM - `(b.y + b.height) * m.d + m.f` - and grows the inner `svg.definition-scale`'s viewBox
by the deficit in its own units and the outer svg's height by the same deficit in px, then measures again. It is
iterated because the inner svg's letterbox depends on the box height, so one measurement is a guess. It throws if
it cannot converge in four passes, so the check fires on every render at every width rather than in one test.

| view, width | content bottom before | scroller range before | unreachable | range after | slack after | added |
| --- | --- | --- | --- | --- | --- | --- |
| vocal, 412 px | 6,605 px | 6,408 px | 197 px (230 px clipped by the viewBox) | 6,396 px | 10.1 px | 482.9 px |
| vocal, 320 px | 10,572 px | 10,588 px | 819.5 px | 10,583 px | 10.5 px | 819.5 px |
| full, 412 px | 12,318 px | 12,328 px | 0 | 12,328 px | 9.7 px | 0 |
| vocal, 1280 px | 3,583 px | 3,594 px | 0 | 3,594 px | 10.6 px | 0 |

**A correction to what the cue unit reported.** It said the clip was width-dependent because at 320 px the same
check found nothing cut at the end. That check used `getBoundingClientRect()`, which is clipped by the inner svg and
therefore reports the clip edge as the system's bottom - so a clipped system measures as fitting. The CTM
measurement finds 819.5 px unreachable at 320 px, more than at 412. The rect was never the instrument for this
question; the geometry was.

**The 10 px of air** under the last staff is deliberate. Flush against the card's border is not wrong, but a staff
whose bottom line sits on the border reads as cut even when it is complete, which is the ambiguity the cue exists to
remove.

**What the fit changed at the top.** The vocal score at 412 px was 6,408 px of scroll and is now 6,396 - 12 px
shorter, because growing the viewBox by the deficit also collapses the 230 px letterbox the inner svg had been
centring. The first system now sits 13.2 px below the content's top instead of 246.5 px, and the card still opens
with it 10.2 px below the card's own top (initial `scrollTop` 4, was 251). No blank space above the first bar, and
nothing else moved: page horizontal overflow is 0 px at 320, 412 and 1280, and the desktop card's `scrollHeight` is
3,594 px before and after.

Frames: `fit412-vocal-end2-edge.png` (the end of the vocal score, the last system complete with its air),
`fit412-full-end.png` (the full score's end, unchanged).


## The critique measured a harness render, not the master

Asked whether a newer master existed after the critic received its file at 09:23 on 13 December, because a
critique of a superseded build would send the lane chasing a defect that is already gone. The answer is worse
than supersession: **the file the critic measured was never the master.**

`fullmix-63fd1178.wav`, sha256 `70272f2e...`, is byte-identical to one int16 step with `/tmp/fullmix_before.wav`,
written 2026-12-13 14:51:44 - 22,050 Hz, 187.0019 s, which is the piece plus the 1 s tail that
`tools/measure/fullmix.js` renders (`Engine.render(ev, parts, lastEnd + 1, SR)`). The shipped master is 44,100 Hz
and 186.0005 s. So an independent reviewer was given a measurement harness's own output at half the sample rate,
and the harness artifact is what travelled.

**Current master:** `/downloads/master_export.wav`, 32,810,540 bytes, sha256
`23ab877da782f3de641431f8c9ec5ca423105f9d5e985ad220ced03cbf47c57e`, 44,100 Hz stereo 16-bit, 186.0005 s, written
2026-12-14 01:10. It is the same audio as the 15:18 export from 13 December (`Lacrimosa---Aurelia (18).wav`):
correlation 1.000000 over 186.0 s, difference -114.7 dBFS, one int16 step. **The mix has not moved since 15:18 on
13 December**, and the part-name mapping commit (8dda760, 14 Dec 00:57) changed nothing audible - that comparison
is what proves it, not the commit message.

**What differs between the critic's file and the master**, both at 22.05 kHz, lag 0, 10 s windows over the whole
186 s: envelope correlation 0.9974; the master is 5.95 dB louder at the median (window spread -6.38 to -4.67, so
1.70 dB of window-to-window difference); crest 20.75 dB in the critic's file against 16.21 dB in the master;
waveform correlation 0.926. **Which change made that gap is not settled** - the files cannot separate the master
chain's action from the note-seeding fix (c95d375, 13 Dec 14:59, eight minutes after the critic's render). Both
remain candidates and neither is picked here.

**The delivery time was not a discrepancy, and this lane read it wrong.** This record first said the critic could
not have received at 09:23 what was written at 14:51. Wrong: the critic's file carries its own mtime of 2026-12-13
09:23:57 +0530, consistent to three seconds with the message that carried it, and the 14:51:44 file here is a
**different file with identical bytes** - the render is deterministic, so two runs produce the same content at
different times. Matching sha256 established identity of *content*, and this lane turned that into identity of
*file* and then declared a timeline contradiction that did not exist. The rule: content identity is not file
identity, and for a reproducible render a write time says nothing about when those bytes first existed.

**What the critique's numbers can and cannot carry.** Its moment-specific figures (the Vc/Cb 14.2 dB down at m27,
16.6 at m29, 21.6 at m30) are level-in-time claims measured on a signal 5.95 dB below the master with 4.5 dB more
crest, and the 1.70 dB window-to-window difference is exactly the change that moves them: they need re-measuring on
the master. Its spectral-shape claims are ratios inside one signal and a uniform gain does not move a ratio - but a
4.5 dB crest change is not obviously uniform, so that is for the critic to check on the file rather than for this
record to assert.

**The copy sent for that re-measurement:** `/downloads/master-22050.wav`, 16,405,326 bytes, sha256
`b6c3c69021e45183b3dc3dd2db7af97e85010af5996ecee83a5b6eb44a9efb62`, 22,050 Hz stereo 16-bit, 186.0005 s,
decimated from `master_export.wav` by ffmpeg's `aresample` (swresample, `filter_size=64`, `cutoff=0.97`), with no
gain, normalisation or limiting stage in the filter chain. Proved rather than asserted: rms -17.56 dBFS in both
files, unchanged to 0.01 dB. The sample peak moves -1.34 to -0.57 dBFS, which is the decimator landing on
different instants rather than a level change, and it means the copy's sample peak says nothing about the master's
own.

## What the critique could not fault, in three states rather than two

These were first recorded here as verified facts. The re-measurement on the master showed that was the wrong shape:
one item was a pass that did not survive a level change and one was a failure that did not either. Each now carries
the state it is actually in, because a claim verified only on the harness is a claim about the instrument.

**Verified on the master** (`/downloads/master_export.wav`, sha256 `23ab877d...`; the critic re-ran its scripts on
the 22.05 kHz copy and printed both numbers for every item):

- **No clipped samples**, in either file. Sample peak -1.34 dBFS, true peak -1.0 dBFS (ebur128), integrated
  loudness -14.0 LUFS exactly, loudness range 12.5 LU. The critique's "about 6 dB below a streaming master"
  complaint is withdrawn: that was the harness's level. **The 1.0 dB of true-peak headroom is a constraint, not
  just a fact** - a low-end fix has almost no room to raise anything.
- DC zero, a real 2.5 s hall decay, a 90 ms attack rather than a cut.
- The nine dynamic blocks (p-f-p-f-p-f-mf-p-f): p -23.8 dB, f -12.9 dB, contrast 10.9 dB against 11.1 on the
  harness, ordering unchanged. Contrasts are level-independent.
- Tempo 5.999 s per bar in both, variation under 10 ms.
- The top octave is present: 8-9 kHz -47.1, 9-10 kHz -49.3, 10-10.5 kHz -55.7 dB, so 9-10 kHz sits 2.2 dB under
  8-9 kHz and 10-10.5 kHz 8.6 dB under it.
- Reverb RT60 ordering non-monotonic (1000-2000 outlasts 500-1000) in both.
- Choir partial widths 1.3-3.9 Hz at -6 dB in both; the 100 Hz excess 22 dB against Ternstrom's adult curve on the
  master (23 on the harness), relative to 630.
- Stereo correlation 0.86-0.92, side-mid -10.9 to -12.5 dB: the master is slightly narrower than the harness.

**Verified only on the harness, which makes it a claim about the instrument:**

- **"Room tone under every passage, in all eight bands" - WITHDRAWN.** On the harness the 1st-percentile band level
  equalled the tail's in all eight bands. On the master the 1st percentile sits **3 to 20 dB above** the tail in
  every band (315-630 Hz -44.9 against a tail of -62.9; 5000-8000 Hz -67.6 against -87.2). The bed is present; the
  music never drops to it. A percentile-equals-tail test is exactly the shape a level change moves: the harness is
  5.7 dB quieter with 4.3 dB more crest, so its percentile sat nearer its own tail. What is true is "the bed is
  present and never exposed".
- **"No energy above 9.5 kHz" - WITHDRAWN twice over.** The critique's version was the harness resampler; this
  record's replacement - that the absence was "a property of the sample set" - was also wrong. The samples are
  32 kHz mono MP3s in the current tree (ffprobe: `samples/violins.mp3`, `cellos.mp3`, `basses.mp3`,
  `trumpet.mp3`, all 32,000 Hz, so a 16 kHz Nyquist), and the critique measured the September repo's files at the
  same rate carrying energy to 14 kHz at 12-16 dB below their 6-8 kHz level. **The samples have the top octave. No
  new sample library is needed for this and nothing may be sourced on the strength of either version.**

**The master above 11 kHz, measured here** (mono downmix, Hann window over the whole 186.0 s, one rFFT, band energy
as the sum of bin power, referenced to the 6.3-8 kHz band, 44.1 kHz so the whole band is available):

| band | master, whole work | loud tutti window, 60-82 s |
| --- | --- | --- |
| 6.3-8 kHz | +0.0 (reference) | +0.0 (reference) |
| 8-9 kHz | -3.8 dB | -3.3 dB |
| 9-10 kHz | -6.1 | -5.3 |
| 10-11 kHz | -9.1 | -9.0 |
| 11-12 kHz | -12.4 | -11.9 |
| 12-14 kHz | -14.8 | -14.6 |
| 14-16 kHz | -22.4 | -21.9 |

So the master carries content to 16 kHz with a gentle roll-off, and the agreement between the whole work and a loud
tutti window says it is not a quiet-passage artefact. **Of the three outcomes the question had, this is the first:
there is nothing to fix.** Every spectral figure in this exchange was measured on a 22.05 kHz copy, which cannot
contain anything above 11 kHz; the 9.5 kHz claim and this record's 11 kHz claim were both artefacts of that copy,
one after the other.

**The mechanism, so the next claim can be predicted rather than discovered:** the master's processing is globally
flat and locally not. LTAS within 1.1 dB at every band, dynamics contrast within 0.2 dB, RT60 ordering unchanged -
but m30's low-end ratio moves 6.1 dB and the top octave moves 7 to 20 dB. That is a limiter and a high shelf acting
hardest on the loudest material, so moment-specific claims are the ones a level change moves.

## The bottom octave: the layer exists, and it is the layer that is quiet

The critique's most concrete finding is that the part labelled Violoncello e Contrabbasso sounds as a cello. The
first thing to settle was whether the octave-down partner is missing from the engine or only quiet in the mix, and
the code answers it: it exists.

`js/engine.js`, `instrumentFor`: `'violoncello e contrab'` maps to `{sets: ['cellos', 'basses'], oct: [0, -12]}`,
and the render plays `ev.pitch + (p.oct[i] || 0)` for each set with the second set at a 0.8 gain
(`sampleNote(ctx, out, s, ev.pitch + ((p.oct && p.oct[i]) || 0), ..., i ? .8 : 1)`). So the basses layer is a real
layer at the octave below, at -1.9 dB relative to the cellos, on top of `MIX.basses .8` and `REL.basses .35`.

Measured on the master over the whole work (energy, Hann window, 186.0 s): 30-60 Hz 83.1 dB, 60-120 Hz 103.2 dB, so
**the 30-60 Hz band sits 20.1 dB below 60-120 Hz**. The critique measured 17 dB on its own file with the same band
edges. That gap between the two numbers is a level-in-time question of the same kind as its moment figures and is
left to its re-measurement; what both agree on is the direction and the size.

**Two candidate mechanisms, and one measurement separates them:**
1. **Zone selection at the bottom of the basses set.** `sampleNote` picks the nearest zone by pitch; a note at
   pitch -12 may fall below the basses set's lowest recorded zone and be played from the nearest zone at a
   transposition, which changes both level and timbre. This is the same class of defect the engine already had for
   violins at the soft layer (a written 58 playing zone 56.99).
2. **Mix level.** `MIX.basses .8`, `REL.basses .35` and the 0.8 layer gain together put the octave layer where it
   is; if the zone is right, the fix is a balance change and therefore the owner's call, not the lane's.

The separating measurement: render the Vc/Cb part alone and measure the octave layer's realized level against the
written-pitch fundamental in the same windows (m27, m29, m30), plus which zone the -12 layer actually plays. If the
zone is clamped, it is an engine defect with an engine fix; if the zone is correct, it is a balance decision.

**What would show a fix worked, stated before it is attempted:** in the Vc/Cb stem, the octave partner's level
relative to the written fundamental in those windows, and the whole-file 30-60 vs 60-120 ratio, both moving into a
band the owner sets; with true peak still at or below -1.0 dBFS, integrated loudness still -14.0 LUFS, the nine
dynamic blocks still p-f-p-f-p-f-mf-p-f with every p under every f, and the tempo still 5.999 s per bar. A fix that
moves the low end and breaks the loudness target or the dynamic blocks has not fixed anything.

## The choir reads synthetic: a distribution with air and no ring

The critique's shape findings on the choir - partials 1.3-3.9 Hz wide at -6 dB, vibrato 5.4 Hz at about +/-15 cents,
twelve voices at +/-9 cents, no visible syllable articulation - are distribution facts, and they hold on the master.

**The band-limit half of that finding is dead** (see the section above): the master carries content to 16 kHz, so
there is no top-octave absence and nothing to source.

**What survives is narrower and is this lane's own measurement.** The critic's re-entry delta is the ensemble - the
choir plus the winds entering with it - and cannot separate them; its own decomposition gives the choir 8.9 per cent
of 2.6-3.4 kHz and 72.9 per cent of 5-10 kHz. That is air without ring: the choir occupies the upper band and barely
touches the presence band where a choir's ring lives. The defect is real, it is a distribution, and it is recorded as
one. Sourcing a sample set is not part of it.


## The Vc/Cb stem: the octave layer works, so the bottom octave is a balance decision

The zone hypothesis was the first candidate - a note at pitch -12 falling below the lowest recorded zone and being
played from the nearest one at a transposition. **It is refuted.** The engine logs every note's written pitch and the
zone it actually played (`AURELIA_LOG_NOTES`, `js/engine.js`), and over the whole work (1,126 notes):

| set | notes | more than 2 semitones off a zone | worst transposition |
| --- | --- | --- | --- |
| basses | 118 | 2 | -4.01 semitones |
| cellos | 118 | 21 | +2.03 |
| violins | 388 | 35 | +2.04 |
| violas | 159 | 27 | -2.11 |
| bassoon | 101 | 20 | -3.01 |
| clarinet | 109 | 18 | -2.06 |
| trombone | 111 | 32 | -3.00 |
| trumpet | 11 | 0 | -1.03 |
| timpani | 11 | 0 | -1.80 |

The basses layer is the *best* fit to its zones of any set here, not the worst. The violins-58-at-56.99 defect was a
1.01-semitone mismatch; the basses layer's worst is 4.01 semitones on two notes, which is ordinary sampler behaviour
for a set whose zones sit a few semitones apart. **The general answer to the question that was worth asking:** a
pitch outside a set's recorded range is played from the nearest zone at `rate = 2^(Δ/12)`, silently - `pickZone` has
no range check and nothing reports it. The only reporting paths in the engine are the missing-levels warning, the
`NORM_CLAMP` warning, the unmapped-part-name warning and the safety trim. So an out-of-range note is a real risk for
any score, but it is not what is happening here, and the audit says this piece does not have that defect.

**The stem**, part 13 rendered alone at 8 kHz (its two layers, then the cellos layer only), band energy with the
same Goertzel grid in both renders so the difference is meaningful:

| render | 30-60 Hz | 60-120 Hz | 30-60 minus 60-120 |
| --- | --- | --- | --- |
| cellos + basses at -12 | 30.1 | 45.7 | -15.6 dB |
| cellos only | 18.3 | 42.8 | -24.5 dB |

The octave layer **adds 11.8 dB** to the part's 30-60 Hz band and 2.9 dB to 60-120. It is present, correctly
pitched, and doing its job. Its delivered level against the cellos layer, from the note log's median `lvl x norm`,
is **-9.5 dB** - a fixed ratio, not a scattered one, which is what the tight 15.5-17.6 dB range in the critique's
moments already suggested.

**So the whole-file 30-60 vs 60-120 figure is a mix balance, not a zone defect: the twelve other parts fill 60-120
while contributing almost nothing at 30-60.** A change to that ratio is a change to the sound, which is the owner's
call and not this lane's, so the unit stops here and records what it found. The candidate levers, if he wants them:
`MIX.basses .8`, `REL.basses .35`, and the 0.8 layer gain in the doubled-set render call.

**A correction to this lane's own probe, recorded because it nearly became a false finding.** The first run reported
118 basses notes against 236 cellos notes and looked like half the octave layer was missing. The note log had not
been cleared between the two renders, so the cello count was two renders' worth and the bass count one. Per render
both layers play all 118 notes. A log that spans two runs counts the first one twice.

## The 30-60 against 60-120 convention, stated so the 2.5 dB can be settled by method

This lane's number on the master is **-20.1 dB**; the critic's is **-17.6 dB** on the same file. Both are true of
their own quantity, and the difference is the instrument. This lane's convention, in full:

- **Downmix:** mean of left and right.
- **Window:** one Hann window over the whole 186.0005 s, not frames and not an average of frames.
- **Transform:** a single rFFT at 44.1 kHz.
- **Integration:** band energy as the square root of the **sum of bin power** over bins whose frequency falls in
  `30 <= f < 60` and `60 <= f < 120` exactly; ratio as 20 log10 of the two band energies.
- **No weighting**, no A-weighting, no loudness weighting.

The absolute figures quoted with it (83.1 and 103.2 dB) are that sum of bin power in the FFT's own scaling, so they
are **not dBFS** and are not comparable across implementations; the ratio is the only portable quantity. The critic's
convention is a 4th-order Butterworth in SOS form on the time signal, and its own filter-order sweep runs 13.4 dB at
order 2 and 18.9 dB at order 6 - which brackets this lane's 20.1 dB. So the disagreement is the filter's skirt
leakage, not the audio: a 4th-order filter at 24 dB/octave pulls energy from outside the nominal band into it, which
lifts the low band and shrinks the ratio. **The defensible statement for the record is that the true band-limited
value is near -20 dB and that any figure for this quantity must carry its filter order.**

## Three windows cut from the master for a measurement above 11 kHz

The copy every spectral figure in this exchange was measured on is 22.05 kHz and cannot carry anything above 11 kHz,
so three 22.000 s windows were cut from the master at 44.1 kHz, sample-exact (frames copied, no resampling, no gain,
no dither), for anyone who wants to measure the top octave on a lossless 44.1 kHz source:

| file | frames | seconds | bytes | sha256 |
| --- | --- | --- | --- | --- |
| `master-win-a-m22-23.wav` | 5,556,600-6,526,799 | 126.000-148.000 | 3,880,844 | `30f95792891d343ac00b11697c36fdb3454e8a5df7e8998ea62b3db7a07c8a6a` |
| `master-win-b-m29-30.wav` | 7,232,400-8,202,599 | 164.000-186.000 | 3,880,844 | `5d24b0c2c71123cc442a352b7c1e9ae5ffc5bff5ba069b92637c78fd14a653dc` |
| `master-win-c-tutti.wav` | 2,646,000-3,616,199 | 60.000-82.000 | 3,880,844 | `fc80f761ff3c361213e344dddaaf495278c2c5c062d5bad5df27ea0773234882` |

All three are 44,100 Hz stereo 16-bit from `/downloads/master_export.wav` (sha256 `23ab877d...`). Sample-exactness
was checked rather than assumed: the tutti window's first 200,000 frames are identical to the master's frames from
60.000 s. Window b stops at 186.000 s because the piece ends at 186.0005 s.

## The choir's 9 kHz low-pass is still in the tree, in the dry path only

Asked whether the current tree still low-passes the choir before its send, as the September engine did, because the
master carries content to 16 kHz and a choir silently rolled off for months would be a sound nobody chose.

**Yes, it does.** `js/engine.js`, the per-part bus loop: `if (p.choir) { const lp = ...; lp.type = 'lowpass';
lp.frequency.value = 9000; lp.Q.value = .5; g.connect(lp); head = lp; }`. It is a two-pole biquad, so 12 dB per
octave beyond the corner rather than a brick wall: about -6 dB at 12 kHz and -10 dB at 16 kHz relative to the
choir's own passband. The comment beside it records why 9 kHz and not lower: the choir voice writes its s/sh/f
bursts at about 6.5 kHz, and a 4.3 kHz corner was cutting them by about 11 dB, so the words never reached the mix.

**One detail worth having:** the filter sits in the **dry path only**. `head` (the filtered signal) goes to the
panner and the master, but the reverb send is tapped from `g` **before** the filter
(`g.connect(send); send.connect(rev)`). So the choir's direct sound is rolled off above 9 kHz while its hall send is
not - any choir content above 9 kHz in the master arrives through the reverb, not through the direct path.

So nothing changes on the top-octave axis: the sampled instruments carry it, the choir's dry path is rolled off by
design and by a recorded reason, and there is no missing band to restore.

## The voicing filter's cost, measured: it is not the defect

The critic read the September engine and found the per-note voicing low-pass, which opens with velocity:
`lp.frequency.value = 6000 + 5200 * Math.min(1, amp); lp.Q.value = .3` - 6 kHz at the softest and 11.2 kHz at
full. The hypothesis worth testing was that a filter closing with level muffles soft notes, that this is the sound
of a synthesiser imitating an instrument, and that it explains the tutti-versus-soft gap in 11-16 kHz that was being
read as orchestral density.

**Both filters in the current tree** (line numbers as they stand at this commit):

- `js/engine.js:527`, inside `sampleNote`: `lp.frequency.value = window.AURELIA_VOICE_LP || (6000 + 5200 *
  Math.min(1, amp)); lp.Q.value = .3;` - two-pole, Q 0.3, so an overdamped 12 dB/octave with no resonant lift. The
  `window.AURELIA_VOICE_LP` override is new in this commit and exists for this measurement; it defaults to the
  shipped expression, and `window.AURELIA_NOVOICE` (pre-existing) bypasses the filter entirely.
- `js/engine.js:809`, in the per-part bus loop: the choir's `9000` Hz, Q 0.5 low-pass, in the dry path only. Not
  touched.

**The measurement.** Two 8 s windows, chosen by measured rms from the master rather than by bar number: soft
112-120 s (-25.1 dBFS, the quietest full-ensemble stretch of the middle) and loud 69-77 s (-13.4 dBFS, the loudest).
Rendered from the page at 44.1 kHz, all thirteen parts, mono downmix, one Hann window over the 8 s, Parseval-
normalised band RMS in dBFS (`10 log10 (2 sum|X|^2 / (N sum w^2))`, one-sided). The room tone was rendered both ways
and makes no difference above 6 kHz - it is a 1 kHz-lowpassed bed, so the numbers below are the instruments'.

| soft passage, 112-120 s | 6-8 kHz | 8-11.2 kHz | 11.2-16 kHz | 6-16 kHz | 1-6 kHz |
| --- | --- | --- | --- | --- | --- |
| shipped corner (velocity) | -64.5 | -76.0 | -91.0 | -64.2 | -37.3 |
| corner pinned 9,000 | -64.3 | -74.7 | -88.5 | -63.9 | -37.4 |
| corner pinned 11,200 | -64.6 | -73.6 | -83.0 | -64.1 | -37.4 |
| filter bypassed | -65.7 | -74.9 | -78.5 | -65.0 | -37.5 |

| loud passage, 69-77 s | 6-8 kHz | 8-11.2 kHz | 11.2-16 kHz | 6-16 kHz | 1-6 kHz |
| --- | --- | --- | --- | --- | --- |
| shipped corner (velocity) | -41.7 | -43.1 | -53.0 | -39.2 | -28.6 |

**What the filter costs.** Bypassing it entirely raises the soft passage by 12.5 dB in 11.2-16 kHz, 1.1 dB in
8-11.2 kHz, and *lowers* it by 1.2 dB in 6-8 kHz - the last being the phase sum between voices changing, not the
filter's own attenuation. Pinning the corner at 9 kHz recovers 2.5 dB of the 11.2-16 kHz loss and 1.3 dB of the
8-11.2 kHz one; at 11.2 kHz, 8.0 dB and 2.4 dB.

**Why that is not the defect.** The soft-versus-loud difference in the same bands is 22.8 dB at 6-8 kHz, 32.9 dB at
8-11.2 kHz and 38.0 dB at 11.2-16 kHz. The filter accounts for **about 1 dB of the 23-33 dB gap where a soft
instrument's air actually lives** (6-11.2 kHz), and for 12.5 dB of the 38 dB gap only in 11.2-16 kHz, where the loud
passage itself sits at -53 dBFS and the soft one at -91. The rest of the gap is the recorded velocity layers being
brighter when played loud, which is a property of the samples and not of the filter. Note also that the shipped
corner during a real soft passage is not the 6 kHz floor: at amp 0.2 it is 7.0 kHz and at 0.5 it is 8.6 kHz, so the
filter is already open by 1-2.6 kHz for any note above ppp.

**The verdict, which is a negative one:** the voicing filter is not costing what the hypothesis expected. It is
nearly transparent in the band that carries a soft instrument's character, its visible cost is confined to a band
where the material is 25-40 dB below the bed, and the dullness a soft note shows is the samples' own velocity
layers. Raising the floor to 9 kHz would buy 1.3 dB in 8-11.2 kHz and 2.5 dB in 11.2-16 kHz; full open would buy
1.1 and 12.5 dB. None of those is worth a sound change on this evidence, and the filter stays as it is.

## The shipped Lacrimosa is 30 bars; the Dover edition's is 18 - a source discrepancy, not a defect

The shipped transcription is one continuous movement: **30 bars**, a single 12/8, a single key signature (one flat),
one tempo mark (60), one final double bar and no internal double bar (measured from `scores/lacrimosa.musicxml`; its
part identifiers are the abbreviations Tr, Ti, Cl, Fg, Tb, V1, V2, Va, S, A, T, B, Vc, while its part names are the
full ones, and Tb is Tromboni - there is no tuba in the file).

The Dover reprint of the Breitkopf & Hartel full score (IMSLP 758680), which is what this record cites at the
staff-order section, has an **18-bar** Lacrimosa by the critic's reading of it. This lane has not seen those pages -
the pages held here are PDF 11-75 and cover Kyrie, Dies irae, Tuba mirum, Domine Jesu, Liber scriptus and Sanctus,
not the Lacrimosa - so the 18 is the critic's number and the 30 is measured here.

**Both numbers belong in the record because they disagree.** The shipped file was transcribed from a printed vocal
score (choir and organ reduction) per NOTICE.txt, and the Dover file is a full orchestral score: two different
sources, and a difference in the movement's length between them is a fact about the sources rather than a
transcription error visible from the file. Anyone aligning the two has to reconcile 18 against 30 first.

**Why this matters for the page-to-measure map that was circulating.** The Dover edition restarts measure numbering
at every movement - verified on two pages held here: Tuba mirum numbers from 1 with its second system at m9, Domine
Jesu numbers from 1 with its second system at m5. A census that carried *continuous* measure numbers (m19-42) against
an edition that restarts is wrong on every page rather than on one, which is the shape of the failure that was seen.

**Three artifacts excluded by measurement**, for anyone following this thread: the shipped reduction (13 parts, 30
bars, no pizzicato, no tuba, no separate Contrabbasso); the Dover full score (11-12 staves per system, per-movement
numbering, no 24-staff page among the nine held); and every commit, branch and worktree of this tree (both commits
that ever touched the score are 390 measure tags and 13 parts; `git status` clean, `git stash` empty, and every
`.musicxml` on the box is one of those copies). A 24-staff page with continuous m19-42 is in none of them, so the
m26 SOURCE PASS 9.5, the m34 deltas, the 24-staff grid and "pizz m26-m37, arco m38" are **unverified against the
shipped score** - not wrong about it, unverified, because no artifact in reach contains them.

## How far behind the deploy is, by identity rather than by count

The live page was fetched again at 2026-12-14 09:55 IST and compared to the tree by hash, because a count of
"commits behind" measures whatever ref it was taken against and an identity does not.

| served file | bytes | sha256 (first 16) | identical to the tree at |
| --- | --- | --- | --- |
| `index.html` | 3,634 | `6094a58945a852be` | commit d75d198, 2026-12-11 10:26 |
| `js/app.js` | 20,161 | `96ef229c85c70769` | commit fded471, 2026-12-11 10:43 |
| `js/engine.js` | 54,032 | `7705b6eaaf9bd0b0` | commit 674c6a6, 2026-12-11 10:46 |
| `scores/lacrimosa.musicxml` | 288,104 | `a26ae4ab168233ef` | the tip, byte for byte |

Each served file was hashed and then matched against every historical blob of that path in `git log --all`, so the
snapshot is identified rather than estimated: **the deploy serves the tree as of 674c6a6, 2026-12-11 10:46**, which
is **268 commits behind the tip 89e5687**, 53 of those commits touching `js/` or `index.html`. The score file is the
only thing that is current - it has not changed since 11 December.

The functional check agrees with the hashes. The served `js/app.js` contains **none** of the work after that date:
no `spaceTiers` (0 hits against 10 in the tree), no `fitHeight` (0 against 5), no `AURELIA_OPTS` or
`AURELIA_CONTENT_W` (0 against 2 each), no `writeScroll` or `glideTo` (0 against 3 and 2). The served `js/engine.js`
has no `AURELIA_VOICE_LP` and no `NORM_CLAMP` (0 against 2 and 3). So a reader who loads the page today gets the
score view, the follow, the cue, the toggle and the canvas-height fix **none of them**, and every measurement in this
record since 11 December describes a build that is not the one on the page.

**Two statements that cannot both be true, recorded rather than reconciled here.** A fleet-wide deploy audit
reported at 09:23 on 14 December that 69 of 69 live pages were serving their repo HEAD byte-for-byte, with Aurelia
among them. Measured five minutes ago, this page is not: three of its four files are byte-identical to commits from
three days earlier. One of the two is measuring something else - a different host, a different repo, or a HEAD other
than the branch Pages builds from - and this record can only state its own side of it. Nothing in this lane has ever
been pushed: the git origin here is a local bundle file, so the deploy is somebody else's step and this lane cannot
advance it.

## Correction: the deploy is current with the public repo. The gap is this lane's unpublished work.

The section above measured the served files by blob identity and concluded "the live page is not current". The
identity work was right and the conclusion was wrong, because it compared the served files against **this clone's
tip** rather than against the **public repository's** tip. Both are now measured.

**What the public repo is** (GitHub API, 2026-12-14 09:57 IST): `aeiouvcode/aurelia`, public, default branch `main`,
`pushed_at` 2026-12-11T06:52:22Z, HEAD **83fd509** (2026-12-11T06:46:43Z, "css: darken the muted token one step").

**What the page serves, against the public repo rather than against this clone:**

| file | served sha256 (first 16) | public `main` | this clone |
| --- | --- | --- | --- |
| `css/aurelia.css` | `e0e410ef48d3b06e` | `e0e410ef48d3b06e` - identical | `e706fd70e79915df` - differs |
| `js/app.js` | `96ef229c85c70769` | identical | differs |
| `js/engine.js` | `7705b6eaaf9bd0b0` | identical | differs |

So **the live page serves the public repo's `main` byte for byte**, and the fleet audit's "69 of 69 pages serving
their repo HEAD" is true for this page. Nothing about the deploy is broken or stale.

**The gap is this lane's own work, unpublished by standing instruction.** This clone's tip is 20b7afe, on local
`main`, and that commit is not on the public repo: the GitHub API returns 422 for 20b7afe and for 89e5687, and 200
for 674c6a6, which is the public commit the served JavaScript has been unchanged since. The git `origin` in this
clone is a local bundle file (`/downloads/aurelia-affd8f3-...bundle`), not a network remote, so nothing here has ever
been pushed and the deploy is not a step this lane can take. The served JavaScript matching 674c6a6 is therefore not
a stale deploy - it is the public repo's own history, which has not touched `js/` since then while this lane has.

**What that means for every number in this record since 11 December:** the follow, the two-bars-to-a-line spacing,
the full-score fit, the bottom-edge cue, the 44 px toggle, the canvas-height fix and the reduction pair all describe a
build that is ready and unpublished. A reader loading the page today gets none of them. That is the state the
owner's hold on public writes creates, not a defect, and it belongs in the return batch as "what is ready and
waiting" rather than as a deploy alarm.

**The method that survives:** a staleness claim names the ref it compared against. "Behind the tip" is meaningless
without saying whose tip; the same three hashes support "current" and "268 commits behind" depending on which ref the
word refers to, and the two are not in conflict.

## What this lineage changed since the merge base, by diff rather than by memory

Two lineages of Aurelia work diverged from commit `c83695f` and neither knew about the other. What this side
changed is a diff, not a recollection:

    git diff --stat c83695f..56c65b4
     docs/EVIDENCE.md | 124 ++++++++++++++++++++++++++++++++++++++++++++++----
     1 file changed, 117 insertions(+), 7 deletions(-)

Four commits - `89e5687`, `20b7afe`, `3d83169`, `56c65b4` - and **one file**. Byte-identical at the base and at the
tip, checked path by path: `js/engine.js` (`7dd93da2`), `js/app.js` (`811f6c8c`), `index.html` (`24b1d708`),
`css/aurelia.css` (`e706fd70`), `docs/OPEN-QUESTIONS.md` (`eb23b1f1`), `docs/CANARIES.md` (`e432cd8e`).

**Correction.** This lane reported to its parent that the lineage had touched `js/engine.js` (the
`AURELIA_VOICE_LP` hook), `index.html` (the stamp), `docs/OPEN-QUESTIONS.md` and `docs/CANARIES.md`. That was false.
Those changes are in the merge base, not in the lineage: `AURELIA_VOICE_LP` entered at `57fbd3e`, which is an
ancestor of `c83695f`, so it was already there when the two lineages diverged. The lane listed the paths it knew
about instead of the paths it changed, and the belief was confident enough to go into a report.

**The rule:** `git diff --name-only base..tip` costs a second and is not an opinion. A lane that misdescribes its
own diff will misdescribe something that matters more later.

**What that makes the reconciliation.** The other lineage's paths since the base are `docs/CANARIES.md`,
`docs/OPEN-QUESTIONS.md`, `docs/SHIPPED-SCORE.md`, `index.html`, `js/app.js`, `tools/measure/engraving-phone.js`
and `tools/score-table.py` - `docs/EVIDENCE.md` is not among them. So this side's `EVIDENCE.md` can be taken
wholesale onto that lineage with nothing lost: there is no file both sides append to, and the reconciliation is a
pick of four docs commits rather than a merge.

## The vocal score at 320 px: 58 px of pan, and what fitting costs instead

**The open item was recorded and left.** At 320 px the vocal score was "54 px wider than the card - a separate
finding, recorded above and not changed here". Measured on the shipped build at a 320 px viewport: card
`clientWidth` 282, `scrollWidth` 340, so **58 px of every system behind a horizontal pan**. The 54 px in the record
was taken against a 286 px card; the card measures 282 px at 320 now, and the 4 px is the whole difference.

**Why it bound, and where.** `contentW = Math.max(w, 340)` for the vocal view, so the floor binds whenever the card
is narrower than 340 px - every viewport under 378 px, since the card is the viewport minus 38 px. That is 320,
360 and 375 px wide phones, and the vocal score is the view a phone opens (`view = 'vocal'` is the default, and
`hasChoir` selects it). A floor that only binds below 340 px is not a small corner: it is the narrow half of the
phone range, on the default view.

**Predicted before the code changed**, from the `window.AURELIA_CONTENT_W` hook (measured arms, not a guess): at
320 px, 29 systems, 12,253 px, staff space 13.43 px, pan down to 0-1 px; at 360, 28 systems and 11,834 px; at 375,
26 systems and 10,997 px; at 390 and 412 nothing changes, because the floor never bound there. Staff space was
identical in both arms at every width, so the trade is height against hidden line - the same trade the full
score's 660 px floor lost at 412.

**Measured after the change**, real page, no hook, vocal view:

| viewport | card | systems before → after | height before → after | pan before → after | staff space |
| --- | --- | --- | --- | --- | --- |
| 320 | 282 px | 25 → 29 | 10,583 → 12,253 px (+15.8 %) | 58 → 3 px | 13.43 px both |
| 360 | 322 px | 25 → 28 | 10,583 → 11,833 px (+11.8 %) | 18 → 3 px | 13.43 px both |
| 375 | 337 px | 25 → 26 | 10,583 → 10,992 px (+3.9 %) | 3 → 2 px | 13.42 px both |
| 390 | 352 px | 23 → 23 | 9,744 → 9,744 px | 3 → 3 px | 13.42 px both |
| 412 | 374 px | 15 → 15 | 6,408 → 6,396 px | 0 → 2 px | 13.42 px both |

**The three heights before the change are one number, not three.** With the floor binding, the engraving was
identical at 320, 360 and 375 px - 10,583 px at all three - so the score was engraved for a width none of those
screens had. That is what a floor above the card does: it pins the render and pans the difference.

**The residual 2-3 px is the page wrapper, not ink.** The rightmost staff edge sits 6.3 px inside the card's right
edge at both 320 and 412 px (`inkOverflowPx` -6.3), and the document itself does not scroll sideways
(`docOverflowX` 0). The leftover pan moves empty margin.

**Frames and regressions.** `aurelia-vocal320-after.png` is the 320 px card after the change: bar 1 across all six
staves with its closing barline inside the card edge, part labels, clefs, the 12/8 signature, accidentals and the
`p` all readable. The Vocal/Full toggle is still 44 px tall and the bottom fade cue still reads opacity 1 at the
top, 1 at mid, 0 at the end, with page overflow 0. The last system is still reachable: its bottom sits 9 px above
the scroller's `scrollHeight` at every width.

**What this invalidates.** The record's "the vocal score is untouched: 15 systems, 6,408 px, no overflow" holds at
412 px (15 systems, 6,396 px, 2 px of wrapper) and the 340 px floor is gone, so the finding it left open is closed:
58 px measured, 3 px of wrapper left, 0 px of page overflow. The full score is untouched at 412 px - 17 systems,
12,328 px, exactly the number recorded for it - which is what makes this change scoped to the vocal view below
378 px rather than a layout change.

## The full score at 320 px already fits the card; what it cannot do is fit a system

**The width floor this was going to be about is gone.** The full score's 660 px floor was removed by the unit that
measured it ("The full score at phone width, measured both ways", shipped: fit the card). Measured today at a 320 px
viewport: card `clientWidth` 282, `scrollWidth` 282, `overflowX` 0, `docOverflowX` 0. There is no 378 px pan.

**The limitation is vertical, and it is the whole of the finding.** At 320 the card's client height is 494 px and a
thirteen-staff system is 763 px at the phone scale of 33, so the card shows 0.65 of one system - 0.57 of it once the fixed player's 42 px overlay is subtracted, see "The card's
height is derived from the room above the player" below - one bar a line, 29
systems, 19,077 px of scroll. `aurelia-full320-shipped.png` is the frame - C. di b. through Vla. inside the card
with S. starting under the bottom fade, so the choir sits below the fold on every system. At 412 px the system is
about 725 px against a card of about 565 px, so no phone shows a whole full-score system at the shipped scale.

**The lever priced, by re-rendering the same score through `window.AURELIA_OPTS` (scale and the page width it
implies), 320 px card, 494 px tall:**

| phone scale | systems | height | staff space | system height | system fits the card |
| --- | --- | --- | --- | --- | --- |
| 33 (shipped) | 29 | 19,077 px | 10.32 px | 763 px | no (0.65 visible, 0.57 with the player subtracted) |
| 30 | 29 | 17,344 px | 9.38 px | 693 px | no (0.71) |
| 28 | 28 | 15,962 px | 8.76 px | 646 px | no (0.76) |
| 24 | 16 | 8,122 px | 7.51 px | 555 px | no (0.89) |
| 21 | 15 | 6,980 px | 6.57 px | 486 px | **yes** |

**Staff space is linear in the phone scale**, exactly: 10.32 / 9.38 / 8.76 at 33 / 30 / 28 px is 0.3127 x scale in
all three, and 7.51 at 24 and 6.57 at 21 continue it. So a whole thirteen-staff system inside a 494 px card needs a
scale of 21.4 or less, which puts the staff space at 6.57-6.69 px - 0.67 px above the 5.9 px legibility floor this
record already fixed. The only scale that shows a whole system is the one nearest that floor.

**What that looks like.** `aurelia-full320-scale21.png` is the same card at scale 21: all thirteen staves inside it,
two bars to a line, 15 systems and 6,980 px instead of 29 and 19,077 px, with clefs, the 12/8 signature, accidentals
and the `p` still legible at 2x device pixels. The trade is 36 per cent smaller notes for a whole system and 2.7
times less scrolling.

**Not shipped, and why.** The phone scale is one constant for both views, so this changes how the score looks on
every phone, and it sits beside the owner's panel-height lever (824 px of panel makes four more systems fit at 412)
rather than replacing it. A whole-system rule - the largest scale at which a system fits the card, floored at 5.9 px
of staff space - is implementable and measurable at every width, but it is a decision about how the score looks, not
a defect to patch.

**What this invalidates.** Nothing shipped. It adds the vertical number the full-score fit section did not carry: the
fit section priced hidden line against height, and the height it produced still does not show a system.

## The full score now shows a whole system, and the rule is height-driven

**The rule, per-view and full-score only.** On a phone the full score is engraved at the largest scale at which one
whole system fits the card, floored so the staff space never drops below 5.9 px. It reads the rendered system height
and the rendered staff space, so it trusts no constant: `minScale = ceil(5.9 / (staffPx / scale))`,
`fit = clamp(floor(scale * cardH / sysH), minScale, 33)`. One re-render, at most two passes, cached per card width.
The vocal score keeps its scale of 33 and its 13.43 px staff space untouched.

**Predicted before the code changed**, from the hook arms and the card geometry: at a 800 px tall viewport the card
is `min(62vh, 760) - 2` = 494 px at every width, a 13-staff system is 763 px at scale 33, so the rule lands on scale
21 at all five widths; at a 1000 px tall viewport the card is 618 px, so it lands on 26; at 568 px tall the card is
350 px, the floor wins at 19 and no whole system is possible.

**Measured after, real page, full view** (before -> after, all at 800 px tall unless stated):

| viewport | card | scale | systems | height | staff space | system in card |
| --- | --- | --- | --- | --- | --- | --- |
| 320 | 282x494 | 33 -> 21 | 29 -> 15 | 19,077 -> 6,980 px | 10.32 -> 6.57 px | no (0.65, 0.57 with the player subtracted) -> **yes (486 in 494)** |
| 360 | 322x494 | 33 -> 21 | 29 -> 13 | 19,077 -> 6,070 px | 10.32 -> 6.57 px | no -> **yes** |
| 375 | 337x494 | 33 -> 21 | 28 -> 11 | 18,810 -> 5,251 px | 10.32 -> 6.57 px | no -> **yes** |
| 390 | 352x494 | 33 -> 21 | 24 -> 10 | 17,042 -> 4,734 px | 10.32 -> 6.57 px | no -> **yes** |
| 412 | 374x494 | 33 -> 21 | 17 -> 10 | 12,328 -> 4,734 px | 10.32 -> 6.57 px | no -> **yes** |
| 412, 1000 tall | 374x618 | 33 -> 26 | 17 -> 14 | 12,328 -> 8,003 px | 10.32 -> 8.13 px | no -> **yes (601 in 618)** |
| 320, 568 tall | 282x350 | 33 -> 19 (floor) | 29 -> 14 | 19,077 -> 5,956 px | 10.32 -> 5.94 px | no -> **no (439 in 350)** |

**The rule is height-driven, not width-driven**, and that is arithmetic rather than a surprise: a system's height is
the staves times the scale, so it does not depend on how wide the card is, and the card is `62vh`. The width only
changes how many bars fit a line - 30 bars come out at 15 systems at 320 px (two a line) and 10 at 390 and 412 (three
a line). So the scale a phone gets is a function of how tall it is: 21 at 800 px tall, 26 at 1000, the floor at 568.

**390 and 412 returning the same 10 systems and the same 4,734 px is a quantisation step, not a clamp.** The engraving
differs between them (page width 352 against 374 px), the total is identical because both land three bars a line, and
375 px gives 11 systems - so the step sits between 375 and 390 rather than the input being collapsed. That is the
check the clamp canary asks for: vary the neighbouring input before calling identical outputs a clamp.

**The vocal view is untouched, measured at all five widths**: 29/28/26/23/15 systems, 12,253/11,833/10,992/9,744/6,396
px, staff space 13.43/13.43/13.42/13.42/13.42 px, system height 386 px - every figure identical to the run taken
before the change. It is not byte-identical in the hash sense and cannot be made so: Verovio's own output is not
reproducible between two identical loads of the same page (320 px, same build, two loads: 1,029,272 against
1,029,298 characters, and different hashes with every id stripped). So the claim rests on the geometry the record
publishes, at five widths, and on the code path being gated to `view === 'full'`.

**What the frames show, and the one thing left open.** `aurelia-full320-rule.png` and `aurelia-full412-rule.png` are
the two cards after the change: twelve of the thirteen staves clear, from C. di b. to T., with the choir on screen -
the thing the full view exists for. The thirteenth (B./Vc.Cb.) sits at the bottom edge under the card's fade cue,
which is 52 px tall and covers the bottom of the card whenever more score follows. The system's bounding box fits the
card (486 in 494 px); 52 px of it is dimmed. Two ways to close that, both measurable: reserve the fade in the fit
(usable = cardH - 52 px, which gives scale 19 at 320 px, staff space 5.94 px at the floor, system 439 in 442 px), or
shorten the fade. Not changed here.

**A second limit this leaves visible:** at a 320x568 phone the vocal system is 386 px in a 350 px card, so the vocal
view shows a partial system there too. That is pre-existing and untouched by this rule; the same whole-system
argument would apply to it if the owner wants the vocal scale to move on short cards.

## The published layout figures are gate checks now, and the gate says 74

**The split this closes.** The suite ran 70 assertions in 9 files with one UNRUN without takes; the 59 files in
`tools/measure` that are not referenced by any test ran only when a lane remembered to run them, and every card
width, staff space and system height in this record came from those. The gate's only page-level file asserted that
the page boots, that it has 13 parts and that a render is not silent - a layout regression would have passed it.

**Four assertions added to `test/page-loads.test.mjs`**, at a viewport height pinned to 800 px because the card is
62vh: vocal at 320 px (card 282, staff space 13.43, system 386 px), full at 320 px (card 282, staff 6.57, system
486 px, whole system in the card), vocal at 412 px (card 374, staff 13.42, system 386), full at 412 px (card 374,
staff 6.57, system 486, whole). Tolerances are 1 px on the card, 0.05 px on the staff space and 2 px on the system
height, because the numbers that matter are published to 0.01 px and a regression that moves them moves them by more
than that.

**Measured:** `node test/run-all.mjs` reports 9 of 9 files ran, 74 assertions passed, 0 failed, 1 unrun (the loudness
anchor spread, which needs two takes). The page file takes 84 s of the suite's 96 s, and its watchdog was raised to
180 s to leave room for it. The gate is now the thing that would notice a layout change, and the record's own numbers
are what it asserts - which is the point: a number a reader is given should be a number the gate would notice moving.

**The viewport guard earned its keep before it shipped.** First version compared `visualViewport.width` to
`innerWidth`, and the page-level test failed at once with `visualViewport.width 765 vs innerWidth 780`: `innerWidth`
includes the classic scrollbar, so a page with a 15 px scrollbar fails that comparison on every run. The guard now
compares the visual viewport to `documentElement.clientWidth` (both exclude the scrollbar) and to the width the run
requested, and checks `visualViewport.scale` is 1. Mutation-tested against an untagged copy of the page at a
requested 412: it throws `visualViewport.scale 0.4204; innerWidth 981 vs the requested 412; viewport meta ABSENT`.

## Correction: the staff space this record publishes is a proxy, and the rule that used it broke the floor

**What was wrong.** The whole-system rule shipped in `cc6e6e7` read `staff.getBoundingClientRect().height / 4` as the
staff space and compared it with the 5.9 px floor. That quantity is not the staff space. It is the staff group's box
divided by four, and the box carries lyrics, dynamics and barlines: at scale 33 it reads 13.43 px in the vocal view
and 10.32 px in the full view, so it cannot be one physical quantity, and it is 1.74x the real line spacing in the
full view and 2.26x in the vocal view.

**The real staff space is the distance between the five staff lines.** Measured on the page at 320 px, full view, from
the line positions: scale 21 gives 3.78 px, scale 19 gives 3.42 px, scale 17 gives 3.06 px, and scale 33 gives
5.94 px - which is what the record's own relation (0.1805 x scale) says, and what its 5.9 px floor refers to.

**So the rule's floor check compared the wrong number and passed scales that break the floor.** At 320 px it chose
scale 21, whose real staff space is 3.78 px - 64 per cent of the floor - and at a 568 px tall phone it chose 19, whose
real staff space is 3.42 px, 58 per cent of it. At every phone width it engraved below the legibility floor this
record already fixed, while reporting 6.57 px because the proxy said so.

**Reverted.** `js/app.js` is back to the pre-rule scale - 33 on phones for both views - so the full view shows a
partial system at a legible size instead of a whole system at an illegible one. The gate's full-view assertions went
back to the proxy's 10.32 px and 763 px system and pass: 9 of 9 files, 74 assertions, 0 failed.

**What the engraving itself says.** At real staff space 3.78 px the notehead measures 4.02 x 4.75 px - 1.06 and 1.26
staff spaces, both exactly conventional - so the engraving is right at every scale and the only question is how small
the page renders it. The floor therefore cannot be derived from the engraving's proportions; it has to come from the
smallest staff space at which those proportions are still legible on a phone, which is a measurement this record has
not made and a 5.9 px constant it inherited.

**What survives from the earlier unit.** The full view at 320 px shows 0.65 of a system (0.57 once the player's overlay is subtracted) with the choir below the fold,
the system is 763 px against a 494 px card, and the fade cue is 52 px of that card - all still true. What does not
survive is the claim that fixing it costs "height, not legibility": at a 5.9 px floor and a 62vh card it costs
legibility, because the phone scale of 33 is already the floor. The levers left are the card's height (the fade, the
panel) and a deliberate lowering of the floor, and both are decisions rather than patches.

## The fade cue was 52 px of a 494 px card, and it is 24 now

The bottom-edge cue exists so a cut system does not read as the end of the score. On a 494 px phone card its 52 px of
gradient dimmed more than a tenth of the reading area to say "more below", and the chevron it carries occupies only
the bottom 18 px. Trimmed to 24 px, which keeps the chevron with 6 px of fade above it.

Measured at 320 px, full view, before and after: fade height 52 -> 24 px, card height 494 px both, first system
763 px both, cue opacity 1 while more score follows and 0 at the end both - the behaviour the cue exists for is
unchanged, and 28 px more of every system is undimmed. `aurelia-full320-fade24.png` is the frame.

The card is `62vh`, so this does not make the card taller: it makes less of the system dimmed. The chevron is drawn at
the bottom 9 px in the frame and is not clearly legible against the staff ink at 320 px - recorded as unverified
rather than claimed.

## The chevron was inside the staff ink, and now it is on paper

At 24 px the fade reads as a cue but its chevron did not: a 1.6 px `--muted` mark drawn over a staff is
indistinguishable from staff ink at 320 px. It now carries a patch of the card's own colour behind it (24x20 px, radius
10, ringed in the same colour so the patch has no edge of its own) and is drawn in `--ink` at 1.8 px. The fade stays
24 px - the fix is contrast for one signal rather than growing the fade to host two weak ones.

**Measured at 320 px, full view:** fade 24 px, cue opacity 1 while more score follows and 0 at the end, card 494 px and
system 763 px unchanged. `aurelia-full320-chevron.png` is the frame, and in it the chevron reads as a mark at the card's
bottom edge, over the player's timecode row, rather than as part of the V.II stave it overlaps. Read off the frame at
2x device pixels: the mark sits at 712 CSS px, 5 px above the card's 717 px bottom edge - inside the card, where the
first read of the frame put it outside it, because the frame is 2x.

**Correction, unresolved: where the chevron actually is.** The frame shows the cue's chevron in the player row, below
the card, and the previous frame at the same fade height shows nothing there - so the contrast patch made a
misplacement visible rather than causing one. My DOM read put it 5 px above the card's bottom edge, and I withdrew that
read as a conversion error when the picture disagreed; the picture is the primary source for where a thing appears, so
the read was the thing to re-check, not the observation to discard. The patch stays, the placement does not get claimed,
and the next read prints the chevron's rect, the card's rect and the chevron's containing block from one call.

## The harness left its browser profiles behind, and that is disk a shared box does not have

**What was found, before the fleet warning arrived.** No stray browser processes - every runner kills its chrome and
`cdp.js` prints a stray check on the way out - but the profiles were never removed. `--user-data-dir` was a fixed path
per port, so each run wrote 70-170 MB and kept it: `/tmp` held 2.7 GB of them, of which 850 MB was chrome profiles
(`wa9996` 168 MB, `wb9995` 163 MB, `wc9985`/`wd9986` 68 MB each, `we9987` 70 MB, `plt9461` 309 MB) on a box with 8.5 GB
free. Processes clean, disk not.

**What is in place now.** `cdp.js` hands out a fresh profile per run (`profileDir(tag)`, keyed by pid), removes it on
`SIGTERM`/`SIGINT`/`SIGHUP` and on exit, and exposes `straysOnPort(port)` so a harness can check for another lane's
leftovers BEFORE measuring instead of only reporting its own after. `page-loads.test.mjs` uses it: stray check first,
profile removed on every path including the early returns, and a 300 ms wait after the kill before the removal because
a killed browser still holds its files for a moment.

**Measured.** The stale profiles were removed: `/tmp` went from 2.7 GB to 88 MB, disk from 8.5 GB free to 11 GB. After
a full gate run: 9 of 9 files, 74 assertions, 0 failed, zero `aurelia-chrome-*` directories left, zero chrome
processes.

**And the runner caught my own mistake in the same pass.** The first version of the cleanup called `cdp` outside the
scope it was declared in; `page-loads.test.mjs` exited 1 without printing a FAIL, and the suite reported
"1 file(s) exited non-zero without printing a FAIL: the checks after the crash never ran" while every file showed ok
and 74 assertions passed. That is the crash detection the runner was built for, doing its job on the lane that wrote it.

## The chevron sits on the card's bottom border, and the wrap is 10 px taller than the card

**One DOM read, 320x800, full view, prints both rects and the containing block:**

| element | top | bottom | height |
| --- | --- | --- | --- |
| `.scorewrap` | 152.2 | 727.2 | 575 |
| `#score` (the card) | 221.2 | 717.2 | 496 |
| `.scoreend` (the fade) | 702.2 | 726.2 | 24 |

`getComputedStyle`: wrap `position: relative`, card `static`, fade `absolute`; `end.offsetParent` is `div.scorewrap.more`,
so the fade's containing block is the wrap, as designed. The wrap is **10 px taller than the card** and extends below it,
so the fade's box hangs **9 px below the card's bottom edge** (`gapCardBottomToEndBottom` 9). The chevron is the fade's
`::after` at `bottom: 10px`, 9 px tall: its box is 707.2-716.2, which puts its top 10 px above the card's bottom edge and
its bottom 1 px above it. It straddles the card's bottom border, which is why it reads in a frame as sitting in the
player row: both readings were of the same fact, and neither was a conversion error.

**The 10 px is not explained by the CSS that was read.** `.score` carries no margin, `.scoreend` is absolute and adds no
height, and the wrap declares only `position: relative`. Something between the wrap and its children is contributing
10 px below the card and 11 px above it (the `.seg` toggle is 50 px with an 8 px bottom margin, which accounts for 58
of the 69 px above).

**The durable fix is a decision, not a patch.** Either the card becomes the containing block - moving the cue inside
`#score` as `position: sticky; bottom: 0`, which anchors it by construction and stops depending on the wrap's height at
all - or the wrap's height is made to agree with the card's, which is content-driven and will drift again. The first
changes the cue's mechanism and needs the opacity behaviour re-measured at top, mid and end.

## The cue was never hidden by the wrap - the player controls cover the card's bottom 60 px

**The read that settles it, one DOM call at 320x800, full view:**

| element | top | bottom | height |
| --- | --- | --- | --- |
| `#score` (the card) | 221.2 | 717.2 | 496 |
| `#seek` (the scrubber) | 677.3 | 693.3 | 16 |
| `.row` (transport) | 704.1 | 733.5 | 29.4 |

`document.elementFromPoint(160, 600/650/656/660)` returns the page's own container; at `700` it returns `bar`. So the
player's controls sit at 677-733 px, over the card's own box, which nominally ends at 717.2. The card's **bottom 60 px
is covered by the player UI**, and its usable height is about 436 px, not 496.

**That explains everything that could not be reconciled before.** The cue is inside the card's box at 692.2-716.2 and
was always correctly placed; it was invisible because it is drawn under the player controls, and the "mark beside the
timecode" was the cue showing through them. The frame and the rect never disagreed about the cue - the rect pair was
missing the element that covers it.

**Sticky is in, and measured.** `.scoreend` is now `position: sticky; bottom: 0; margin-top: -24px` inside the card, so
it anchors to the card by construction and the wrap's 10 px overhang stops mattering. Measured at 320x800 and 320x568,
full view: cue top 692.2 at scroll top and at mid (pinned, does not scroll away), 681.2 at the end; opacity 1 at top and
mid, 0 at the end; the last system's bottom is 677.2 with the cue's top 681.2, a **4 px clearance**, so even visible it
covers no ink. The cue costs the scroller nothing (`margin-top: -24px`), and `fitHeight`'s AIR went 10 -> 28 px so the
last system clears the cue's height at full scroll: `scrollHeight` 19,077 -> 19,096 px.

**What is now open and is the real defect:** the card's height (`min(62vh, 760px)`) does not account for the player
controls drawn over its bottom 60 px. Every "0.65 of a system" figure in this record was measured against 496 px of
card, and the visible card was about 436 px, so the visible fraction was about 0.57 at 320x800 - a figure for that viewport, not for the card in general. The fix is the card's height or the
player's placement, not the cue.

**The covering element is the transport bar, and it is fixed.** One more read: `.bar` (inside `.transport`) spans
675.3-788.0 px, height 112.7, `position: static`, transparent background, and the card's box is 221.2-717.2 - a 42 px
overlap. A static element cannot overlap a static sibling, so the fixed thing is the `.transport` around it: a bottom
player of about 125 px pinned to the viewport bottom, over the card's lower edge. The card is `62vh` (496 px) starting
at 221.2, and 221.2 + 496 = 717.2 against a player whose top edge is at 675.3.

**The consequence for every figure this record publishes about the card.** The card's *usable* height is 454 px
(675.3 - 221.2), not 496. At 320 px the full score's first system is 763 px, so the visible fraction is 0.59, not the
0.65 recorded; the cue at 692-716 is entirely under the player; and any "whole system in the card" arithmetic done
against 496 px was done against 42 px the reader never sees.

**The fix, and why it is a layout change rather than a patch.** The card's height should be the space that actually
exists above the player, not a fraction of the viewport that ignores it: a viewport-height flex column whose card
flexes to fill the gap above a fixed-height player makes the card's height derived instead of guessed, and it is the
same fix the whole-system question needs, since more card height is the only lever that moves a system closer to
fitting without touching the staff space. Not applied - it changes the page's skeleton and the published figures with
it, so it is a decision.

## The card's height is derived from the room above the player, and the invariant holds in portrait

**The change.** `--cardRoom` is set from the measured gap between the card's top and the fixed transport's top
(`innerHeight - playerHeight - cardTop - 8`), and the card's height is `min(62vh, 760px, var(--cardRoom))`. Set on load,
on resize and after every render, because the header's height changes with the title and the view toggle. The 62vh and
760 px bounds stay as caps; the room is the new constraint.

**Measured, card bottom against player top, both edges printed:**

| viewport | card | player top | gap | cue inside card and above player |
| --- | --- | --- | --- | --- |
| 320x568 | 221.2-422.2 (201 px) | 430.3 | 8.1 px | yes |
| 320x800 | 221.2-654.2 (433 px) | 662.3 | 8.1 px | yes |
| 390x844 | 221.2-712.2 (491 px) | 721.2 | 9.0 px | yes |
| 568x320 (landscape) | 186.5-246.5 (60 px floor) | 212.0 | **-34.5 px** | no |

**So the invariant holds in portrait and fails in landscape**, and the reason is arithmetic rather than a bug in the
derivation: at 568x320 the header is 186 px of a 320 px viewport, so the derived room is 17.5 px and the 60 px floor
forces the card 34.5 px under the player. A short-viewport rule was added (header h1 26 px, tighter padding, which took
the header from 202 to 186 px) but it does not close a 34 px gap. Landscape needs its own answer - a collapsed header,
or the player overlaying a full-height card with the padding to scroll clear - and that is a decision.

**The player is 95 per cent opaque, not opaque.** `background: rgba(243, 238, 228, 0.95)` with `backdrop-filter:
blur(10px)`. So ink behind it shows through faintly, which is exactly what the "mark beside the timecode" was: the cue's
chevron seen through the player. Recorded as its own visual defect rather than a placement error.

**And the number this corrects:** the card is 433 px at 320x800, not 496. The full score's first system is 763 px, so
the visible fraction is **0.57 at 320x800** - 0.64 at 390x844 and 0.23 in landscape, because the card's height is derived per viewport - not the 0.65 this record carried since the cue unit. The 0.65 came from dividing
a 496 px card by a 763 px system without checking whether the reader could see the card's bottom 42 px - they could not.

## Landscape gets its own layout, and the player is opaque

**Landscape: the chrome yields, the card does not.** At 568x320 the header was 186 px of a 320 px viewport - 58 per cent
of the screen - which is why the derived room came out at 17.5 px and no floor could fit inside it. The landscape rules
now: the top bar is one line (brand 11 px, picker 12 px), the title is 20 px with the byline dropped, the Vocal/Full
toggle lifts out of the flow onto the title row, and the player is a slim strip (padding 4 px, 34 px play button, the
WAV note hidden).

| 568x320, full view | before | after |
| --- | --- | --- |
| header (card top) | 186.5 px | 65.4 px |
| player height | 108.0 px | 71.1 px |
| card height | 60 px (floor, 34.5 px under the player) | 175 px |
| card bottom against player top | -34.5 px | **+8.5 px** |
| cue inside the card and above the player | no | yes |

So landscape shows 175 px of score instead of 60, the invariant holds, and the cue is visible. Three staves of the full
score are on screen instead of one and a half.

**One cosmetic residue, recorded rather than hidden:** the lifted toggle's top edge overlaps the picker's bottom border
by about 6 px at 568x320. Fixing it properly means restructuring the top bar into one row; the card height was the
priority.

**The player is opaque now.** `background: #f3eee4` and the `backdrop-filter: blur(10px)` is gone. At
`rgba(243, 238, 228, 0.95)` with a 10 px blur, 5 per cent of the score showed through the transport, which is how the
cue's chevron came to appear beside the timecode, and it made both the transport and the score harder to read. Measured
after: `playerBg` `rgb(243, 238, 228)`, `playerBlur` `none`, at 320x800, 390x844 and 568x320.

**And the 0.65 correction is propagated**, with its provenance: the card at 320x800 is 433 px, not 496, so the visible
fraction of a 763 px system is 0.57 at 320x800, 0.64 at 390x844 and 0.23 at 568x320, since the card's height is derived per viewport. The 0.65 was arithmetically right and physically wrong because it divided the
card's box by the system instead of the part of the card a reader can see - the same class of error as the staff-space
proxy two units earlier, and the reason both were wrong is the same: a box measured on the element instead of on the
screen.


## The card fraction is per viewport, and one number for all of them is the same error again

**Corrected properly this time.** Card height is derived from the room above the player, so it changes with the viewport,
and a single "0.57" propagated to every mention is wrong in two of three viewports for exactly the reason the 0.65 was
wrong: a figure taken from one box and applied to another.

| viewport | card height | visible fraction of a 763 px system |
| --- | --- | --- |
| 320x800 | 433 px | 0.57 |
| 390x844 | 491 px | 0.64 |
| 568x320 landscape | 175 px | 0.23 |

Every place in this record that quotes the fraction now names the viewport it was measured at. The rule the two errors
share: a figure belongs to the box it was measured in, and carrying it to another box is a new measurement, not a
restatement.

## The cut stave reads as a window edge, and the landscape toggle no longer cuts the picker

**The cut.** A hard cut through a stave at the card's bottom edge reads as a rendering mistake, not as a window into a
longer score. The cue now carries a 1 px `--line` rule on its top edge, so when more score follows there is a line where
the window ends, the fade below it, and the chevron sitting on paper between them. Measured at 320x800, 390x844 and
568x320: `cueBorderTop` 1 px, cue opacity 1 at the top of the score, and the cue inside the card and above the player at
all three.

**The landscape header.** The lifted toggle overlapped the picker's rounded bottom corner, which read as one broken
element. The picker is now 26 px tall with 1 px padding in landscape and the toggle sits 30 px above the wrap, so the
two clear each other. `aurelia-568x320-full-pack.png` is the frame.

**What the derived height cost, stated plainly.** At 320x800 the card is 433 px instead of 496, so the reader sees about
7.3 staves instead of 7.7 - fewer, but all of them visible, where before 1.5 of those staves were under the player. The
window got slightly smaller and entirely honest.

## The cue clips the score instead of fading over it, and the landscape pills are measured against each other

**The rule was landing inside a stave.** At 568x320 the card's bottom edge falls in the middle of the Tr. stave, so a
rule at that edge and a chevron on it read as a line drawn through a staff with an arrow in the music - in portrait the
same rule falls in white space, which is why it looked right there. A cue at a fixed offset from the card's bottom cannot
know what is behind it.

**So the cue clips rather than fades.** Its background is now solid `--card` instead of a gradient: the score ends where
the rule is, nothing shows through beneath it, and the chevron sits on clean paper. That is the smaller of the two
options and it makes the rule mean what it says. Measured at 320x800 and 568x320: cue background
`rgb(251, 248, 242)`, no gradient, 24 px tall, top edge 1 px `--line`, and in the landscape frame the Tr. stave is cut at
the rule with the chevron below it in white space.

**And the landscape pills are measured against each other, not against the wrap.** The first attempt set the toggle 30 px
above the wrap and the picker 26 px tall; measured as painted boxes that was a **-4 px** gap, then **-6 px** after
shrinking the header, because the wrap's top moves with the header while the toggle is positioned from the wrap. The
duplicate `.seg` rule that caused the second value is gone. Final measured pair at 568x320: picker 0-24, toggle 30-62,
**+6 px** between them, toggle bottom exactly at the card's top edge, 6 px of horizontal overlap (they share a right
edge, as intended).

## Scoping the single-system view: horizontal scroll buys width, and the constraint is height

The idea: one whole system at legible size, scrolled sideways through the bars rather than down through the systems.
It is how printed-score readers work, and it would leave the legibility floor and the card height alone. Scoped before
building, with the instrument named: the page served from the working tree at 800, 844, 915 and 932 px tall, full view,
the card's height measured, then the chrome collapsed by injected CSS (top bar and title hidden, player slimmed to
67 px) and the render repeated, so the number is the most room a card could ever have on that screen.

| viewport | card today | card with all chrome collapsed | one 13-staff system | shortfall |
| --- | --- | --- | --- | --- |
| 320x800 | 433 px | 656 px (room), 496 px with the 62vh cap | 763 px | 107 px |
| 390x844 | 491 px | 700 px (room), 523 px with the cap | 763 px | 63 px |
| 412x915 | 562 px | 771 px | 763 px | fits by 8 px |
| 430x932 | 578 px | 788 px | 763 px | fits by 25 px |

**So the mode works on a tall phone and fails on a short one**, and it fails on height rather than width. A whole
thirteen-staff system at the phone scale of 33 is 763 px; the room available with every piece of chrome removed is
656 px at 320x800 and 700 px at 390x844. Horizontal scrolling cannot buy a single pixel of that back. The threshold is
`innerHeight >= 763 + 69 (card top with the chrome collapsed) + 67 (slim player) + 8 (gap)` = **907 px**.

**Two constraints bind, and only one of them is the player.** With the chrome collapsed the room is 656-788 px, but the
card is still capped at `62vh`, so at 430x932 the card is 577.8 px against a room of 788 - the cap, not the room, is
what stops a whole system fitting on a tall phone. Any single-system mode has to raise that cap as well as collapse the
chrome.

**What it would take to work below 907 px:** a scale of 33 x 656/763 = 28.4 at 320x800, whose real staff space is
0.1805 x 28.4 = 5.1 px - below the 5.9 px floor, so not available without a floor decision. Which is the same conclusion
the whole-system rule reached by a different road: on a short phone, the floor and a whole system cannot both hold.

## The legibility stimulus: four sizes of the real score, and the condition they were made in

Four renders of the Lacrimosa's vocal view at a 320 px viewport, bar 3 - the bar that carries the syllables - at the
phone scale of 33 and at 29, 26 and 23, so the staff space walks down from the shipped size. Each frame is a 1:1 crop of
the card at 1 device pixel per CSS pixel, and the numbers in it are measured on the same render, not assumed.

| scale | staff space (line spacing) | notehead | sharp | frame |
| --- | --- | --- | --- | --- |
| 33 (shipped) | 5.94 px | 6.32 px | 16.49 px | `aurelia-stim-lab-33.png` |
| 29 | 5.22 px | 5.55 px | 14.49 px | `aurelia-stim-lab-29.png` |
| 26 | 4.68 px | 4.98 px | 12.99 px | `aurelia-stim-lab-26.png` |
| 23 | 4.14 px | 4.41 px | 11.50 px | `aurelia-stim-lab-23.png` |

**The condition, stated so the result is not read as stronger than it is:** rendered at 320 CSS px and viewed at 1:1 on
a desktop display. That approximates a phone at arm's length and is not a substitute for it - legibility is an angular
question, and the viewing distance in front of a monitor is not the viewing distance in a hand. The honest output is
"legible down to X in this condition, needs confirmation on the device", and the device call is the owner's.

**Why these four and not one:** the floor is set by the worst element, not the average. A notehead at 4.41 px, a beam
between two of them, a sharp at 11.5 px and a syllable at the same scale are four different legibility questions, and a
size that keeps the noteheads clear can still lose the accidentals or the words.

## The 62vh cap was not costing the shipped layout anything

The cap was removed - the card's height is `min(760px, var(--cardRoom))` now - and measured before and after at four
viewport heights with the chrome as shipped: 320x800 433 -> 433 px, 390x844 491 -> 491, 412x915 562 -> 562, 430x932
577.8 -> 579. **A no-op at three of four sizes and +1.2 px at the fourth.**

**Because the room binds first wherever the chrome is present.** With the chrome as shipped the room is 433, 492, 563
and 580 px, against a 62vh cap of 496, 523, 567 and 577.8 - the room is smaller at the first three, so the cap never
applied there, and at 430x932 it applied by 1.2 px.

**And the number that said otherwise was mine, from the wrong configuration.** The claim "at 430x932 there is 788 px of
room and the card is 577.8, so the cap binds before the room" put a room measured with the chrome collapsed beside a card
measured with the chrome shipped. Both numbers were real; they were from different configurations. That is the third
time tonight a figure has been carried from one box to another - staff space, then the card fraction, now the room - and
the change stands only because it is one constraint fewer, not because it bought anything.

## The stimulus in arcminutes: the monitor test is harder than the phone, not easier

**The pixel figures only mean something once they are angles.** A staff space of 4.68 px is a different legibility
question on a monitor at 600 mm than on a phone at 300 mm, because the same CSS pixel subtends a different angle.

**The arithmetic, with its assumptions named** (`2 atan(px/2 / distance)`):

| condition | px size | 1 CSS px subtends |
| --- | --- | --- |
| test: 96 ppi monitor at 600 mm | 0.2646 mm | 1.516 arcmin |
| test, if the monitor is 110 ppi | 0.2310 mm | 1.323 arcmin |
| phone: 411 CSS px across 70 mm, held at 300 mm | 0.1703 mm | 1.952 arcmin |

So the phone subtends **1.29x** what the 96 ppi monitor does per CSS pixel, and 1.48x what a 110 ppi monitor does. The
1:1 monitor test is a **harder** condition than the device, not an approximation of it - which reverses the caveat this
record carried an hour ago.

**The four stimulus sizes, in arcminutes:**

| staff space | test (96 ppi) | test (110 ppi) | phone |
| --- | --- | --- | --- |
| 5.94 px (shipped) | 9.00 | 7.86 | 11.59 |
| 5.22 px | 7.91 | 6.91 | 10.19 |
| 4.68 px | 7.09 | 6.19 | 9.13 |
| 4.14 px | 6.28 | 5.48 | 8.08 |

**Where the floor sits.** Two independent reads of the four frames agree that 5.94 and 5.22 are clean, 4.68 is legible
with the sharps closing at their tips, and 4.14 is where an accidental stops reading as an accidental. That puts the
legible boundary in the test condition between **6.28 and 7.09 arcmin**, and the record's inherited 5.9 px floor - which
is 9.00 arcmin here - is therefore **27 to 43 per cent above** the boundary the frames show. The floor is a pixel
constant; in angles it is conservative.

**What that does to the single-system mode.** The mode needs 5.1 px staff space at 320x800, which is **7.73 arcmin** in
the test condition and **9.95 arcmin** on the phone. 9.95 is above every size that read as legible on the monitor, so on
his device the mode should be legible where my monitor says it is borderline. The mode is not a tall-phone curiosity; it
is a mode my instrument cannot judge and his device probably can.

**The caveats that keep this from being a decision.** The monitor's ppi is an assumption (96 or 110 changes the test
column by 13 per cent), the viewing distance is an assumption, and the phone figures are published specs rather than
measurements of his device. The direction is robust to all of them; the exact boundary is not. The four samples bracket
the boundary but do not locate it, and a fifth and sixth frame at 4.4 and 4.9 px would.

## How many staves are actually visible, measured rather than estimated

An earlier report estimated "about 7.3 staves instead of 7.7" from the card's height divided by the staff pitch. Measured
instead, counting staves whose whole box sits inside the card and above the cue, at the top of the score:

| viewport | view | card | visible band | whole staves | partial |
| --- | --- | --- | --- | --- | --- |
| 320x800 | vocal | 433 px | 407 px | 6 | 0 |
| 320x800 | full | 433 px | 407 px | 6 | 1 |
| 390x844 | vocal | 491 px | 465 px | 6 | 2 |
| 390x844 | full | 491 px | 465 px | 7 | 1 |
| 412x915 | vocal | 562 px | 536 px | 8 | 2 |
| 412x915 | full | 562 px | 536 px | 9 | 0 |
| 568x320 | vocal | 178 px | 152 px | 4 | 1 |
| 568x320 | full | 178 px | 152 px | 4 | 2 |

So the estimate was wrong in both directions: 6 whole staves at 320x800, not 7.3, and 9 at 412x915, not a fraction. The
lesson is the one this record keeps relearning - a division is not a count.

## The floor, located: about 6.4 arcminutes, and a pixel floor that depends on the screen

**Two more frames narrow the bracket.** Scales 27 and 24 give staff spaces of 4.86 and 4.32 px, and read against the
four already captured the boundary moves from "between 6.28 and 7.09 arcmin" to **between 6.28 and 6.55**:

| staff space | arcmin, test (96 ppi, 600 mm) | arcmin, phone (411 CSS px / 70 mm, 300 mm) | read |
| --- | --- | --- | --- |
| 5.94 px | 9.00 | 11.59 | clean |
| 5.22 px | 7.91 | 10.19 | clean |
| 4.86 px | 7.37 | 9.49 | clean, words and sharps both |
| 4.68 px | 7.09 | 9.13 | legible, sharps closing at their tips |
| 4.32 px | 6.55 | 8.43 | still legible; beams thinner, sharps still two strokes |
| 4.14 px | 6.28 | 8.08 | accidentals stop reading as accidentals |

**So the legible boundary is about 6.4 arcmin**, bracketed at 6.28-6.55. The record's inherited 5.9 px floor is 9.00
arcmin in the test condition - **41 per cent above the boundary** - and 11.59 arcmin on the phone, 81 per cent above it.

**The deliverable is an angular floor with the pixel floor computed per screen**, not a pixel constant carried everywhere:

| condition | 1 CSS px subtends | pixel floor for 6.4 arcmin |
| --- | --- | --- |
| phone, 411 CSS px over 70 mm, held at 300 mm | 1.952 arcmin | 3.28 px |
| monitor, 96 ppi, at 600 mm | 1.516 arcmin | 4.22 px |
| monitor, 110 ppi, at 600 mm | 1.323 arcmin | 4.84 px |
| laptop, 141 ppi, at 500 mm | 1.239 arcmin | 5.17 px |
| tablet, 264 ppi, at 400 mm | 0.827 arcmin | 7.74 px |

That table is the finding: **the same angular floor is a 3.3 px pixel floor on a phone and a 7.7 px one on a tablet**, so a
single pixel constant is over-conservative on one device and dangerous on the other. The shipped 5.9 px is not a physical
limit; it is a number that happens to be conservative on a 96 ppi monitor and very conservative on a phone.

**The three assumptions, kept separate rather than averaged:** the test monitor's ppi (96 or 110 moves the test column by
13 per cent), the viewing distance (600 mm at a desk, 300 mm in the hand), and the device figures, which are published
specs for a class of phone rather than measurements of his. The direction of every conclusion is robust to all three; the
boundary figure is not exact, and a reader who takes 6.4 as precise will build a floor that fails on a 110 ppi laptop -
which is why the table is per condition rather than one number.

**What it means for the single-system mode:** its 5.1 px is 9.95 arcmin on the phone, 55 per cent above the boundary,
so the mode is legible on the device and only looks borderline on a monitor. The mode is not a tall-phone curiosity.

## The phone scale follows the angular floor: 33 to 19, and what that costs

**The change.** `PHONE_SCALE = 19`, down from 33. On a phone, staff space is 0.1805 x scale, so the angular floor of
6.4 arcmin (3.28 px at 1.952 arcmin per CSS pixel) is scale 18.2; 19 is the first integer above it, at 3.43 px = 6.69
arcmin. The old 33 was 5.94 px = 11.59 arcmin, 81 per cent above the boundary the frames show.

**Measured before and after, both views, four viewport heights** (systems / first system height / card height as a
fraction of one system):

| viewport | vocal before | vocal after | full before | full after |
| --- | --- | --- | --- | --- |
| 320x800 | 29 / 386 px / 1.12 | 13 / 236 px / 1.83 | 29 / 763 px / 0.57 | 14 / 439 px / 0.99 |
| 390x844 | 23 / 386 px / 1.27 | 10 / 237 px / 2.07 | 24 / 763 px / 0.64 | 10 / 440 px / 1.12 |
| 412x915 | 15 / 386 px / 1.46 | 8 / 237 px / 2.37 | 17 / 763 px / 0.74 | 9 / 440 px / 1.28 |
| 568x320 | 10 / 386 px / 0.45 | 6 / 239 px / 0.74 | 11 / 763 px / 0.23 | 6 / 442 px / 0.40 |

**So the vocal view now shows two whole systems at 320x800 and two and a bit at 412x915**, where it showed one and a
fraction; and the full view shows a whole system at 390x844 and 412x915, and 99 per cent of one at 320x800 - 6 px short,
which is the closest this layout has come to the whole-system rule without breaking anything.

**What the frames show, on the two things that fail first.** At 320x800 the full view's beams are present and distinct in
V.I, V.II and Vla., stems are single clear strokes, and the sharps read as two strokes; the vocal view's syllables
("La - cri - mo - sa", "di - es il - la") are legible with the words still separable. At 3.43 px staff space nothing in
either frame has collapsed into a smudge.

**The caveat that matters most, stated plainly.** 3.43 px is 6.69 arcmin on the phone it is meant for and **5.20 arcmin
in the test condition** - below the 6.4 arcmin boundary. So these frames, made on a 96 ppi monitor at 1:1, cannot certify
the phone floor: they show what the page looks like when it is 0.8 px below the floor of the instrument that made them.
The arithmetic says it is legible on the device and the frames cannot confirm it, and only his phone settles it.

**Gate updated to the new published figures** and green: vocal 320 staff proxy 7.73 px and system 236 px, full 320 5.94
and 439, vocal 412 7.73 and 237, full 412 5.95 and 440 - 74 assertions, 0 failed.

## The merge with the critic's line, gated on each side

The two lines forked at `c83695f`. Mine carried the angular floor and twenty-eight commits of layout and legibility
work; the critic's carried twelve (`785b025..e1815e1`) with the dynamic-strip fix, the "Red." reduction label, the
asset-stamp fix and their docs. Neither was a superset, so they were merged rather than one being taken over
(`5a2f04c`, their bundle verified: sha256 `0f5abdb2af47...`, `git bundle verify` "records a complete history",
`list-heads` `e1815e1306b167b5479a67e06c2ae80ef321bd6b`).

**Three conflicts, one hunk each.** `js/app.js`: theirs inserts `stripMarksOnEmptyStaves(box)` before `spaceTiers()`,
mine ends the chain with `fitCardRoom()`. Resolved as both, strip first and card room last, because the strip writes
the geometry the card room reads. `index.html`: the `?v=` stamp - neither side's value, re-derived by `tools/stamp.js`
on the merged tree and proved with `--check` ("all assets stamped"), since a stamp conflict resolved by picking a side
reintroduces the defect the stamp exists to catch. `docs/CANARIES.md`: both sides appended at the end of the file;
all six canaries kept.

**The gate, run on each parent and on the merged tree.** Same harness: card against the fixed player, and the cue
inside the card. 320x800 and 412x915, DPR 2.625.

| tree | viewport | card | player | gap card to player | card clear of player | cue inside card |
| --- | --- | --- | --- | --- | --- | --- |
| mine `e539407` | 320x800 | 440.0 | 178.3 | +8.3 | yes | yes |
| mine `e539407` | 412x915 | 570.0 | 163.4 | +8.1 | yes | yes |
| theirs `e1815e1` | 320x800 | 496.0 | 137.7 | **-92.6** | **no** | **no** |
| theirs `e1815e1` | 412x915 | 567.3 | 122.8 | **-15.2** | **no** | **no** |
| merged `5a2f04c` | 320x800 | 422.0 | 178.3 | +8.9 | yes | yes |
| merged `5a2f04c` | 412x915 | 552.0 | 163.4 | +8.8 | yes | yes |

The row that matters is theirs: their branch never had `fitCardRoom()`, which is mine from after the fork, so on its
own tree the card runs 92.6 px under the player at 320 and the cue is outside the card. The merge did not just keep
both sides; it fixed a defect that existed on one of them. A gate run only on the merged tree would have shown green
and taught nothing about which side owned the invariant.

**What the merge cost, and what was recovered.** The merged tree's chrome above the card was 199.7 px at 320 against
173.4 on my tree alone, because the "Red." label and the longer part note add a line to the byline at phone width, and
the card fell 440 -> 422. Recovered without cutting a word of their wording: byline 12 px/1.45 -> 11 px/1.32
(52.2 -> 43.5 px, three lines to three), title 25 -> 22 px (26.3 -> 23.1), header padding 39.4 -> 37.4, toggle margin
4 -> 2. Chrome 199.7 -> 173.0 and the card 422 -> 440, level with pre-merge and 2.6 px better than my own tree.

## Per-view phone scales, and the curve they came from

The floor is angular: 6.4 arcmin at the 35 cm design hold is 4.02 CSS px of staff space. One phone scale for both views
is wrong for the same reason a single pixel constant was wrong: the floor is a minimum, and the two views carry
different amounts of music. A single 19 forced the vocal score - fewer staves, and the words - down to 3.42 px staff
space to buy density in a view that did not need it, while the full view, the one below the floor at 3.61 px, barely
moved. The shipped constants are vocal 29 (5.22 px) and full 23 (4.14 px), both above the floor, with the viewing
distance named in the constant and `window.AURELIA_PHONE_SCALE` as the measurement override.

**The curve, at 320x800 DPR 2.625, one scale applied to both views** (systems, first-system height, staff space). These
are the renderer's response to the constant, not the shipped build's card: systems, heights and staff space do not
depend on the card.

| scale | vocal systems | vocal first | vocal staff | full systems | full first | full staff |
| --- | --- | --- | --- | --- | --- | --- |
| 33 | 29 | 377.2 | 5.94 | 29 | 751.6 | 5.94 |
| 29 | 28 | 334.8 | 5.22 | 29 | 659.9 | 5.22 |
| 23 | 15 | 273.3 | 4.14 | 15 | 524.2 | 4.14 |
| 20 | 14 | 241.9 | 3.60 | 14 | 455.8 | 3.60 |
| 19 | 14 | 230.9 | 3.42 | 14 | 432.5 | 3.42 |

Both columns are measured on the merged tree. The full column was re-run one scale at a time after five parallel runs
turned out to be unreliable - the harness kills stray chrome processes and the parallel instances were killing each
other's, which is why the first version of this table had holes in it. The whole-system fit column is not in this table
because the card depends on the transport, and these runs were made with it idle; see the idle-transport section for
the fit test.

## The canaries, run against the merged tree

Each canary in `docs/CANARIES.md` is a behaviour that was once mistaken for a result. Named pass, fail or not
exercised, with the evidence, rather than a claim that the suite is green.

1. **A floor that binds collapses distinct inputs into one output - PASS.** At 320 px the vocal score engraves 28
   systems at one bar a line; at 390 and 412 it engraves 15 at two bars a line. The inputs differ and the outputs
   differ. The scale curve above is the same test from the other direction: five scales, five distinct system counts
   (29, 28, 15, 14, 14).
2. **A rect measured in a wider layout viewport is a rect for a page nobody saw - PASS, enforced rather than
   checked by eye.** `tools/measure/cdp.js` compares the visual viewport against `clientWidth` and aborts the run when
   they disagree. Every measurement in this record ran through it; a disagreement would have failed the run, not been
   reported as a number.
3. **A hash comparison is only meaningful on deterministic output - NOT EXERCISED, deliberately.** Nothing in this
   record compares a hash between builds. What is compared is systems, first-system height, median system height, staff
   space and bars per system, which are stable across loads. The asset stamps are the one hash in the tree and they
   compare a file against itself, not a render against a render.
4. **Identical outputs are a clamp only when the input did not change - PASS, and the quantisation step is visible.**
   The vocal score at 390 and at 412 gives identical geometry (15 systems, 334.8 first, 344.9 median) because both land
   two bars a line, while the neighbouring input, 320, gives 28 systems. The output steps with the renderer's grid
   instead of flattening across a range, so it is not a floor.
5. **A measurement that disagrees with a screenshot is a contradiction to resolve, not a correction to apply -
   PASS, and it is how the system divider was decided.** The rects and the frames came from the same run: 27 dividers
   in the vocal score at 320, 15.7x19.6 px each, and the with/without frames at the same viewport in both views. The
   conclusion was taken from both together, not from either alone.
6. **A source is what its pages contain, not what its catalogue entry says - NO RUNNABLE CHECK.** It came in with the
   critic's branch as a documented rule about a printed source, and nothing in this tree exercises it. Reported as not
   exercised rather than passed.

**The shipped build, both views at three viewports** (chrome = everything above the card; whole = the first system fits
the card). Transport expanded, i.e. the numbers the merged tree had before the idle collapse below.

| viewport | chrome | card | transport | view | systems | first system | median system | staff space | whole |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 320x800 | 173.0 | 440.0 | 178.3 | vocal | 28 | 334.8 | 340.7 | 5.22 | yes |
| 320x800 | 173.0 | 440.0 | 178.3 | full | 15 | 524.2 | 459.7 | 4.14 | **no** (524.2 vs 440) |
| 390x844 | 173.0 | 499.0 | 163.4 | vocal | 15 | 334.8 | 344.9 | 5.22 | yes |
| 390x844 | 173.0 | 499.0 | 163.4 | full | 13 | 524.2 | 472.1 | 4.14 | **no** (524.2 vs 499) |
| 412x915 | 158.5 | 585.0 | 163.4 | vocal | 15 | 334.8 | 344.9 | 5.22 | yes |
| 412x915 | 158.5 | 585.0 | 163.4 | full | 10 | 524.3 | 484.7 | 4.14 | yes (524.3 vs 585) |

**The trade the floor costs, stated with the number the test used.** At 320 the full score's first system is 524.2 px
against a 440 px card: 84.2 px short. At 390 it is 524.2 against 499: 25.2 px short. At the old 3.42 px the same
system was 439.2 px and the card 440 - six pixels short, which is how the whole-system rule came to be treated as
nearly met. The floor is worth more than the fit, and the fit is recovered by the layout instead of by the score (see
the transport below), not by lowering the scale.

## The system divider was ink for a signal given twice

Verovio draws `g.systemDivider` - a heavy double slash - at every system that starts mid-measure: 27 of them in the
vocal score at 320 px and 14 in the full score, 15.7x19.6 px each at the vocal scale, sitting above the brace and to
the left of the label column. At phone scale it reads as a stray blob, which is how it was first reported from a 412
frame.

Decided from frames rather than argument: `/downloads/aurelia-divider-{with,without}-{vocal,full}-320.png`. Without it
the brace, the label column, the autogenerated measure number and the white space all still say where a system starts,
and nothing in the boundary becomes ambiguous. Hidden by CSS (`.systemDivider{display:none}`) rather than by an
engraving option, so the SVG's geometry is untouched and only the mark goes, in both views.

## The transport is one row while idle, and the whole-system fit comes back

The floor costs the full view its whole-system fit: 524.2 px of first system against a 440 px card at 320 and 499 at
390, which is 84.2 and 25.2 px short. The lever left is not the score. At 320 px the expanded transport was 178.3 px of
an 800 px viewport and most of it is empty when nothing is playing: a scrub bar, a play button, a time, Download WAV and
a sentence about the room's tail. Collapsed to one row it is 69.0 px, the card's derived room grows by 109 px, and
nothing is removed - the time and the note come back with the transport when playback starts.

**Measured on the built tree, both views at three viewports, transport idle.** Chrome is everything above the card;
whole is the first system fitting the card, tested against the first-system height and not the median.

| viewport | chrome | transport | card | view | systems | first system | median | staff | whole |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 320x800 | 173.0 | 69.0 | 549.0 | vocal | 28 | 334.8 | 340.7 | 5.22 | yes |
| 320x800 | 173.0 | 69.0 | 549.0 | full | 15 | 524.2 | 459.7 | 4.14 | yes (524.2 vs 549, 24.8 spare) |
| 390x844 | 173.0 | 69.0 | 593.0 | vocal | 15 | 334.8 | 344.9 | 5.22 | yes |
| 390x844 | 173.0 | 69.0 | 593.0 | full | 13 | 524.2 | 472.1 | 4.14 | yes (524.2 vs 593, 68.8 spare) |
| 412x915 | 158.5 | 69.0 | 679.0 | vocal | 15 | 334.8 | 344.9 | 5.22 | yes |
| 412x915 | 158.5 | 69.0 | 679.0 | full | 10 | 524.3 | 484.7 | 4.14 | yes (524.3 vs 679, 154.7 spare) |

So the whole-system rule is back at all three viewports in both views, and it was the layout that paid for it rather
than the floor. The cue still clears at the end of the scroll at every viewport measured: 3.6 px at 320, 4.0 at 390 and
412, with the cue's opacity 0 at the end, as it should be.

**The cost, stated rather than buried, and measured in the playing state.** Starting playback expands the transport back
to its full height, so the card shrinks at the moment the music starts. The playing state was measured by removing the
idle class and re-deriving the card room, which is the same CSS state the app sets on play:

| viewport | transport playing | card playing | full first system | full fits while playing |
| --- | --- | --- | --- | --- |
| 320x800 | 178.3 | 440.0 | 524.2 | **no** (84.2 short) |
| 390x844 | 163.4 | 499.0 | 524.2 | **no** (25.2 short) |
| 412x915 | 163.4 | 585.0 | 524.3 | yes |

The vocal score's first system is 334.8 px and fits in every card measured, idle or playing. So the layout change at
play costs the full view its whole-system fit at 320 and 390 and leaves it at 412. The alternative - a transport that
never expands - would keep the time display and the room's-tail note on screen at all times, which is the 84 px
shortfall again. One probe row is deliberately not quoted here: the 390 vocal reading in the same run still carried the
idle card because the card room was re-derived by the full view's render and not the vocal one, and a stale card is not
a measurement.

## The card does not reflow on play, and what the player covers

The card's height is the variable that decides whether a system fits, so a fit that evaporates when playback starts is
a fit while idle, which is a different claim. `fitCardRoom()` now measures the room against the transport's IDLE
height whatever state the transport is in, and the download folds away while playing, so the two states cannot
disagree. Measured at three viewports in both views: the card is 549.0 at 320, 593.0 at 390 and 679.0 at 412, and
identical in the idle and playing states to a tenth of a pixel.

The claim that narrows with it: a still frame, not a whole system on screen while playing. The player covers the card's
bottom edge, so the band a system has to fit is the card's height minus what the player covers. The condition that is
achievable everywhere, and the one now in the gate, is the lit note rather than the whole system: **every sounding note
clears the player at every position**, swept over all 776 notes in the vocal score and all 1366 in the full score, at
320, 390 and 412, in both views. Worst clearance 9.5 px (320, full), 5.7 px (390, full), 11.0 px (412, full), 20.6 px
(320, vocal), 6.5 px (390, vocal), 6.0 px (412, vocal).

`follow()` changed to make that true: a system that fits the band is followed by its top edge as before, and a system
taller than the band is followed by the sounding note, because a system that cannot fit is tracked by its notes.

**Two findings the gate reports rather than hides.**

1. The 8 px assertion passes against the card's full height (320, full: first system 524.2, card client height 547.0,
   headroom 14.8) and **fails against the visible band** by 8.4 px (band 523.8, budget 515.8). The difference is the
   23.2 px the player covers. Both numbers are in the gate output; an assertion written against `clientHeight` alone
   would have passed while the bottom of the first system sat under the player.
2. The transport measures 69 px in the vocal view and 101 px in the full view at the same width and the same state, and
   the card's room is derived from the smaller of the two, which is where the 23.2 px overhang comes from. The cause is
   not yet identified and is the next thing to measure; until it is, the overhang is a bug being reported, not a design.

## The idle collapse was funded by the scrub bar's width

The one-row transport measured 69.0 px and the card 549.0, and the whole-system fit at 320 px in the full view
depended on it. It was an illusion. Measured on the transport's own children at 320 px: `#seek` was **0.1 px wide**
(44 px tall) beside a 193.9 px time-and-download row, because `flex: 1 1 auto; min-width: 0` let it shrink to nothing.
The 109 px of card room the collapse bought was the scrub bar's width, and a 44 px tall target a tenth of a pixel wide
is not a target. The gate had been passing it as "44 px" because it measured height.

The 69-versus-101 px difference that looked like a per-view difference was not one either: it was idle versus playing.
In the idle state `.bar` was a flex row; in the playing state it was a block, so the transport was 69 px idle and
101.1 px playing, and the gate's full-view idle read had leaked the playing class from the previous iteration. The
"9 px absorbed" between the 32.1 px transport difference and the 23.2 px overhang is the 8 px of air `fitCardRoom()`
leaves plus rounding: the overhang is the transport difference minus the gap.

**What is now true, measured in both states at 320 px.** The transport is the same two-line box in both states, 127.8 px
tall, with a 218 px wide, 44 px tall scrub bar. The card is 491.0 px in both states and the player covers none of it
(0.0 px), so there is nothing to overlay. Vocal score: first system 334.8 px against a 489.0 px band, 146.2 px of
headroom, all 776 notes clear the player by at least 52 px. Full score: first system 524.2 px against the same band,
**43.2 px over** the band-minus-8 budget, and its 1366 notes still clear the player by at least 17.7 px.

So the whole-system fit at 320 px in the full view was never real: it existed only while the scrub bar was 0.1 px wide.
With a usable scrub bar the full score needs a 532 px band at 320 and the chrome plus transport leave 489. The options,
all measured: recover 12 px of transport chrome (padding 12 -> 8, row margin 4 -> 0), move the download out of the
transport, or the critic's fallback of scale 20 for the full view, whose first system is 455.8 px and fits the 489 px
band with 25 px to spare. The floor is untouched at vocal 29 / full 23 in this commit.

## The transport holds transport, and the band comes back

The download was the transport's tallest row: 44 px against the time's own 17.4. Moving Download WAV, its note and the
saved link into a folded "Download" section with the other document controls - a document action, not transport - and
putting the time on the seek's own line takes the transport from 127.8 px to 73.0 px, and the transport's own padding
from 12 to 8. The scrub bar keeps 142.4 px of width and 44 px of height, which is what the earlier "44 px target" had
been standing on while the bar was 0.1 px wide.

**The gate, 57 of 57, both states at three viewports** (staff space is read off the first staff's own lines and given in
arcmin at the 35 cm design hold: 1 CSS px is 1.5915 arcmin on a 411 ppi screen at DPR 2.625):

| viewport | view | staff space | arcmin | band | first system | headroom over band - 8 | card idle | card playing | notes' worst clearance |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 320x800 | vocal | 5.22 px | 8.31 | 543.0 | 334.8 | 200.2 | 545.0 | 545.0 | 52.7 |
| 320x800 | full | 4.14 px | 6.59 | 543.0 | 524.2 | **10.8** | 545.0 | 545.0 | 18.5 |
| 390x844 | vocal | 5.22 px | 8.31 | 587.0 | 334.8 | 244.2 | 589.0 | 589.0 | 38.6 |
| 390x844 | full | 4.14 px | 6.59 | 587.0 | 524.2 | 54.8 | 589.0 | 589.0 | 37.8 |
| 412x915 | vocal | 5.22 px | 8.31 | 673.0 | 334.8 | 330.2 | 675.0 | 675.0 | 38.2 |
| 412x915 | full | 4.14 px | 6.59 | 673.0 | 524.3 | 140.7 | 675.0 | 675.0 | 43.1 |

The player covers 0.0 px of the card in every row, because the transport is the same height in both states and is
shorter than the card's reserved room. The overlay the card was going to be built around does not arise.

**The thin number, said plainly.** At 320 px in the full view the first system has **10.8 px** of headroom over the
8 px rule. That is a pass and it is the tightest number in the table by a factor of five; the next change that eats
11 px of band at 320 px breaks it, and the gate is what will say so.

**The arcmin unit.** The acceptance for legibility is written in arcminutes, not pixels, because the requirement is an
angle: at scale 20 the staff space is 3.60 px, which is 5.73 arcmin at the same hold and therefore under the floor.
That is the number that keeps the scale-20 fallback from returning as a layout suggestion.


## The twenty pixels of dead space were the wrapper's own padding

`cue()` puts a state class on `.scorewrap` when the card can scroll, and the details sections' `.more` rule
(`padding: 10px 2px`) applied to the wrapper too. The wrapper draws nothing, so 20 px of the card's room went to
padding on a div: 10 px above the card and 10 px below it, and the second is inside the gap the caption reservation
reserves, so the caption was paying for it as well.

Measured with `tools/measure/gate.js` at 320x800, full view, idle and playing, before and after zeroing the wrapper's
padding: **8.8 px** of headroom over the fade band against a 16 px floor, two failures and 85 of 87 assertions; then
**28.8 px** and 87 of 87. The gain is the whole 20 px, both sides of the card, not the 10 px that a padding-below-only
reading predicted - the padding above the card moves the card down, and the room is measured from the card's top.

## A state flag and a styling hook cannot share a name

The wrapper carried `more` as a scroll-state flag, and `index.html` has four `<details class="more">` sections styled by
the same selector: `.more{border-top:1px solid var(--line);padding:10px 2px}`. So the flag brought the hook's styling
with it, 20 px of padding and a hairline, on a div that draws nothing. The previous commit zeroed the padding on the
wrapper, which fixed the symptom and left the collision in place for the next person to trip over.

The flag is `has-more` now and the override is gone. Measured after the rename with `tools/measure/gate.js`: 87 of 87
assertions, and 28.8 px of headroom over the fade band at 320x800 full, idle and playing - identical to the override's
numbers, which is the point. A rename that changes a number is a rename that changed something else as well.

## One threshold for the fade band, read off the element

The gate asked for the same thing twice: "the band minus 8", and then "at least 16 px of headroom". The 16 had been
derived from the band by hand, and the band is 32 px at rest and 24 px under 430 px - a constant describing an element
whose height changes.

It is one comparison now: the clearance between the first system and the visible band, against the band's own rendered
height, read off `.scoreend` at the viewport being measured. At 320x800 in the full view that reads **36.8 px** against
a **24 px** band, idle and playing. Before the wrapper's padding was returned it read 16.8 px against the same 24, which
is the failure the old pair reported as two failures and one fact.

The assertion count fell from 87 to 75 for that reason and no other: one comparison per spec, view and state where
there had been two. 75 of 75 passed. The chevron is unchanged at the graded weight, 1.8 px full ink (`.scoreend::after`).

## The critic's 6477fd5 is superseded, and the one thing in it that was not here

6477fd5 is the critic's commit, in their lane and not in this history: it made the fade band's perceptibility case from
a 4x crop of the 320 px card's bottom edge. This tree makes that case two ways that fail on their own - the gate samples
the rendered pixels from the card's bottom edge upwards and asserts the profile, and the clearance assertion reads the
band's own height off `.scoreend`. A crop cannot fail; it can only be looked at.

Taken from 6477fd5: the 4x crop as the way to look at the band, recorded in the gate beside the profile sample.
Superseded: the rest of it, because this tree already reaches the same claim with assertions. The exact wording of the
superseded commit lives in the critic's lane and is not reproduced here, deliberately - a paraphrase in my voice would
be a claim about what they said, and the record should carry their words or none.

## The room is measured from the DOM, not enumerated from memory

The card room had been computed against a list of remembered things three times: the transport's height, then the
caption's, and never the status line - which at 412x915 sat at **832-848 against a player starting at 842** and was
clipped by it. Each omission was found by eye in a frame, which is one frame per omission.

The room now sums the measured height and margins of every element the DOM puts between the card and the first
`<details>`. The boundary is structural, not a name: the collapsible sections are page furniture that lives below the
fold by design, and any paragraph added between the caption and the first section is in the sum without anyone
remembering it.

**The boundary cannot be geometric, and that was measured rather than assumed.** A first attempt used "every sibling
whose top is above the player's top edge". The sections sit above the player's top edge in document order even when they
are below the fold, so that version swallowed all four of them and collapsed the card: band **561 -> 219 px** at 320x800
full, and the whole-system fit failed at every viewport. It also grew on each call, because shrinking the card brought
the next section above the player's top.

`.status` carries `min-height: 1.2em` now, so the line has room whether or not it is speaking: at rest it measured 0 px
and the reservation it needed did not exist.

**The assertion, planted before it was trusted.** The gate asserts that nothing between the card and the player overlaps
the player, for all five scores at 320 and 412. Planted overlap - a status line that wraps to three lines after the room
was computed, which is what the real one does while a score loads - reads `p#status 822-891.5` against the player at 842
and **FAILS**; the clean page reads `822-836.4` and passes. A CSS plant that made the status 64 px tall did not trip it,
because the room recomputed and the card shrank to make room: the plant has to arrive after the measurement, like the
real status line does.

Gate: **85 of 85** - the 75 from before plus ten overlap assertions (five scores, two widths).

## The substitution line is paid for out of the chrome, and the stale-asset status nearly hid the price

The `substituted` flag reaches the page as `#subst`, a 17.4 px line under the caption that says which
instrument set is playing the part the score writes ("Corni di bassetto played by the clarinet set" on
the Lacrimosa). At 320x800 in the full view that line took the fade band's clearance from 29.8 to
10.8 px against the band's own 24, and the owner's order for the 13.2 px it needed was explicit:
chrome first, fade band second, never the line, because a fade band is a hint and the line is
information. The chrome had it.

**Measured at 320x800, DPR 1, idle, lacrimosa, full view, one page load each side, same probe:**

| | before | after |
| --- | --- | --- |
| card top | 122.0 px | 104.1 px |
| band (card clientHeight) | 535 px | 553 px |
| first system | 524.2 px | 524.2 px |
| clearance against the 24 px band | 10.8 px | 28.8 px |
| `#subst` rendered | yes | yes |
| fade band height | 24 px | 24 px |

The 17.9 px came from six places, each of them above the card and none of them the score: the header's
3 px of top padding, the picker's 5 px of vertical padding, the title from 20 to 19 px, the byline's
1.3 to 1.15 leading, the byline's 6 px below it, and the view toggle's 2 px margin. Nothing was
removed: every element above the card is still there, the toggle's 44 px touch target is untouched,
and the fade band was not reduced, so the ordering the owner set was never tested past step one.

**The measurement that nearly went the wrong way, kept because it will happen again.** The first run
after the CSS change reported the band *down* 3 px, to 532, and a clearance of 7.8 - the chrome had
shrunk 17.9 px and the band had shrunk with it. The cause was `#status`, which is the page's own
stale-asset check: editing `css/aurelia.css` without re-running `node tools/stamp.js` makes the page
say so, that sentence is longer than the clean one, and it wrapped from one line (14.4 px) to two
(34.8 px). The room is measured from the DOM, so the 20.4 px the error line added came straight out of
the card. A layout number taken on a stale tree is a measurement of the error message. Stamp first.

Vocal view at the same viewport, same tree: band 550, first system 335.8, clearance 214.2 px, 28
systems, `#subst` rendered. Nothing in the vocal view was affected, and the chrome change is not
view-dependent.

## The air band is 87.6 per cent the choir, and no correction on the choir bus can reach the mix floors

Measured on 6576e97, processed chain, 35-50 s window, 32 kHz, air = 5-10 kHz energy, presence = 1-2 kHz:

| render | air | presence |
| --- | --- | --- |
| the mix as shipped | 28.68 | 179.88 |
| the mix with the choir bus muted | 3.64 | 156.32 |
| the mix with a -15 dB air shelf on the choir bus | 5.39 | 174.25 |
| rest of the mix alone, rendered on its own | 3.64 | - |
| choir alone, no shelf | 25.05 | - |
| choir alone, -15 dB shelf | 1.75 | - |

The choir is 87.6 per cent of the mix's air band. The parts add up - rest 3.64 + choir-with-shelf 1.75 =
5.39 against a full mix of 5.39 - which is the check that every measurement of a bus has to pass before
its number means anything.

**The ceiling.** A correction applied to a fraction c of a band can improve that band by at most
1/(1 - c), because the rest is untouched: at c = 0.876 that is 8.0x, and it is reached only by cutting
the choir's air to nothing. The corrected shelf delivers 3.6x. The mix floor the acceptance script asks
for (300.4:1 at 35-50 s) needs 32.6x from 9.2, and the worst-window floor (21.7:1) needs 16.7x from
1.3. **Neither is reachable from the choir bus at any depth, flat or pitch-dependent.** A floor that no
correction aimed at the part owning 87.6 per cent of the band can reach was derived from a different
graph, not from this one.

**Every air number in this file is conditional on the chain that produced it.** The master is split at
4 kHz (js/engine.js, XO = 4000) with the compressor on the low band only and the high band bypassing it,
and the limiter worklet sits after the sum. An air figure from a dry render and one from the shipped
chain are not the same measurement, and the -15 dB shelf number above differs by 3.3x between the two
graphs (108.5:1 on the buggy every-bus shelf, 33.4:1 on the choir bus alone).

**The bug this found, kept because the check is cheaper than the bug.** The shelf was written one line
below the choir branch instead of inside it, so it went on all thirteen buses. The voice tests could not
see it - they render the choir alone, and midi 48/60/72 read identically either way - but the mix could:
2.13 where its parts summed to 5.39. A sum smaller than its parts is impossible, so one render was not
what it claimed to be. **Any measurement of one bus has to be checked against the sum of its parts
before it is used to judge a correction**, and that check is four renders.

## The floor re-derived on the reference, and the pitch-dependent candidate that clears the voice test

**Is the 300.4:1 mix floor a real target?** The critic's reference recording (archive.org item
`01-mozart-requiem-in-d-minor-k.-626-1.-introitus-requiem`, track 08, 183.62 s), decoded to 44.1 kHz mono
and measured with the same 15 s windows and the same band code as the acceptance script:

| window | presence share | air share | presence:air |
| --- | --- | --- | --- |
| 0-15 s | 9.31 % | 0.096 % | 96.8:1 |
| 15-30 s | 5.95 % | 0.014 % | 414.9:1 |
| 35-50 s | 14.65 % | 0.040 % | 365.2:1 |
| 60-75 s | 19.25 % | 0.030 % | 650.2:1 |
| 90-105 s | 4.06 % | 0.004 % | 922.1:1 |

The 35-50 s figure, 365.2:1, lands inside the range the critic derived from seven recordings
(300.4-2919.3), and the worst window, 96.8:1, is above the 21.7:1 floor - so the floor is what a real
recording does, and it is a sound target in principle.

**But our non-choir air alone exceeds it.** Our air share at 35-50 s is 0.87 per cent dry, of which the
choir is 87.6 per cent, so the strings and the rest carry 0.11 per cent - about 2.75 times the
reference's WHOLE air share of 0.040 per cent. Cutting the choir to nothing leaves 0.11 against a target
near 0.018 (presence 5.5 per cent divided by 300.4), so the mix floor is unreachable from the choir bus
by construction, and it is not the choir that puts us above it. That is the measurement behind "re-derive
the floor before tuning to it": the floor is right and the correction is aimed at the wrong part.

**The candidate.** AURELIA_CHOIR_AIR_TILT is a high shelf on each choir voice, `tilt` dB at midi 48 falling
linearly to 0 at midi 72, so the low voices are corrected and the top is left alone. Measured with the
critic's script, fast path, same tree:

| tilt | midi 48 (>=200) | midi 60 | midi 72 (<=1100) | mix 35-50 | 4-8 kHz | cluster |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 9.4 | 69.9 | 870.5 | 9.2 | 0.938 % | -4.7 dB |
| -20 dB | 190.6 | 380.0 | 870.5 | 9.3 | 0.936 % | -4.7 dB |
| -22 dB | **233.9 PASS** | 442.3 PASS | 870.5 | 9.3 | 0.936 % | -4.7 dB |

At -22 dB the binding voice test passes for the first time, midi 72 does not move at all, the
singer's-formant cluster does not move at all, and the mix lines do not move because the mix's choir
notes sit at a median of midi 65 where the taper gives almost nothing. The default stays 0 until the
owner's ear passes the candidate.

## Two workspace resets in one night, recorded because a pattern needs a record

The build's workspace container was rebuilt from scratch twice on 2026-12-16, at about 04:14 and again
at about 05:42 IST. Each time the clone, /downloads and /tmp went with it: the repository, every bundle,
both frames, the reference recording and the throwaway harnesses. The tooling came back intact both
times (node, git, chrome, ffmpeg, python3 with numpy), so the cost was time and re-running, not capability.

**What it cost.** The first reset lost the gate run on 2ca995e and a tilt point that were in flight; both
were re-run and none of their numbers was ever quoted. The second lost the gate run on 601ddef and the
first single-file A/B render. The recovery each time was: main re-sent the newest bundle, its sha256 was
checked against the one in the record before cloning, and the tree was verified by tip, tree hash and
commit count rather than by the bundle's filename.

**What was learned, and it is the same lesson twice.** A bundle is the durable artefact, and a bundle in
/downloads is not durable because /downloads is inside the thing that gets rebuilt. The bundle has to be
attached to a message, which reaches somewhere the reset does not. After the second reset the rule is:
attach the bundle at every commit rather than at every unit close, so the most that can be lost is one
commit of uncommitted work.

**The harness assertion this produced, proven able to fail.** The gate now asserts "the served page is
the tree on disk (no stale asset)", reading the page's own check of every `?v=` in index.html against the
file's hash. Proven rather than assumed: with one comment line appended to css/aurelia.css and no
re-stamp, the page reports `stale asset: aurelia.css?v=a352a1f5b0 says a352a1f5b0, file is 2d5400cd79`
and the assertion goes red; after `git checkout` and `node tools/stamp.js` the same probe reads clean.
That failure mode is not hypothetical - an unstamped CSS edit wrapped #status from one line to two, took
20.4 px out of the card and read as a layout regression.

## The renderer is reproducible across a container rebuild, measured rather than assumed

The A/B pair for the choir candidate was rendered twice, the second time after the workspace container had
been rebuilt from scratch. Same window (30 s of the mix from 30 s), same rate (32 kHz), same path (the
app's own Engine.render):

| render | peak | RMS |
| --- | --- | --- |
| shipped half, first attempt | -5.38 dBFS | -24.57 dBFS |
| shipped half, after the rebuild | -5.38 dBFS | -24.57 dBFS |
| candidate at -22 dB, first attempt | -5.35 dBFS | -24.57 dBFS |
| candidate at -24 dB, after the rebuild | -5.35 dBFS | -24.57 dBFS |

Identical to the hundredth across a machine rebuild. That matters beyond this comparison: without a
reproducible renderer, a difference between shipped and candidate is a difference between two renders as
easily as between two takes, and every A/B in this file would be worth less than it looks. The noise
source is seeded and the note phases are locked to piece time for exactly this reason, and this is the
measurement that confirms the intent holds end to end.

**The gate's port fallback, seen to choose twice.** Two consecutive runs with AURELIA_PORT unset printed
[gate] port 9692 and [gate] port 9450 - neither of them the 9402 default, so the fallback is choosing
rather than defaulting to a constant that replaced a constant. The first run: 103 of 103 assertions
passed, exit 0, with the new "the served page is the tree on disk (no stale asset)" among them.

**What that 103 counts.** It counts assertions executed by the gate's own suite, not properties of the
audio and not behaviours a listener can reach. Several assertions test the same property from more than
one angle (a value read before and after a re-render, a level read on two channels), so the number is
larger than the number of distinct things checked, and it says nothing at all about what the suite does
not cover: the air-band behaviour this file is currently chasing was not one of the 103. Read it as "the
checks the gate knows how to make all passed on this tree", which is what a red run would have been worth
in reverse, and no more.

**The choir air shelf works on a voice and not on the bus, and that is still open.** The candidate's
AURELIA_CHOIR_AIR_TILT was measured through the app's own render at two depths, in-page, with the value
read back inside the same evaluation so a setting that never arrived could not be mistaken for one that
did.

On one voice it works. Whole path, midi 48: air share of the 20 Hz-10 kHz total 0.072% at tilt 0 and
0.001% at -60 dB, air -18.98 dB, presence -2.08 dB, RMS -0.02 dB, presence:air 8.4:1 going to 412:1.
Midi 60 the same: -16.53 dB of air. That is the ladder this file already records, reproduced.

On the real score it does nothing. The same window with real choir events, tilt 0 against -60 dB:
1 note -0.00 dB, 2 notes -0.02 dB, 4 notes -0.03 dB, 12 notes -0.00 dB; the 5 s mix -0.0015 dB; the
30 s mix -0.0035 dB. Not a slice-path artefact: a 5 s render does not respond either, and neither does
the choir bus on its own.

Three explanations were tested and removed.

- **Not the safety stage.** Its own reading on those renders is peakDb -4.61 against a -1 dBFS ceiling,
  trimDb 0, and AURELIA_NOTRIM gives a bit-identical output. A stage applying 0 dB cannot be generating
  a component.
- **Not drive-dependent distortion.** Halving and quartering the velocity leaves the absolute air level
  at 3.91, 3.84 and 3.80 (same units) while RMS falls 0.0256 to 0.0107. A clipper's harmonics scale with
  drive; these do not move.
- **Not the aspiration noise.** AURELIA_NOASP=1 changes nothing: air share 5.9726% against 5.9723%, peak
  identical, absolute air identical to three figures.

What the render does contain is a **velocity-independent transient**. One note: peak 0.2084 at sample
30230 (0.945 s) with exactly 77 samples above 0.1 at both velocity 1.00 and velocity 0.25, while the
body of the note falls 9 dB. A fixed-amplitude transient at a fixed instant is not part of the voice. The
likely cause is in js/engine.js: the body gain ramps to zero at end+0.08 (lines 359-360) while the
sources stop at stopAt+rnd(0,.06) (lines 386-389), so a source can be cut while it is still audible.
Excluding the transient from the analysis (window from 1.1 s) does not restore any response to the tilt:
4.5189% at tilt 0 against 4.5172% at -60 dB. The click is a defect in its own right and it is not the
cause of the null.

**Open, and the next thing to settle:** the shelf demonstrably applies to a synthetic single event and
never to a real score event at 1, 2, 4, 12, 40 or 265 notes. Two differences remain - the shape of the
event and whether choirNote is entered at all, since this file also carries a sample cache and an
instrumentFor path - and the air-share numbers cannot separate them. The discriminator is an instrumented
render that reports whether choirNote was entered for a real midi-48 event and whether the shelf node was
inserted and connected, not another spectral comparison.

**The air shelf's magnitude is a property of the analysis window, and the window was the instrument.**
One event (index 240 of Aurelia.events: t 36 s, dur 1.5 s, vel 0.401, vowel 'u', prevVowel 'a', legato,
syl 'ju', choir B, staff 12, m 7), one render end (2.5 s), the SAME two rendered buffers analysed three
ways and at two FFT sizes. Nothing varies between rows except the analysis window and the FFT.

| analysis window | 2048-sample FFT (64 ms) | 4096-sample FFT (128 ms) |
| --- | --- | --- |
| note span, 0-1.5 s | air -1.83 dB | air -1.95 dB |
| steady part, 0.4-1.5 s | air -6.02 dB | air -6.20 dB |
| whole render, 0-2.5 s | air -1.91 dB | air -2.05 dB |

The FFT size moves the answer by 0.2 dB. The analysis start moves it by 4.2 dB. Every air figure this lane
produced before this table was taken over a window it did not state, which is why the same shelf, the same
event and the same -60 dB of tilt were reported at -5.48 dB, -0.02 dB and -1.66 dB on three successive
runs. The -5.48 dB was not wrong: it was the 0.4 s window, and it is reproduced above at -6.02 / -6.20 dB.

**The mechanism, and it is a defect in the chain order.** Excluding the note's first 0.4 s raises the
shelf's apparent effect about threefold. That is the signature of a correction applied upstream of the
thing it means to correct: in js/engine.js the shelf sits between gOut and body (gOut -> hs -> body -> out),
and the body gain envelope is what creates the note's attack. So the steady state, which passes through the
shelf, falls about 6 dB, and the attack, which is created after it, falls nothing. The mix's air band is
dominated by attacks - measured separately, 17 frames out of 389 carry 97.9% of the air energy - which is
why no tilt depth ever moved the mix.

Consequence for the acceptance criterion: its 0.4-2.4 s window measures the steady state, which is the right
population for "does the tilt work" and the wrong population for "does the mix's air fall". Those are two
questions and they need two windows and two names, not one number.

Established and unaffected by the protocol question: the shelf IS built for real score events (three 5000 Hz
highshelves at exactly -60 dB, read from the rendered graph by patching createBiquadFilter, no engine edit);
the render's sum is linear in the air band (sum of two single-event renders against the render of the pair,
air ratio 1.000x, residual -21.95 dB RMS, all three on one fixed end); there is no limiter, waveshaper or
clamp in the offline path (limiterFor is called only from play()); the safety stage applies 0 dB; the
aspiration noise is not the air (AURELIA_NOASP changes nothing).

**Graph audit: five identical filters are built three times per choir note, and three of them are
provably redundant.** js/engine.js builds each choir note inside a `for (let g = 0; g < 3; g++)` tract-group
loop, and several filters in that loop take coefficients that do not depend on `g` at all:

| node | coefficients | depends on g? |
| --- | --- | --- |
| `rad` highshelf | 1100 Hz, +11 dB | no |
| `lp` lowpass + `lg` | min(520, 2*f0) Hz, gain .12 | no |
| `hp` highpass | 1500 Hz | no |
| `air` bandpass | 3200 Hz, Q .45 | no |
| the tilt shelf `hs` | 5000 Hz, Q .5, gain airTilt*kk | no |
| the five formant resonators | fk = ffT[k] * TRACT[g].s | YES - that is the point of the groups |

The three group outputs are summed at unity into `body` (gOut gain is 1/sqrt(3) in every group), so for
every one of the five identical filters above, H(x1) + H(x2) + H(x3) = H(x1 + x2 + x3): one filter on the
summed signal gives the same output as three on the parts. The tilt shelf, `rad` and `lp` can each be
replaced by one node per note with no change in output. `hp` and `air` are identical filters on three
differently-offset copies of the same noise buffer, so the same identity applies to them as filters, but
they sit upstream of a per-group split (the noise enters each group's formant bank), so deduping those two
needs a routing change and not just a filter move. The five formant resonators must stay per group.

**The condition, stated so nobody reinstates three by accident.** The commutation argument holds only while
the coefficients are identical across groups AND the group outputs are summed at unity. Give the groups
different tilt values, different shelf gains, or a pan law that weights them, and the single shelf becomes
wrong - it would apply one gain where the design wanted three different ones. A single shelf is legitimate
here only because `airTilt` is one global value and `kk` depends on the note's own f0, not on the group.

Not yet measured: the frame-cost difference. The prediction is that it falls; a prediction is not a result.

**What a choir note's filter count actually is, measured.** The count above is a reading of the loop; the
node count that matters is the one the engine builds, so it was measured by patching
`OfflineAudioContext.prototype.createBiquadFilter` and histogramming every filter created during a render of
one real choir event (index 240) at 32 kHz:

| tilt | lowpass | highpass | highshelf | bandpass | total |
| --- | --- | --- | --- | --- | --- |
| 0 dB | 22 | 5 | 3 | 6 | 36 |
| -60 dB | 22 | 5 | 6 | 6 | 39 |

The three added highshelves at -60 dB are the tilt stage, one per tract group, as the graph read says. But
the histogram does NOT decompose into three groups of nine: 5 highpasses and 22 lowpasses are not multiples
of three, so the note's graph is not simply three parallel copies of one group plus the shelf. Any frame-cost
estimate built from the loop structure alone is therefore unproven - the honest statement is that a note
costs 36 filters at tilt 0 and 39 at -60 dB, and redundancy is established for the three tilt highshelves
only (identical coefficients on paths summed at unity), not for the rest.

**The call-site histogram, which is the count that rebuilds.** Grouping the constructed filters by the line
that constructs them, for one real choir event (index 240) at tilt -60 dB, 32 kHz:

| call site | count | what it is | per group? | identical across groups? |
| --- | --- | --- | --- | --- |
| choirNote:292 | 15 | the 5 formant resonators x 3 tract groups | yes | no - that is the point |
| choirNote:297 | 3 | `rad` highshelf, 1100 Hz +11 dB | yes | yes |
| choirNote:301 | 3 | `lp` lowpass, min(520, 2*f0), gain .12 | yes | yes |
| choirNote:305 | 3 | `hp` highpass, 1500 Hz (noise path) | yes | yes, but upstream of the split |
| choirNote:314 | 3 | `air` bandpass, 3200 Hz Q .45 (noise path) | yes | yes, but upstream of the split |
| choirNote:327 | 3 | the tilt shelf, 5000 Hz Q .5 | yes | yes |
| choirNote:422 | 3 | the consonant burst bandpasses, one per micro-stagger | no | no - each burst has its own frequency |
| masterOutput / buildGraph | 6 | the master chain | no | n/a |
| **total** | **39** | | | |

So a note builds 33 filters: 30 in the three-group pattern plus the 3 consonant bursts, and the render adds 6
in the master chain. The type histogram in the previous section is consistent once the types are read as
assigned (22 lowpass = 15 formants + 3 `lp` + 4 in the master chain; 5 highpass = 3 `hp` + 2 in the master
chain) - the apparent non-multiples were master-chain filters, not note structure.

Deduping by moving a filter alone: `rad`, `lp` and the tilt shelf are identical across groups and their paths
are summed at unity, so 9 instances become 3 nodes and a note goes from 33 to 27 filters. `hp` and `air` obey
the same identity but sit upstream of the per-group split, so deduping them is a routing change and is not
proposed here. The tilt shelf is also CONDITIONALLY constructed: it does not exist at all at tilt 0 (3
highshelves at 0 dB against 6 at -60 dB), so tilt-0 identity is trivially true and any chain move must keep the
node conditional or it changes the graph at the default even when the signal is identical.

**Predicted 35 dB, measured 6 dB: the consonant bursts bypass the correction entirely.** The tilt shelf's
own response was used to predict the band attenuation with no audio rendered of the tilted case - a number
derived independently of the measurement it tests. `getFrequencyResponse` on the shelf the engine builds
(highshelf, 5000 Hz, Q .5, gain -60 dB) gives 4000 Hz -25.6 dB, 5000 -30.0, 6000 -33.9, 8000 -40.8,
10000 -47.6. Multiplying that against the tilt-0 spectrum and integrating over the bands this lane measures:

| band | share of band energy | predicted attenuation |
| --- | --- | --- |
| 5-10 kHz | 100.0% | -35.39 dB |
| 5-9 kHz | 91.9% | -35.06 dB |
| 5-6 kHz | 24.6% | -31.80 dB |
| 6-7 kHz | 29.8% | -35.41 dB |
| 7-8 kHz | 22.8% | -38.92 dB |
| 8-9 kHz | 14.7% | -42.21 dB |
| 9-10 kHz | 8.1% | -45.53 dB |

Measured on the same event, the same render end and the same analysis window: -6.02 dB. A 29 dB gap, and it
is a wiring defect, not a filter shape.

`js/engine.js:422-429` builds the section's consonant burst - three micro-staggered noise bursts through a
bandpass at `on.f` with Q `on.q`, the s/sh/f band this file's own comment puts at about 6.5 kHz - and its
last line is `cz.connect(cf); cf.connect(cg); cg.connect(out);`. It connects to the staff bus. Every other
component of a choir note goes `gOut -> hs -> body -> out`; the burst goes around all three, so it passes
through neither the body envelope nor the tilt shelf. The air band is dominated by a component the
correction structurally cannot reach, and that component sits at the centre of the band.

Three consequences follow, and all three were measured before the cause was found: the air concentrates in
the loudest frames (17 of 389 carry 97.9% of it) because the bursts are the transients; no tilt depth ever
moved the mix, because the bursts are unreachable; and the shelf's own 35 dB is real but lands on the voiced
part only, which is the small remainder.

**The lane rule this makes explicit.** In an audio graph the correction must sit between the source of the
defect and the output, and every path that bypasses it is a hole no parameter can fill. This graph has three
such places, found one at a time tonight: the shelf is upstream of the body envelope, so it cannot reach what
the envelope creates; the shelf is conditionally constructed, so at the default it does not exist at all; and
the consonant burst connects downstream of every correction. A `connect()` audit against this rule is the
cheapest structural check in the lane and has not been done.

**The connect() audit: two in-note bypasses, not one.** Every `connect()` in js/engine.js classified against
the rule above - does the path reach `out` (the staff bus) without passing `body`, and is that deliberate?

| line | what it is | bypasses body and the shelf? | verdict |
| --- | --- | --- | --- |
| 265 | `body.connect(out)` | no - this IS the normal path | correct |
| 398 | the AURELIA_TAP hook, `node.connect(ctx.destination)` | yes, then returns | test hook, deliberate |
| 411 | the voiced-onset murmur (syllables in l/m/n/r/v/w): two detuned sines at f0 through a 700 Hz lowpass | YES - `mg.connect(out)` | defect, second instance; out of the air band by construction (700 Hz lowpass) but it skips the note's envelope |
| 429 | the consonant burst, bandpass at ~6.5 kHz | YES - `cg.connect(out)` | defect, the one that owns the air band |
| 563 | `g.connect(out)`, the sampled-instrument path | yes | correct - the tilt is choir-only |
| 725 | the limiter node to destination | n/a | deliberate |
| 785-796 | the master chain and its AURELIA_NOCOMP / FULLBAND / COMPOFF branches | n/a | deliberate |
| 820, 836, 868 | room-tone noise, reverb wet, part pan into `master` | n/a | deliberate |

So the burst is not the only hole of its kind. The murmur at 411 is the same class: a component of the note
that reaches the staff bus without passing the note's envelope or any correction on it. It cannot move the
air band, because a 700 Hz lowpass keeps it out of it, but it does mean a syllable starting on a liquid plays
its onset at a fixed level rather than under the note's dynamics.

**Consequence for the confirm test.** A vowel-initial control must also avoid l/m/n/r/v/w, or the comparison
is burst against murmur and the result is confounded. The clean pair is a syllable that starts on a
consonant with a burst against one that starts on a bare vowel: neither the murmur nor the burst present in
the second.

**The onset burst confirmed as the bypass, by a single-variable test on one event.** Rather than comparing two
different events, the same event (index 240) was rendered twice with only its syllable changed - same pitch,
duration, velocity, part, render end (2.5 s), analysis window and FFT (2048 Hann):

| syllable | steady state 0.4-1.5 s | note span 0-1.5 s |
| --- | --- | --- |
| as written, `ju` (j-burst at 1500 Hz, Q .55) | -6.02 dB | -1.83 dB |
| bare vowel `a` (no burst, no murmur) | -19.05 dB | -18.97 dB |

Removing the onset takes the shelf's effect on the air band from -6 dB to -19 dB, and it removes the gap
between the steady-state and whole-note readings (-19.05 against -18.97). The burst's own centre is 1500 Hz,
outside the band, but its source is broadband noise through a Q .55 bandpass, so it contributes across 5-10
kHz - and it reaches the staff bus without passing the shelf. That is the bypass doing exactly what the
audit predicted, and it is worth 13 dB of the 29 dB gap.

**16 dB of the gap is still unexplained** and the record should not pretend otherwise: -19 dB measured against
-35.4 dB predicted on the bare vowel. The next probe is the shelf's own input: the AURELIA_TAP='out' hook
returns gouts[0], which is the node feeding the shelf, so the input spectrum can be measured directly instead
of using the final output as a proxy.

**Also corrected by this test:** the earlier claim that the note's attack is created downstream of the shelf
and therefore unattenuated does not survive a vowel-initial note, where the steady-state and whole-note
readings agree to 0.08 dB. Whatever the attack contributes to the air band, it is not a general 4 dB.

**The 29 dB gap is now accounted for: 13 dB of onset burst and 12.5 dB of room tone.** Same bare-vowel note,
same render end, same analysis window and FFT, only AURELIA_NOTONE changes:

| room tone | air, tilt 0 | air, tilt -60 | transfer |
| --- | --- | --- | --- |
| on (shipped) | 5.03e-2 | 6.26e-4 | -19.05 dB |
| off | 4.93e-2 | 3.48e-5 | -31.51 dB |

The room tone is `noise -> lowpass 1000 Hz -> gain 0.0052` added at the staff bus (js/engine.js:829-833),
downstream of every per-note correction, at a level that does not depend on the note at all. It is therefore a
floor the tilt cannot go below, and it is worth 12.5 dB of the gap on this event. It is also the explanation
for the velocity-independent absolute air level measured earlier: a fixed floor does not follow the drive.

Accounting for the whole 29 dB gap on this event: -35.4 dB predicted for the filter alone; -31.5 dB with the
room tone off, which is within 4 dB of the prediction; -19.05 dB once the room tone is back; -6.02 dB once the
onset burst is also present. Two structural bypasses and a 4 dB residual, which is not yet explained and is
small enough to be the prediction's proxy spectrum rather than a third path.

**The bypass list is now three, and they are of two different kinds.** Per-note bypasses (the onset burst at
:429, the voiced-onset murmur at :411) skip the note's chain; the room tone bypasses every note because it is
injected at the staff bus. A per-note output node fixes the first kind and does nothing for the second - the
room tone needs to be either inside a note-shaped path or deliberately excluded from the air band's accounting,
and that is a design decision for the parent, not a fix to make.


---

## The per-note output node, and the room tone measured alone (flag `AURELIA_NOTE_OUT`)

The two per-note bypasses found in the connect() audit (the consonant burst at `js/engine.js:429`, the
voiced-onset murmur at `:411`) were not fixed one connect at a time. A per-note node was added and the
staff bus made reachable only through it, so the bypass is not a mistake a later edit can reintroduce by
forgetting a connection: with `AURELIA_NOTE_OUT` on, there is no second edge from a note to the bus to
connect anything to.

The shape, in `buildGraph`: a gain `corrIn` sits after the body envelope. The voiced path, the murmur and
the burst all connect into `corrIn`. The single air shelf is created at `corrIn`, and `corrIn -> out` is
the only edge from that note to the staff bus. When the flag is on the per-group shelf is not created at
all, so the shelf exists exactly once per note and always between the note's last signal and the output.
Default off: the shipped graph is the graph this file has been measuring all night.

**The shipped path is unchanged, and that was measured, not assumed.** Original `js/engine.js` against
the new one with the flag off, same event, same render, tilt -60 dB: max |difference| = 1 LSB at sample
5039 (0.157 s) over 272000 samples (2.5 s at 32000 Hz). Flag off against flag on at tilt 0: max
|difference| = 3.05e-5 (one int16 step) on both syllables, air band identical to four significant
figures. One LSB is the summing order of two gain nodes, which is all the change is allowed to cost.

**What it does at tilt -60 dB** (syllable `ju`, the one that carries a burst, transfer measured as the
tilt-0-to-tilt--60 ratio on the same render):

| syllable | before | after |
| --- | --- | --- |
| `ju` (burst) | -6.02 dB | -20.23 dB |
| `a` (no burst) | -19.05 dB | -19.05 dB |

The burst is now reached by the shelf, 14.2 dB further down than before. The vowel is unchanged, which is
the control: a note that never had a bypass must not move when the bypass is closed. The `a` figure is
still -19.05 dB because it is the room tone, not the note, that sets it (below).

**The room tone, rendered alone.** The parent asked for the tone by itself, note silent, to find out
whether the 12.5 dB was additive. Six renders, one note event (choir, pitch 48, syllable `a`, t=0, dur
1.5 s), render 2.5 s at 32000 Hz, analysis 0.40-1.50 s, FFT 2048 Hann at 75% overlap, air band 5000-10000
Hz as mean bin power:

| render | air | dB re 1 |
| --- | --- | --- |
| tone only, tilt 0 | 6.013e-4 | -32.21 |
| tone only, tilt -60 | 6.013e-4 | -32.21 |
| note only, tilt 0 | 4.932e-2 | -13.07 |
| note only, tilt -60 | 1.403e-5 | -48.53 |
| note+tone, tilt 0 | 5.029e-2 | -12.99 |
| note+tone, tilt -60 | 6.080e-4 | -32.16 |

- The tone is identical at both tilts (0.000 dB): it does not see the note chain, which is what its
  position at the staff bus implies and is now measured rather than inferred from the code.
- Solo, the tone sits **19.14 dB below the note's own air band** at tilt 0, and **16.32 dB above** it at
  tilt -60. That is the whole story of the 12.5 dB: at the shipped setting the floor is far under the
  note; at a deep tilt the note has gone underneath the floor and the floor is what the band reads.
- **The band is additive to within 0.05 dB.** Measured mix against the sum of its two parts: +0.032 dB at
  tilt 0, -0.052 dB at tilt -60. So the 12.5 dB was a power added at the bus, not an interaction, and the
  earlier "12.5 dB of the gap" stands as an addition rather than as a coincidence of levels.
- The note alone moves -35.46 dB from tilt 0 to tilt -60, against the -35.39 dB predicted for the shelf
  before the run: 0.07 dB apart, on a note with no burst in it. The shelf does exactly what the filter
  says it does; everything the real event failed to show was a path around it.

**The ruling, and what it means for the control.** The room tone stays where it is, and this file states
the floor. The consequence is a bound: the tilt's usable range ends where the note's own air falls to the
tone's level, which on this note is 19.14 dB of transfer from the shipped setting. Past that the control
still works, and the band stops reporting it. Any future claim about a deep tilt has to be made on a
tone-free render (`AURELIA_NOTONE`), with the shipped floor stated next to it, or it is a claim about the
room tone.

**Instrument correction, same commit.** `tools/measure/cdp.js` exited 2 - "a previous run leaked them" -
on every clean run whose script killed its own chrome: the exit handler read the process table in the
window between SIGKILL and the reap, and counted the caller's own dying browser as a leak. Three runs in
a row reported a leak while leaving nothing behind. The stray check now waits up to 2 s for a straggler to
go and ignores unreaped zombies, and the signal path uses the same grace. Verified: exit 0, where the same
run exited 2 before. A false environment failure on every run is worse than no check, because it teaches
the reader to skip the one line that would report a real leak.


### The consonant cue across the tilt range, and a prediction of mine that was wrong

The acceptance test the parent set for closing the burst bypass is consonant intelligibility, not the air
number, because the graph has already lost consonants once at a 4.3 kHz corner (11 dB). This is the
measurement of what closing it costs the consonant. Syllable `ju` (affricate burst, then `u`), one note,
1.6 s render at 32000 Hz; 512-sample Hann frames, 5 ms hop; burst = loudest 4.5-9 kHz frame in 0-200 ms;
steady = mean over 400-900 ms; contrast = burst/steady in dB.

**The prediction, written down before the run and wrong in both size and direction:** that at tilt -60 the
burst would fall about 14 dB and the vowel about 35 dB, so the burst-to-vowel contrast would *improve* by
roughly 20 dB. Measured: burst -27.6 dB, vowel -16.0 dB, contrast -11.7 dB.

| tilt | flag | burst 4.5-9k | steady 4.5-9k | contrast | burst 1-4k | steady 1-4k | contrast |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | off | -12.2 | -22.5 | 10.4 | -3.5 | -11.9 | 8.3 |
| 0 | on | -12.2 | -22.5 | 10.4 | -3.5 | -11.9 | 8.3 |
| -12 | off | -12.1 | -25.5 | 13.4 | -3.5 | -11.9 | 8.4 |
| -12 | on | -19.8 | -30.5 | 10.7 | -6.9 | -12.1 | 5.2 |
| -22 | off | -12.1 | -26.1 | 14.0 | -3.5 | -12.0 | 8.4 |
| -22 | on | -24.9 | -35.7 | 10.7 | -7.5 | -12.5 | 5.0 |
| -24 | off | -12.1 | -26.2 | 14.1 | -3.5 | -12.0 | 8.4 |
| -24 | on | -25.9 | -36.5 | 10.6 | -7.7 | -12.6 | 5.0 |
| -36 | off | -12.1 | -26.3 | 14.2 | -3.5 | -12.0 | 8.5 |
| -36 | on | -31.6 | -40.2 | 8.7 | -9.0 | -13.6 | 4.6 |
| -60 | off | -12.1 | -26.3 | 14.2 | -3.5 | -12.1 | 8.6 |
| -60 | on | -39.7 | -42.3 | 2.6 | -14.3 | -16.8 | 2.5 |

Cost of closing the bypass at each tilt (flag on minus flag off, same tilt): burst high band 0.0 dB at
tilt 0, -12.8 dB at -22, -13.8 at -24, -27.6 at -60; high-band consonant contrast -0.0, -3.3, -3.5,
-11.7 dB; mid-band contrast -0.0, -3.4, -3.4, -6.1 dB.

**Why the prediction failed, and it was the same error twice.** I reasoned about the burst and the vowel
and forgot that the bypassed murmur (`:411`) is a noise component that runs through the note, not only at
its onset. In the bypassed build it puts the steady high band 3.8 dB higher at tilt -60 than at tilt 0
(-26.3 against -22.5), which is why the vowel barely moved: most of what the shelf removed from the vowel
was already masked by the room tone, and the murmur was never in the shelf's path to begin with. At tilt
-60 with the flag on, the burst's own post-shelf level lands *at* the room-tone floor (-39.7 against a
floor of -42.3 in this metric), so what the table reads as a 2.6 dB contrast is the floor plus a little
note, not a consonant. The vowel-only syllable `a` is identical between the two builds at tilt -60 for the
same reason: both are reading the tone.

**What this means for the acceptance test.** The criterion holds at the depth the candidate actually
uses. At -22 and -24 dB the consonant keeps a 10.6-10.7 dB high-band contrast and a 5.0 dB mid-band
contrast, against 14.0-14.1 and 8.4 bypassed: the fix costs about 3.5 dB and does not collapse the cue.
The collapse is at -60 dB, where removing the air is the whole point of the setting and where the cue was
being carried by the very noise the tilt is meant to remove. At the shipped tilt of 0 the two builds are
the same render to one LSB, so the criterion there is identity.

The honest caveat: a burst-to-steady ratio in two bands is a proxy for intelligibility, not
intelligibility. It says the cue is still 10.6 dB above the vowel in the band where consonant noise lives
and has not gone under the floor; it does not say the syllable is understood. That is what the ear is for,
and the ear is not mine to take - nor the critic's, because a listening judgement by something that does
not listen is not a check.

**State of the fix, in the words that describe it.** Built, measured, verified inert at the default (one
LSB), and blocked on the one thing that cannot be done while the person is away: his ear. It is not
unfinished work waiting on a parameter; it is work that is complete up to a check only a person can make.
The default stays off until that check happens, and this file records the flip with its numbers when it
does.


### The exit-3 precondition, planted, and the two crashes the plant found

Staleness is now a precondition of the gate rather than one assertion among the others: when the served page
is not this tree the run stops and exits 3, naming the file and both hashes, because every assertion after
that point would be measuring something that is not the tree under test. On the run of 2026-12-16 one
unstamped engine change produced 6 stale failures and 11 layout failures that were all the same omission.

The plant: one byte appended to `js/engine.js` with no re-stamp, then the gate. Result, in 31 s:

```
[gate] PRECONDITION FAILED on 320x800 vocal: stale asset: engine.js?v=53e17f7a30 says 53e17f7a30, file is 415c1da36d
[gate] stopping with exit 3. Nothing after this would be a measurement of this tree. Run tools/stamp.js, then re-run.
```

exit 3, zero assertions run, and the file restored byte-for-byte afterwards (clean tree). The stale message
names the file and both hashes, so a reader does not have to go and find out which side disagrees. Note what
the plant cost: seconds, because the failure it tests happens before the eight-minute suite. A plant should
be as expensive as getting to the thing it tests and no more.

**The plant found two defects in the instrument before it proved the path, and both were mine.** The page
side of the check is a template literal in `tools/measure/gate.js`, so a backslash-n written anywhere inside
it - in a regex, or even in a comment - becomes a real line break in the page's source before the page sees
it. First attempt: the regex `/stale asset:[^\n]*/` reached the page with a literal newline inside the
character class, SyntaxError, and the gate crashed before reporting anything. Second attempt: the explanatory
comment I put next to it contained the same escape, the comment ended at the newline and the next word was
parsed as code, SyntaxError again. Fixed by using indexOf and a slice (no escapes needed) and by moving the
explanation outside the template. Both failures were loud and both were found only because the plant was run
rather than reasoned about - which is the argument for planting a cheap early exit instead of waiting for a
spare full run.

One honest detail: the stale assertion's own FAIL line does not print on this path, because `check()` emits
its lines with the summary at the end and the precondition exits before that. The two precondition lines
carry the same information in one place, so nothing is lost; it is recorded here so nobody reads the absent
FAIL line as an assertion that never existed.


## Feel: the axis with no score, and why the bar cannot be cleared without it

The critic's grade on 5adda4c is runs 9.5, correct 9.5, looks 9.5, works 9.5, honest 9.5 - composite
9.5, minimum 9.5. Those are five axes. Feel is not among them, and the critic's own line says the build is
not at the fleet bar because feel has no passing evidence yet.

**A 9.5 that excludes an axis is not the same object as a 9.5 that includes it.** The bar is 9.5 or better
with no axis below 9, and an unscored axis cannot clear a bar that requires every axis to clear. So this
build is not one measurement away from the bar; it is one measurement away from being able to be judged
against it. That distinction belongs in the record before the numbers arrive, not after.

The absence is real, not merely unrecorded: "feel" appears nowhere in docs/, FEATURE-MAP.md or README.md,
and the gate carries no latency assertion of any kind - its timing work is layout clearance, not response.

**What will be measured**, each as a signed or distributional quantity rather than a single average, because
the direction and the tail are what a person notices:

1. Press play to the first non-zero sample leaving the audio graph, as a difference of AudioContext times.
2. Tap a system to the first sample at the new position, and whether the score re-anchors before or after
   the sound does.
3. The highlight's offset from the audio at a note onset, reported **signed**: a highlight that trails the
   sound and one that leads it are different defects with different fixes.
4. Frame interval during 20 s of scrolling playback, as p50, p95 and max, because one long frame is what a
   player feels and the median hides it.

**Thresholds are perceptual constants, not taste.** Roughly 20 ms is where an audio response starts to read
as sluggish; audio-visual sync tolerates a highlight lagging the sound to about 45 ms and tolerates it
leading further; 16.7 ms is the 60 Hz frame budget. The measurement says how far this build sits from each.
What remains a product choice is only the margin kept against them, and that will be stated as a choice
rather than dressed up as a measurement.

One expectation worth recording before the numbers: the seek path was touched for correctness (the re-anchor
works at the export rate) and never measured for latency, which is how a path ends up correct and slow. If
item 2 is the slow one, it is the cheapest real feel defect in the build and it is fixable without touching
the sound.


### Feel, first pass: two of the four measured, and what the other two need

Measured on this tree, headless Chrome at the default viewport, one 20 s playback from the start of the
Lacrimosa (1289 events, endSec 180), instruments armed in the page before the click:

**Frame interval during playback** (rAF deltas, first five frames discarded, 1197 intervals):

| run | p50 | p95 | p99 | max |
| --- | --- | --- | --- | --- |
| 1 | 16.7 | 17.1 | 17.8 | 26.6 |
| 2 | 16.7 | 16.9 | 17.4 | 35.9 |

Against the 16.7 ms 60 Hz budget: the median sits exactly on it, p95 is within 0.2-0.4 ms of it, and the
whole 20 s contains one long frame (26.6 ms in one run, 35.9 ms in the other). That is one dropped frame in
about 1200, which is the shape a person does not notice; a p95 in the 30s would be a different build.

**Highlight offset at note onsets, signed** (63 highlights; offset = the audio position in ms at the moment
the `hl` class was added, minus the nearest scheduled onset at or before it; negative = the highlight appears
before the audio reaches the note):

| n | min | p05 | p50 | p95 | max | mean |
| --- | --- | --- | --- | --- | --- | --- |
| 63 | -19.9 | -19.9 | -10.6 | +1.8 | +1.8 | -9.2 ms |

So the highlight **leads** the audio by about 10.6 ms at the median, never trails it by more than 1.8 ms, and
never leads by more than 19.9 ms. That is the tolerated direction and well inside the ~45 ms window: the
mechanism is visible in the code, where `syncHighlight` fires a dmap entry at `ms + 20`, so the visual state
changes up to 20 ms before the audio position reaches the note, and frame quantisation takes some of it back.
Leading is what the lookahead was written to do, and the measurement says it does it without overshooting.

Two limits on that number, stated rather than glossed: the onset is matched to the nearest event within
200 ms, and with 1289 events over 180 s the mean gap is 140 ms, so a mis-assignment is possible in principle.
The distribution argues against it - a single tight band from -19.9 to +1.8 ms is what one mechanism looks
like, and random mis-assignment would smear across the whole 200 ms window. And neither instrument has been
planted yet: the frame counter has not been shown to read a deliberate 50 ms stall, and the highlight reader
has not been shown to read a deliberately delayed highlight. Both are cheap and both are owed before either
number is quoted as a pass.

**The other two measurements need an instrument the page does not have.** Play-to-first-sample and
seek-to-first-sample are differences of AudioContext times, and `Engine` exposes `play`, `stop`, `now` and
`isPlaying` but not the context itself: `now()` is a transport position, which is the clock the audio is
scheduled against, not the clock the samples leave on. A number built from `now()` alone would measure when
the transport started, not when sound started, and those differ by the context's base latency and the
output device's own buffer. So the next step is a test hook that exposes the context (`get ctx()` behind a
flag, the same shape as the other test hooks), then the two measurements as specified - and the hook itself
gets planted, because a hook that reports the wrong clock is worse than no hook.


### Feel, first pass: both instruments planted, and the matching window tested rather than argued

The two numbers in the section above are readings until the instrument is shown able to read a planted
version of the thing it measures. Both were planted on this tree, and both read their plant.

**Frame counter, planted with a 50 ms busy-wait injected at frame 300 of the playback loop:**

| run | p50 | p95 | p99 | max |
| --- | --- | --- | --- | --- |
| plain | 16.7 | 16.9 | 17.3 | 33.6 |
| plain, earlier run | 16.7 | 16.9 | 17.4 | 35.9 |
| 50 ms stall injected | 16.7 | 17.0 | 18.0 | **54.5** |

The stall lands in the max at 54.5 ms - the injected 50 ms plus the frame's own 4.5 - and nowhere else,
which is what a single long frame is supposed to look like in this statistic and why p50 and p95 are the
wrong places to look for it.

**Highlight reader, planted by delaying every `hl` class add by 40 ms** (patching `DOMTokenList.prototype.add`
from the harness, so the app is untouched):

| run | min | p50 | p95 | max | mean |
| --- | --- | --- | --- | --- | --- |
| plain | -19.9 | -11.7 | +1.8 | +1.8 | -10.8 |
| every highlight delayed 40 ms | +9.5 | +29.6 | +43.6 | +46.6 | +29.1 |

The median moves by +41.3 ms for a 40 ms injected delay: the reader reads the delay as the delay, and the
signed convention is doing the work - the whole distribution moved positive, from leading to trailing, which
is the distinction the sign exists to preserve.

**The matching window, tested at three widths instead of argued from the shape of the band.** The onset is
matched to the nearest event within a window; if that matching were assigning highlights to distant onsets,
the distribution would change as the window narrowed. It does not:

| window | n | min | p50 | p95 | max | mean |
| --- | --- | --- | --- | --- | --- | --- |
| 200 ms | 63 | -19.9 | -11.7 | +1.8 | +1.8 | -10.8 |
| 100 ms | 63 | -19.9 | -11.7 | +1.8 | +1.8 | -10.8 |
| 60 ms | 63 | -19.9 | -11.7 | +1.8 | +1.8 | -10.8 |

Identical at all three, same n, to the tenth of a millisecond. A narrower window cannot match a distant
onset, so the matching is not what produced the distribution: the offsets are the design's own lead, and the
earlier caveat about mis-assignment is now a result rather than an open worry.

Both numbers are therefore measurements of this tree: the frame loop holds the 60 Hz budget at p95 with one
long frame in 1200, and the highlight leads the audio by 11.7 ms at the median and never trails it by more
than 1.8 ms. The remaining two feel measurements still need the audio clock exposed, as the section above
sets out.


### The clock hook for play and seek latency: why a worklet and where it goes

An AnalyserNode polled once per animation frame resolves to the frame grid, 16.7 ms, which is the same
order as the quantity being measured: against a 20 ms threshold an instrument with 16.7 ms granularity
cannot tell 10 ms from 25 ms, and the number it reports would be the grid rather than the latency. So the
tap is an AudioWorklet, whose per-block timestamp is 128 samples.

**The block duration is 128 divided by the context's own sample rate, and it must be read rather than
assumed.** At 44100 Hz that is 2.9 ms; at 48000 Hz, 2.7 ms; at 32000 Hz it is 4.0 ms. (This section first said 32000 Hz
was "the rate every offline render in this file uses". That is wrong, and the correction belongs here: the
export picks its rate from `isPhone()`, 32000 on a phone and 44100 on a desktop, so neither is the rate
everything uses - see the section below.) Either way it resolves a 20 ms threshold with room to spare, but
the figure quoted alongside a measurement has to be the one the live context reports.

**Where it goes.** `Engine` exposes no context: the surface is loadSet, levelTables, safety, instrumentFor,
vowelOf, play, stop, now, isPlaying, setLevel, render, wav, setAnchor, onEnd, chainReport, lastExport,
limiter, limiterStats and SAMPLE_SETS. The graph's last node before the destination is built inside
`masterOutput(ctx, master, out)`, which returns the compressor; `buildGraph` connects the master into it
and it lands on `ctx.destination`. So the tap is a pass-through worklet inserted between that return value
and the destination, active only behind a flag like the other test hooks in this build, posting each
block's currentTime and peak; the harness records the first block whose peak clears silence.

**The plant.** Inject a known delay into the source path and confirm the hook reports that delay, not a
nearby one: a hook that reports the right clock but the wrong sample passes a sanity check and fails the
only test that matters.

The boundary is graph exit, not the ear. `ctx.outputLatency` is reported only if the context provides it,
and the file will say whether it did.


### The export rate is a decision, and it is already written down

Asked whether the export's rate was decided or inherited, because a preview at one rate and a download at
another would mean the ear check approves a sound the file does not deliver. Checked rather than recalled:

- **It is not a constant, and it is not a default.** `wav()` reads `b.sampleRate`, and the render rate is
  chosen by `isPhone()` (`window.innerWidth < 720`, js/app.js:14): 32000 on a phone, 44100 on a desktop.
  docs/CANARIES.md records the phone file measured from its own header - 32,000 Hz, 16-bit stereo, 186.0000 s,
  23,808,044 bytes, peak -1.00 dBFS - and names the trade in the same paragraph: "Whether that is the right
  trade (memory and render time on a phone against bandwidth) is a decision, not a measurement."
- **The source material has nothing above 16 kHz to lose.** The library in the repo is 80 kbps mono 32 kHz
  MP3 (CANARIES.md), so a 44.1 kHz export would resample rather than restore; the codec's own lowpass sits
  below the 16 kHz Nyquist of the file.
- **The desktop take is already thin at the top.** Measured in CANARIES.md: 12-15 kHz sits 1.3 dB below the
  0-4 kHz band and 15-16 kHz at -15.2 dB. The top octave is 15 dB down before any rate decision is applied.
- **The preview and the file are the same object on the path he judges on.** The live context runs at the
  device rate - 32000 on a phone, 44100 on a desktop - and the phone is the path the critic names as the one
  he judges on (CANARIES.md: "the 32 kHz ceiling - the phone path"). On a phone, preview and download are both
  32 kHz, so approving the preview approves the file. On a desktop they differ by a resample of material that
  has no content in the band the resample would preserve.

So the answer to the question as asked: yes, decided, with the reason recorded and the remaining trade named
as an open decision rather than settled. The one thing that was NOT recorded is the sentence I wrote in the
section above, which treated 32 kHz as universal; it is corrected there.


### The critic's single CSS rule measured at 412: it doubles the mixer, so it does not ship as written

The critic's one smallest change is `input[type=range]{min-height:44px}`, measured by the critic as taking
controls under 44 from 22 to 5. Applied and measured here at 412 wide (Lacrimosa, 13 parts, so 13 part
faders rather than the critic's 16 - a count of controls counts the controls of the score that is loaded):

| state | fader box | row pitch | mixer content height | controls under 44 by box |
| --- | --- | --- | --- | --- |
| as shipped | 16 px | 24 px | 308 px | 17 of 23 |
| `min-height:44px` | 44 px | 52 px | 672 px | 4 of 23 |
| `min-height:44px; margin-block:-14px` | 44 px | 21.4 px | 287 px | 4 of 23 |

So the rule does what it says for the target size - 17 controls under 44 becomes 4 - and costs 364 px of
extra mixer height: the panel goes from 308 to 672, and the screenshots show 13 faders in a 320 px window
before and 6 after. The document height does not change, which is why a page-level measurement misses it:
the mixer is inside a panel with its own scroll, so the growth lands on the panel's content, not the page.

The negative-margin variant restores the row pitch and keeps the 44 px box, but at a 21.4 px pitch a 44 px
box overlaps its neighbours by 22 px on each side: two targets sharing a region is worse than a small one,
because a tap in the overlap goes to whichever element is on top.

**A 44 px target cannot fit a 24 px row.** The row either grows - which is what the rule does, doubling the
panel - or the hit boxes overlap. The design that satisfies both is two columns: 13 faders at 7 rows of 52 px
is 364 px, and each fader keeps a 44 px box with roughly half the row width, which is still a usable level
slider. That is a layout change rather than a rule, and it is the version worth doing; the shipped file is
left as it was, because the rule alone makes the mixer worse for the person who has to hit sixteen of them
while listening.


### Feel items 1 and 2: play and seek latency, measured at graph exit with a worklet clock, then planted

The instrument is in `js/engine.js` behind `AURELIA_CLOCK`: an AudioWorklet pass-through node inserted
between the graph's output and the destination, reporting the first 128-sample block that clears silence
together with the context time at the start of that block. A plant hook, `AURELIA_PATH_DELAY`, inserts a
DelayNode in the source path for exactly the purpose of proving the instrument reads the delay it is given.

**The context this ran in** (read, not assumed): sampleRate 44100 Hz, so a worklet block is **2.9 ms**;
`ctx.outputLatency` **present at 72.0 ms**; `ctx.baseLatency` **null** in this browser. Three runs each,
Lacrimosa from 0, headless Chrome, click issued from the page:

| measurement | run 1 | run 2 | run 3 | click to context | first block at |
| --- | --- | --- | --- | --- | --- |
| press play | 94.2 ms | 93.9 ms | 94.1 ms | 1.0-1.3 ms | 92.9 ms |
| seek to 0.5 while playing | 94.8 ms | 95.0 ms | 94.9 ms | 1.9-2.1 ms | 92.9 ms |

**The plant: 60 ms inserted in the source path.** Press play 152.2 / 151.9 / 152.0 ms, seek 152.9 / 153.0 /
153.0 ms - a shift of **+58.0 ms** on both, so the hook reports the injected delay as that delay and not as a
nearby number. The 2 ms short of 60 is the block quantisation of the first block's start.

**Where the 93 ms comes from, read out of the code rather than guessed.** `play()` schedules the transport at
`t0 = ctx.currentTime + .15 - from`, a 150 ms head start, and the consonant burst of the first note is
scheduled 70 ms before its onset (`mo.start(Math.max(0, t - .07))`). The first sample at graph exit is
therefore the burst, 150 - 70 = 80 ms after the transport was armed, plus block quantisation: 92.9 ms
measured. So the number is not a scheduling defect and not a slow context - the context is created 1-2 ms
after the click - it is the head start the transport reserves.

**Two things follow, and the second is the finding.** Against the ~20 ms at which an audio response starts to
read as sluggish, 93 ms at graph exit is over four times it, and with the browser's own 72 ms of output
latency the ear waits about **165 ms** from press to sound. And the constant that produces it, `.15`, carries
no comment and no recorded reason anywhere in this file: it is the single largest term in the number and
nothing says why it is 150 ms rather than 90.

**A prediction, not a measurement:** the head start cannot go below the burst's own 70 ms pre-roll plus a
block, so a start of 0.09 s should put the first sample roughly 10-20 ms after the click. That is worth
trying on a build where the transport has been checked for dropped scheduling at the shorter horizon, and it
is not something to change on the strength of one afternoon's number.

The boundary is graph exit, not the ear. Everything above is measured at the worklet, and the 72 ms of output
latency is reported beside it rather than folded in, because only one of the two is this build's.


### Correction: the press-to-sound number was the room tone, not the first note

The section above reports 94 ms press-to-sample and 95 ms seek-to-sample. **Those numbers are wrong and this
is the correction.** The clock triggered on the first block whose peak cleared 1e-6, and this graph always has
a noise component: the room tone is added at the staff bus at about -55 dBFS and starts with the context. So
the trigger fired on the tone the moment the graph was connected, and what the 94 ms measured was the time to
build the graph - 33 filters per note, thirteen parts - not the time to the first note.

The evidence, measured rather than argued:

| condition | first block | its peak |
| --- | --- | --- |
| shipped, tone on | 92.9 ms | 1.73e-3 |
| AURELIA_NOTONE=1 | 238 ms | 5e-5 |
| block series, tone on, 90 blocks after the press | tone only from 92.9 to 351 ms | 0.0010-0.0026 throughout |

1.7e-3 is the room tone's own level, and it is present from the first block the graph renders. The
AURELIA_NOTONE run still fires late and at 5e-5, so there is a second always-on noise component as well.

**What survives.** The plant: a 60 ms DelayNode in the source path moved the reading by +58.0 ms on both play
and seek, so the instrument does read a delay in the path and reads it as that delay. What does not survive is
the attribution: 94 ms is a graph-build time, and no press-to-sound figure is quotable from this run.

**What the block data already shows, and it is a second finding.** With AURELIA_HEAD at 0.10 and the samples
warm, the first 350 ms after the press contain the tone and nothing else - the note's arrival is much later
than the 0.10 s head start plus the first event's 13 ms would predict. That is unexplained and it is the next
thing to measure: either the sample sets are being re-decoded on each press, or the scheduling of the first
event is not where this file thinks it is. Until it is measured the head start keeps its shipped value of
0.15 s, and BURST_PREROLL_S + MARGIN_S = 0.10 sits in the code with the gate it needs named beside it.

The instrument now records every block for the first four seconds instead of only the first non-silent one, so
the floor can be measured before the signal is looked for. The trigger belongs above the floor, and choosing
that threshold is the next step rather than a guess made here.


### The re-decode hypothesis is refuted, and the first note's arrival is not reproducible

The question was whether press-to-sound pays for work that should happen once. Counted rather than inferred,
by patching decodeAudioData on both context types before the first press:

| press | decodeAudioData calls (AudioContext / Offline) | toggle() duration | first block above 3x the floor |
| --- | --- | --- | --- |
| cold, head 0.15 | 0 / 0 | 102.9 ms | 307.7 ms |
| warm, head 0.15 | 0 / 0 | 37.6 ms | 313.5 ms |
| warm, head 0.15 again | 0 / 0 | 37.1 ms | 772.1 ms |
| warm, head 0.10 | 0 / 0 | 40.5 ms | 705.3 ms |

**Nothing is re-decoded.** Zero calls on every press, cold or warm, so the sample sets are decoded once and
kept. The graph is still built per press (the toggle takes 37-40 ms warm against 103 ms cold, and play()
creates a new AudioContext each time), but that is not where the press-to-sound time goes.

**The finding is the last two rows.** The same configuration, pressed three times in a row, put the first
sample above the floor at 307.7, 313.5 and then 772.1 ms. The floor is identical every run - 0.001768, the
room tone, which is what makes it usable as a reference - so this is not a threshold artefact: with the same
score, the same head start and the same page, the first audible note arrived either about 310 ms or about
730 ms after the press. That is a 420 ms spread on a warm press, and it is a worse defect than the head start
because no constant can fix it.

Two explanations are on the table and neither is measured yet: the first note is sometimes not scheduled at
all and the detected sound is a later note, or the first note is scheduled but silent because its samples are
not ready on that press. The instrument that tells them apart is the per-block peak series with the scheduled
context time of the first event logged beside it, which is the next thing to build.

What is not in doubt: the head start is a secondary term next to this, and it stays at its shipped 0.15 s.


### The 420 ms spread was the detector, not the audio - and the onset level does vary

The section above reports the first note arriving at 307.7, 313.5, 772.1 and 705.3 ms on identical presses and
calls it a 420 ms non-determinism. Compared waveform to waveform rather than crossing to crossing - the data
was already in hand - it does not hold up as a scheduling fault.

Four warm presses, every block recorded for the first four seconds, first 120 blocks (about 350 ms) compared
pairwise:

| pair | correlation over 120 blocks | worst matched-block ratio |
| --- | --- | --- |
| 1 vs 2 | 0.9844 | 3.04 |
| 1 vs 3 | 0.8752 | 3.58 |
| 1 vs 4 | 0.9420 | 3.47 |
| 2 vs 3 | 0.8678 | 5.25 |
| 2 vs 4 | 0.9250 | 4.83 |
| 3 vs 4 | 0.9433 | 2.48 |

**The first twelve blocks are bit-identical in all four runs** - 0.001729, 0.001768, 0.001077, 0.001846,
0.002060, 0.001917, and so on from 92.9 ms, to six decimal places. That is the room tone, and it is
deterministic. The divergence begins at blocks 80-89, which is where the first note arrives (block 80 is about
325 ms), and the matched-block ratio there reaches 2.5 to 5.25.

So the picture is the third explanation rather than the first two: **the note arrives at the same time on every
press, and its first blocks differ in level by up to a factor of five.** A crossing threshold at three times
the floor then reports wildly different arrival times for a punctual note - which is what the earlier table
shows, and the 705-772 ms rows are the threshold being crossed late, not the note being late.

What that leaves is a different and real defect: an onset whose level varies by up to 5x between presses is an
inconsistent attack, and it is worth finding because a musician hears a first note that sometimes lands soft.
It is not a scheduling bug and it is not the head start. The next instrument is the per-event scheduled time
and level logged beside the block peaks, so the variation can be attributed to the sample start offset, the
envelope, or the level normalisation rather than to the threshold.

The correlation figures are dominated by the tone that fills most of the window, which is why they read
0.87-0.98 rather than lower; the informative numbers are the divergence point and the ratio there.


### Peak against energy, and the onset arrival measured against the tone's own sequence

Two tests the parent named, both on data already recorded, plus the energy term added to the worklet so the
first can be answered at all.

**Peak against energy.** A block peak moves with the phase between overlapping notes; the sum of squares over
the same block does not. Across four presses, first block where the run departs from the first run's own
sequence by more than 2 per cent:

| run vs 1 | peak departs | energy departs |
| --- | --- | --- |
| 2 | block 79, 322.2 ms | block 75, 310.6 ms |
| 3 | block 59, 264.1 ms | block 60, 267.0 ms |
| 4 | block 79, 322.2 ms | block 75, 310.6 ms |

Peak and energy depart at the same block, within one block of each other, in every pair. **So the departure is
real signal arriving, not a phase relationship between notes** - the phase explanation is ruled out for the
departure itself.

**The tone as a reference.** The tone's block sequence is not merely stable, it is reproducible: the first
twelve blocks of every run are identical to six decimal places, which is what makes a departure detectable at
all. Against that reference the note arrives at **310.6, 267.0 and 310.6 ms** on three presses: a spread of
about **44 ms**, not the 420 ms a three-times-the-floor threshold suggested, and not zero either.

**And the blocks diverge hugely once it arrives.** Over blocks 60-120 the worst peak ratio across the four runs
is 58.85 and the worst energy ratio 2049.88. An energy ratio in the thousands at a matched block is not a level
difference - it is the note present in one press and absent in another at that instant, which is what a 44 ms
arrival spread looks like when the onset is steep.

So the corrected statement of the defect: the first note arrives within about 44 ms of a nominal point, not
punctually, and presses that arrive early and late differ by the entire onset. That is smaller and more
tractable than what this file claimed an hour ago, and it is consistent with the head start being 150 ms while
the observed arrival is 267-322 ms: roughly 120-170 ms is unaccounted for between the transport being armed
and the note being heard, and that is the next thing to attribute.


### The arrival figures were measured from a mid-piece resume, so they are the score's note spacing

Found while adding the arming log: play() arms at t0 = ctx.currentTime + headStart - from, where from is the
resume position the transport kept from the last stop. Every press in the arrival measurements was made after
stopping playback part-way through, so from was two to five seconds into the piece and the "first note" being
timed was whatever note comes next in the score, not the piece's first.

The arming log says it directly: fresh contexts reported ctxTimeAtPlay 0.1161 (the graph build) with t0 of
-1.961, -3.480 and -4.993 on three consecutive presses - a negative t0 is a resume position ahead of the
context clock, which only happens when from exceeds the head start.

So the numbers in the two sections above - 267.0, 310.6, 310.6 ms, and the 44 ms spread - are **time from the
press to the next note in the score**, which is 150 ms of head start plus the score's own gap to that note. A
117-172 ms gap between adjacent notes is ordinary at that point in the Lacrimosa. The spread is the rhythm, not
a defect.

What this does not invalidate: the tone's reproducibility, the peak-and-energy agreement, the no-re-decode
count, the toggle timings, and the fact that a fresh context has already been running for about 116 ms by the
time the graph is armed. What it invalidates is every press-to-first-sound figure in this file.

The correct measurement is one press from from = 0 - a fresh load with the first press, or a seek to zero
before pressing - with the arming log beside it. That is the next run's first task, and the reuse comparison
has to be redone the same way: the reused-context rows above (note at null, 3877.7, 5076.5 ms) are the same
confound, since a reused context keeps its clock running and t0 lands further into the future on each press.

The reuse hook (AURELIA_REUSE_CTX, which suspends instead of closing) and the arming log (window.__arm) are
committed as instruments, not as a change to the shipped path.


### Press to first sound, measured from from = 0, with the arming terms logged

The measurement every earlier attempt in this file was missing: the transport starting at the top of the piece,
with window.__arm recorded beside the block series. First sound is the first block whose energy clears four
times the median of the first ten blocks.

| press | first sound | ctxTimeAtPlay | headStart | t0 | first event |
| --- | --- | --- | --- | --- | --- |
| warm, from 0 | **281.5 ms** | 0.1161 | 0.15 | 0.2661 | 0 |
| warm, from 0 (repeat) | **281.5 ms** | 0.1161 | 0.15 | 0.2661 | 0 |
| cold, first press | 328.0 ms | 0.1625 | 0.15 | 0.3125 | 0 |
| cold, first press | 304.8 ms | 0.1393 | 0.15 | 0.2893 | 0 |

**It decomposes cleanly, and every term is measured rather than inferred.** Warm: 116.1 ms is spent inside
play() before the transport is armed at all - context creation plus the graph build - then the 150 ms head
start, so t0 lands at 266.1 ms; the note clears the floor 15.4 ms later. Cold adds 23-46 ms to the part inside
play(), which is the first press's extra work.

Two things follow.

**The 116 ms inside play() is the largest single term and it is not the head start.** It is the same order as
the device negotiation the parent predicted, and it is in the same place; the reuse experiment is what
separates negotiation from graph build, and it is not finished (below).

**The consonant burst is not detected at all.** It is scheduled 70 ms before the note, which would put it at
196 ms, and nothing above four times the floor appears there. That is consistent with the burst being quiet -
its peak was measured at 1.7e-3, the room tone's own level, in an earlier section - so the first thing a
listener hears from this transport is the note body, not its consonant.

**The reuse comparison is inconclusive for a reason worth recording.** With AURELIA_REUSE_CTX the arm log
confirms reuse (reuse: true, ctxTimeAtPlay 2.6471 because the clock keeps running), but the detector reported no
first sound in either run: the floor is computed from the first ten blocks, and a reused context's first blocks
still contain the previous playback's tail, so the reference is polluted and the four-times threshold is
unreachable. The fix is to derive the floor from a known-quiet window of the reused context rather than from its
first blocks - that is the next run's first task, and the fresh-context numbers above stand on their own.


### The consonant burst isolated: it sounds, and my threshold was sitting on top of it

The burst scheduled at t - 0.07 was reported in the section above as never clearing the floor. Isolated in the
offline render instead - one event at t = 0, AURELIA_NOTONE so the tone is out, 1.2 s at 32000 Hz - the first
70 ms of the render is the burst alone, because the note body starts at 70 ms:

| window | peak |
| --- | --- |
| 0-70 ms (burst) | **0.0074** |
| 70-150 ms (body onset) | 0.02386 |
| 150-400 ms (body) | 0.02494 |
| whole note | 0.07278 |

Event: pitch 65, velocity 0.399, choir false (a sampled part, not the choir).

**So the burst sounds, and it is not buried.** 0.0074 is 12.4 dB above the room tone's 0.001768 and 10.2 dB
below the body's first 80 ms - a consonant that is quiet relative to the note, which is what a consonant is.
The earlier claim that it never clears the floor was an instrument artefact: the detector's threshold was four
times the floor, 0.00707, which sits within 5 per cent of the burst's own peak. The burst was not missing; the
threshold was on top of it.

That also disposes of the latency reading that followed from it: the first thing a listener hears from this
transport is the burst, 70 ms before the body, at a level 12 dB above the room tone. The 281.5 ms press-to-first-
sound figure stands, but what arrives at the end of it is the consonant, not the body.

**The lesson is the same one as the tone: a threshold chosen before the signal's level is known will decide the
answer.** Four times the floor was picked to clear the tone; it also cleared the burst, by 5 per cent.


### The instrument now carries the levels it has to separate

`tools/measure/onset.js` is the onset detector as a durable instrument, and its header carries the three
measured levels rather than a round multiple of the floor:

| component | peak | relation |
| --- | --- | --- |
| room tone (always on) | 0.001768 | the floor |
| consonant burst | 0.0074 | 12.4 dB above the floor |
| note body | 0.0249 | 10.5 dB above the burst |

A threshold has to sit between the floor and the burst, and there are 12.4 dB to do it in. The default is the
geometric mean of the two, 0.003617, which is **6.22 dB above the tone and 6.22 dB below the burst**. The
threshold this lane used for four measurements in a row was 4x the floor, 0.007072: 12.04 dB above the tone
and **0.39 dB below the burst**. That is the whole failure in one line, and it is why the burst read as absent.

`detect()` now refuses any threshold that leaves less than 3 dB on either side, so a threshold tuned only for
specificity cannot quietly become a result. Its selftest runs four assertions on synthetic signals and exits
non-zero if any fails:

- tone alone does not fire (6.22 dB of rejection)
- the burst is found on the block where it starts, not on the body
- **the 4x-floor threshold is refused**, naming its 0.39 dB of headroom
- a burst 6 dB quieter than the measured one is still found, because the threshold follows the two levels
  rather than a multiple of one of them

4/4 pass on this tree. The selftest checks the arithmetic of the detector, not the engine: a different score,
sample rate or velocity moves the three levels and they have to be re-measured.


### The 116 ms inside play() does not exist: it was the audio clock's reading, not a duration

Fifth correction of the same root as the first four, and the root is one sentence: a timestamp whose origin was
assumed. `ctxTimeAtPlay` was reported as "116.1 ms inside play()". It is not a duration. It is
`AudioContext.currentTime` at the moment the graph was armed, and that clock does not start at the click.

Measured on this tree, warm press from from=0, two runs, `tools/measure/press-to-sound.js`:

| quantity | run 1 | run 2 |
| --- | --- | --- |
| play() returns (wall) | 37.3 ms | 37.9 ms |
| ctxTimeAtPlay (audio clock) | 116.1 ms | 116.1 ms |
| clock map, ctx = slope x wall + offset | 0.9845 x wall + 77.7 ms | 0.9830 x wall + 78.0 ms |
| first crossing (audio clock) | 281.5 ms | 281.5 ms |
| first crossing mapped to wall | **207.1 ms** | **207.1 ms** |
| arm (note scheduled) in wall | 191.4 ms | 191.4 ms |

The audio clock reads about 78 ms ahead of `performance.now()` and runs about 1.6 per cent slow against it, so
every figure taken straight from a block timestamp is high by that offset. The instrument now samples both
clocks across the window the sound arrives in, fits the line, and maps every block through it.

**So press to first sound from from=0 is 207.1 ms in wall time, not 281.5 ms, reproducible to the tenth.** The
decomposition is 37.9 ms inside `play()` + 150 ms head start + about 16 ms of rise. There is no unexplained
116 ms term to chase: the whole number is accounted for by the head start and the synchronous part of the press.

### And the live first note has no burst in it

The same runs show why the crossing is at the body and not the consonant. Between the arm and the note the block
peaks are the room tone (0.0010 to 0.0024), and the burst's window - scheduled 70 ms before the note, so about
121 ms of wall time - carries nothing above the tone. The offline render of the same event has the burst at
0.0074. So on the live path the burst is either not scheduled or it is being removed, and the 207.1 ms figure
ends on the note body's rise, not on an attack.

This is a different question from the detector and it is now the open one. The measurement that settles it is a
tap at the point the burst is injected compared with the master output, in one run.

### The reuse run cannot answer its own question as built

`AURELIA_REUSE_CTX` was meant to separate device negotiation from graph build. With a reused context the quiet
window before the note is not quiet: 122-124 blocks at a median peak of 0.09-0.12, against a room tone of
0.001768. Suspending a context does not cancel the nodes already scheduled in it, so the previous take's audio
is still queued and plays out before the new note. Both reuse runs were refused by the quiet-window guard, and
the guard is right: a threshold taken from 0.09 cannot separate a burst of 0.0074.

To make the comparison mean anything the held context has to be torn down to the same empty graph state the
fresh path starts from - cancel the scheduled sources, not just suspend the clock. Until then there is nothing
to compare, and the reuse numbers would be the previous take's tail.


### The first note has no consonant, and the 0.0074 was its attack

Two corrections to what the last two sections claim, both found by asking which event the numbers came from.

**The piece's first note carries no syllable.** Aurelia.events[0] is pitch 65, velocity 0.399, a sampled part,
syl null, and so are the next five events; the first event in the score with a consonant is index 57. So the
transport's first sound has no burst in it because the note has none, and the live block series showing nothing
above the tone before the note is correct behaviour, not a defect. The tap-and-compare that was queued to decide
"unscheduled or removed" has nothing to decide on the first note.

**And the 0.0074 that the detector's header called a consonant burst is that note's attack.** Rendered at 32000 Hz
with the note placed at 1.0 s so the window is unambiguous:

| window from the note at 1.0 s | peak |
| --- | --- |
| 0.90-1.00 (the consonant pre-roll) | 0 |
| 1.00-1.01 | 0.0003 |
| 1.01-1.02 | 0.0023 |
| 1.04-1.05 | **0.0074** |
| 1.05-1.06 (peak) | 0.0234 |

No pre-roll at all, and 0.0074 is where the attack passes 40-50 ms in. The label is corrected in
tools/measure/onset.js; the number stays, because it is still the quietest signal the detector has to separate
from the tone. The 207.1 ms press-to-first-sound figure is unaffected and is now simply described correctly:
37.9 ms inside play(), 150 ms of head start, and about 16 ms of the first note's own rise.

### A choir note's pre-roll measures 0.3098 and the burst hook does not touch it

Event 240 is the event of record - syllable 'ju', pitch 48, velocity 0.401, a choir part. Placed at 1.0 s and
binned at 10 ms:

| window | peak, default | peak, AURELIA_BURST=0 |
| --- | --- | --- |
| 0.93-0.94 | 0.0707 | 0.0707 |
| 0.94-0.95 | 0.2824 | 0.2824 |
| 0.95-0.96 | **0.3098** | **0.3095** |
| 0.96-0.97 | 0.0195 | 0.0201 |
| 1.02-1.10 (body) | 0.0532 | 0.0528 |

So there is a 20 ms transient 50-60 ms before the note at 0.3098 - 22 dB above that note's own body - and setting
AURELIA_BURST to 0 changes it by 0.3 per cent. Either the transient is not the consonant burst, or the hook does
not reach the burst it names. Both are real possibilities and neither is measured yet; a flag that a component
does not consume is exactly the failure the lane has hit before. Do not build a threshold on 0.3098 until this is
settled.


### The flag question, answered: AURELIA_BURST is read, and it does not gate the transient

Read the consumer, not the setter. `js/engine.js:472` reads the flag inline in the burst's gain ramp, inside the
consonant branch of `choirNote`, so it is not dead code. But setting it to 0 does not remove the transient, so it
does not control what reaches the output.

The discrimination is by phoneme, at 32000 Hz, one event at 1.0 s, 10 ms bins from 0.90 to 1.04, with
AURELIA_NOTONE:

| event | syllable | branch | default | AURELIA_BURST=0 |
| --- | --- | --- | --- | --- |
| 237 | 'ju', pitch 75, S | burst (hj) | 0.0864 / 0.2489 / 0.2029 | 0.0864 / 0.2489 / 0.2033 |
| 78 | 'sa', pitch 73, S | burst (sczfx) | 0.1933 / 0.2937 / 0.2222 | 0.1933 / 0.2937 / 0.2242 |
| 240 | 'ju', pitch 48, B | burst (hj) | 0.0707 / 0.2824 / 0.3098 | 0.0707 / 0.2824 / 0.3095 |
| 37 | 'La', pitch 69, S | voiced onset | 0.0023 / 0.0098 / 0.0175 (smooth rise to 0.039) | identical |
| 213 | 'vil', pitch 72, S | voiced onset | 0.0028 / 0.0102 / 0.0184 (smooth rise to 0.041) | identical |

So the pre-roll transient belongs to the consonant branch and to nothing else: voiced onsets show only the murmur's
smooth rise. And the hook does not touch any of them.

**The level rules out the burst as the emitter.** For event 240 the burst's gain ramp targets
on.g (0.25 for 'hj') x amp (0.2529) x 0.5 x kg (1) = 0.0316, and even the 's' branch at 0.5 x 0.2529 x 0.5 reaches
only 0.063. The transient is 0.3098. It is five to ten times louder than the component whose branch it lives in.

**What the transient's level does match is the note's own body peak**: amp x 1.15 for a bass part = 0.2908, within
6 per cent of 0.3098. That points at the envelope, not the burst. `body.gain` is a fresh GainNode, whose default
value is 1, and the first automation event is `setValueAtTime(0, t)` at the note time: everything that arrives at
`body` before `t` passes at unity, and at `t` it is cut to zero and ramped back up. **That is a hypothesis, not a
measurement.** The test that settles it is to set the body gain to 0 at construction and re-render the same five
events: if the pre-roll transient goes, the envelope's default was the emitter; if it stays, it is a component
that reaches `out` without passing the envelope at all.

Two hooks are therefore not controls, and both need fixing whichever way the test lands: AURELIA_BURST does not
gate what its branch produces, and the stage taps return early from `choirNote`, so a tap render omits the murmur
and the burst as well as the tapped stage - which is why both taps showed no transient and why the tap result
cannot be read as "downstream of the envelope".

### Separate defect: a choir note without a syllable crashes the voice

Rendering event 240 with `syl: null` throws at `js/engine.js:292`, `const [, bw] = F[part][seq[0]]`, a TypeError on
an undefined vowel-table entry. A choir part is exactly where a syllable can be missing, so this is a path a
listener can reach. It is its own unit, not a footnote to the transient.


### The scaling test: AURELIA_BURST works, and the transient is not the burst

The zero test could not separate "the flag does nothing" from "the burst is too small to see". Scaling it does.
Event 78 ('sa', pitch 73), 32000 Hz, tone off, pre-roll window 0.90-0.98 s, body window 1.00-1.20 s:

| AURELIA_BURST | pre-roll peak | body-window peak |
| --- | --- | --- |
| default (0.5) | 0.2937 | 0.0513 |
| 0 | 0.2937 | 0.0508 |
| 0.25 | 0.2937 | 0.0511 |
| 2 | 0.2937 | 0.0528 |
| 10 | 0.3379 | **0.1949** |

So the flag does gate its branch: at 10 the body window rises from 0.051 to 0.195, which is the burst at 0.0195
per unit of the hook. At the shipped 0.5 the burst contributes about 0.01, which is why a 0.3 per cent change was
all the zero test could show. **The burst is real, it is small, and the 0.2937 transient is something else.**

### What the transient is not, each ruled out by a measurement

| hypothesis | test | result |
| --- | --- | --- |
| the body gain's default of 1 | reading the code | refuted before running: `body.gain.value = 0` at construction, engine.js:295 |
| the envelope attack | `AURELIA_ATTACK` forced to .055 / .1 on events 237, 78, 240, 37 | profiles identical to the shipped value, so not the attack |
| the aspiration noise | `AURELIA_NOASP=1` | identical |
| the master compressor | `AURELIA_NOCOMP=1` | transient present |
| the hall / dry path | `AURELIA_DRY=1` | present (0.3089) |
| the burst | scaling the hook 0 -> 10 | present at 0 and unchanged to 2 |

What is left is bounded: the transient appears only on notes whose syllable reaches `onsetOf` (0.25-0.31 on
'ju' and 'sa', against 0.0175 and a smooth 0.039 rise on 'La' and 'vil'), its start time follows the consonant's
own duration (event 78 with d = .07 starts one 10 ms bin earlier than event 237 with d = .06), and it is not any
of the five components above. The next step is to log every node `choirNote` schedules for one consonant event
with its start time and gain target, rather than testing one hypothesis at a time.

The tap hook is not usable for this: it returns early from `choirNote`, so a tap render omits the murmur and the
burst as well as the tapped stage. That is a hook defect in its own right.


### The graph log: no second connection, the burst gains are provably zeroed, and the transient is still there

`tools/measure/graph-log.js` records every node a render creates, every gain automation, every source start and
every `connect()` edge, by patching the context prototypes from the page. Nothing in the engine is edited.

Event 78 ('sa', pitch 73, vel 0.399, amp 0.2514), one render, 162 nodes, 171 edges, 50 gain automations. The slice
schedules in slice time, piece time plus the 0.14 s pre-roll (HEAD_S = 4480 samples at 32000 Hz), which is why a
first pass filtered on the wrong window and found nothing:

| what | value |
| --- | --- |
| buffer sources starting before the note | buf#154 at 1.070, buf#157 at 1.0647, buf#160 at 1.0784 (piece 0.930 / 0.925 / 0.938) |
| their outgoing edges | one each: buf -> bq -> gain -> gain#9 (the staff bus) |
| their gain targets, shipped | 0.06285, 0.0220, 0.0220 |
| their gain targets, AURELIA_BURST=0 | absent from the automation log: set to zero |
| whole-render peak, shipped | 0.2937 |
| whole-render peak, AURELIA_BURST=0 | **0.2937** |

**The parent's suspect - a second connection from the same source bypassing the gain - is ruled out**: each of the
three sources has exactly one outgoing edge, and the chain from each runs through its own gain into the staff bus.

**And the flag is provably zeroing those gains**, since the three ramps disappear from the automation log when it is
set to 0. So the contradiction is now precise: three sources whose gains are zero, one path each, and a 0.2937
transient at exactly the time they start that does not change when their gains go to zero.

That is not explainable by the graph as recorded, which means the recorder is missing something rather than the
engine being innocent. The next instrument is the one that removes the ambiguity instead of arguing with it: patch
`AudioBufferSourceNode.prototype.start` to skip the three consonant sources entirely (a "no burst sources" render)
and see whether the transient survives. If it goes, the sources are the emitter and the gain log is being read
wrong somewhere; if it stays, the emitter is a node the recorder has not tagged.


### FOUND IT: the consonant's gain node starts at unity, and its first automation lands after the source starts

The graph log gave the two numbers that settle it. For event 78 ('sa', slice time):

| node | value |
| --- | --- |
| the dominant burst source starts | 1.070 |
| its gain's first automation, `setValueAtTime(0, tA - on.d*.4)` | 1.077 |
| the other two sources start | 1.0647 and 1.0784 |

A fresh `GainNode`'s default value is 1, and the first automation on the burst gain lands **7 ms after its source
starts** - 12 ms for the earliest of the three, which is exactly the 20 ms window the transient occupies. So every
consonant leads with 6-20 ms of noise at unity gain, before the automation that is supposed to open it. That is
why the flag made no difference (the head is before the automation, not after it), why the level was the note's
own scale rather than the burst's 0.063, and why the phoneme table separated by branch.

`AURELIA_BURST_ZERO` sets the gain's initial value to 0 so the automation is the only thing that ever opens it.
Measured, 32000 Hz, tone off, head window 0.90-0.985 s, body window 1.00-1.20 s:

| event | shipped head | with AURELIA_BURST_ZERO | head with both the flag and burst=0 |
| --- | --- | --- | --- |
| 78 'sa' pitch 73 | **0.2937** | 0.0166 | 0 |
| 237 'ju' pitch 75 | **0.2489** | 0.0094 | 0 |
| 240 'ju' pitch 48 | **0.3098** | 0.0074 | 0 |

Whole-render peak on event 78: 0.2937 shipped, **0.0427** with the fix - the click was 16.7 dB above everything
else in that render. And with the fix the consonant sits at 0.017 against a body of 0.043, which is what a
consonant is supposed to be: below the note, not 15 dB above it.

**Default OFF.** This changes the sound, and the lane does not change the sound without the user's approval. The
candidate is built, measured and parked with the numbers above.


### The head fix is DEFAULT ON: the click collapses and the burst keeps its designed level

The condition for shipping it was that the burst still reaches its designed level once the ramp has run. Both
numbers, 32000 Hz, tone off, event placed at 1.0 s, burst window 0.930-1.000 s, first ten milliseconds of it
0.930-0.940 s:

| event 78 'sa' | first 10 ms | full burst window | note 1.00-1.20 | whole render |
| --- | --- | --- | --- | --- |
| shipped (gain default 1) | 0.2937 | 0.2937 | 0.0513 | 0.2937 |
| **fixed** | **0.0018** | **0.0166** | 0.0427 | 0.0427 |
| fixed, burst = 0 | 0 | 0 | 0.0422 | 0.0422 |
| fixed, burst = 10 | 0.0359 | 0.3326 | 0.1850 | 0.3326 |

| event 240 'ju' B | first 10 ms | full burst window | note 1.00-1.20 | whole render |
| --- | --- | --- | --- | --- |
| shipped | 0.0707 | 0.3098 | 0.0532 | 0.3098 |
| **fixed** | **0** | **0.0074** | 0.0410 | 0.0410 |
| fixed, burst = 0 | 0 | 0 | 0.0412 | 0.0412 |
| fixed, burst = 10 | 0 | 0.1483 | 0.0640 | 0.1483 |

The first ten milliseconds collapse by 44 dB on event 78 and to zero on event 240. The burst does not disappear:
its own contribution in the full window is 0.0166 and 0.0074 (fixed minus fixed-at-burst-0), and it scales exactly
with the hook - 0.3326 and 0.1483 at twenty times the gain, which is twenty times those numbers to within a
rounding step. So the ramp runs, the burst reaches the level its gain target of 0.063 produces through a bandpass,
and what is removed is the unity-gain head before the ramp starts.

**Default on.** `AURELIA_BURST_ZERO=0` restores the old behaviour for an A/B. Removing an artefact that the node
never intended to emit is a correctness fix; how loud a consonant should be is still an open sound question, and
this change leaves it exactly where it was.

Not re-run since the change: the gate. Its own staleness precondition caught the stale stamp on the first attempt
(engine.js?v=3c67862c05 against file f1847cca26) and stopped with exit 3, which is the guard working; the stamp is
rewritten, and a full gate pass is the next thing to run.


### The choir crash: a vowel outside the formant table, not a missing syllable

I attributed this to `syl: null` and that was wrong. Measured both ways on event 240:

| case | result |
| --- | --- |
| `syl: null` on a choir event | **renders** |
| `vowel: 'zzz'` on the same event | **throws**: "undefined is not iterable (cannot read property Symbol(Symbol.iterator))" |

The mechanism is one line. `vowelSeqOf(syl, prev)` returns `[prev]` when the syllable carries no vowel of its own,
and the caller passes `n.vowel || 'a'` as `prev`. So a vowel value outside the five-entry formant table reaches
`const [, bw] = F[part][seq[0]]` as `undefined` and the destructuring throws. A choir part is exactly where a vowel
field can arrive from a source that does not know the table.

The fix substitutes the neutral vowel at the sequence's source, so no call site can index a missing entry, and does
the same for `fromVowel`. It is inert for valid data, checked on the same four events in the same three windows:

| event | first 10 ms | burst window | note |
| --- | --- | --- | --- |
| 78 'sa' | 0.0018 | 0.0166 | 0.0427 |
| 240 'ju' B | 0 | 0.0074 | 0.0410 |
| 237 'ju' S | 0 | 0.0094 | 0.0475 |
| 37 'La' | 0.0023 | 0.0390 | 0.0320 |

Every number is identical to the same window before the change, so the substitution changes nothing that already
had a valid vowel, and a bad vowel now renders instead of throwing.


### Inertness of the vowel substitution, checked on every event rather than four

Four hand-picked events is a sample. The substitution only ever fires on a value outside {a,e,i,o,u}, so the whole
question is whether any event in the score carries one. Checked on all 1289 events (`tools/measure/vowel-table.js`,
which runs the same extraction the engine runs):

| check | count |
| --- | --- |
| events | 1289 (388 choir, 949 with no syllable) |
| `vowel` outside {a,e,i,o,u} | **0** |
| `fromVowel` outside the table | **0** |
| sequences whose first entry has no formant row | **0** |
| vowel histogram | a 987, e 121, i 80, o 49, u 52 |

Every value in the score is already in the table, so the substitution never fires on this score and the change is
inert for all 1289 events, not for four. What it buys is the case that does not exist in this score today and can
arrive from any new score or data path: a vowel the table does not have, which used to throw.

### The gate's 120 s wall is a defect in the gate, not a fact about the box

A single spec does not finish inside one call, and the attempts record why: three runs killed at 110-116 s produced
no verdict, and a killed run is not a partial pass. A gate that cannot complete inside one call gets skipped under
pressure, which is what happened at the end of this window. Two things follow and are recorded as the plan: all
three specs must produce verdicts for a pass to count, and a missing spec is a fail; and the specs need to fit in
one call each - splitting measurement from rendering, or shrinking the fixture - before the gate is trustworthy as
a per-window check.


### The 1289 arithmetic, corrected: the two counts overlap

388 choir and 949 with no syllable do not add to 1289 because they are not a partition - 48 events are both.
Measured on the score:

| set | count |
| --- | --- |
| total events | 1289 |
| choir parts | 388 |
| no syllable | 949 |
| **both** (choir with no syllable) | **48** |
| choir with a syllable | 340 |
| non-choir with a syllable | 0 |
| 388 + 949 - 48 | 1289 |

So the vowel path is exercised by 340 events and the default-'a' path by 949, and every sampled event in the score
carries no syllable. The histogram still closes at 1289 and remains the reliable set.

### The gate wall is real work, not a hang

A heartbeat every ten seconds, added to `gate.js`, ran unbroken to 110 s before the call was killed:

```
[gate] alive 10s ... [gate] alive 110s
```

The event loop was never blocked, so this is work that takes longer than one call rather than a synchronous wait.
With roughly seven page loads per spec at ~14 s each, of which 12 s is the deliberate engraver wait, the cost is
the page loads. The fix is therefore to do less of them per spec - one load reused across assertions, or a smaller
fixture - not to look for a hang. The earlier ~35 s per spec note does not describe this box any more.


### The gate's opens were a 15 s sleep wearing a condition's name, and the default comes back off

`cdp.open(url, waitMs)` slept `waitMs` in full on every call. Every gate open took exactly 15013 ms because that
was the number passed in, and with two opens per spec plus five scores in the second loop that was the whole wall.

An open now takes a ready expression and returns when the page is actually up, with `waitMs` as the deadline it
always should have been. A view switch likewise waits for the system count to be non-zero and unchanged on two
polls 200 ms apart, with 5000 ms as its deadline. Measured in one run of the 320x800 spec:

| phase | before | after |
| --- | --- | --- |
| page open | 15013 ms | 1646 ms (then 502, 615, 551, 422, 325 ms on the score loop) |
| re-render after the vocal view | 5476 ms | 893 ms |
| re-render after the full view | 7246 ms | 1091 ms |

**And the default comes back off.** The spec still did not finish inside one call, so there is no verdict for it,
and a missing spec is a fail. `AURELIA_BURST_ZERO` is default-off again and the fix waits behind the flag until a
full pass exists. The measurement of the fix stands; what it does not have is a gate.


### The gate's wall was the export block, not the specs - and the specs now pass

With the opens and view switches made conditions, each spec runs in **9.5 s (320x800), 8.7 s (390x844) and 8.8 s
(412x915)**, and the three together with the five-score loop and the open spec fit in **48.6 s** - inside one call,
which is what the gate needed to be something a person runs rather than schedules.

The remaining 110 s was one block: the export assertion clicks #wav and waits for a real 186 s export at a 0.59
render ratio. It is not a spec, so it now has its own half behind --no-export, and the run says which half it
measured so a partial pass cannot read as a full one.

**Verdict on this tree, with the consonant fix DEFAULT ON: 99 of 99 assertions passed, exit 0, environment clean.**
99 is the UI half; the four export assertions are the other half and are not part of this verdict.

| quantity | value |
| --- | --- |
| spec 320x800 | 9530 ms |
| spec 390x844 | 8681 ms |
| spec 412x915 | 8839 ms |
| UI half end to end | 48.6 s |
| assertions passed | 99 of 99 |
| exit | 0, environment clean |

So the consonant head fix ships default-on against a green gate rather than a measurement alone, and the export half
is the next call.


### The export block tested correctness and performance at once; split, the whole gate is one call

Correctness now runs on a short fixture - four-bar, 13.93 s of audio, 1782579 B - inside the same call as the UI
half, and the 186 s render is a performance number printed beside the gate rather than asserted against a wall
clock a slower box would fail. The old fourth assertion (wall < 240 s) was the one that would have failed
intermittently and then been disabled, which is how a gate dies.

**Verdict on this tree, whole correctness gate, one call: 102 of 102 assertions passed, exit 0, environment clean,
49.2 s.**

| half | assertions | time |
| --- | --- | --- |
| UI: three specs, five-score loop, open spec | 99 | ~46 s |
| export correctness on four-bar | 3 | ~3 s |
| **total, one call** | **102** | **49.2 s** |

The 186 s export is now --export-full: it prints wall time and render ratio and adds one assertion that it
finished at all. Its performance number belongs beside the gate, not inside the pass/fail.


### The export assertions now read the delivered file, not the app's account of it

Every number the export block used to assert came from the app: the status line, the saved line, the console
warning. A single arithmetic error inside the app would satisfy both sides of every comparison - a file checked
against itself can never fail. The blob handed to the download is now captured at `URL.createObjectURL` and decoded
from its own bytes: header fields, frame count, duration, peak, RMS and clipped-sample count.

Verdict on the four-bar export, read from the file:

| quantity | value |
| --- | --- |
| bytes | 1792044 |
| format | 2 ch at 32000 Hz, 16 bit |
| frames | 448000 |
| decoded duration | 14.00 s |
| the app's claim | 14 s |
| the score's end + 6 s tail | 8 + 6 = 14 s |
| peak | 0.89124 (-1.00 dBFS) |
| RMS | -17.23 dBFS |
| samples at or above full scale | 0 |

So the three assertions are file-versus-claim, file-versus-score and file-versus-ceiling, and the ceiling is held at
exactly -1.00 dBFS on the delivered samples rather than reported as 0.0 dB of trim in a log line.

**Whole gate: 102 of 102, exit 0, environment clean, 49.3 s, one call.**


### The tap hook now builds the whole note before it redirects

A tap render used to return from choirNote before the murmur and the burst were constructed, so it omitted them -
which meant a tap could not answer a question about the graph, only about the part of the graph it had already
built. That is why the tap showed no transient and could not be read as evidence about where the consonant came
from.

The note is now built in full and every node it connects to the staff bus is recorded as it goes (toBus); the tap
disconnects those afterwards and connects the tapped stage to the destination. Measured on event 78, four renders:

| render | nodes built | sources starting before the note | head 0.930-0.940 | burst window | note |
| --- | --- | --- | --- | --- | --- |
| none | 162 | 3 | 0.0018 | 0.0166 | 0.0427 |
| tap 'out' | 162 | 3 | 0 | 0 | 0.4441 |
| tap 'body' | 162 | 3 | 0 | 0 | 0.1243 |
| tap 'bank' | 162 | 3 | 0 | 0 | 0.3082 |

Identical construction in all four, which is the fix: a tap render now contains the murmur and the burst in the
graph and silences them by disconnection rather than by never building them. The tapped levels are still not
comparable to a normal render for the two upstream taps, because they bypass the envelope by definition - that part
of the old note stands.

### The gate ran twice on the change, and both runs agree

| run | assertions | exit | environment |
| --- | --- | --- | --- |
| 1 | 102 of 102 | 0 | clean |
| 2 | 102 of 102 | 0 | clean |

The two assertion sets are identical line for line after the measured values are stripped. A change that touches
note dispatch is the case where a second identical run is worth more than a wider net, and 49 s a run made it free.


### A reused context no longer plays its previous take, and the node count does not grow with the take

stop() suspends a reused context instead of closing it, and suspending does not cancel what was already scheduled
into it - so the previous take played out before the new note. Measured: a quiet window of 0.09-0.12 against a
0.001768 tone, which the quiet-window guard refused.

The graph is now built through a per-play gate (playGate), and stop() disconnects that gate before suspending, so
everything the take scheduled - reverb tail included - is silenced while the device stays warm, which is the only
thing the reuse comparison was ever trying to isolate.

Node counts per take on a reused context, counted at the context's own factories:

| take | nodes created | ctxTimeAtPlay |
| --- | --- | --- |
| 1 | 82 | 139 ms |
| 2 | 64 | 1115 ms |
| 3 | 64 | 2090 ms |
| 4 | 64 | 3065 ms |
| 5 | 64 | 4040 ms |
| 20 | 82 | 10286 ms |

No growth with the take count: 64 at takes 2 through 5 and 64 at take 20. The two 82s are first-take and
twentieth-take warm-up differences, not a trend; the check that matters - does the count rise with N - is negative.

The reuse press-to-sound figure is not measurable with this instrument, and it now says so. With a reused context
the worklet's first block arrives at or after the note time, so there are zero blocks in the quiet window; the
threshold computed from an empty window is 0 and every block crosses. The zero-floor guard refuses the run instead
of emitting a figure.

### The export is not bit-identical between runs, and the structure comparison could not see it

Two runs of the same gate on the same tree, with the delivered file hashed:

| run | sha256 of the delivered file | peak | RMS |
| --- | --- | --- | --- |
| 1 | 2d7dd0a9900c90f80917a9da8de9d602c31737b732940191412858ab69453e4b | 0.8884 | -17.52 dBFS |
| 2 | 34d339a2110e8f141d8aa05bf49086cfad5eefce1edc4c06fc9934d960e83b46 | 0.88852 | -17.48 dBFS |

The bytes differ, the peak differs by 0.00012 (about 4 int16 steps) and the RMS by 0.04 dB. Both runs pass all 102
assertions and the assertion structure is identical, which is exactly the failure a structure comparison cannot see.
The engine's own comment claims reproducibility "to one int16 step, not bit-for-bit"; the peak difference is four
steps and the RMS difference is larger than quantisation, so the claim needs re-measuring rather than repeating.
Candidate sources, none yet measured: the parallel slice rendering, the per-session noise seeding, and the
limiter's state across slices.


### What the nondeterminism actually is: float rounding, not ordering, seeding or the hall

Two renders of the same four-bar score in the same page, one factor varied at a time:

| configuration | two renders identical? |
| --- | --- |
| default | no |
| AURELIA_SLICES = 1 (no parallel slices) | no |
| one slice and AURELIA_NOASP = 1 | no |
| AURELIA_WET = 0 (no hall) | no |
| AURELIA_NOTONE = 1 | no |

So it is not slice reduction order, not the aspiration noise, not the reverb, not the tone. Math.random is called
zero times during a render, and pinning it changes nothing - the engine captured its own reference at module init,
so that test is blind to it either way.

A bare oscillator through an OfflineAudioContext, rendered twice, is bit-identical: 9d945c13 both times. So the
browser is deterministic for a trivial graph and the nondeterminism comes from the engine's own graph.

Magnitude, from two renders compared sample by sample:

| quantity | value |
| --- | --- |
| rms of the difference | 5.5e-9 |
| rms of the signal | 5.2e-2 |
| ratio | 1.1e-7 (-139 dB) |
| largest single-sample difference | 1.6e-5 |
| samples differing | 62 per cent |
| ratio a/b at six sampled points | 1.00000014, 1.00000011, 1, 0.99999989, 0.99999978, 1.00000012 |

So the difference is float32 rounding, spread across most samples and occasionally larger at transients - not a
gain difference (a constant gain would give the same ratio everywhere) and not a shifted or missing component.

What this means for the claim in the engine. "Reproducible to one int16 step, not bit-for-bit" is the right shape
but the wrong size: at 16-bit the least significant step is 3.05e-5, and the difference reaches 1.6e-5 per sample in
the float render and 1.2e-4 at the peak of the delivered file across two gate runs. A re-export is therefore audibly
identical and not byte-identical, which is the honest sentence, and it means an export cannot be regression-tested
by hash - only by its measured properties, which is what the gate does.


### The export path varies far more across sessions than the render does, and the gate now says which properties are stable

With the export regression turned into measured properties rather than a hash, the first thing it found was that my
float-rounding characterisation was about the wrong object. Direct renders of the same score agree to six decimals.
The delivered export does not agree across sessions:

| where the export was produced | peak | RMS | band energies |
| --- | --- | --- | --- |
| one session, three exports in a row | 0.887878 (all three) | -17.4036 (all three) | identical to 0.0001 dB |
| separate gate runs | 0.80368, 0.887878, 0.88876, 0.89124 | -17.47 to -17.45 dB | up to 0.52 dB apart |

So within a session an export is stable to 0.0001 dB, and across sessions the peak moves by up to 0.9 dB while the
RMS stays within 0.03 dB.

I FIRST READ THAT AS A PHASE RELATIONSHIP, FROM TWO NUMBERS, AND IT IS NOT. Reloading the page between two exports in
one browser turned the question into a mechanism in four measurements:

| probe | result |
| --- | --- |
| two exports, same page load | correlation 1.00000 in all 28 half-second blocks, energy difference 0.00 dB |
| two exports, different page load, same browser process | 23 of 28 blocks below correlation 0.999, per-block energy -1.9 to +1.9 dB |
| the same with `AURELIA_NOSUSP=1`, every event scheduled up front | still 23 of 28 blocks below 0.999, so it is not the suspend scheduling |
| the event list itself, hashed field by field across two loads | 16 of 16 events differ, and in `vel` alone; nothing else moves |

The velocities, e.g. the note at t 2.0 s: 0.59125989 in one load, 0.60218617 in the next. `js/app.js` derives that
jitter as `levelAt(staff, t) * (.95 + u * .08)` with `u` a hash of the note's element id, and its comment says the hash
is "pure, so the same score draws the same velocity in every session". The rendered element ids are not the same in
every session: the same 16 notes carry `v16auv0j w1d9n9bt xgyf46z ...` in one load and `m1dwquc2 n1pjlbbz oxmryop ...`
in the next, and the hash is taken over that id. So `u` is uniform random per load, and the velocity moves up to +-4 per
cent per note per load.

The consequence is not a 4 per cent level change. `pickZone` chooses the recorded layer with `vel > .62`, so a note
whose velocity lands near that boundary plays a different recording in the next load. Measured with
`AURELIA_LOG_NOTES` on both loads: 6 of the 16 notes switched layer class between them, and the layer levels differ by
up to 1.0 (e.g. 0.654 vs 1.657 at the same note). That is the session-to-session crest difference, and it is also why
whole half-second blocks decorrelate instead of shifting.

So the open question is closed as a named defect, not as a mystery: the velocity humanisation is seeded from an
identifier that changes on every page load.

THE FIX, AND THE PREDICTION IT WAS TESTED AGAINST. The identity is now the note's own - staff, measure, onset, pitch -
and the prediction was recorded in the code before the run: seven loads export the same take to the precision two
exports of one page already reach (peak 1e-4 relative, RMS 0.01 dB, every 0.5 s block correlation 1.00000), and a
block below 0.999 would mean the mechanism was not the whole story.

| probe | result |
| --- | --- |
| six loads, stable seed | velocities identical in all six; peak 0.890747, RMS -17.4535 dB in all six; every 0.5 s block correlation 1.000000; block energy 0.0000 dB |
| three loads, `?stablevel=0` (old id hash), the control | velocities differ; block correlation -0.024 and -0.021; block energy 5.15 dB and 3.10 dB apart |

The control is what makes the first row evidence: the flag is the only difference, and switching it off brings the
variation back. Six loads rather than the predicted seven, because the seventh was cut by the command timeout - the
run is one load per export and the limit arrived first.

THE RULE THIS COST: a bound set from the sample it was measured on is not a bound. 0.05 dB came from four sessions
that happened to land within 0.03 dB, which was a description of four sessions and not a limit on the system, and it
failed on the first healthy export after a change. A tolerance states how many samples it came from, and it is widened
to cover the observed spread before it is called a limit.

What the gate asserts, chosen from those measurements rather than for comfort:

| assertion | tolerance | why |
| --- | --- | --- |
| two exports in the same run agree | peak 1e-4 relative, RMS 0.01 dB, frames exact | measured 0.0001 dB and identical peaks within a session |
| the delivered file matches its recorded duration and level | RMS 0.05 dB, frames and duration exact | the bound the stable seed makes possible again; while the jitter moved per load it had to be 0.25 dB |
| peak | within 0.1 dB of the recorded value | with the stable seed six loads give peak 0.890747 and RMS -17.4535 dB in all six, so a 0.1 dB bound catches a 3 dB regression and ignores the float rounding |

HOW THE BASELINE MOVES, WRITTEN DOWN BECAUSE THE EASY PATH IS THE WRONG ONE. Bounds this tight are an asset only
while moving them is deliberate; the path of least resistance when one trips is to widen it, and a widened bound
silently undoes the assertion. So `tools/measure/export-baseline.json` is never written by a run that merely failed:

- a new baseline is recorded with `node tools/measure/gate.js --new-baseline --why "<what changed>"`, and without a
  `--why` the run refuses: measured 2026-12-16, 104 of 105 assertions with `a new export baseline states why it was
  recorded` failing, and the baseline file untouched;
- the reason goes in the file's `history` beside the date, the tip and the commit that justified the move
  (`--mix-commit <sha>`, defaulting to the tip, resolved and refused if it is not a commit in the repository), and the
  numbers it replaced stay in that history rather than being overwritten. A dirty tree is recorded as dirty, because an
  uncommitted measurement is not a change anybody can go back and read;
- the bad-commit refusal is measured too: `--new-baseline --why "test" --mix-commit 0000000` gives 104 of 105 with
  `a new export baseline states why it was recorded, and which commit` failing, and the baseline file untouched;
- THE WRITE ITSELF IS MEASURED, on a copy rather than on the record: `--baseline <copy>` reseeds a scratch copy, so the
  real file is never the first test of its own write path. Measured 2026-12-16: 105 of 105, the copy's history holds
  two entries of eight fields each, the replaced 0.88876 is still in it labelled `pre-history`, the top-level numbers
  match the newest entry, and the real file is byte-identical afterwards (sha256 ac86bdec...a534 before and after);
- and that test found a defect before it could do damage: a reseed over a file written before history was kept would
  have dropped the only record of the numbers it replaced. The replaced numbers are now pushed into the history first,
  which is why the scratch copy shows two entries and not one;

THE RULE THAT TEST PAID FOR: a write path exercised on a copy finds the data-loss defect that the first real run would
have caused. A refusal tells you the write can be stopped; only a successful write on a copy tells you what it does
when it succeeds. So a guard gets both - the refusal measured on the real file, and the write measured on a copy - and
the copy is compared byte for byte against the record afterwards.
- what justifies a move is a deliberate change to the mix or the render path, made and recorded in the same commit.
  An assertion that failed is not a reason to move it: that is the case the assertion exists for;
- whoever makes the change records the new numbers in that commit, and the tolerance does not move with them unless
  a measurement says it must - and then the tolerance states how many samples it came from.

## Press to first sound on a reused context, measured at the output (instrument `tools/measure/reuse-latency.js`)

The worklet-clock instrument has no pre-note window on a reused context: the context is suspended before the press,
so its early blocks are digital silence, and it refuses with `the quiet window is digital silence (floor 0)` -
measured, three runs of three, 2026-12-16. A floor of zero makes every threshold zero and every block a crossing.

So the reuse question got its own instrument, tapping the graph's master with an AnalyserNode and polling it every
4 ms. The sample time is `performance.now()` at the poll, so there is no clock map, no fitted slope and no clock
offset: the figure is wall time. Two costs travel with it - the poll interval (4 ms) and the analyser window
(fftSize 256 = 5.8 ms at 44.1 kHz), so a crossing seen at wall T happened in [T - 5.8, T] and both ends are printed.
The threshold comes from two levels measured on this tree (room tone 0.001768, first attack 0.0074), which
`onset.detect` refuses to place with less than 3 dB on either side; the run's threshold was 0.003617, 6.22 dB over
the tone and 6.22 dB under the attack.

| path | press to first sound, three runs | median |
| --- | --- | --- |
| reused context (`AURELIA_REUSE_CTX=1`) | 193.8, 192.4, 248.5 ms | 193.8 ms |
| fresh context per press (shipped path) | 196.5, 196.8, 196.9 ms | 196.8 ms |

Loudest sample in the first 100 ms of every one of the six runs: 0.000000, so the reuse teardown holds and nothing
from the previous take reaches the output.

**The prediction failed and the conclusion is the opposite of the flag's premise.** I predicted 160-180 ms for the
reused path on the reasoning that reuse removes the context creation and resume inside `play()`. Reuse is worth
3.0 ms, inside the analyser window, and it carries a 1-in-3 tail of +55 ms that the fresh path did not show. On this
box the device negotiation is not where the 200 ms goes: ~195 ms is the 150 ms head start plus the note's rise plus
the scheduling path, and a warm device does not shorten it. The shipped path is right to make a fresh context per
press, and the flag stays a test hook.

The two instruments agree on the fresh path to within their own uncertainty: 196.8 ms at the output against 207.1 ms
from the worklet clock and its fitted map, and that map carried a measured 78 ms clock offset.

## The mixer at a phone width: two columns, with the score's own abbreviations

Thirteen faders in one column at 412 was 13 rows of 20 px - 308 px of scrolling for a control a reader touches once.
The critic's 44 px rule was measured and not shipped (it took the content to 672 px and overlapped hit boxes at a
21.4 px pitch); the two-column layout is the version that fits.

| at 412x915 | before | after |
| --- | --- | --- |
| columns | 1 (284-376 px wide) | 2 x 183 px |
| row height | 20 px | 52 px |
| rows | 13 | 7 |
| mixer height | 308 px | 364 px |
| labels clipped by an ellipsis | 4 of 13 | 0 of 13 |

The labels are the score's own part-abbreviations - Tr., Timp., C. di b., Fg., Trb., Vl. I, Vl. II, Vla., S., A.,
T., B., Vc. Cb. - read from the MusicXML's `part-abbreviation` and keyed by part name, because MEI has no per-part
elements to key by id (measured: `score > part` matches nothing; its score holds one section of measures with
staves). The full name stays in the row for wider widths and in each slider's `aria-label`. Below 380 px the mixer
keeps one column: at 320 a column is 140 px and a slider in it is unusable.

The cost is 56 px of height at 412 for rows a thumb can hit, and the gate is unchanged at 104 of 104.

A note on the reuse tail so it is not rediscovered as new: the +55 ms outlier on the reused context is KNOWN AND NOT
CHASED. It is not absent. If a reuse path is ever promoted for another reason, that tail is the first thing to
explain.

## Page weight, per resource, and why the earlier pair does not reproduce

Measured 2026-12-16 with `performance.getEntriesByType('resource')` and `transferSize`, a fresh browser profile per
width so the cache cannot flatter it, served by python's http.server (which does not compress):

| at | total | requests | engraved pages | SVG markup |
| --- | --- | --- | --- | --- |
| 412x915 | 14,391 KB | 39 | 1 | 943 KB |
| 1280x900 | 14,391 KB | 39 | 1 | 901 KB |

The largest single resource is `lib/verovio-toolkit-wasm.js` at **7,140 KB**, half the payload. On disk it is 7,139 KB
raw and 2,294 KB gzipped (`gzip -6`), and `samples/` holds 10,484 KB of MP3s in total, fetched during load rather
than on first play.

**THE EARLIER PAIR - 5,048 KB at 412 and 8,257 KB at 1280, with verovio-toolkit-wasm at 2,329 KB - IS NOT
REPRODUCED, AND THE TWO NUMBERS WERE COUNTING DIFFERENT THINGS.** 2,329 KB is the gzipped size of the toolkit
(2,294 KB at gzip -6), so that measurement counted compressed transfer; this one counts the uncompressed bytes a
non-compressing server sends. Neither statement said which, which is the whole defect. The 3,209 KB width difference
does not appear at all here: both widths request the same 39 resources, and the engraving is a single page at both
because the renderer runs `breaks: 'none'`, so there is no width-dependent resource to find.

What that means for deferral, which was the question: the toolkit cannot be deferred past first engraving because it
IS the engraver. The samples can be, and are not - they are fetched at load today, before anything is pressed.

## The mixer rows are keyed by staff, not by name

The abbreviation lookup is keyed by part name (MEI has no per-part elements). The rows and the gains are not: measured
on lacrimosa, 13 rows for 13 parts with staffs 1-13, and three sliders fired in the page produced three
`Engine.setLevel` calls with three distinct staff targets and their own values - `[["1",0.4],["2",0.9],["13",0.1]]`.
So a score that repeats a part name, as cori spezzati does, gets one slider per staff and one gain each; the duplicate
name only means two rows share an abbreviation, which is the correct abbreviation for both.

## What the page fetches before any gesture, and the cold press it has to answer

The deferral unit starts from a measured baseline rather than a plan. `tools/measure/sample-load.js` loads the page in
a fresh browser profile, settles it, reads the resource entries before anything is clicked, and then presses play and
measures to the first sound at the output with the analyser tap.

| arm | requests before any gesture | raw bytes | of which samples | first sound after the first press |
| --- | --- | --- | --- | --- |
| load (today) | 38 | 14,386 KB | 27 fetches, 6,570 KB | 324.2 ms (318.4-324.2) |

Two things that matter for the work ahead. The 324.2 ms is a COLD press; the 196.8 ms figure from the reuse unit was
a warm one, measured after a prior play in the same page, so the two are not a discrepancy and are not comparable.
And the samples are fetched at load, 6,570 KB of them in 27 requests, which is the cost a deferral would move to the
first press - where the number above is what it must not make worse.

The deferral itself is not built. Its conditions, from the parent: the score engraves and is readable with no audio,
the press gives a visible loading state within a frame or two, and the samples prefetch once the page is idle after
engraving so most readers never see the wait. A deferral measured only in bytes and not in whether the feature still
works is half a result, so both arms get this instrument and the deferred arm has to play on the first press.

### The deferral instrument has three arms, a frame count and a refusal

Refined after the first baseline, before the deferral is built:

- **Three arms, not two**: `--arm load`, `--arm defer` (?lazysamples=1), `--arm defer-prefetch`
  (?lazysamples=1&prefetch=1). The third is what most readers will experience, so a two-arm comparison would report
  the cost of the worst case and call it the deferral's cost.
- **The loading state is counted in frames**, not asserted to exist: the instrument records the first frame after the
  press whose status text differs from the text at press time, with its frame index and wall time. A loading state
  that appears after 400 ms is not saving the cold press, it is narrating it. The load arm reports "no loading state
  painted", which is correct for today's build.
- **A flag nothing consumes is not an arm.** Measured: `--arm defer` today REFUSES - "the page still fetched 27
  sample requests (6570 KB) before any gesture, so this arm is not deferred - the flag is not consumed" - and exits
  non-zero. The deferred arm cannot be reported until the page actually defers.
- **The ceiling is per score, measured**: 6,570 KB of samples fetched for lacrimosa, not the 10,484 KB the `samples/`
  directory holds, because this score only pulls the instruments it uses. A directory listing is not a transfer; a
  score with a full orchestra will have a different ceiling.
- **The cold press has a spread and one number is not the bar**: two runs of the load arm measured 324.2 ms and
  251.8 ms to the first sound. The deferral's bar is therefore "not worse than the load arm measured in the same
  session", with both arms run back to back, not a single figure carried between sessions.

## The sample deferral, built and measured (flag `?lazysamples=1`, `&prefetch=1`)

`?lazysamples=1` stops the eager load at the end of `loadSource`; the press already awaits `ensureSamples` and sets the
status line synchronously, so the loading state paints on the next frame. `&prefetch=1` schedules the same load with
`requestIdleCallback` after the engraving instead, so the samples arrive before anyone presses.

Measured with `tools/measure/sample-load.js`, ABBA pairs, fresh profile per arm, raw bytes, lacrimosa at 412x915:

| arm | requests / KB before any gesture | samples before gesture | loading state | first sound after the press | per-pair difference vs load |
| --- | --- | --- | --- | --- | --- |
| load (today) | 37-38 / 14,389 | 27 fetches, 6,570 KB | none | 228.9, 251.6, 251.7, 275.7 ms | - |
| `defer` | **10 / 7,818** | **0** | **frame 1 (0.7-0.9 ms)** | 792.1, 815.4 ms | **+586.5 ms** (2 pairs: +516.4, +586.5) |
| `defer-prefetch` | 37 / 14,389 | 27, first request at 1,068 ms page time against an engraving done at 742 ms | none | 222.6, 229.8 ms | **-21.8 ms** (2 pairs: -29.1, -21.8) |

What that says, and what it does not:

- The plain deferral does what it claims for the load: 6,570 KB of samples leave the critical path and the loading
  state appears on the **first frame**, 0.7-0.9 ms after the press. The cost lands exactly where the deferral puts it:
  **+586.5 ms** to the first sound, because the press now waits for 6.5 MB.
- The prefetch arm costs nothing at the press (-21.8 ms, both pairs negative, spread 7.3 ms) and its samples start
  arriving 326 ms after the engraving is done. It is the arm most readers would get.
- **This box cannot show the benefit the deferral is for.** Every byte comes from localhost in milliseconds; 6,570 KB
  costs about 600 ms to fetch and decode here, and on a slow link the same deferral is worth seconds. What is measured
  here is the cost side, honestly, plus the fact that the loading state is immediate and the prefetch arm is free.

Two measurement defects found by building it, both fixed:

- `page.open()` waits for the document to be `complete`, which includes every resource the page is fetching, so the
  first CDP evaluate returned at 15,030 ms for a page engraved at 1,192 ms. The instrument now reads the engraving
  time from a page hook, `window.__aureliaEngravedAt`, set at the end of `extract()`.
- The "flag is not consumed" refusal was right for the plain arm and wrong for the prefetch arm, which is *supposed*
  to fetch before a gesture. The guard is now arm-specific, and for the prefetch arm it checks that the first sample
  request starts after the engraving and reports both times.

## Sample loading under a throttle: fix the duplicate fetch, keep both flags off

2026-12-16, Lacrimosa, 412 x 915 headless Chrome, Python http.server (identity transfer), CDP 625,000 B/s down,
312,500 B/s up, 150 ms emulated latency. The harness targets Play 2.5 s after the score-ready proxy (second
animation frame after inserting the engraved SVG and building the mixer). It samples the master tap, not the
speaker: 44.1 kHz, 256 time-domain samples (5.8 ms), nominal 4 ms polls, 1 s from tap attachment. The status
measurement is a DOM observation at a frame callback, not a screenshot or compositor timing. These timings apply
only to this read-before-Play interval and this throttle, not to faster or slower readers or other networks.

### Independent correctness unit: concurrent callers share a pending sample set

The eager and idle-prefetch arms each requested 48 sample-directory files in the initial trials, but only 27
were unique. Plain defer requested 27 of 27 unique. HTTP access logs show exactly these seven instrument stems
were fetched twice: `clarinet`, `bassoon`, `trombone`, `violins`, `violas`, `cellos`, `basses`. For each stem,
all three files were duplicated: `<stem>.mp3`, `<stem>.json` and `<stem>.levels.json`: 21 extra requests.

`loadSet()` previously cached only completed sets. Pressing Play during eager load started another
fetch/decode/table-check for an in-flight set. It now shares one pending promise per instrument and drops the
pending entry on settlement, so failures can be retried. After the fix, six runs with overlapping background and Play loads and two plain-defer runs fetched the same
27 URLs and body sizes, once each. The harness refuses to print a paired verdict when a manifest differs or has duplicate URLs.

Default eager first sound before the fix: 18.980 s and 18.939 s after Play in two runs. After the fix:
11.722, 11.777, 11.774 and 11.757 s in four runs, all at this throttle and Play timing. The observed separation
is about 7.2 s in this fixture, not a general network speed claim or a paired release comparison. The initial
plain-defer figure looked faster only while the eager arm was doing duplicate work.

### Policy unit: do not promote either test hook

After equalizing the sample manifest, two fresh-browser pairs per policy, order reversed across the two pairs:

| candidate minus eager | first sound after Play, paired deltas | score-ready proxy, paired deltas |
| --- | --- | --- |
| Plain defer | +2,594.6 and +2,558.6 ms (median +2,576.6; range 36.0 ms) | +476.3 and -520.9 ms |
| Idle prefetch | +21.0 and +19.7 ms | -554.5 and +457.9 ms |

The pure deferred arm had zero completed sample requests by Play. Its loading status was observed in frame 1
(0.9 and 1.4 ms), then stayed active for 14.044 and 14.067 s. Eager and idle-prefetch each had completed seven
sample-directory requests (848 KiB uncompressed with transfer overhead, rounded) before Play. Ready differences
flipped sign with arm order, so these pairs do not establish a score-ready gain. There is no measured improvement
that justifies idle prefetch as default, and plain defer added about 2.6 s to first sound under this protocol.
Both flags remain test hooks, off by default. Keep the in-flight request fix, independent of the policy.

### Recovery procedure: fetch the one ref

Prefer the verified bundle. If authorized recovery requires a fetch, identify the exact lane ref first; if it
is unknown, list the source heads read-only before choosing. Fetch only that head into a single local incoming
ref, with no wildcard and no tags. Verify the full commit and tree against the last handoff before using it,
and list bundle heads before delivery. A wildcard fetch during recovery imported 111 backup refs: `--all`
then produced a 22,555,637-byte bundle; retaining only the lane ref reduced it to 13,791,593 bytes, with the
same lane tip and tree. Stop the over-fetch at recovery rather than counting on the attachment limit to catch it.
No credentialed recovery was needed for this check.

### Sample dedupe on a score switch while playing

The unthrottled probes did not expose the duplicate requests. Throttling left the eager sample load in progress at
Play long enough to reproduce the race. That is why the measured time gap belongs to the tested protocol; it does
not say that a localhost test designed to force overlap could never catch duplicate requests.

A second repro used the same Lacrimosa throttle (5 Mbps down, 2.5 Mbps up, 150 ms CDP latency at 412 x 915): start
Four bars, confirm it is playing, switch the score picker to Lacrimosa, confirm the old playback stops, then press
Play while the new score is still tuning clarinet, 2 of 9 sets. Play was targeted 2.5 s after the new score-ready
observation. Resource Timing and Python HTTP GETs from the Lacrimosa score request agree: **42 requests for 24
unique sample URLs before the fix (`960450b`); 24 for 24 with the fix (`eaf45fa`)**. The violin MP3, zones JSON and
levels JSON were already loaded by Four bars. Basses, bassoon, cellos, clarinet, trombone and violas each fetched
all three of those instrument-specific files twice before the fix. Both arms started the new score on that first
post-switch press. This probe measures request counts, not time to first sound.

## Mixer canary: two identical part names, two real gain targets

2026-12-16. `node tools/measure/mixer-duplicate.js` uses the file input to open `test/fixtures/duplicate-violin.musicxml`.
The two parts intentionally share both the full name and the abbreviation. At 412 x 915, the open mixer shows two
unclipped `Vl. I` labels and a slider beside each; both sliders retain `Violino I` as their accessible name. This
fixture tests routing, not whether two identical names distinguish the sections for a reader.

The probe watches actual `AudioParam.setTargetAtTime` receivers on a playing graph, not only `Engine.setLevel` calls.
The two staves (1 and 2) both contain events. Moving the first and second sliders to 40 and 90 produced exactly two
updates to distinct parameters (0.4 and 0.9). A second-only move to 20 produced one update to the same second
parameter; the first part remained at 0.4. The negative control forced both handlers to address staff 1, and both
updates then hit the same receiver. The distinct receiver check separates the good path from a collapsed one.
No app or mixing behavior changed.

## WAV from the first screen, without opening the accordion

2026-12-16. The transport uses a download arrow and tray with the accessible name `Download WAV`. It invokes the
same guarded export as the existing accordion control, which stays unchanged. The two buttons share the busy
state, so a second click cannot start a concurrent export. The icon keeps a 44 x 44 CSS px target in the existing
transport row, without adding a row or removing score space.

| Lacrimosa viewport at rest, no scroll | shortcut rect (left, top, right, bottom) in CSS px | seek width before -> after |
| --- | --- | --- |
| 390 x 844 | 330, 786, 374, 830 | 212.4 -> 166.4 px |
| 412 x 915 | 352, 857, 396, 901 | 234.4 -> 188.4 px |
| 320 x 568 | 260, 510, 304, 554 | 142.4 -> 96.4 px |

All three were measured with the accordion closed. The gate requires the rect to be inside the actual first
viewport and the button to own its center hit. The card, first system, accordion and transport rectangles matched
exactly in a same-browser before/after comparison against `90be44d` at all three viewports; the seek stays 44 px tall.
The 390 viewport frame taken after tuning shows the icon at the bottom right, on the same row as Play and the time.

A Chromium input click on the transport shortcut at 390 x 844 delivered `Four-bars---Aurelia.wav` to the browser's
scratch download directory without opening the accordion. The actual file decoded to 448,000 frames at 32,000 Hz,
14.00 s including the tail, 1,792,044 bytes. The gate also exercised both entry points and their decoded duration and
level agreed under the existing tolerance. No changes to the score or accordion were needed.

## Geometry checks measure the rendered lines and the scroll affordance

The legacy suite's geometry values came from `16924fa`: card client widths 282/374 px at 320/412 px, vocal first
systems 236/237 px tall, full 439/440 px. `e539407` deliberately changed the scale for the design hold; `14fc35f`
records the later 334.8 px vocal and 524.2/524.3 px full geometry. `6491c73` removed 2 px of unintended details
padding on each side of the score wrapper. The widths became 286/378 px. All were reproduced from archived trees
in the same browser; vocal/full now reflow from 28/15 systems at 320 to 15/10 at 412. Equal system heights are
not loss of width response. Existing checks measured the full staff group bounding box divided by four, not the
spacing between the five ruled lines. The page was not changed to recover historical measurements.

The page check now measures the rendered lines and applies the existing 6.4 arcmin legibility floor at the 35 cm
hold. Actual line spacing passes in both views at 320 x 800 and 412 x 915. A negative arm deliberately draws the
full score at smaller scale: all five rules are still found, but the actual 3.60 px gap (5.73 arcmin) fails the
same predicate. The main gate compares absolute system and visible card bottom coordinates, accounting for the
system's inset rather than subtracting its height from the card height. Fade is an affordance, not a clipping line.

At 320 x 800 Lacrimosa full, 6,735 CSS px of scroll remain; two rules enter the fade and the chevron is visible
with it. The first system bottom was y=638.2, inside the card and past the fade top at y=631.1. Four bars at
412 x 915 has scrollHeight equal to clientHeight: its single system is inside the card and both fade and chevron
are absent. Lacrimosa vocal at that width is not a no-overflow fixture because it has 15 systems. The paired
check exercises both cases, and frames were inspected on both arms.

After adding the transport WAV shortcut, this harness-only change leaves the earlier deployed-surface candidate
unchanged. `node test/run-all.mjs` ran all nine files: 76 pass, 0 fail, and one UNRUN (loudness anchor spread
needs two takes). The separate main gate passes 105 of 105 including the first-screen download assertion.

## The mixer names the relationship and points at the staff

Two parts can carry the same name, and the mixer used to give both rows the same accessible name: a reader
choosing which line to quiet had to guess, or listen. The fix is a relationship word, not a count, and only where
two parts actually share a name. Two parts get "upper staff" and "lower staff"; three or more get "staff 2 of 3".
The visible short label at phone widths carries the same cue as a position, "Vl. I · 1/2", because an Arabic digit
straight after a Roman numeral ("Vl. I 1") reads as a second violin rather than a position. A row whose label
carries that cue is allowed to size its label to it: measured at 390 the short label is a 53 px box holding 53 px
of text with a 107 px slider, and at 320 the one-column row shows the full "Violino I · upper staff" in 125 px
instead of truncating it by 6 px.

The label alone cannot carry which line is which, so the row and the staff are linked in both directions. Focusing
or touching a slider outlines that staff in the wine accent; tapping a staff selects its row and opens the mixer.
No colour key and no new hue: the same accent the playing notes already use. The staff's own ruled lines are
stroked 1.5 px, which was measured on pixels at 390, 412 and 320 with the row underline under the selected row.

THE LINK IS BUILT FROM NOTE IDENTITY, NOT FROM POSITION OR LABEL. The display import reorders parts, the vocal
view drops most of them, and a reduction renames one, so neither the staff index nor the name survives the trip.
For a score whose part names collide, the app fills missing MusicXML note ids on a copy before loading, keeps the
authored ids it finds, and maps each rendered staff to the one source part whose notes it contains. A staff whose
notes come from two source parts (a combined staff), whose notes the renderer cannot identify, or whose source
part is drawn on two staves gets no link at all: no cue is better than a cue pointing at the wrong line. Verified
by loading a marker fixture whose notes carry explicit ids: the ids arrived intact on the SVG note groups, with
Verovio's generated staff ids around them.

The staff's hit area is a transparent rectangle over the staff's own box, not `pointer-events: bounding-box`.
Safari does not implement that value, so there the property is dropped and the whole affordance would silently go
with it. The rectangle is painted first, so a note under the pointer still wins the hit and still seeks.

Both arms are asserted in the suite and in `tools/measure/mixer-duplicate.js`: two identically named parts produce
distinct names, a staff link in both directions and two independent live gain parameters (with a plant that
collapses both sliders onto one staff rejected by the same distinction check); two differently named parts produce
no suffix, no link, and no selection on focus. The Lacrimosa's thirteen staff labels are all distinct, so the
shipped score's mixer is unchanged: same names, same 58 px short boxes, no staff link, nothing new to read.

## A stroke that was 4 per cent of a pixel still painted a box

The staff hit rectangle is invisible by intent: `fill: transparent`, no stroke. It carried `stroke="none"` as a
presentation attribute and, later, a class rule that also said `stroke: none`. Both measured `rgb(34, 30, 26)` at
1 px. Verovio injects its own stylesheet carrying `#id ellipse, path, polygon, polyline, rect { stroke:
currentcolor }`, specificity (1,0,1), which beats any class rule however specific, and a presentation attribute
loses to every CSS rule there is. So the rectangle drew a hairline box around the selected staff: invisible to
every DOM assertion, obvious in a frame. Only an inline style wins, and `vector-effect` is stated as `none` on the
element rather than inherited, so nobody has to establish what it computes to before reasoning about the stroke.

THE ARITHMETIC THAT HID IT, USED TWICE. The card draws the score at about 43.5 user units per CSS px, so a 1-unit
stroke is 0.023 CSS px, which is 0.047 device px at DPR 2. The first reading called that invisible and dismissed
the rectangle as the cause. The second reading used the same figure to argue the box must be something else. Both
were wrong in the same way: 0.047 px of ink over a perimeter of about 276 device px still lays down ink on every
one of those pixels, and a sub-pixel stroke is faint, not absent.

MEASURED, SAME DOCUMENT, SAME SCROLL, ONLY THE RECTANGLES REMOVED. Before the fix, deleting the four rectangles
changed 643 pixels, all inside the staff area: two box outlines at about 1 device px. After the inline style, the
same removal changes 0 pixels, so the rectangles are now invisible and still hit-testable. A control that removed
the whole style attribute instead changed 9,377 pixels and painted a solid ink rectangle, because that attribute
was also what protected the transparent fill: a control can create the defect it is looking for.

The feature-on/feature-off control, from a pipeline that cannot re-rasterise, agrees: the duplicate fixture first
paints 4 links, 4 rectangles and the names "Violino I · upper staff" / "Violino I · lower staff"; the same music
with the second part renamed first paints 0 links, 0 rectangles and the names "Violino I" / "Violino II", with
6,244 pixels different between the two first paints, confined to the staff area. The box exists only when staves
are linked.


## The choir air tilt has a handle now, and the export path carries it without moving the sound

`window.AURELIA_CHOIR_AIR_TILT` was behaviour with no handle: the voice builder reads it once per voice, so nothing
on the page could set it and nothing outside the page could read what it was set to. It now has a slider in "What
you are hearing" (0 to -30 dB, default 0, the shipped sound), a readout beside it, a `data-choir-air-tilt`
attribute on the document, and `Aurelia.choirAirTilt` as a getter and setter. The exported file is NAMED with the
setting whenever it is not 0 dB, so the value travels with the audio instead of living only in the page.

Measured on this tree, Lacrimosa, 390 x 844, 32 kHz, 12-18 s window, through `Engine.render` - the path the
download uses, not the live graph:

| setting | high shelves built in the render | RMS |
| --- | --- | --- |
| 0 dB | 33 | -32.398 dB |
| -24 dB | 66 | -32.391 dB |
| 0 dB again | 33 | -32.398 dB |
| -24 dB again | 66 | -32.391 dB |

So the flag does reach the export path: one extra high shelf per choir voice group, 33 more than at 0 dB, and the
count returns exactly when the setting returns. The AUDIO barely moves: 0.007 dB RMS between the two settings, on
renders that repeat to the thousandth within a setting. That is consistent with what this file already records
about the shelf doing nothing on the real score, and it is the plain answer to "what happens to the flag when the
audio leaves the page": it is carried, and it does not change what you hear.

THE WARM-UP THAT NEARLY BECAME A RESULT. The first measurement of this pair read air share 0.2606 per cent at 0 dB
against 0.8773 per cent at -24 dB - a cut raising the air band by 5.27 dB and the RMS by 1.9 dB, which is the wrong
sign for a shelf and was too large to be one. It was the first render in the page. Rendering 0, -24, 0, -24 in one
session shows the first render 2.26 dB below every later one regardless of the flag (-34.651 against -32.391), so
any A/B whose first arm is the first render in a page measures the warm-up. The result above uses renders 2-4.


## The lookahead was 80 ms of the press-to-sound and it is now 30

Press-to-first-sound at 320 x 568 decomposed into this box's audio stack (baseLatency 23 ms plus outputLatency
72 ms, so 95 ms the page cannot touch) and the app's own lookahead before the transport lets the first note sound.
The lookahead was SHIPPED_HEAD_S 0.15 s. The consonant burst is scheduled 70 ms before its note, so the app-side
delay is the head start minus that pre-roll: 0.15 gave 80 ms, and the derived BURST_PREROLL_S + MARGIN_S = 0.10
gives 30 ms. The floor is the pre-roll itself; a head start below 0.07 puts the attack in the past and clips it.

GATED BEFORE SHIPPING, which is the condition the record had set. Reading the first scheduled burst's distance from
the arm, at 320 x 568: 0.15 gave 80 ms on every one of six starts; 0.10 gave 30 ms on every one of six and on every
one of four under a 4x CPU throttle. On the shipped default, with the position reset to the start between arms: 12
cold starts, 12 under the same throttle, all exactly 30 ms, all playing, head start 0.1 in every arm. Three seeks
landing mid-note kept playing and landed at the requested positions (0.84 -> 72.13, 72.84 -> 81.18, 81.87 -> 90.18 s).

So the app-side part of the press-to-sound is 30 ms, against the 80 it was. On this box the measured total would be
about 125 ms rather than 175, and 95 ms of that is the machine: on a 15 ms output path the same change puts the
first sound about 45 ms after the press. The 100 ms anchor is reachable on hardware and is not reachable here,
because 95 ms of this box's latency is below the page.
