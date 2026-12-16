# Canaries

> **READ FIRST. A SLOPE IS ONLY A COMPARISON ON THE REFERENCE'S OWN STATISTIC.** Our ensemble's slope
> over 700-4000 Hz measures -6.9 dB/octave on Ternstrom's statistic (energy average, pivoted on the
> 630 Hz band), +0.1 dB/octave on a median average pivoted on the 400-2500 Hz median, and -5.8 / -4.6 on
> two earlier fits - same audio, same window, four numbers 7 dB/octave apart. Anyone who compares our
> slope to the published -10 dB/octave on any statistic other than the reference's will get a number that
> looks like a defect and is not. The statistic is named beside the slope or the slope is not quoted.

> Rebuilt on 10 December 2026 from the `+` lines of the twenty patches that evening, replayed in
> the order they were made (15:16 through 20:55), with each patch's `-` lines applied as deletions.
> Every entry written that evening is here, in the order it was written.
>
> What this file held before 15:16 that evening is NOT here and cannot be recovered: it was written
> directly on a working copy, was never captured as a patch, and that working copy was rebuilt.
> Nothing below is reconstructed from memory. An entry that seems to start mid-thought is one that
> continued from the missing part.

### Canary 2 result (measured)

| band | before | after | delta | predicted | delta vs predicted |
| --- | --- | --- | --- | --- | --- |
| 20-1k | 11.4 / 29.3 / 32.9 / 36.3 / 35.7 | 11.3 / 29.2 / 32.8 / 36.2 / 35.6 | -0.1 each | -0.5 to 0 | on |
| 2-3k | 22.9 | 23.7 | +0.8 | 23.4 | +0.3 |
| 3-4k | 18.8 | 20.6 | +1.8 | 21.3 | -0.7 |
| 4-5k | 16.0 | 18.2 | +2.2 | 19.7 | -1.5 |
| 5-6k | 16.0 | 18.3 | +2.3 | 19.9 | -1.6 |
| 6-8k | 17.9 | 20.3 | +2.4 | 21.9 | -1.6 |
| 8-12k | 16.4 | 18.8 | +2.4 | 20.4 | -1.6 |
| 12-16k | 3.3 | 6.0 | +2.7 | 7.3 | -1.3 |

Raw peak 1.3630 -> 1.7648, raw RMS -17.85 -> -17.84 dBFS. Delivered (limiter
export): peak -1.00 dBFS, RMS -17.74 dBFS, no sample above -1 dBFS, so the loudness
anchor held through the change.

**Miss 3, magnitude (same failure mode as Miss 2).** The shelf is a -4 dB highshelf at
3.2 kHz, so removing it should hand back about 4 dB above the corner. It handed back
2.4 dB. The prediction treated the filter as the whole story and ignored what sits
after it: the master compressor, which the brighter top now drives harder. The body
did not fall as far as I predicted either (-0.1 dB against -0.5 to 0), which says the
compressor is peak-driven on the added transients rather than holding a steady gain
reduction. Two canaries in a row where I predicted a component's nominal response and
the surrounding chain took about half of it back.

**The trade, as predicted.** The harshness band rose: 4-5 kHz +2.2 dB, 5-6 kHz +2.3 dB,
2-4 kHz +0.8 to +1.8 dB. That is the cost of the top octave coming back, and it is a
number, not an opinion.

**What did not change.** The orchestra is still a cliff, not a slope: the master shelf
was worth 2.4 dB of a 35.7 dB gap to the choir's top. The orchestra's missing top is
still unexplained by any filter in the master chain.

## Master compressor, characterised (measured, before canary 3)

Rule taken from Miss 3: predict the chain's response, not the component's. So the
compressor between any filter and the output gets measured before the next prediction
rather than explained after the next miss.

Method: same build, same excerpt (raw mix, 0-40 s), rendered twice, the second with the
`AURELIA_NOCOMP` test hook skipping the compressor. Difference is the compressor's
effect on the programme material, band by band, in dB:

| band | with comp | without comp | comp effect |
| --- | --- | --- | --- |
| 20-60 | 11.3 | 7.8 | +3.5 |
| 60-120 | 29.2 | 25.5 | +3.7 |
| 120-250 | 32.8 | 29.2 | +3.7 |
| 250-500 | 36.2 | 32.7 | +3.5 |
| 500-1k | 35.6 | 32.4 | +3.2 |
| 1-2k | 29.0 | 25.9 | +3.1 |
| 2-3k | 23.7 | 21.2 | +2.5 |
| 3-4k | 20.6 | 19.4 | +1.1 |
| 4-5k | 18.2 | 18.8 | -0.6 |
| 5-6k | 18.3 | 19.8 | -1.5 |
| 6-8k | 20.3 | 22.5 | -2.1 |
| 8-12k | 18.8 | 21.2 | -2.3 |
| 12-16k | 6.0 | 7.5 | -1.5 |

Peak 0.8824 with the compressor, 2.1543 without; the compressor is doing the peak work.

**Property, not an excuse.** The compressor applies about +3.5 dB of makeup and then
takes it back out of the top: net +3.5 dB at 20 Hz-2 kHz and -2.3 dB at 8-12 kHz. It is
a spectral tilt of roughly 5.8 dB across the band, and it is self-limiting on high
content, because the louder the top the more gain reduction it earns. Every future
prediction for a filter in front of this compressor has to subtract that, and a
high-frequency boost of X dB should be predicted at noticeably less than X dB at the
output, with the shortfall growing as X grows.

## Read before canary 3: are the samples already darkening when soft?

Asked because these are sampled instruments: if the recordings already lose top at low
velocity, the per-note lowpass is double-counting a recorded property and the right
canary is to remove the amplitude dependence, not lift its floor.

Method: orchestra-only render, 0-40 s, same build, twice - once as shipped, once with
the `AURELIA_NOVOICE` test hook bypassing the per-note voicing lowpass so the samples are
heard as recorded. Half-second windows sorted by level, quartiles compared. The number is
the gap between the band and the 500 Hz-2 kHz body, and its slope against level.

| | soft quartile | loud quartile | slope |
| --- | --- | --- | --- |
| with voicing lowpass, 8-12k gap | -61.2 dB at -35.7 dB level | -52.4 dB at -21.5 dB | +0.62 dB/dB |
| samples alone, 8-12k gap | -42.4 dB at -31.9 dB level | -44.3 dB at -21.7 dB | -0.19 dB/dB |
| with voicing lowpass, 4-6k gap | -40.6 | -21.2 | +1.37 dB/dB |
| samples alone, 4-6k gap | -21.0 | -22.5 | -0.15 dB/dB |

**Answer: no double count.** The samples are flat against level, and if anything a
fraction darker when loud (-0.19 dB/dB), which is what a real recording does. The
amplitude dependence is entirely the lowpass: 0.62 dB/dB with it, -0.19 without, so the
filter contributes about 0.81 dB/dB of slope on the top octave. It is not duplicating a
property the samples already carry.

What the filter costs, measured as the 8-12 kHz gap against the same body band: 18.8 dB
on the softest quartile (-61.2 against -42.4) and 8.1 dB on the loudest (-52.4 against
-44.3). So the samples themselves sit only about 42 dB under their own body in the top
octave, and the lowpass is what takes that to 61 dB when the orchestra plays soft.

Canary 3 stands as written. The 2200 Hz floor is a modelling choice that costs the
orchestra 19 dB of top at low dynamics, not a second copy of the recording.

### Canary 3 result (measured)

Orchestra stem, raw, 0-40 s, before -> after (dB):

| band | before | after | delta | predicted | delta vs predicted |
| --- | --- | --- | --- | --- | --- |
| 20 Hz-1k | 12.1 / 28.6 / 28.0 / 33.8 / 32.9 | same | 0.0 | within 0.5 | on |
| 1-2k | 29.1 | 29.0 | -0.1 | within 0.5 | on |
| 2-3k | 23.6 | 23.3 | -0.3 | unchanged | on |
| 3-4k | 19.9 | 19.4 | -0.5 | unchanged | on |
| 4-5k | 14.2 | 13.8 | -0.4 | 16.2 (+2) | -2.4 |
| 5-6k | 6.9 | 7.4 | +0.5 | 9.9 (+3) | -2.5 |
| 6-8k | 1.8 | 4.8 | +3.0 | 7.8 (+6) | -3.0 |
| 8-12k | -15.5 | -9.1 | +6.4 | -5.5 (+10) | -3.6 |
| 12-16k | -34.0 | -26.9 | +7.1 | -25 (+9) | -1.9 |

Harshness column, added because the brief rejects harsh audio: the 2-5 kHz to 500 Hz-2 kHz
ratio went -9.0 -> -9.3 dB on the orchestra stem, i.e. 0.4 dB down. On the softest
quartile alone the 2-5 kHz gap against the body rose 1.4 dB (-30.3 -> -28.9), and on the
loudest quartile it fell 0.3 dB. Small in both directions: no measured harshness penalty.

Softest-quartile 8-12 kHz gap against the body: -61.2 -> -55.3 dB, against a prediction of
-48 and against -42.4 for the samples as recorded. It closed 5.9 dB and remains 12.9 dB
darker than the instruments themselves, so it has not started adding top the recording
never had. It also undershot the prediction by 7 dB.

Delivered mix unchanged at the export anchor: peak -1.00 dBFS, RMS -17.74 dBFS.

**Miss 4, magnitude, and the diagnosis is specific this time.** The prediction applied the
measured compressor tilt to the mix (mix top barely moves, so gain reduction barely moves)
and then forgot that the stem render passes through the same compressor. On the orchestra
stem the added top drives gain reduction up on that signal, and the compressor takes back
roughly half of what the filter gives: 6.4 dB delivered against 10 predicted. Same
half-back ratio as Miss 2 and Miss 3, and this time the mechanism is named rather than
guessed.

## Read: the recordings' own darkening, and three corrections

A tool that renders one note of one instrument in isolation now exists (tools/note.js,
outside the repo): SET, PITCH, VEL, DUR, and it reports what the engine actually played
back from an `AURELIA_LOG_NOTES` hook, not what was asked for. That read-back is how the
doubling bug below was confirmed rather than inferred.

Same instrument, same pitch, soft layer against loud layer, voicing lowpass bypassed, so
the number is the recording speaking. The 8-12 kHz gap is against the 500 Hz-2 kHz body:

| instrument | body soft -> loud | 8-12k gap soft -> loud | recorded darkening | slope |
| --- | --- | --- | --- | --- |
| violins | 30.3 -> 35.8 dB | -49.4 -> -44.9 | 4.5 dB | 0.82 dB/dB |
| cellos | 21.4 -> 26.7 dB | -51.8 -> -45.2 | 6.5 dB | 1.25 dB/dB |

**Correction 1: "the samples are flat against level" was wrong.** That came from ensemble
windows, where the level is driven by how many instruments are playing and by the
compressor, not by velocity. Measured note against note, the layered samples carry 4.5 to
6.5 dB of darkening between the soft and loud layer. The recordings are the authority on
this question and they say the dynamic darkening is real and already in the set.

What the voicing lowpass adds on top, at the current floor of 6000, filtered minus
samples-alone, same note:

| | vel 0.1 | vel 0.4 | vel 0.9 |
| --- | --- | --- | --- |
| violins | -6.0 dB | -2.0 | +1.2 |
| cellos | -3.9 dB | -2.2 | +0.9 |

So the filter now roughly doubles the recordings' own darkening at the soft end and does
nothing at the loud end. At the old floor of 2200 the same figure was near -18 dB at
vel 0.1, three to four times the recording's own 4.5-6.5 dB, which is what canary 3
corrected.

**Correction 2: the 12.9 dB "remaining defect" overstated the filter's cost.** It was an
ensemble figure, dominated by quiet windows whose level is mostly reverb tail. Per note,
the filter costs 2 to 6 dB at the soft end, not 12.9.

**Consequence for the concave curve: not justified by this evidence.** The curve was
going to be justified by a claim that the filter supplies darkening the samples lack.
The samples do not lack it; they carry 4.5-6.5 dB of it, and the filter adds a comparable
amount on top. A concave mapping would remove most of a contribution that is now in the
same range as the recording's own behaviour. Nothing is proposed until there is a
measurement that says the current total is too much or too little, and the only way to get
that is a listening judgement, which is the user's to make and not measurable here.

## Fixed-brightness read: what the compressor actually does

Steady single violin note, constant brightness, compressor on against off:

| velocity | level without -> with | comp level effect | 8-12k gap effect | 2-5k gap effect |
| --- | --- | --- | --- | --- |
| 0.2 | -39.6 -> -35.0 dB | +4.67 dB | +0.43 dB | +0.41 dB |
| 0.5 | -31.7 -> -29.8 dB | +1.92 dB | +1.63 dB | +1.22 dB |
| 0.9 | -28.9 -> -27.6 dB | +1.31 dB | -0.03 dB | +0.14 dB |

On steady material the compressor does not darken the top at all; it slightly brightens
the gap, and its level effect falls from +4.67 dB to +1.31 dB as the input gets louder,
which is ordinary compression plus makeup.

**Correction 3: the tilt is transient-driven, not a voicing property.** On programme
material the top loses 0.66 dB on average (sd 2.60); on a steady tone it does not lose
anything. The mechanism is that HF transients raise the full-band detector and the
reduction lands on the peaks while the sustained body stays where it was. It is a defect
in the sense that a compressor should not shave one band more than another, but it only
exists where there are transients, and its size on this material is two-thirds of a
decibel on average.

## Fix: the doubling was scaled by velocity, not by gain

`ev.vel * (i ? .8 : 1)` meant the secondary set of a doubled part was played at 0.8
velocity, so the voicing lowpass darkened the doubling more than the primary. Measured
read-back before the fix: cellos at velocity 0.4 gave basses amp 0.32. After: basses amp
0.4, the same peak level (0.4311 against 0.4313), and the 8-12 kHz gap unchanged
(-53.9 against -54.0). `sampleNote` now takes `gainMul` for level and reads the cutoff
from `amp` only. test/doubling-level.test.mjs guards it.

## Fix attempt: the compressor shaved the top, so the top now bypasses it

Mechanism: the DynamicsCompressorNode detector is full band, so HF transients raise it
and the reduction lands on the peaks while the sustained body stays put. Fix: split the
master at 4 kHz with a 4th-order Linkwitz-Riley pair (flat sum), compress the low band,
pass the top at unity. The export limiter still holds true peak.

Measured, raw mix 0-40 s, before -> after (dB): 8-12k 18.8 -> 22.5 (+3.7), 6-8k 20.3 ->
25.1 (+4.8), 4-5k 18.2 -> 23.3 (+5.1), 5-6k 18.3 -> 23.5 (+5.2), 3-4k 20.6 -> 24.6 (+4.0),
2-3k 23.7 -> 26.4 (+2.7), 500 Hz-2 kHz +0.1 to +0.8.

Steady-tone control, single violin note at velocity 0.5: 8-12k gap -53.7 with no
compressor, -52.1 with the old full-band compressor, -54.0 with the split. So the split
removes the old compressor's slight brightening on steady material and leaves the top
0.3 dB darker than no compressor at all, because the top no longer receives the makeup
gain. The programme rise above is therefore the shaving being removed, not a boost.

Cost, measured: raw peak 1.3630 -> 3.1855, so the export limiter works much harder.
Delivered excerpt still holds peak -1.00 dBFS with RMS -17.97 against -17.74 before, and
the 50 ms crest factor is unchanged (median 9.03 -> 9.16 dB, p95 11.22 -> 11.20), so the
limiter is absorbing the peaks without flattening the transients.

**The trade this leaves open:** the presence band rises 4 to 5 dB. Against a brief that
names harsh audio as a deal-breaker, that is a taste decision with numbers attached, not
a settled improvement. Recorded here rather than decided here.

## Fix attempt: the compressor shaved the top, so the top now bypasses it

Mechanism: the DynamicsCompressorNode detector is full band, so HF transients raise it
and the reduction lands on the peaks while the sustained body stays put. Fix: split the
master at 4 kHz with a 4th-order Linkwitz-Riley pair (flat sum), compress the low band,
pass the top at unity. The export limiter still holds true peak.

Measured, raw mix 0-40 s, before -> after (dB): 8-12k 18.8 -> 22.5 (+3.7), 6-8k 20.3 ->
25.1 (+4.8), 4-5k 18.2 -> 23.3 (+5.1), 5-6k 18.3 -> 23.5 (+5.2), 3-4k 20.6 -> 24.6 (+4.0),
2-3k 23.7 -> 26.4 (+2.7), 500 Hz-2 kHz +0.1 to +0.8.

Steady-tone control, single violin note at velocity 0.5: 8-12k gap -53.7 with no
compressor, -52.1 with the old full-band compressor, -54.0 with the split. So the split
removes the old compressor's slight brightening on steady material and leaves the top
0.3 dB darker than no compressor at all, because the top no longer receives the makeup
gain. The programme rise above is therefore the shaving being removed, not a boost.

Cost, measured: raw peak 1.3630 -> 3.1855, so the export limiter works much harder.
Delivered excerpt still holds peak -1.00 dBFS with RMS -17.97 against -17.74 before, and
the 50 ms crest factor is unchanged (median 9.03 -> 9.16 dB, p95 11.22 -> 11.20), so the
limiter is absorbing the peaks without flattening the transients.

**The trade this leaves open:** the presence band rises 4 to 5 dB. Against a brief that
names harsh audio as a deal-breaker, that is a taste decision with numbers attached, not
a settled improvement. Recorded here rather than decided here.

## The split's crossover is not magnitude flat (the 4 kHz row above is void)

Measured with the compressor bypassed but the split still in place (`AURELIA_COMPOFF`),
steady violin tone, 8-12k gap against no split at all:

| | 8-12k gap | total |
| --- | --- | --- |
| no split | -53.74 dB | 33.30 |
| 4 kHz crossover | -52.25 dB | 33.86 |
| 8 kHz crossover | -46.98 dB | 33.40 |

So the two branches do not sum flat: the crossover alone adds 1.5 dB of top at 4 kHz and
6.8 dB at 8 kHz. Most of what the 8 kHz split appeared to recover was that colouring, not
the compressor being fixed, and the 4 kHz row carries 1.5 dB of the same artefact.

**The split is out of the signal path (64fe996).** The master runs the plain full-band
compressor until the sum is verified flat, measured against no split with the compressor
bypassed and required to be within 0.1 dB per band, which is this lane's floor.

Two rows, for the record, all with the caveat above: 4 kHz split recovers 8-12k +3.7 and
12-16k +2.0 while adding 4-5k +5.1, 5-6k +5.2, 3-4k +4.0, raw peak 3.1855; 8 kHz split
recovers 8-12k +6.1 and 12-16k +3.6 while adding 4-5k +1.8, 5-6k +2.7, 3-4k +0.8, raw
peak 2.8861. Delivered peak -1.00 dBFS in both, RMS -17.97 and -17.98 against -17.74
before.

## Burst level sweep (choir, part S, velocity 0.7, syllable "sa" against "a")

| burst gain | onset contrast | burst over the vowel's own 5-8k | 2-4k vowel | peak |
| --- | --- | --- | --- | --- |
| 0.5 (shipped) | -11.4 dB | -8.9 dB | 29.6 dB | 0.527 |
| 1.0 | -8.6 dB | -6.2 dB | 29.8 dB | 0.527 |
| 1.5 | -6.3 dB | -4.0 dB | 30.2 dB | 0.526 |
| 2.0 | -4.7 dB | -2.5 dB | 30.7 dB | 0.526 |

Nothing clips at any value; the peak is the vowel body, not the burst. The curve is real
but shallow: 12 dB of burst gain buys 6.7 dB of contrast, because the burst's tail lifts
the vowel's own 5-8 kHz band (27.1 -> 28.5 dB) and the 2-4 kHz presence band (29.6 ->
30.7 dB) as it goes. Raising the burst therefore pushes energy into the band the brief
calls harsh at about a third of the rate it buys contrast. Reported as a curve, no value
chosen.

## Crossover flatness check now passes: Web Audio's Q is in dB

Flatness check, as ordered: white noise straight into the master (`AURELIA_PROBE`), split
in the path with the compressor bypassed (`AURELIA_SPLIT`, `AURELIA_COMPOFF`), against no
split at all, per band.

**Result: 0.00 dB in every band at both a 4 kHz and an 8 kHz crossover.**

The earlier fault was mine and it was one unit: Web Audio interprets the `Q` of a
lowpass/highpass BiquadFilter in dB, so `Q = 0.7071` was a linear Q of 1.08 with a peak at
the corner, not a Butterworth stage. Two peaked branches summed to +7 dB at the corner,
which is the bump the earlier check saw (+6.83 at 3-4k, +6.96 at 4-5k on a 4 kHz crossover;
+6.66 at 6-8k on an 8 kHz one). The Butterworth value is `20*log10(0.7071) = -3.01`, and
with it the sum is flat to the measurement's resolution.

The split is still out of the shipped path (`AURELIA_SPLIT` opt-in). The master runs the
plain full-band compressor. The two crossover rows have NOT been re-run against the flat
split yet.

## Regression I introduced and caught: the compressor was off for one commit

The 64fe996 edit that took the split out of the path wrote `if (true || AURELIA_NOCOMP)`,
which bypassed the master compressor entirely rather than restoring the full-band one.
Caught within minutes by a mix render showing raw peak 1.7655 where the full-band
compressor gives 1.3630, and fixed: shipped path is `master -> comp -> destination`, with
`AURELIA_NOCOMP` and `AURELIA_SPLIT` as hooks only.

## New finding: the export limiter's loudness anchor fails when crest rises

Same render, delivered: peak -1.08 dBFS and RMS -23.59 dBFS against the -18 dBFS anchor,
with a raw peak of 1.7655. The limiter derives its gain from pre-limiter RMS and then holds
peak; when the material's crest rises, the peak constraint forces the whole take down and
the delivered RMS lands 5.6 dB below the anchor. That is the same class of defect the
limiter was introduced to fix - delivered loudness moving with the loudest transient - and
it needs a second pass (re-anchor after limiting, or limit less) before the next sonic
comparison, since a listener comparing two downloads would hear one as quieter.

## Fix: the export limiter now holds its anchor across crest

A single pass could not do both jobs: the gain came from the pre-limiter RMS, then the peak
constraint dragged the whole take down, so delivered loudness moved with the loudest
transient. Measured before the fix, on real material: raw peak 1.7655 delivered at RMS
-23.59 dBFS against a -18 dBFS anchor, 5.6 dB low.

Now `exportGains` iterates: limit with a candidate gain, measure what came out, correct,
up to 12 times, stopping at 0.05 dB. Loudness is measured as the stereo power average
rather than the mono sum, which was worth 0.3 dB on its own on real material.

Synthetic crest sweep (test/export-level.test.mjs), delivered RMS against a -18 dBFS anchor:

| crest | delivered RMS | delivered peak |
| --- | --- | --- |
| 6.0 dB | -18.00 | -12.00 |
| 9.0 dB | -18.00 | -9.00 |
| 12.0 dB | -18.00 | -6.00 |
| 14.0 dB | -18.00 | -4.00 |
| 16.0 dB | -17.99 | -2.00 |

Real material, mix excerpt 0-40 s, raw peak 1.7655: delivered peak -1.00 dBFS, RMS -18.00
dBFS, 50 ms crest median 8.97 dB against 9.03 before, so the transients are intact.

### Why the 8 kHz crossover was rejected

At 8 kHz the corner sits inside the band that carries the energy. On programme material the
split at 8 kHz lifts 8-12 kHz by only 0.25 dB and drops 6-8 kHz by 0.75 dB, because most of
the content that band holds is below the corner and stays in the compressed low branch. It
buys almost none of the effect the split exists for. The 4 kHz crossover lifts 6-8 kHz by
1.9 dB and 8-12 kHz by 2.6 dB, which is the band the compressor was shaving.

### Where the 3.1 dB peak cost comes from

Compressor out of the path entirely, same window, same scale, same RMS on all three
(0.05123, so the energy is identical and only the peak differs):

| path | peak |
| --- | --- |
| no split, no compressor | 2.1971 |
| split 4 kHz, no compressor | 2.2295 (+0.32 dB) |
| split 8 kHz, no compressor | 1.8628 (-1.79 dB) |

With the compressor in, no split: peak 1.5967, so the full-band compressor was shaving
2.80 dB off the peaks. Split at 4 kHz with the compressor in: 2.2765.

The decomposition of the 3.09 dB rise: 2.80 dB is the compressor no longer shaving the HF
transient, which is the split doing its job, and 0.32 dB is LR4 phase realignment, which is
the topology's own cost. The two add to 3.12 against 3.09 measured.

Method note: the first attempt at this attribution rendered NOCOMP and SPLIT together, and
the engine's NOCOMP hook short-circuits the whole graph before the split is built, so the
two renders came back bit-identical and measured the same path twice. Caught by the numbers
matching to five decimals, not by the flags.

## Shipped: the master split at 4 kHz

The master now runs a 4th-order Linkwitz-Riley split at 4 kHz with the compressor on the low
branch only. The top passes at unity, which is the point: the full-band detector was shaving
HF transients while the sustained body stayed put.

What it does on programme material, lacrimosa 0-25 s, against the full-band chain: +1.9 dB at
6-8 kHz, +2.6 dB at 8-12 kHz, +1.65 dB at 12-16 kHz, +1.13 dB at 2-3 kHz, whole-mix RMS within
0.14 dB. The sum is magnitude flat at 0.000 dB worst case from 20 Hz to 20 kHz
(test/crossover-flat.test.mjs).

Handover, the cost, stated so nobody is surprised by it: the raw peak rises 3.1 dB (1.5967 to
2.2765), so the export limiter has 3.1 dB less headroom to hold the -18 dBFS anchor and -1 dBTP
ceiling. Peaks are now held by the limiter rather than never having been there. That is a
different sound and it is a knowing choice. 2.80 dB of that rise is the compressor no longer
shaving HF transients; 0.32 dB is LR4 phase realignment.

The peak is not a property of the crossover type, it is where the corner sits relative to the
transients. The 8 kHz split lowers the peak by 1.79 dB for exactly that reason.

### Comparing the two chains

`window.AURELIA_FULLBAND = 1` before the graph is built gives the pre-split full-band chain, for
A/B listening. It is not a tuning knob. `Engine.chainReport` reports what the graph actually
built, `{mode, xo, low, high, compOnLow, compOnFull}`, so a render can be checked after the fact.

`test/master-chain.test.mjs` asserts the wiring rather than the flags: four filters, two per
branch, at the corner with the Butterworth Q; master feeding both branches; the low branch
through the compressor; the high branch bypassing it; both branches reaching the destination.
Nineteen checks, and the bypass case asserts that NOCOMP builds no filters at all, which is the
defect that made two earlier renders measure the same path twice.

Second instance of that same miss, caught by the report: the first A/B render set
AURELIA_FULLBAND in the shell but the render tool did not forward it to the page, so both takes
came back identical. The chain report showed mode split on both, which is what a flag-not-
forwarded looks like from the outside. The fix belongs in the tool, and the report is what
caught it.

## Burst centre frequency: what reaches the output

One soprano note, C4, vel 0.5, sung as "sa" against the same note sung as "a", engine defaults,
no voicing bypass. The consonant table puts s/c/z/f/x bursts at 6.5 kHz with Q 0.7, so the design
is already inside the vowel's 5-8 kHz band; the question was what survives the chain.

| window 0.18-0.32 s | "sa" | "a" | difference |
| --- | --- | --- | --- |
| spectral centroid | 470.6 Hz | 336.2 Hz | |
| 2-4 kHz | 0.79 dB | -15.31 dB | +16.1 dB |
| 5-8 kHz | 3.47 dB | -21.31 dB | +24.8 dB |
| 8-12 kHz | 1.44 dB | -24.51 dB | +26.0 dB |
| 12-16 kHz | -4.81 dB | -37.50 dB | +32.7 dB |
| RMS | -28.29 dB | -30.33 dB | +2.0 dB |

Peak of the whole note: 0.8212 with the consonant, 0.2578 without, so the burst sits 10.1 dB
above the vowel's own peak and owns the onset.

So the burst is not being lost: it arrives 24.8 dB above the vowel in 5-8 kHz and 26.0 dB above
it in 8-12 kHz. The band is present and loud. What this does NOT establish is the consonant
contrast measured in canary 1, which was an ensemble figure (median -39.9, p95 -12.8) and is not
the same quantity as a single note's band difference; comparing the two directly would be
reading one measurement as another.

Tried and not usable: isolating the burst by subtracting the "a" spectrum from the "sa" one. The
difference is dominated by the two takes' differing low-band onsets (75% of it below 301 Hz,
centroid 653 Hz), so it measures the vowel's attack as much as the consonant. A valid isolation
needs a burst-off render, which does not exist yet - see below.

### The burst hook cannot turn the burst off

`(window.AURELIA_BURST || .5)` treats a burst gain of 0 as unset, so AURELIA_BURST=0 renders the
default 0.5 and the two takes come back identical. Third instance of the same class in two days,
after NOCOMP short-circuiting the split and AURELIA_FULLBAND not reaching the page. Fix is to
test for undefined rather than falsiness, so 0 means 0.

### The burst measured properly, and a correction to the paragraph above

The burst hook now tests for undefined rather than falsiness, so a gain of 0 means off
(test/burst-hook.test.mjs). That makes the isolation possible: same note, same syllable, same
seed, burst on against burst off, difference of the power spectra over the onset.

Burst-only spectrum, soprano C4 vel 0.5, "sa", onset 0.15-0.35 s:

| | comp in path | no comp |
| --- | --- | --- |
| burst centroid | 6167 Hz | 6648 Hz |
| 50% of burst below | 6331 Hz | 6589 Hz |
| 75% below | 7967 Hz | 8053 Hz |
| 90% below | 9647 Hz | 9647 Hz |
| strongest band | 6-8 kHz (-0.14 dB) | 6-8 kHz (+0.43 dB) |

So the delivered burst sits at its design centre of 6.5 kHz, spread from roughly 4 to 10 kHz,
and the compressor below 4 kHz pulls the centroid down by about 0.5 kHz and nothing else. There
is no case for moving the centre frequency: the design and the output agree.

CORRECTION to the table above: the "+24.8 dB at 5-8 kHz" and "burst sits 10.1 dB above the
vowel's peak" were WRONG as descriptions of the burst. That comparison was "sa" against "a",
two different syllables, so it measured the syllable change as much as the consonant. Turning
the burst off in the same syllable leaves the peak at 0.8204 against 0.8212 - the burst adds
0.1 dB to the peak, not 10.1. Its real contribution to the onset is +2.1 to +3.3 dB per band,
strongest at 5-6 kHz (+3.3 dB) and 6-8 kHz (+2.6 dB).

What that means: the sibilant is present, at the right frequency, and quiet. If consonant
contrast is the defect, it is not the burst's centre frequency and it is not the burst being
absent - it is the burst's level relative to the vowel, which is the one lever the earlier
measurement wrongly appeared to rule out.

## The burst against a reference: real speech's own sibilant-to-vowel ratio

Measured against four real recordings rather than picked off a hunch. Sources are single-word
pronunciations from Wikimedia Commons, 44.1 kHz, decoded to mono
(En-us-saw, En-us-say, En-us-see, En-us-Sun). Same definition as the synth measurement: the
5-8 kHz energy in the sibilant window over the 5-8 kHz energy in that recording's own vowel.

| recording | sibilant 5-8k | vowel 5-8k | ratio |
| --- | --- | --- | --- |
| saw | 24.50 dB | 4.74 dB | +19.77 dB |
| say | 16.24 dB | 4.20 dB | +12.04 dB |
| see | 24.18 dB | 9.99 dB | +14.19 dB |
| sun | 26.74 dB | 7.62 dB | +19.13 dB |

Median +16.7 dB, range +12.0 to +19.8 dB.

The synth, same definition, same band, same kind of window:

| synth | ratio |
| --- | --- |
| dry, burst on | +15.32 dB |
| dry, burst off | -4.07 dB |
| with the hall, burst on | +10.93 dB |
| with the hall, burst off | +9.49 dB |

So the synth delivers +15.3 dB dry against a reference median of +16.7 dB: inside the range real
speech occupies, 1.4 dB below the median and above the lowest recording. The burst gain is not
the defect and does not need to move.

What the hall does, and it is the useful number here: the measured ratio drops from +15.3 dB dry
to +10.9 dB with the hall, because the reverb smears the burst into the vowel window and raises
the vowel's 5-8 kHz floor (burst-off goes from -4.07 to +9.49 dB on its own). Any consonant
measurement taken on the wet mix is measuring the hall's tail as much as the consonant. Canary
1's ensemble contrast figure was wet.

Caveat: these are close-miked single speakers pronouncing one word, against a twelve-singer
section at distance. The comparison is at the source, dry against dry, which is the only fair
pairing available; it is not a claim that the section sounds like a recording of a word.

## The hall, measured in steps, and why the wet level stays at 0.62

Same soprano note, same syllable, wet gain swept with the new AURELIA_WET hook, sibilant-to-vowel
ratio in 5-8 kHz against the dry reference of +15.3 dB:

| wet gain | ratio | recovered against shipped |
| --- | --- | --- |
| 0.00 (dry) | +15.32 dB | +4.39 dB |
| 0.20 | +13.50 dB | +2.57 dB |
| 0.40 | +11.77 dB | +0.84 dB |
| 0.62 (shipped) | +10.93 dB | 0 |
| 0.90 | +10.49 dB | -0.44 dB |

The curve saturates. The first wet contribution is the expensive one and later increments cost
almost nothing: removing the room entirely recovers 4.39 dB, but recovering a useful fraction of
it (0.62 to 0.20) costs two thirds of the room for 2.57 dB, and 0.62 to 0.40 buys 0.84 dB.

Decision: the wet level stays at 0.62. The ratio is a proxy, not intelligibility, and gutting a
choir's reverb on the strength of a spectrum is not a trade worth making on a proxy. The useful
finding is that the expensive decision was made when the hall was added at all, not when its
level was set.

## New baseline: ensemble consonant contrast, reproducible

Canary 1's ensemble contrast figure (-39.9 median, -12.8 p95) came from a one-off measurement
whose definition is not in the tools, so it cannot be rebuilt and nothing tonight should be
compared against it. This is a new baseline, defined here so it can be re-run:

per frame, 25 ms window, 10 ms hop, on a choir-only render; contrast = 10*log10(5-8 kHz energy)
- 10*log10(500-2000 Hz energy); frames below -55 dBFS total are skipped; report the median and
the 95th percentile.

Choir-only, lacrimosa 0-53 s, at the shipped wet 0.62: 4706 frames above the floor,
median -29.1 dB, p95 -5.9 dB.

Not comparable across wet levels with this metric: the dry render puts only 3356 frames above
the same floor (median -34.9, p95 -14.0), so the two populations differ and the difference
between them is partly the frame set rather than the choir. Comparing them would be the same
mistake in a new costume. The baseline is the shipped configuration, and the number to watch is
this one moving with the choir's own changes.

## Against two real recordings of the same movement: where the mix sits

Two public-domain / CC performances of the Lacrimosa from Wikimedia Commons, decoded to mono at
44.1 kHz, first 25 s each, octave bands in dB relative to each recording's own 500-2000 Hz band.
Ours is the shipped mix, first 25 s, same reference band. Same repertoire, same opening.

| band | Krips (1960s) | 1991 recording | ours | ours vs 1991 |
| --- | --- | --- | --- | --- |
| 60-120 | -12.5 | -3.3 | -11.3 | -8.0 |
| 120-250 | -11.0 | -0.8 | +0.9 | +1.7 |
| 250-500 | -0.6 | -1.0 | +1.8 | +2.8 |
| 500-1000 | -1.4 | -1.1 | -0.2 | +0.9 |
| 1000-2000 | -5.5 | -6.4 | -12.6 | -6.1 |
| 2000-4000 | -17.8 | -13.6 | -13.2 | +0.4 |
| 4000-6000 | -28.5 | -33.0 | -12.7 | +20.3 |
| 6000-8000 | -32.8 | -33.9 | -11.2 | +22.7 |
| 8000-12000 | -39.3 | -28.1 | -12.0 | +16.1 |
| 12000-16000 | -45.1 | -26.0 | -25.4 | +0.6 |

The two references agree with each other in the 4-8 kHz region (-28 to -34) across three decades
of recording, and ours sits 20 dB above both. But the reference band is 500-2000 Hz and ours is
6 dB low inside it at 1-2 kHz, which inflates every ratio above it. So the defensible reading is
not "we are 20 dB too bright", it is: our mix is low at 1-2 kHz and at 60-120 Hz relative to
both references, and the apparent top-end excess is partly that scoop.

Not yet comparable enough to act on: different forces, different rooms, and a 25 s window that
may not hold the same music in all three. The next measurement is matched passages, loudness
normalised, before anything is changed.

## Phrase-aligned, loudness-matched, both references reported separately

Fixed window replaced by onset alignment: each take's first energy rise detected, then a 12 s
window from there, every take normalised to unit RMS over its window, and every band expressed
relative to that take's own broadband total energy rather than to 500-2000 Hz (which we are low
in, so it inflated everything above it by construction).

| band | Krips | 1991 | ours | ours - Krips | ours - 1991 |
| --- | --- | --- | --- | --- | --- |
| 60-120 | -14.9 | -8.8 | -17.2 | -2.3 | -8.4 |
| 120-250 | -11.9 | -5.1 | -5.3 | +6.7 | -0.2 |
| 250-500 | -5.7 | -4.9 | -4.2 | +1.5 | +0.8 |
| 500-1000 | -9.0 | -7.7 | -6.2 | +2.9 | +1.5 |
| 1000-2000 | -12.1 | -14.0 | -18.5 | -6.5 | -4.5 |
| 2000-4000 | -14.9 | -17.0 | -20.6 | -5.8 | -3.6 |
| 4000-6000 | -28.0 | -37.2 | -20.0 | +8.0 | +17.2 |
| 6000-8000 | -28.8 | -38.0 | -18.6 | +10.2 | +19.4 |
| 8000-12000 | -37.6 | -32.2 | -19.4 | +18.2 | +12.9 |
| 12000-16000 | -41.7 | -30.2 | -32.6 | +9.1 | -2.4 |

The references disagree with each other by 9 dB at 4-6 kHz and 11 dB at 12-16 kHz, so "real
performances" is not one target and nothing in the top octaves is a finding. The one band where
two recordings thirty years apart agree and disagree with us by the same amount is 1-2 kHz:
-12.1 and -14.0 against our -18.5. The 2-4 kHz deficit points the same way and is smaller.

Caveat that limits even this: onset alignment put the three windows at different musical points
(3.9 s, 2.3 s, 11.9 s), because our opening bars are quiet enough that the onset detector fires
late. So the windows are loudness-matched but not phrase-matched. The deficit survives both
alignment methods, which is why it is worth acting on at all; the top-octave numbers do not
survive either, which is why they are not.

### The correction, as a measurement hook only

`window.AURELIA_PRESENCE` (dB, with `AURELIA_PRESENCE_HZ`, default 2000, Q 0.7) inserts a
peaking filter on the master before the split. Off by default; not shipped.

Measured with +3 and +5 dB, same method as the table above: at +5 the 1-2 kHz band moves from
-18.5 to -15.9, leaving -3.9 against Krips and -1.9 against the 1991 recording, and 2-4 kHz
moves from -20.6 to -18.2. Part of the reason a 5 dB filter only moves the measured band by
2.6 dB is that the profile is normalised to total energy, which the boost also raises.

Both mixes are with the listening queue: current, and +5 dB at 2 kHz, loudness matched to -18
LUFS for the comparison.

## The Download WAV button, verified end to end for the first time

Pressed in a real browser (headless Chrome, desktop UA), the file captured from the browser's own
download, then read from its header rather than its name.

| | |
| --- | --- |
| file | Lacrimosa---Aurelia.wav |
| bytes | 32,810,540 (31.29 MiB; the page's own label said 31.3 MB) |
| container | RIFF/WAVE, two chunks: `fmt ` 16 bytes, `data` 32,810,496 bytes |
| format | PCM, audioFormat 1, 2 channels, 44100 Hz, 16-bit, block align 4 |
| frames | 8,202,624 = 186.0005 s |
| peak | -1.00 dBFS |
| decode | ffmpeg decodes the whole file with zero errors |

Duration against the transport: the page says 3:00 (endSec 180.000 s), the file is 3:06. That is
`TAIL = 6` in the engine - the export deliberately includes the hall ring. Measured: the signal
decays smoothly from the last event (-15.5 dBFS at 180.5 s, -22.0 at 181, -33.5 at 182, -44.8 at
183, -56.7 at 184), reaches -60 dBFS at 184.294 s, and the remaining 1.707 s is exact digital
zero. So the tail is neither truncated nor clipped off, and the extra 6 s is the room, not padding.

Two things worth recording as defects, neither fatal:

1. The progress readout is not monotonic. One export reported 34%, 83%, 39%, 87%, 43%, 91%, 94%,
   47% in that order. A user watching it sees the number jump backwards five times during a render
   that takes about three minutes here. The render is sliced and each slice reports its own
   fraction, so the callback is being fed a per-slice fraction rather than an overall one.

2. The page never says the download is longer than the piece. Someone comparing 3:00 on the
   transport with 3:06 on the file has to know about TAIL to explain it.

### The export, three fixes, each verified on the served page

**Trim the tail to the last written sample.** Measured before: 186.0005 s. After: 185.5810 s
(32,736,524 bytes, 8,184,120 frames), so the cut removed 0.420 s. The last sample is -90.3 dBFS,
i.e. the file ends on the hall's last audible crumb rather than on nothing. Peak still -1.00 dBFS,
ffmpeg still decodes it with zero errors.

A correction to the entry above, because the number I first reported was wrong: the 1.707 s was
the run *below -60 dBFS*, not exact digital zero. True zero was the last 0.420 s. The first version
of the trim tested the float sample instead of the written integer, so it cut nothing at all (the
hall decays through the sub-LSB range where the float is non-zero and the sample is 0) and the file
came back at 31.3 MB, unchanged. The unit test now uses sub-LSB noise in its silent region, which
is the case that catches that mistake; the first version used exact zeros and passed a bug.

**Monotonic progress.** Before: 34, 83, 39, 87, 43, 91, 94, 47 in one export. Cause: slices render
in parallel and each reported (k + f) / n, so a late slice's early fraction landed after an early
slice's late one. Now each slice feeds a high-water mark and the callback gets their mean. After:
36 samples across a full 74.4 s render, zero backwards steps, 4% at 2 s through 95% at 72 s.
`test/wav-export.test.mjs` replays the out-of-order sequence that produced the old readout.

**The page says it.** One line under the button: "The download includes the room's tail, so it runs
a few seconds past the piece." It is 3:05.6 against a 3:00 transport.

### The phone writes a different file, and it is the one he would get

`isPhone()` is `window.innerWidth < 720` (js/app.js:14), and the export picks its sample rate from
it: 32000 on a phone, 44100 on a desktop. Rendered at a 390-wide viewport and read from the header:
32,000 Hz, 16-bit stereo, 186.0000 s, 23,808,044 bytes (22.7 MB), peak -1.00 dBFS. So the download
is not the same artifact on his phone: everything above 16 kHz is gone by construction, and the whole
synthesis - voices, filters, hall - ran at 32 kHz rather than 44.1. Measured energy in the desktop
take: 12-15 kHz sits 1.3 dB below the 0-4 kHz band, 15-16 kHz at -15.2 dB. Nothing above 16 kHz is
in the phone file at all. Whether that is the right trade (memory and render time on a phone against
bandwidth) is a decision, not a measurement.

### The crossover, measured from rendered files rather than from a biquad model

White noise through the real master chain in a real browser, read back out of the rendered WAV
(tools/probe.js). Three renders of the same 6 s: the shipped split with the compressor bypassed,
a bypass with no master chain at all as the reference, and a control with Q written as a linear
0.7071 instead of the -3.0103 dB that makes a Butterworth stage.

| | |
| --- | --- |
| split vs bypass, third octave 113 Hz - 14.5 kHz | 0.00 dB in every band |
| split vs bypass, per bin 100 Hz - 16 kHz | mean +0.000076 dB, worst single bin 0.120 dB |
| control vs bypass, third octave | +4.65 dB at 3.6 kHz, -2.44 dB at 113 Hz |
| control vs bypass, worst bin | +4.99 dB at 3974 Hz |
| split vs bypass, waveform | correlation 0.45, difference at -17.6 dB |

So the split is flat in magnitude and not transparent in phase: LR4 low plus high is an allpass,
which is why the two files are equally loud, spectrally identical, and nearly uncorrelated. The
probe is byte-for-byte reproducible across runs, so the 0.00 dB is an exact result rather than a
noise-limited one, and the control's 4.99 dB is the same test failing on the mistake it exists for.

### One timpani hit through four master configurations

Single hit, pitch 45, velocity 1, rendered in the browser at 44.1 kHz and read back from the file
(tools/hitprobe.js). Peak, and 8-12 kHz energy in the first 100 ms relative to 20 Hz - 2 kHz.

| config | peak dBFS | 8-12k minus 0-2k | vs bypass |
| --- | --- | --- | --- |
| bypass (no master chain) | -1.37 | -59.04 dB | reference |
| fullband compressor | -1.39 | -60.95 dB | -1.91 dB |
| fullband, attack .10 s | -1.39 | -58.66 dB | +0.38 dB |
| shipped split | -1.39 | -60.43 dB | -1.39 dB |

On this hit the full-band compressor costs 1.91 dB of 8-12 kHz, the shipped split buys back 0.52 dB
of that, and a slower detector buys back all of it and a little more without any phase network. Peak
moves by 0.02 dB across all four.

Two limits on that, stated rather than buried. It is one hit, and the 2.80 dB figure the split was
shipped for was measured on programme material, so this is a different population and the two are
not comparable. And the 10-90% rise time I measured came back 119.34 ms in all four configurations,
identical to 0.01 ms, which means it was reading the sample's own envelope and not the chain; it is
not reported as a result.

### The slow detector on programme material: it does not hold, and the split stays

Full piece, shipped export path, three configurations, same score and bars. Loudest 20% of the 1 s
windows for the crest and band figures.

| config | RMS | sample peak | crest (loud bars) | LRA | integrated | true peak | 8-12k vs 0-2k |
| --- | --- | --- | --- | --- | --- | --- | --- |
| shipped split | -18.32 | -1.18 | 11.41 dB | 5.5 LU | -15.1 LUFS | +0.4 dBTP | -27.33 dB |
| fullband, attack 0.10 s | -18.34 | -1.02 | 11.77 dB | 5.8 LU | -15.0 LUFS | +0.2 dBTP | -29.29 dB |
| bypass, no master chain | -18.32 | -1.03 | 12.01 dB | 10.3 LU | -14.7 LUFS | +0.3 dBTP | -28.78 dB |

Read against the three tests set for it, the slow detector fails all three. It does not carry the HF
win: on programme material it sits 1.96 dB below the shipped split and 0.51 dB below bypass, the
opposite of what the single timpani hit suggested. It widens LRA by 0.3 LU and loosens the crest on
the loud bars by 0.35 dB, so it gives back part of the peak control the compressor exists for. The
split is 1.44 dB better than bypass on 8-12 kHz, so the phase network is worth 1.44 dB on programme
material, not the 0.52 dB the hit implied.

That is the population lesson again: one hit said the slow detector recovered the transient, the mix
says it does not. The hit measurement was not wrong, it was a different population.

**And a defect this run found by accident.** The export limiter holds the SAMPLE peak at -1 dBFS;
every file reads above 0 dBTP on a true-peak meter (+0.4, +0.2, +0.3). The code comment claimed
-1 dBTP. The comment now says what the limiter does. Behaviour unchanged.

### True peak: the limiter now holds -1 dBTP, measured on a meter

The limiter looked only at sample values, so every delivered file read above 0 dBTP on a true-peak
meter (+0.4, +0.2, +0.3 across three configurations) while every sample sat under -1 dBFS. A phone
encoding to AAC or MP3 clips on those inter-sample peaks, and a phone is what these files get played
on.

Fixed by giving the limiter a 4x inter-sample envelope (truePeakEnv: cubic between neighbours, max
over the sub-samples around each sample, computed once per take because it is scale-invariant).
Measured after, same score, shipped split:

| | before | after |
| --- | --- | --- |
| true peak (meter) | +0.4 dBTP | -1.0 dBTP |
| sample peak | -1.18 dBFS | -1.30 dBFS |
| integrated | -15.1 LUFS | -15.1 LUFS |
| LRA | 5.5 LU | 5.5 LU |
| delivered RMS | -18.32 dBFS | -18.008 dBFS |
| 8-12k vs 0-2k on loud bars | -27.33 dB | -27.60 dB |

The cubic envelope under-reads against the meter by 0.30 dB (an internal -1.00 read -0.70 dBTP), so
the internal ceiling sits at -1.30 dB to land at -1.0 on the meter. That margin is measured, not
chosen; if the envelope changes, it has to be re-measured.

The cost: loudness and LRA did not move at all, the anchor is still -18.00 within its 0.05 dB
tolerance, and the top end moved 0.27 dB on the loud bars. That is a real side effect of the limiter
engaging slightly more, not zero, and it is recorded rather than rounded away.

### The export ceiling is measured on the delivered file, per take

A fixed internal ceiling of -1.30 dB held -1.0 dBTP on Lacrimosa and on nothing else: the 4x cubic
envelope under-reads a true-peak meter by an amount that depends on the material at the peak (0.31 dB
on Lacrimosa, 1.20 dB with a +12 dB shelf above 8 kHz, 3.9 dB on broadband noise). So the export now
measures each take's own true peak and sets the ceiling from it.

The first attempt measured the under-read on the INPUT and applied it. That cannot work: the limiter
flattens the peak region it would have measured, which raises the inter-sample overshoot relative to
the envelope. Measured on the real take, the input read 0.129 dB of under-read, the ceiling was set to
-1.129, and the delivered file came out at -0.8 dBTP - worse than the fixed constant it replaced.

So the measurement is on the output, and the ceiling is a fixed point: limit, measure the delivered
true peak with a 16-phase sinc detector, correct the ceiling by the excess, repeat. The anchor loop
re-solves the gain each pass, so loudness does not pay for the correction.

| take | pass 1 delivered | pass 2 delivered | residual | ceiling | meter |
| --- | --- | --- | --- | --- | --- |
| Lacrimosa 44.1k | -0.809 dBTP | -1.000 dBTP | -0.191 | -1.320 | -1.0 dBTP |
| Lacrimosa +12 dB shelf above 8 kHz | -0.880 dBTP | -1.000 dBTP | -0.120 | -2.413 | -1.1 dBTP |
| broadband noise | -7.418 dBTP | (ceiling not binding) | 0 | -5.062 | -7.7 dBTP |

Both real cases converge in two passes and the second pass lands the delivered peak on -1.000 exactly.
Integrated loudness and LRA did not move: Lacrimosa is -15.1 LUFS and 5.5 LU before and after, RMS
-18.008 against the -18.00 anchor.

The converged ceiling for Lacrimosa is -1.320, which is why the old -1.30 constant looked right: it
matched this material and nothing else.

The asymmetry, stated because it is real and only one side can hurt: on tonal material the detector
under-corrects if it measures the wrong signal, and on continuously peaky material the limiter's gain
modulation does more than asked, so noise lands at -7.7 dBTP against a -1.0 target. That side is safe.

## The live path had no limiter, and the export's ceiling did not transfer to it

Every level measurement in this file until now was taken on the export. The live path was never
measured against it, and it was not holding the ceiling the export holds.

Lacrimosa bars 19-25 (42.00 s of bars, 271 events, 13 parts) played end to end through the page's
own instrument path, captured by tapping `AudioNode.connect` so both destination paths - the
compressed low band and the direct high band - sum into the capture exactly as they sum at the
destination. Bar boundaries came from counting the measure ids the engraving itself reports, not
from a hand-built time map.

| configuration | float peak | true peak | samples at full scale | flat factor | I |
| --- | --- | --- | --- | --- | --- |
| live, no limiter | +2.66 dBFS | +0.3 dBTP | 6 of 3,978,660 | 10.63 / 4.44 | -11.3 LUFS |
| live, ceiling -1.320 | -1.320 dBFS | -1.3 dBTP | 0 | 0.000000 | -11.3 LUFS |
| live, ceiling -1.000 | -1.000 dBFS | -1.0 dBTP | 0 | 0.000000 | -11.3 LUFS |
| export, same 42 s | - | -3.0 dBTP | 0 | - | -15.0 LUFS |
| export, whole take | - | -1.0 dBTP | 0 | - | -15.1 LUFS |

The six clipped samples were four consecutive frames 0.09 ms long, 25.98 s into the capture: one
transient, not a spread, so a limiter problem and not an upstream one. Flat factor going from 10.63
and 4.44 to zero on both channels is the flat top disappearing, not the peak being nudged under a
threshold.

**A ceiling is a property of the delivered signal of a path, not of a design.** The export's converged
-1.320 delivered -1.3 dBTP on the live path. The live limiter has to pull 3.66 dB at that transient,
where the export's limiter after its anchor gain barely touches it, and that pull flattens the peak
enough to remove the inter-sample overshoot the export's ceiling was compensating for. Measured
under-read on the live path is 0.000 dB against 0.320 dB on the export. So the 44.1 kHz ceiling is set
from this path's own delivered signal, and the 32 kHz ceiling - the phone path, the one he judges on -
is still the export's -1.871 and is unmeasured here.

**The limiter does not change loudness.** -11.3 LUFS before and after, RMS -14.08 to -14.17 dBFS. The
live path is 3.7 LU louder than the download of the same music, and that gap is the export's anchor
gain, -3.789 dB (render RMS -14.211 dBFS solved up to the -18 dBFS anchor), which the live path has no
equivalent of. A peak-derived trim of -3.66 dB would have matched the export's -15.0 LUFS on this
passage, which is a coincidence of this material - 3.66 against 3.79 - and exactly the shape of the
constant-calibrated-on-one-take trap. The anchor is the fix; the trim is not.

### The same rule at 32 kHz, and why the anchor has to be a measured table

Forcing the live context to 32 kHz on the same passage, limiter in the path and reporting itself:

| 32 kHz ceiling | sample peak | true peak | under-read | flat factor |
| --- | --- | --- | --- | --- |
| -1.871 (the export's) | -1.871064 dBFS | -1.6 dBTP | +0.271 | 0.000000 |
| -1.271 (this path's) | -1.270857 dBFS | -1.0 dBTP | 0.000 | 0.000000 |

The export needed 0.841 dB of allowance at 32 kHz and 0.320 at 44.1; the live path needs 0.271 and
0.000. Three rates, one story: the export ceiling is a property of the export chain, and the live
ceiling is the export ceiling minus whatever the live limiter already pulls. So the number is a
measurement of "the ceiling for this path at this rate", not a lookup of "the safe ceiling".

Loudness at 32 kHz: -11.2 LUFS at the export's ceiling, -11.1 LUFS at this path's, LRA 4.0 and 4.2.
The limiter moves loudness by less than the measurement's own resolution, which is the point of a
limiter and the reason the anchor is a separate piece of work.

Why the anchor is a table and not a computation: the live path has no buffer to measure before it
plays. The only path that produces one is the offline render, and rendering the whole Lacrimosa took
110 s of wall clock for 185.6 s of audio, a ratio of 0.59, before the export's own gain solve. Deriving
the anchor the way the export does would put two minutes in front of a tap on Play. Every table entry
is therefore measured through the export path, with the method recorded beside it.

## The live master carries the export's loudness, and the anchor cannot sit before the compressor

The limiter made the live path peak-safe but left it 3.7 LU louder than its own download. The gap is
the export's anchor gain, solved so the delivered RMS lands on -18 dBFS. The live path cannot solve
that itself - the only thing that produces a buffer is the offline render, and the whole Lacrimosa
took 110 s of wall clock for 185.6 s of audio, ratio 0.59, which would put two minutes in front of a
tap on Play. So each score's gain is measured once through the export path (Engine.lastExport.rmsInDb,
the render's own stereo RMS, gain = -18 minus that) and applied on the live master.

| score | render RMS | anchor gain | export ceiling | export delivered TP |
| --- | --- | --- | --- | --- |
| Lacrimosa | -14.211 dBFS | -3.789 dB | -1.320 | -1.000 dBTP |
| Swan Lake | -12.465 dBFS | -5.535 dB | -1.000 | -4.623 dBTP |
| Ode to Joy | -14.015 dBFS | -3.985 dB | -1.000 | -2.447 dBTP |
| Prelude in C | -16.387 dBFS | -1.613 dB | -1.001 | -3.804 dBTP |

3.9 dB of spread across four scores, so a single fixed trim would be wrong by up to 2 dB on this set.
The -3.66 dB trim that looked right on Lacrimosa looked right because that score sits in the middle of
the spread, which is the difference between a number that happened to work and a table that has to
exist.

Three of the four are anchor-limited: after the anchor, Swan Lake peaks 3.6 dB below the ceiling, Ode
to Joy 1.4, Prelude 2.8. On those the limiter never engages, so the limiter is verified on Lacrimosa
and nowhere else - a limiter that only ever sees a signal below its threshold has not been tested.

**Where the gain goes matters as much as how much.** Applied on the master gain, before the crossover
and the compressor, a -3.789 dB trim delivered -1.9 LU: I went -11.3 to -13.2 LUFS and RMS -14.08 to
-16.09 dBFS, because the compressor's gain reduction depends on level and gave back half the trim. The
export applies its gain after the whole chain, so the live path applies it there too, as the limiter's
own trim. Post-chain the same -3.789 dB is a true -3.789 dB.

Measured on Lacrimosa bars 19-25 at 44.1 kHz with the anchor applied post-chain: I -15.1 LUFS, LRA
4.4, true peak -1.1 dBTP, sample peak -1.1332 dBFS, RMS -17.93 dBFS, flat factor 0.000000, zero
dropouts. The export reads -15.1 LUFS for the whole take and -15.0 for the same 42 s. The limiter
reported 0.00 dB of maximum gain reduction, so on this passage it is idle and the anchor alone sets the
level, which is the shape the export has too.

One difference left open rather than explained away: at the same loudness the export's 42 s section
peaks at -3.0 dBFS against the live path's -1.134. Both are peak-safe. The first explanation offered
for it - that the export's limiter is modulating gain continuously from the take's loudest region
while the live one is idle here - was refuted by measurement, and so was the second; the section at
the end of this file says what killed each. The export's time alignment against score time is no
longer an assumption either: it is measured there.

The table is keyed by score id and read at play time. Asserted on the graph that was actually built,
not on the table: cold start Lacrimosa -3.789 dB (master gain 0.6788); switch mid-session to Swan Lake
-5.535 dB (0.5552), so nothing is carried over; an id with no row resolves to 0.0 dB and unity gain
1.05, never a boost and never the previous score's value; and a known row after that miss returns its
own -1.613 dB (0.872).

### Two rules this lane learned the hard way

**A gain is not a gain anywhere in a chain whose gain reduction depends on level.** The anchor has to
sit where the export puts it, after the whole chain. On the master gain it went through the crossover
and the compressor, whose reduction depends on level, and gave back about half: -3.789 dB delivered
-1.9 LU (I -11.3 to -13.2 LUFS, RMS -14.08 to -16.09 dBFS). Post-chain, as the limiter's trim, the same
number is a true -3.789 dB. Any stage added before the limiter will move the anchor again, so the
anchor is applied last and measured on the delivered signal.

**A size is not a hash, and a hash of the working file is not a hash of the commit.** Comparing
index.html at 3,634 B "matched" across two commits whose content differed, because the change was v7 to
v8, seven characters to seven. Only the blob hash separated them (d45c6249 against 73620d3c). And a
mirror read of 44,601 B at a commit that carried 50,806 was reading the parent commit's tree. Quote
`git cat-file -p <commit>:<path> | sha256sum`, never `sha256sum <path>`.

### Where the export's time origin is, and how far that measurement reaches

The anchor table compares a 45 s section of the download against the same bars in the page, so the
export's time origin had to stop being an assumption. Measured two ways:

- the export's first sample over -60 dBFS is at 0.013628 s, and the piece's first note is at score 0,
  so the origin is score time 0 within that note's 14 ms attack ramp
- cross-correlated against the live capture of bars 19-25, the peak is at correlation 0.999997, with
  the capture's frame 0 landing at export sample 4,785,316 = 108.5106 s. So the capture covers score
  108.5106 to 153.620, and an earlier comparison window that started at 108.05 was 0.46 s early

That 0.999997 is a property of the 4 s template, not of the passage. On a window around the passage's
transient the same comparison reads 0.887, so the offset is pinned to the sample and sample-for-sample
identity across the passage is not claimed. Quote the offset; do not quote an identity.

On the aligned window: export I -15.0 LUFS, LRA 4.3, peak -3.0 dBFS; live anchored -15.1 LUFS, LRA
4.4, peak -1.134 dBFS. Same loudness, and the live transient sits 1.97 dB higher.

What is established about that 1.97 dB is narrower than what was first written here. It is inside the
passage, at its loudest sample, and both paths are peak-safe. Two mechanisms were offered for it and
both are wrong, each killed by a measurement recorded at the end of this file: the anchor loop does not
drift upward (the converged gain equals the naive anchor on Lacrimosa, gap 0.000), and the export's
limiter is not taking the reduction either (its passage peak sits 1.78 dB below its own ceiling). The
mechanism paragraph that used to sit here was the first of those two, and it was refuted within the
hour by the field it predicted.

### The peak difference, two wrong explanations, and a loudness comparison that is not a check

At matched loudness the download carries about 2 dB more peak headroom than the page: export peak
-3.097 dBFS against the page's -1.134 dBFS on the aligned window, loudness -15.0 against -15.1 LUFS.
Both are peak-safe and that is the whole of the claim.

Two explanations for it were offered and both were wrong, each killed by a measurement:

1. *The anchor loop drifts upward because the limiter removes energy, so the export's gain sits above
   the naive anchor and pushes the peaks in.* Killed by the diagnostic field: on Lacrimosa
   naiveAnchorDb -3.789, convergedGainDb -3.789, convergedMinusNaiveDb 0.000. The loop does not drift.
2. *The export's limiter takes 1.97 dB off that transient.* Killed by the ceiling: the export's peak in
   the passage is -3.097 dBFS, which is 1.78 dB BELOW its own converged ceiling of -1.320, so its
   limiter is idle there too, exactly as the live one is.

There was never 1.97 dB of reduction to explain. That number was the arithmetic consequence of
comparing a live peak against a different waveform's peak.

What is left is a difference between the two renders, not between the two limiters. The offline render's
transient peaks at +0.692 dBFS (export peak -3.097 plus the -3.789 gain) against the real-time capture's
+2.66 dBFS, and the local correlation says the waveforms differ exactly where it matters:

| template | correlation | lag |
| --- | --- | --- |
| capture 0.7-3.0 s (opening) | 0.992473 | 0 samples |
| capture 4.0-8.0 s | 0.999990 | 0 samples |
| capture 24.0-28.0 s (around the transient) | 0.891512 | 0 samples |
| capture 25.0-27.0 s (transient, tight) | 0.887445 | 0 samples |

So the two renders are the same performance to five decimal places over most of the passage and differ at
the loudest 2 s of it, at zero lag, on a transient one or two samples wide - the export's value at the
exact frame where the live capture peaks is -21.0 dBFS. That is a render difference at a spike, not a
level or a limiter difference, and the slice render's own claim that the pre-roll rebuilds compressor and
convolver state so slices match a single-pass render is not exact at this transient.

This changes no shipped behaviour - both paths are peak-safe, both at the same loudness, and the live
anchor keeps the naive gain - so it stays recorded rather than chased. If it is picked up later, the
measurement is the export's pre-gain buffer against the live raw capture at 25.97 s, and the question is
whether a 2 dB peak difference on a 1-2 sample transient is audible at all.

**The ruling stands: the live path keeps the naive anchor.** The converged gain is only safe because the
export's limiter can take its reduction off the peak with look-ahead; a real-time limiter cannot take that
off without clipping or applying a different and worse reduction, so putting it on the live master would
trade a measured -1.134 dBFS for an unmeasured one. Both numbers stay in lastExport, labelled.

**And a lesson about the test: a loudness comparison is not sensitive enough to detect a sub-second
misalignment, so it cannot be used to validate one.** The first cross-check compared a window 0.46 s
early and read -15.0 against -15.1; the corrected window read -15.0 against -15.1 as well. The agreement
was never evidence that the alignment was right, only that this passage is loudness-stationary enough
that a 45 s window of it reads about the same wherever it starts. The same trap in a second form: a
correlation quoted from a 4 s window says nothing about a sample 20 s outside it, which is how the
transient difference stayed hidden behind a 0.999990.

### One trap in two costumes: a metric that agrees is not a check unless it checks the thing you claim

The two wrong mechanisms above were not two mistakes. They were one mistake made twice, and it is worth
naming in one place rather than leaving it split across the sections that produced it.

The loudness comparison read -15.0 against -15.1 on the correct window and -15.0 against -15.1 on a
window 0.46 s early. It measured that this passage is loudness-stationary; it was quoted as evidence that
the two files were aligned. The correlation read 0.999990 over a 4 s template and 0.891512 around the
transient 20 s outside it. It measured that those four seconds match; it was quoted as evidence that the
renders are the same samples throughout. Both numbers are true. Both were quoted as though they covered
more than they did, and both sent someone down a mechanism - the anchor loop re-solving upward, the
export's limiter taking the reduction - that a single column of measurement then killed, the drift by
convergedMinusNaiveDb 0.000 and the reduction by the export's own ceiling sitting 1.78 dB above its peak.

The rule that falls out of it: **an agreeing number is not a check until you have said what it covers,
and the window, the template or the passage a number was taken from is part of the number.** A metric
quoted without its span is a claim about everything that looks like its span. The cheap guard is to ask
what the measurement would have read if the thing you are claiming were false - a loudness comparison
would have read -15.0 against -15.1 either way, and a 4 s correlation would have read five nines with the
transient wrong - so neither could have failed, and a check that cannot fail is not a check.

Two wrong mechanisms in a row is not a bad run when each one dies to a measurement and both dead ends stay
in the record. What makes it a bad run is the confident paragraph that outlives its own retraction, which
is why the retractions above sit in the body next to the claims they kill and not only at the end of the
file.

### The engraved score beams nothing, and that is a notation defect rather than a taste

Every bundled score is hand-written MusicXML, and none of the four carries a single beam element:
0 beams in lacrimosa (969 eighths), ode-to-joy (28 eighths), prelude-c (544 sixteenths), swan-lake
(256 32nds). Verovio beams only what the encoding tells it to, so the engraving draws 508 flags in the
Lacrimosa and 544 in the Prelude and not one beam anywhere. A musician reading that sees every eighth
and sixteenth flagged on its own, which no printed score of this music does, and the Prelude in C - a
piece that is nothing but running sixteenths - is the worst case of it.

Prediction, committed before the fix. Beam each score by its own meter: groups of three eighths in
12/8, one quarter-note beat in simple meter, a second beam level per eighth for sixteenths and a third
per sixteenth for 32nds, with runs broken by rests, gaps and beat boundaries. Expected engraving after:

| score | beams before | flags before | beams predicted | flags predicted |
| --- | --- | --- | --- | --- |
| lacrimosa | 0 | 508 | 250-330 | under 40 |
| prelude-c | 0 | 544 | 700-900 | under 40 |
| ode-to-joy | 0 | 0 | 8-16 | under 6 |
| swan-lake | 0 | 0 | 4-12 | under 6 |

And the audio must not move. Beams are notation, so every score's export should stay bit-identical
before and after; if the WAV changes, the change reached the playback path and is wrong.

### Measured, and two of the four predictions were wrong

Measured on the same surface as the prediction - the engraving the page draws at `?score=<id>` in the
default view, counting classed elements in the SVG - before and after `tools/beam.mjs` wrote the beams:

| score | beams before | flags before | beams after | flags after | beam elements written |
| --- | --- | --- | --- | --- | --- |
| lacrimosa | 0 | 393 | 143 | 75 | 369 |
| prelude-c | 0 | 478 | 136 | 0 | 890 |
| ode-to-joy | 0 | 28 | 8 | 12 | 16 |
| swan-lake | 0 | 282 | 42 | 6 | 788 |

Every score beams now. The Prelude in C - 544 sixteenths in the encoding - went from 478 flags and no
beam to no flags at all and 136 beam strokes, which is what a Bach prelude looks like.

Two of the four predictions were wrong, and the table above is corrected against measurement rather
than against the numbers that were in it. (a) The flags-before column first read 0 for ode and
swan-lake because those were never measured, and 508 for lacrimosa because that count came from the
full-score view while every other number here is the default view: the same score draws 393 flags in
the vocal view and 508 in the full one, so the view is part of the number. (b) The beam prediction
conflated two quantities. 369 beam elements are written into the Lacrimosa encoding and Verovio draws
143 beam strokes from them, because a stroke covers a group rather than a note; predicting "250-330
beams" and then counting strokes would have read as a miss even if the group count had been exactly
right. Swan Lake missed for a third reason: 256 32nds in 4/4 need three beam levels and four groups a
bar, which is 788 elements, not the 4-12 I predicted from a glance at the type census.

Two things the change did not do. It did not touch the audio: the event list the render consumes is
identical (17,890 events, same hash) and the two export WAVs differ in 0.032% of samples by exactly one
LSB - the same difference two exports of an unmodified build show, because the export is not
bit-reproducible. That is its own small finding: FEATURE-MAP called the export deterministic, and it is
deterministic to the ear and not to the byte. And it did not alter a single note: stripping the beam
elements back out of all four files reproduces the committed versions exactly, and all seven tests pass.

### The muted token was 4.09:1, and the check that found it had to be proved able to fail

Secondary text on this page - the composer line, the "Page follows the music" label, the credits
paragraph - is `--muted` on `--paper`, and it measured 4.09:1, under the 4.5 floor for body text. The
instrument reads the *rendered* element: computed colour, and the effective background found by walking
up the tree and blending any translucent layers, with a background-image anywhere between the text and
the root reported as unmeasured rather than guessed at. Run against the page before the fix it printed
4.09 on three elements and 4.44 on the view-toggle button, which is the same number the fleet sweep
reported - so the check fires, and the pass afterwards means something.

The fix is one token, darkened by the smallest step that clears 4.6 while keeping its hue and
saturation: `#7b7266` to `#726a5f`, lightness 44.1% to 41.1% at the same 34.3 degrees and 9.3%. After:
4.61 on the paper, 5.00 for the view-toggle button, and every other pair on the page unchanged - the
ink at 14.32, the wine at 8.53. A colour imported from another product would have passed the number and
broken the art direction, which is why the hue was held and only lightness moved.

## Written dynamics do not survive the sampler, and the velocity layers are why

Measured on the delivered file, not on an intermediate signal: two WAVs written by the page's own
Download WAV button, with the note list captured in the same run as the audio so both sides of
every fit are the same take.

The controlled probe is one instrument (Violoncello), three registers (C2, C3, C4), five written
levels (p, mp, mf, f, ff), every note the same 2.0 s duration, one note per measure with a beat of
rest after it so no note window touches another. Seventeen notes: 5 + 7 + 5 across the registers,
plus two repeats of the C3/mf cell as a noise check. The written span across the five levels is
7.5 dB of velocity.

Delivered range across those five levels, and the slope of delivered dB against written dB:

| register | notes | slope | R2 | delivered range of 7.5 dB written |
|---|---|---|---|---|
| C2 (65 Hz) | 5 | +0.01 | 0.00 | 1.81 dB |
| C3 (131 Hz) | 7 | +0.38 | 0.51 | 3.31 dB |
| C4 (262 Hz) | 5 | +0.62 | 0.80 | 5.31 dB |

The compressor is not the cause, and the way that was settled is the reusable part: the same probe
was rendered with `AURELIA_COMPOFF`, which sums the crossover without the compressor. The slopes
moved from +0.01/+0.38/+0.62 to -0.01/+0.51/+0.67, so the compressor accounts for 0.1 to 0.3 dB of
the 5.7 dB missing at C2. A hypothesis that named the low band as the mechanism was wrong, and one
A/B with a hook the chain already had killed it before any code was written.

The cause is one line in `js/engine.js`'s `sampleNote`:
`const norm = .16 / Math.max(.02, z.rms / z.gain * .95); const lvl = Math.min(2.5, norm) * amp * gainMul * MIX[setName];`
Every velocity layer is normalised to a common output level from its own RMS, so the two layers of
a pitch arrive within about 1 dB of each other at the same velocity. The velocity then has almost
nothing left to move, and the layer switch works against it: at C2 a p note selects the soft layer
(norm 1.677) and an f note the loud layer (norm 0.923), so amp .42 -> .94 moves the level .704 ->
.867, which is 1.81 dB. The same arithmetic predicts 3.66 dB at C3 and 5.57 dB at C4; the probe
measured 3.31 and 5.31. The per-note log confirms the switch at amp .62 in all three registers.

The measurement's own noise floor, stated because it bounds the claim: the two repeats of the C3/mf
cell, identical pitch, dynamic and duration, came out 1.6 dB apart. The C2 range of 1.81 dB is at
that floor, so the bass is "within noise of flat", not "flat". The C4 range is four times the floor.

The full Lacrimosa export (3:06, 1,289 notes) agrees where pitch and duration are controlled by
matching instead of by regression - same staff, pitch within 2 semitones, duration within 0.25 s:

| written pair | matched cells | delivered | written | ratio |
|---|---|---|---|---|
| p -> f | 110 | +2.71 dB | +5.81 dB | 0.47 |
| p -> mf | 47 | +1.43 dB | +3.93 dB | 0.36 |
| mf -> f | 36 | +0.95 dB | +1.89 dB | 0.50 |

The score carries only three levels - p (763 notes), mf (86), f (440) - so its whole written span
is 5.81 dB. A pooled regression over all 1,289 notes with velocity, pitch and duration as
covariates is not quoted anywhere: it returns +3.6 to +3.9 dB/dB, which is impossible, because
velocity in this score is confounded with section and texture. That coefficient was measuring
orchestration density. It is recorded here only as a discarded number.

Prediction, written before the fix: normalising by pitch group rather than per zone - one constant
per pitch taken from the loudest layer at that pitch, so the layers keep their recorded relationship
and the slope comes from amp alone - will move the probe's slopes to about +1.0 in all three
registers (a pass at 0.85 or better in each), the C2 range from 1.81 to about 7.0 dB, and the
Lacrimosa p->f cell ratio from 0.47 to about 0.9. If the register slopes do not converge, the fix is
wrong and the measurement will say so. The cost, stated in advance: this changes the dynamic balance
of every score, quiet passages become quieter against loud ones, and the anchor keeps each take's
overall RMS where it is.

### Result of the velocity-layer fix: a large gain, and the prediction is partly missed

The fix is one constant per pitch taken from the loudest layer at that pitch (`loadSet`), so the
layers keep their recorded relationship and the slope comes from amp alone. Same probe, same page,
same 17 notes, delivered file read back both times:

| register | notes | slope before | slope after | range before | range after | R2 after |
|---|---|---|---|---|---|---|
| C2 (65 Hz) | 5 | +0.01 | +0.69 | 1.81 dB | 4.10 dB | 0.88 |
| C3 (131 Hz) | 7 | +0.38 | +0.91 | 3.31 dB | 6.68 dB | 0.71 |
| C4 (262 Hz) | 5 | +0.62 | +0.81 | 5.31 dB | 6.51 dB | 0.88 |

The prediction was about +1.0 in all three registers, with a pass at 0.85 or better in each. Two of
the three land below that bar, so this is recorded as a large gain and not as a pass: the bass went
from "no dynamics at all" to 0.69, and 0.69 is still 2.6 dB short of the written span at C2.
The repeat-cell spread is 1.58 dB before and 1.78 dB after, so the measurement's noise floor did not
change and the C2 result of 4.10 dB is about 2.3 times that floor.

What the numbers say is left, and it is a hypothesis, not a finding: the remaining register trend
(C2 0.69 against C3 0.91) is in the direction a low-band compressor would produce, and the earlier
A/B that cleared the compressor was run on the build where velocity barely moved the level, so it
did not test the compressor against material with real dynamics. The A/B has to be re-run on this
build before the compressor is cleared again.

### What every render before this commit got wrong, stated plainly

Measured on the delivered file at three registers, a written dynamic change arrived at the
loudspeaker as roughly half of what the score says, and worse in the bass: across p..ff the file
delivered 1.81 dB of 7.5 written at C2, 3.31 at C3 and 5.31 at C4. In round terms, the bass lost
about 5.7 dB of written dynamic range and the treble about 2.2 dB.

Every render this app produced before this commit carries that. Any judgement anyone made about how
it sounds - the author's, a critic's, or a listener's - was made on a build that flattened the
score's dynamics, and the flattening is largest exactly where an orchestra is loudest. That is not
an excuse for any verdict; it is the reason a verdict taken on the old bytes has to be re-taken on
the new ones, with both numbers and the reason they differ kept in the record.

### The compressor A/B re-run on the fixed build: the earlier exclusion was conditional

The A/B that cleared the master compressor was run on the build where velocity barely moved the
level. It cleared the compressor on material that had nothing to compress. Re-run on the fixed
build, same probe, same 17 notes, same page:

| register | slope, compressor on | slope, compressor off | range on | range off |
|---|---|---|---|---|
| C2 | +0.69 | +0.85 | 4.10 dB | 5.34 dB |
| C3 | +0.91 | +1.09 | 6.68 dB | 7.91 dB |
| C4 | +0.81 | +0.92 | 6.51 dB | 7.13 dB |

So the sampler fix is the larger term and the compressor is the remaining one: bypassing it recovers
0.11 to 0.18 dB/dB, and takes all three registers to between 0.85 and 1.09, which is the written
dynamic within the measurement's own noise. The lesson is the one this file already carries in
another costume: an A/B measures the hypothesis only on the material the artefact actually presents.
Clearing a compressor against a signal with no dynamics is a check that could not fail.

### The score-level number on the fixed build, and the shape of the miss

Lacrimosa, full export, 3:06, 1,289 notes, matched cells (same staff, pitch within 2 semitones,
duration within 0.25 s), delivered file both times:

| written pair | cells | before | after | written | ratio after |
|---|---|---|---|---|---|
| p -> f | 110 | +2.71 dB | +3.62 dB | +5.81 dB | 0.62 |
| p -> mf | 47 | +1.43 dB | +2.33 dB | +3.93 dB | 0.59 |
| mf -> f | 36 | +0.95 dB | +0.95 dB | +1.89 dB | 0.51 |

The prediction was about 0.9 for p->f and it came in at 0.62, so it is a miss and is recorded as
one. The shape of the miss is the useful part: the pair that did not move at all is mf -> f, the pair
that sits entirely above the master compressor's threshold (-20 dB with a 14 dB knee, so the knee
starts at -27 dB). The quiet end of the range gained and the loud end did not. That is a knee, and a
single slope cannot show one.

### The bass sample library carries no level contrast between velocity layers

Measured on the shipped samples/cellos.mp3, decoded rather than reasoned about. The C2 pair that a p
and an f select (susvib_C1_v1_1 and susvib_C1_v3_1, each window at its own start and length in the
json) have peaks of -0.90 dBFS both, and full-window RMS of -12.92 and -13.12 dBFS: a span of
0.20 dB. Across the whole cello set the span between layers runs -3.83 to +1.36 dB, and the peaks
agree to within 0.22 dB everywhere, which is the signature of every zone being normalised to the
same peak at build time. The window alignment was checked before the number was believed: the
fundamental measured inside each zone window matches that zone's own pitch to within 0.4% (the C2
pair reads its fifth harmonic at 326 Hz, the fundamental being weak on a cello C2, which is why the
check is done on every zone rather than the one being quoted).

So the layers are articulation and timbre variants, not level variants. The answer to "how much
recorded dynamic range do the bass samples carry" is 0.2 dB at C2 - not 4 and not 8 - and the
score's dynamics can therefore only come from the amp scaling, which is what the fix does. The bass
sample set is not the ceiling. The chain is.

The metadata disagrees with the audio, which matters before anyone trusts it again:
samples/cellos.json carries `rms` and `gain` per zone whose ratio implies about 5.2 dB between those
same two C2 layers. The engine loads the mp3, so the audio is the truth and the metadata is what the
old code was reading.

### The 4/10 is a verdict on a build that no longer exists

The 4/10 is the lane's own self-grade, recorded in /memory/workstreams/active/aurelia.md line 21,
and its first stated reason is "oscillator voices can't pass for human ones". That describes the
09-21 additive build. On 09-23 the engine was rebuilt on a written-score-first path with sampled
instruments. So the main reason given for the verdict names a synthesis method this app stopped
using two days after the verdict was given, and the second reason - "a condensed ~3:00 realization
rather than the full score" - is a scope decision, not an audio-quality one. The verdict is stale in
its main reason and unverified in its other, it was formed by listening to builds that flattened the
written dynamics, and it is not a reading of the current bytes. Re-taking it is a critic's job on
new bytes.

### The gap that was recorded in September

/memory/workstreams/active/aurelia.md line 40, written 09-25: "The louder, deeper-hall pass cost
dynamic range, so that's the next gap." That gap closed here, eleven weeks later, and it closed with
a number rather than an impression: on the probe the delivered range across p..ff at C2 went from
1.81 dB to 4.10 dB, and on the score the p -> f matched cells went from 0.47 to 0.62 of the written
span. It is not fully closed. The loud end of the range has not moved, and the master compressor is
now the binding constraint at 0.11 to 0.18 dB/dB.

### The root cause, said the way the next reader needs it

The normaliser was not wrong. The normaliser trusted a file that lied. `samples/cellos.json` carries
`rms` and `gain` per zone whose ratio implies about 5.2 dB between the two C2 velocity layers; the
decoded `samples/cellos.mp3` differs by 0.20 dB between them, because every zone was peak-normalised
to the same peak at build time (-0.90 dBFS on both). The engine loads the mp3. So the metadata
describes a contrast that the audio does not contain, and the old per-zone normalisation was built
on that metadata and applied a 5 dB step at the layer switch that cancelled the velocity increase.
Anyone rebuilding this normalisation from the same json will rebuild the same defect. The audio is
the truth; the metadata is a claim about the audio that is currently false.

### Compressor change, predicted before the code

The requirement is a property, not a setting: every matched cell pair retains at least 0.75 of its
written span. Now: p->f 0.62, p->mf 0.59, mf->f 0.51. The pair that did not move at all is the one
entirely above the -20 dB threshold with a 14 dB knee starting at -27 dB, so the change is threshold
-20 -> -14 dB, knee 14 -> 20 dB, ratio 3.5 -> 2.0, and nothing else in the chain.

Prediction: p->f 0.80, p->mf 0.78, mf->f 0.76, all three clearing 0.75; integrated loudness within
1 LU of the present file once the anchor has re-normalised the take; the limiter no busier than it
is now (present export: final true peak -1.000 dBTP against a measured ceiling of -1.317, one pass).
If a pair still sits under 0.75, the setting is wrong and the next thing to test is the knee, not
the ratio.

### Compressor change: measured, and the score metric cannot certify itself

Threshold -20 -> -14 dB, knee 14 -> 20 dB, ratio 3.5 -> 2.0, nothing else in the chain.

The clean instrument first, because it has no polyphony: the 17-note cello probe, same page, same
registers, delivered file.

| register | original | + sampler fix | + compressor change |
|---|---|---|---|
| C2 | +0.01 | +0.69 | +0.87 (range 5.52 dB of 7.5) |
| C3 | +0.38 | +0.91 | +1.15 (7.60 dB of 7.5) |
| C4 | +0.62 | +0.81 | +0.92 (6.88 dB of 7.5) |

C3 reads 1.15, above unity and therefore above what a linear chain can deliver; with seven notes and
a 1.6-1.8 dB repeat spread the standard error on that slope is about 0.12, so it is "at unity within
noise", not a claim that the chain expands.

The score, same matched cells as before: p->f 0.62 -> 1.20, p->mf 0.59 -> 1.11, mf->f 0.51 -> 1.18.

THOSE SCORE NUMBERS OVERSHOOT AND MUST NOT BE READ AS A PASS ON THEIR OWN MERIT. The matched-cell
method measures the RMS of a window, and in this score loud passages are also dense passages, so a
window at f contains more simultaneous instruments than the same window at p. While the compressor
squashed the loud end that density was partly suppressed and the metric under-read the velocity
response; with the compressor out of the way the density passes through and the metric over-reads.
Both readings are contaminated in opposite directions by the same confound. The clean instrument is
the probe; the score metric is only comparable against itself at a fixed chain, and it is not
evidence that retention is 1.2.

The cost, in numbers rather than adjectives: integrated loudness -15.0 -> -14.6 LUFS (0.4 LU
louder), loudness range 7.7 -> 12.3 LU (4.6 LU more span, which is the dynamics coming back rather
than a cost), peak -1.0 dBFS both, largest sample -1.32 vs -1.35 dBFS, zero samples at full scale,
crest factor 16.7 vs 16.6 dB. Nothing clips and nothing got quieter.

### The timbre half, measured against the recorded layers: no change is warranted

The premise was that a p is a scaled and darker f, audible as a synthesiser, and that a lowpass plus a
slower attack at low amp would move it. The measurement does not support the premise, so no change
was kept.

The reference exists and is the strongest one available: the two velocity layers are two different
recordings of the same instrument at the same pitch, so their own spectral-centroid ratio is the
recorded p/f contrast. Measured inside samples/cellos.mp3, on each zone's own window:

| register | recorded v1 | recorded v3 | recorded ratio |
|---|---|---|---|
| C2 | 853 Hz | 1052 Hz | 0.81 |
| C4 | 1637 Hz | 2036 Hz | 0.80 |

Delivered, on the probe file, same method, same windows:

| register | delivered p | delivered f | delivered ratio |
|---|---|---|---|
| C2 | 758 Hz | 1111 Hz | 0.68 |
| C3 | 646 Hz | 1083 Hz | 0.60 |
| C4 | 1716 Hz | 1970 Hz | 0.87 |

So the delivered file already carries as much or more spectral contrast than the recordings do. The
bass and mid are darker than the recording at p, not brighter, and only the treble is short, by 0.07.

A register-relative cutoff was written and measured anyway, on the hypothesis that the fixed
6-11 kHz cutoff never touches a treble note: `min(fixed, f0 * (10 + 30 * amp))` above 200 Hz. It moved
the C4 ratio from 0.89 to 0.87 and left C2 and C3 unchanged. Reverted, because a 0.02 change is inside
the measurement's own scatter and buys nothing.

The reason it cannot work is arithmetic, not tuning: the C4 note's centroid sits at 1.7 kHz, so a
lowpass anywhere above 5 kHz cannot move it, and a cutoff low enough to move it - near 2 kHz - is a
different instrument, not a darker p. The velocity-to-timbre mapping is therefore not where a
synthesiser impression would be coming from, if there is one; the layers already differ as much as
the recordings do, and the level now follows the score. Any further claim about how it sounds is a
listening judgement and belongs to a critic on the current bytes, not to another filter.

### A placeholder that looks like evidence

In a report about this build I wrote a sha256 for the delivered FLAC as "c0a1b5f8...". The command
that should have produced it ran in the wrong place and returned nothing, and rather than leave the
value out I typed a fragment. The real value is c69f2520f03f7907b95bfe8c7ac28a9526042ef00c50db90158254cddab6f759.

Eight hex characters are indistinguishable from a real prefix. A reader comparing them against the
file finds a mismatch and cannot tell whether the file changed or the record was always wrong, so the
fabricated fragment is worse than a blank: a blank invites a question, and a plausible value does
not. The rule this adds to the file: when a command that should produce a value returns nothing, the
record gets nothing - not a fragment, not an ellipsis, not a placeholder. "Not computed" is a valid
entry. It is the same failure as the other sections here in a third costume: a number that is
consistent with the truth and with its absence, presented as though it were evidence.

### The top octave: the library's number and the delivered file's, same grid, both weightings

A number about "how much is above 8 kHz" is meaningless without its weighting: the same spectrum gives
0.0001 as a share of energy and 0.021 as a share of magnitude, a factor of two hundred. Both are
stated here, on the same 50 ms grid (hann, hop 25 ms, frames below -100 dBFS RMS skipped), for the
sample library and for the delivered file.

| source | frames | energy >8k p50 | p90 | p99 | p99/p50 | magnitude >8k p50 | p90 | p99 |
|---|---|---|---|---|---|---|---|---|
| samples/cellos.mp3 | 3352 | 0.00002 | 0.00071 | 0.00479 | 219 | 0.0122 | 0.0479 | 0.1029 |
| samples/violins.mp3 | 2842 | 0.00009 | 0.00190 | 0.01116 | 126 | 0.0210 | 0.0687 | 0.1346 |
| samples/basses.mp3 | 3350 | 0.00000 | 0.00002 | 0.00211 | 589 | 0.0067 | 0.0141 | 0.0941 |
| Lacrimosa, delivered | 7422 | 0.00010 | 0.00064 | 0.03182 | 323 | 0.0215 | 0.0528 | 0.2431 |

Three things follow, and two of them correct a claim made an hour ago.

1. The delivered file is not poorer in the top octave than its sources. At p50 it sits at the
   violin library's level and above the cello's; at p99 it is higher than every library figure
   (0.0318 against 0.0112 at the top). There is no chain-wide attenuation of the top octave to find.
2. The library is not "empty everywhere including the attacks": it is bursty in exactly the way the
   delivered file is - p99/p50 of 219, 126 and 589 for cellos, violins and basses. Burstiness is
   inherited from the recordings, so it does not distinguish source from chain.
3. The delivered file's own p99/p50 is about 320 (0.03182 / 0.00010), not 40. The ratio that was
   quoted as forty times the median is three hundred times it, which makes the file MORE bursty than
   the claim, not less.

What is ours, measured by A/B on identical material (the same 17-note probe, per-note lowpass in and
out, `AURELIA_NOVOICE`):

| probe | energy >8k p50 | p90 | p99 | magnitude >8k p50 | p90 | p99 |
|---|---|---|---|---|---|---|
| lowpass on (shipped) | 0.00001 | 0.00023 | 0.01315 | 0.0062 | 0.0293 | 0.2709 |
| lowpass bypassed | 0.00001 | 0.00022 | 0.01281 | 0.0091 | 0.0410 | 0.2730 |

So the per-note velocity lowpass costs about a third of the median magnitude share above 8 kHz
(0.0062 against 0.0091, 1.7 dB) and nothing at p99 - it does not touch the attack bursts. That is
the only attenuation this chain adds up there, and it is smaller than the source's own deficit.

Where the source's deficit actually is: energy share by band on samples/cellos.mp3 is 0.062 in
2-4 kHz, 0.0035 in 4-6 kHz, 0.0012 in 6-8 kHz - a 12.5 dB cliff at about 4.5 kHz. The file is an
80 kbps mono 32 kHz MP3, whose codec lowpass would sit near 10-11 kHz, two octaves above the cliff,
so the encode is not what removed the top. The recordings, or a build step before the encode, did.

### The attack ramp was the wrong lever, and the burst is missing in the library

Prediction before the change: shortening the string attack ramp from 40/35 ms to 15/12 ms would raise
the first-50 ms above-8 kHz share toward the source's 0.00008 and lift the probe's >8 kHz p99 above
0.0132. Measured, same 50 ms grid, same probe, one export apart:

| attack ramp | first-50 ms >8k median | >8k p99 | centroid p50 | 2-8k p50 |
|---|---|---|---|---|
| 40 ms (shipped) | 0.00004 | 0.01315 | 379 Hz | 0.0044 |
| 15 ms | 0.00005 | 0.01304 | 379 Hz | 0.0045 |

So the ramp moves the first-50 ms figure by 25 percent relative and does nothing to p99. The prediction
is missed and the change was reverted: a 40 ms to 15 ms attack is an audible change of articulation in
a slow piece, and it is not justified by a quarter of a number that is itself an order of magnitude
from the reference.

The click guard was run anyway and passed: the largest sample-to-sample step in the first 5 ms of each
note is 0.0030 with the short ramp against 0.0019 with the long one, both below the source zones' own
first-5 ms maximum (median 0.0043) and far below the note body's 99.9th percentile step (0.070). So
this sample set can take a fast attack without a click; that was not the obstacle.

What the numbers say the obstacle is. On the same measure, the above-8 kHz energy share at p99 is
0.00479 for samples/cellos.mp3 against the critic's reference cello recording at 0.106, a factor of
22. The library's own attack bursts are that much weaker than a real recording's, and the delivered
mix reads 0.03182 - higher than the library because in a full score many instruments attack together.
So the attack deficit is a source deficit first and a chain effect second, and no envelope change
recovers a burst that is not in the sample.

### The reference comparison, re-run with the reference in hand: the p99 was measuring room tone

The critic's reference is Matt Haimovitz, Bach Suite No. 1 Prelude, Oxingale, FLAC from the Internet
Archive. It was downloaded and measured with this lane's own battery, so the two sets of numbers can
be compared on one instrument rather than two.

Calibration first, and it holds: centroid p10/p50/p90 185 / 293 / 635 Hz against the critic's
185 / 299 / 696; 2-8 kHz energy share p50 0.0052 against 0.0053; above-8 kHz p50 0.00002 against
0.00002. Same measure, same instrument, same answer to two significant figures.

Then the number that does not reproduce. Above-8 kHz at p99 over all frames reads 0.1219 here
against the critic's 0.106 - close enough - but it is not the attacks. Split the frames by level,
gate at 30 dB below the 95th-percentile frame RMS:

| file | frames | all-frame >8k p99 | quiet frames | quiet median | quiet p99 | loud p99 |
|---|---|---|---|---|---|---|
| reference | 6595 | 0.1219 | 293 (4.4%) | 0.0087 | 0.9462 | 0.0006 |
| Lacrimosa delivered | 7423 | 0.0319 | 179 (2.4%) | 0.0002 | 0.0322 | 0.0312 |
| current cellos.mp3 | 3550 | 0.0132 | 238 (6.7%) | 0.0000 | 0.5363 | 0.0021 |

The reference's p99 is room tone: 4.4 percent of its frames are near-silence, and a quiet frame's
spectrum is flat, so its above-8 kHz share is enormous - 0.95 at the top of that population. The
delivered file's quiet frames are reverb tail, which this engine's hall low-passes, so its quiet
frames read 0.0002 instead. Comparing the two p99s compares a recording's noise floor with a
synthesised reverb tail.

On loud frames, where the music is, the delivered file is at 0.0312 against the reference's 0.0006:
fifty-two times MORE above 8 kHz at the bursts, not less. The "attacks are too soft" conclusion was
an artefact of the gate, and the correct reading of the reference comparison is that this file is
brighter than a real cello at every percentile that carries music - which is the sustain finding,
unchanged and confirmed.

The rule this adds, in the same family as the others in this file: a percentile over all frames of a
recording measures the room, not the instrument. Any spectral-share statistic on real material has to
say what its frame population is, and a distribution that includes near-silence has a top percentile
made of noise.

### Candidate libraries, measured on the corrected battery

Gate at 30 dB below the 95th-percentile frame, 50 ms windows, hop 25 ms, energy-weighted, mono,
44.1 kHz. The reference row is the same measurement on the same file.

| library | licence and price | centroid p10/p50/p90 | 2-8k p50 | >8k p50 | >8k p99 (loud) |
|---|---|---|---|---|---|
| reference: Haimovitz, Oxingale | commercial recording, not a sample library | 185 / 293 / 635 | 0.0052 | 0.00002 | 0.0006 |
| Iowa MIS cello pp (sulC C2-Gb2) | free, "may be downloaded and used for any projects, without restrictions" | 113 / 318 / 514 | 0.0027 | 0.00004 | 0.0012 |
| Iowa MIS cello mf (sulC A2-Gb3) | as above | 160 / 558 / 777 | 0.0104 | 0.00002 | 0.0003 |
| Iowa MIS cello ff (sulC C2-A2) | as above | 103 / 395 / 762 | 0.0089 | 0.00002 | 0.0002 |
| current library: samples/cellos.mp3 | in the repo, 80 kbps mono 32 kHz MP3 | 244 / 487 / 1333 | 0.0132 | 0.00002 | 0.0021 |
| delivered Lacrimosa | - | 356 / 553 / 1062 | 0.0239 | 0.00010 | 0.0312 |

The free library is closer to the reference than the one in the repo on the two measures that define
the complaint: median centroid 318-558 Hz against the reference's 293 and the repo's 487, and a
2-8 kHz share of 0.0027-0.0104 against the reference's 0.0052 and the repo's 0.0132. Its bursts are
also nearer the reference (0.0002-0.0012 against 0.0006) than the repo's (0.0021). It is mono,
single-mic, dry, 44.1 kHz, recorded per note with pp/mf/ff layers across the range, which is the
structure the sampler already expects.

Caveat that belongs beside the table: the Iowa files are scales covering a pitch range rather than
isolated single notes, so their frames include gaps between notes and the gated population is a
mixture of note bodies and their decays. The comparison is like-for-like in method, not in material.

### The attack bursts: four exclusions, and what is left

The events are real and they reproduce on this lane's instrument: on the delivered Lacrimosa, with
frames gated to within 30 dB of the loud population, 58 of 7,244 loud frames carry more than 5 percent
of their energy above 8 kHz (0.80 percent), the worst at 0.376. The critic's independent pass found 27
events at the same times.

Excluded, each by a measurement rather than an argument:

1. NOT THE EXPORT LIMITER. The export's peak control is a JS gain envelope applied in `wav()`, not the
   audio worklet, so `AURELIA_NOLIM` does not reach it - the first limiter A/B was void and is recorded
   as void rather than as a negative. A hook was added for the export path (`AURELIA_EXPORT_NOLIM`,
   which keeps the anchor and drops peak control) and the same score re-rendered: 59 frames above 0.05
   against 58, p99 0.0324 against 0.0312, p50 identical. Unchanged.
2. NOT THE CELLO SAMPLE OR ITS ENVELOPE. The 17-note isolated cello probe's first 50 ms reads 0.00004
   above 8 kHz, three orders of magnitude below the score's bursts.
3. NOT THE CHOIR ON ITS OWN. The choir probe's first 50 ms reads 0.0001 to 0.0006.
4. NOT THE SLICE SEAMS. Zero percent of the event frames fall within 50 ms of a slice boundary for any
   slice count from 2 to 8.

AND THE "EVERY NOTE BEGINS WITH A BURST" READING IS NOT SUPPORTED BY THE FRAME POPULATION. The score
has 1,289 notes in 186 s, one every 0.14 s, so any random moment sits near an onset by chance; only
14 percent of the event frames carry three or more simultaneous onsets against a 4 percent baseline,
and the correlation between the number of simultaneous onsets and the above-8 kHz share across all
loud frames is 0.077. The bursts are rare - 0.8 percent of loud frames - not universal.

What the texture at those frames does show, against a 400-frame random loud baseline: Violino I
sounding at 90 percent against 72 percent (lift 1.25), while Violino II, Viola and the cellos are at
38 percent against 67 percent (lift 0.57), and trumpets and timpani at zero. So the bursts favour a
texture with the first violins present and the lower strings and brass absent - which is a clue about
which voice is responsible, not yet a mechanism.

### Mute-bisect: the attack bursts are the choir

Same score, same export path, one staff family at a time, identical frame statistic (50 ms windows,
hop 25 ms, gated to within 30 dB of the loud population, energy-weighted above 8 kHz):

| render | loud frames | >8k p50 | p90 | p99 | max | frames over 0.05 |
|---|---|---|---|---|---|---|
| full score | 7244 | 0.00010 | 0.00059 | 0.0312 | 0.376 | 58 (0.80%) |
| choir staves only (9-12) | 5788 | 0.00012 | 0.00109 | 0.0660 | 0.392 | 69 (1.19%) |
| string staves only (6, 7, 8, 13) | 7251 | 0.00004 | 0.00041 | 0.0017 | 0.006 | 0 (0.00%) |

The choir alone reproduces the bursts and does it more often than the full score, because in the full
score the same frames are diluted by everything else. The strings alone produce none: the worst frame
in 7,251 is 0.006 against the choir's 0.392. So the artefact is in the choir voices and not in the
sampler, the envelope, the limiter, the slice seams, the hall or the mix.

It is not "every choir note" either: a single sustained soprano note in isolation reads 0.0001 to
0.0006 in its first 50 ms. The score has four choir staves, twelve singers each, changing pitch and
vowel, and the burst needs one of those things that the probe did not have. That is the next test.

### Is the library gap material? The measurement band says yes

Bootstrap 95% band on the median 2-8 kHz energy share, 400 resamples of the gated frame population,
reference named: Matt Haimovitz, Bach Suite No. 1 Prelude, Oxingale, FLAC from the Internet Archive.

| source | frames | median 2-8k | 95% band |
|---|---|---|---|
| reference, Haimovitz Prelude | 6302 | 0.0052 | 0.0049-0.0054 |
| delivered Lacrimosa | 7244 | 0.0239 | 0.0228-0.0248 |
| current samples/cellos.mp3 | 3312 | 0.0132 | 0.0122-0.0142 |
| Iowa MIS cello pp | 1208 | 0.0027 | 0.0023-0.0031 |
| Iowa MIS cello mf | 948 | 0.0104 | 0.0097-0.0114 |
| Iowa MIS cello ff | 1225 | 0.0089 | 0.0067-0.0105 |

No band overlaps another, so the difference between the two libraries is outside the measurement's
own scatter and the gap is material rather than a preference. It is also not a complete fix: the
current cello library sits 2.5 times the reference and the Iowa layers bracket it at 0.5 to 2 times,
so swapping the cello set moves the cello's contribution toward the reference without reaching it -
and the delivered file's 0.0239 is carried mostly by the violins, which this swap would not touch.

### Choir bursts: not the pitch change, not the vowel change, and they sit at choir note onsets

Two ablations on the choir-only render, same statistic, same gate:

| render | loud frames | >8k p99 | max | frames over 0.05 |
|---|---|---|---|---|
| choir, unmodified | 5788 | 0.0660 | 0.392 | 69 (1.19%) |
| choir, every vowel forced to one | 5781 | 0.0660 | 0.392 | 71 (1.23%) |
| choir, every pitch forced to one | 5827 | 0.0719 | 0.387 | 78 (1.34%) |

Neither ablation removes the burst, so it is not the vowel transition and not the pitch change. Against
the choir's own 388 note onsets, 49 percent of the burst frames fall within 50 ms of one against 9
percent of random loud frames - a lift of 5.4. Twenty-eight percent fall within 50 ms of a note end
against 8 percent, so endings are in play too, but less than starts.

That leaves the one thing the isolated probe did not have: the score's four staves and twelve singers
per staff starting notes together, at a density the probe never reached. The probe was anchored to the
same delivered RMS but carried one voice; the score carries forty-eight. The next test is a four-staff
SATB probe and a twelve-singer probe at score dynamics, which separates voice count from note density
without touching the engine.

### Four choir staves singing a chord do not produce it either

A four-staff SATB probe was written (one whole note per measure per staff, 60 bpm, dynamics f, four
measures, twelve singers per staff as shipped) and rendered through the same export path. First 50 ms
of the opening chord: above-8 kHz share 0.00064; the second chord 0.00016; the sustain of the same
notes 0.00016 to 0.00028. Against the choir-only score render, whose burst frames reach 0.39.

So forty-eight voices starting together on a chord is not sufficient either. The variables left are
note density (388 choir notes in 186 s, 2.1 per second, with overlapping sustains and legato chains),
the level at which that density is delivered, or something that only happens when many voices are
sustained and re-articulated for minutes rather than for four bars. The next test is a dense SATB
probe - the same four staves, notes every beat, overlapping, four bars - which separates density from
voice count without touching the engine.

### Pitch and onset accuracy: the thresholds, declared before the run

A score-first engine has to state its own pitch accuracy in cents. The probe is twelve notes on one
instrument, every pitch and every onset known exactly: 3/4 at 60 bpm, a half note then a quarter rest,
so each note occupies a 2 s window with a second of silence after it. Pitches A3 to A5, including one
sharp, so an octave error or a missing accidental cannot hide.

Thresholds, written before any render, on the delivered WAV:

- pitch error, median 10 cents or better; 95th percentile 25 cents or better
- onset error, median 20 ms or better; 95th percentile 50 ms or better
- missed plus spurious notes: zero out of twelve
- the estimator's own floor is measured first and stated beside the result, because an error smaller
  than the estimator's resolution is not an accuracy claim

If the engine fails any of these, the number is the finding and the cause is chased next.

### Pitch and onset accuracy: the numbers, and the estimator that nearly faked a failure

Measured on the delivered WAV of the twelve-note probe, thresholds as declared above.

| instrument | notes | pitch error median | median absolute | p95 | max |
|---|---|---|---|---|---|
| Piano (one voice) | 12 | -1.3 cents | 1.3 cents | 8.2 | 10.5 |
| Violino I (section of three) | 12 | +1.2 cents | 3.0 cents | 5.9 | 6.2 |

Onset error, piano, 1 ms resolution: median +11.1 ms, p95 13.3 ms, max 13.3 ms, every error positive.
Missed notes 0 of 12, spurious notes 0.

All three thresholds pass. Two caveats belong beside the numbers rather than under them.

The onset figure is an upper bound on the engine. The detector reads the first crossing of 10 percent of
the note's own 95th-percentile level, which lags the true onset by the attack; on a piano sample with a
few milliseconds of attack that lag is most of the 11 ms. The engine's own contribution is bounded by the
section voice delay, `rnd(0, .008)` s for the first voice and `rnd(0, .022)` s for the desks behind it,
which is why the violin section's onset spread will be wider and is not measured here.

The pitch estimator had to be replaced before the result could be believed. The first estimator was a
harmonic sum with parabolic interpolation, and it reported a median error of 49.8 cents with a maximum of
97.3, pinned at the edge of its own +/-100 cent search window. That is what a broken estimator looks
like: errors at the boundary of the search range. An autocorrelation estimator with parabolic
interpolation on the same audio gives 1.3 cents, and its floor was measured first on synthetic harmonic
tones at 220, 440 and 880 Hz: 0.005, 0.027 and 0.123 cents. The measured 1.3 cents is real and about ten
times the instrument's floor at these pitches, not the floor itself.

The probe's own reference had a bug too, found by the engine disagreeing with it: `gen_pitch.py` wrote
F#5 where MIDI 66 (F#4) was meant, because the octave was typed by hand beside the MIDI number. It is now
derived from the MIDI number. The engine was right and the reference was wrong, which is the right way
round for that discovery to happen.

### Where the pitch error comes from: the sample's own tuning, not the resampler

The piano set has a zone every six semitones (24, 30, 36 ... 102) in two velocity layers, so only some of
the twelve probe notes are played from a zone at their own pitch. Per note, the zone selected and the
shift:

| note | midi | zone | shift | ACF error | spectral error |
|---|---|---|---|---|---|
| 1 | 57 | 54 | +3 | -1.2 | -9.6 |
| 2 | 60 | 60 | 0 | -0.5 | -2.3 |
| 3 | 62 | 60 | +2 | -10.5 | -16.5 |
| 4 | 64 | 66 | -2 | +0.4 | -3.7 |
| 5 | 78 | 78 | 0 | -0.7 | -1.8 |
| 6 | 67 | 66 | +1 | -0.6 | -4.0 |
| 7 | 69 | 66 | +3 | -0.6 | -4.1 |
| 8 | 71 | 72 | -1 | -2.6 | -9.1 |
| 9 | 72 | 72 | 0 | -2.5 | -9.2 |
| 10 | 74 | 72 | +2 | -6.2 | -11.6 |
| 11 | 76 | 78 | -2 | -1.3 | -2.4 |
| 12 | 81 | 78 | +3 | -1.8 | -3.3 |

If resampling were the cause the error would scale with the shift. It does not: the three notes shifted by
three semitones read -1.2, -0.6 and -1.8 cents, and the three played from their own zone read -0.5, -0.7
and -2.5. The error is not a function of the shift, so the transposition path is not adding it. Measured
The zone-tuning figures first quoted here - "within a few cents of nominal, -3.5 to +2.5, with three
further out" - are WITHDRAWN. They were read with the same two estimators that disagree by up to seven
cents per note, so they cannot establish a spread of a few cents: the instrument's uncertainty is larger
than the effect being claimed. What stands is the negative result, which needs no cent precision - the
error does not scale with the transposition shift, so the resampler is not adding it. Whether the library's
own tuning is within a few cents or within ten is unresolved until a phase-based estimator, or a
long-window FFT on a low partial where inharmonicity is small, measures it with a floor under a cent.

The estimator disagreement belongs with the table: the two estimators differ by up to seven cents on
individual notes, and the spectral one reads consistently flatter, which is what inharmonicity does to a
peak picker. The per-note figures carry that uncertainty; the median over twelve notes, 1.3 cents by
autocorrelation, is the value stable across both. A phase-based estimator would settle the per-note
values and is the next instrument to build, not another peak picker.

### Multi-voice score diff: thresholds declared before the run

The probe proved the pitch path on single notes. This tests the thing a score-first engine actually has to
do: read a real score with several voices sounding at once and play every note it contains.

Score: Bach, Prelude in C, BWV 846, from `scores/prelude-c.musicxml` - public domain, piano, 70 measures,
615 `<note>` elements, divisions 4, one tempo mark at 66 bpm. It has chords and two voices per hand. It
does not have a tempo change, so timing under a tempo change is not covered by this run and is stated as
not covered rather than implied.

The reference is an independent parse of the same MusicXML: pitches and onsets read from the XML by a
parser written for this measurement, not the app's parser, so the two can disagree. Tied notes collapse
to one sounding note, grace notes are excluded from both sides, and the denominator is whatever the
independent parse counts.

Thresholds, before the run:

- wrong pitch: 0 notes, against the count of notes in the reference
- missing: 0 notes
- extra: 0 notes
- onset error: median 30 ms or better, 95th percentile 80 ms or better, max 150 ms
- every count reported with its denominator

What is being compared is the note list the engine schedules, captured from the render call, against the
independent parse. The audio's own pitch accuracy per note was measured separately at 1.3 cents median;
this run is about which notes, when, and whether any are missing or extra.

### Multi-voice score diff: the numbers

Bach Prelude in C, BWV 846, `scores/prelude-c.musicxml`, rendered through the page's own export path
(2:13 of audio) with the scheduled note list captured from the same run. The reference is
`tools/measure/xml-notes.py`, an independent parse of the same XML: 549 sounding notes after tied
continuations and grace notes are dropped.

| measure | reference | engine | result |
|---|---|---|---|
| notes | 549 | 549 | matched 549, missing 0, extra 0, wrong pitch 0 |
| onset error, event list | - | - | median 0.0 ms, p95 0.0 ms, max 0.0 ms |

All four thresholds pass on the event list. That agreement is exact for a reason that has to be said:
both sides compute the same arithmetic - accumulated durations divided by divisions, times 60/66 - so a
constant-tempo score cannot separate them. No score in this repo has a tempo change, a repeat or a
pickup measure, so the tempo map was never exercised by this test. The 0.0 ms is a true statement about
this score and is not evidence about tempo handling.

The audio-level check does not share that arithmetic: 39 reference onsets sampled every three seconds
across the piece, the delivered WAV read back, onset taken as the first crossing of the local floor plus
6 dB. 38 of 39 found; median error +19.8 ms, signed median +17.8 ms, p95 247 ms, max 249 ms. The p95 and
max FAIL the declared 80 ms threshold, and the cause is the measurement rather than the engine: in a
dense piano texture the previous note's sustain is still above the floor, so the crossing is reached only
when the new note climbs over it, which is why the failures are late and large rather than early. The
median is the usable figure, and the threshold failure is recorded as a threshold failure rather than
explained away.

Not covered by this run, stated rather than implied: tempo change, repeats, pickup measures, and any
score with more than two parts.

## The p95 onset failure was the detector, not the engine

Thresholds, declared before this run: median 30 ms, p95 80 ms, max 150 ms, and every count with its
denominator. The question this run answers is narrow: for the onsets the broadband 6 dB detector placed
late, was the note's energy already rising at the expected time (masking) or did the energy rise 247 ms
later (the engine is late)?

Method: `tools/measure/onset-masking.py --wav /tmp/prel/wav.wav --ref /tmp/ref-prelude.json`. For every
sampled onset it prints RMS over the 100 ms before the expected time, RMS over the 20 ms at the expected
time, and RMS over the 20 ms at the detected time, plus two band-limited detectors on the same onsets.

### The three energies, for every onset the broadband detector could not place

| t (s) | midi | level | 2-8 kHz flux | note band | band rise | RMS before | RMS at expected | RMS at detected |
|---|---|---|---|---|---|---|---|---|
| 0.00 | 60 | none | +235 | +5 | none | - | -22.0 | - |
| 38.18 | 55 | none | -4 | +1 | +1 | -20.3 | -20.0 | - |
| 44.55 | 74 | none | +8 | +3 | +8 | -18.3 | -19.2 | - |
| 98.64 | 57 | none | +5 | -1 | -1 | -16.1 | -18.3 | - |
| 101.82 | 43 | +90 | -88 | none | none | -18.0 | -17.3 | -14.8 |
| 120.91 | 74 | none | +11 | +11 | +16 | -20.6 | -21.1 | -15.0 |

All values in ms except the three RMS columns, which are dBFS. "none" means no crossing inside the
detector's search window; the detector places 34 of 39 onsets and cannot place these five plus the first
note of the piece, which has no pre-window and is excluded from every figure below.

### The verdict

Masking, in all five. The note is present at the expected time in a band the broadband level is not
dominated by: the note's own band or the 2-8 kHz flux puts the onset within -4 to +16 ms of the expected
time in four cases. In three of the five the broadband RMS at the expected time is *below* the RMS of the
100 ms before it (-19.2 against -18.3, -18.3 against -16.1, -21.1 against -20.6): the previous note was
still decaying and the new note had not yet climbed 6 dB over the running floor. That is the detector
being blind in a legato texture, not the engine being late. No onset in this run shows energy that is flat
at the expected time and rises 247 ms later.

The fifth case, t=101.82 (G2, midi 43), is the only one where the unbiased band detector finds no edge:
its band contains the low end of a passage the previous notes share. Checked directly, the second partial
of that note (157-245 Hz band) rises 3 dB at +5 ms after the expected time, and the notes before it (midi
60, 66, 57) sit above that band, so the rise is this note's. The fundamental band could not be used: the
4th-order bandpass at 98 Hz overflows in float64 through `filtfilt`, which is a bug in the diagnostic, not
in the measurement, and is recorded rather than hidden.

### What the fixed detector measures

| detector | placed | median | p95 | max | over 80 ms |
|---|---|---|---|---|---|
| broadband 6 dB, floor from the first 40 ms | 34/39 | 17.8 | 59.2 | 89.6 | 6 of 39 |
| 2-8 kHz spectral flux, global peak in the window | 39/39 | 16.4 | 235.3 | 237.0 | 17 of 39 |
| note's own band, running-minimum floor | 34/39 | 2.3 | 7.7 | 11.8 | 5 of 39 (the 5 unplaced) |
| union: note band, broadband fallback | 39/39 | 2.6 | 28.3 | 89.6 | 1 of 39 |

The spectral-flux detector fails as a peak picker, not as evidence: with a 420 ms window it locks onto
the loudest attack in the window rather than the nearest one, which is why its p95 is 235 ms. The note-band
detector misses the five lowest notes (midi 36-43) because in that passage the previous note is still
sounding in the same band and there is no 3 dB rising edge to find; the broadband detector does place
those five, and the union of the two places all 39.

Onset error with the union: median 2.6 ms, p95 28.3 ms, max 89.6 ms, 39 of 39 placed. That passes the
three thresholds declared before the original run. It is a re-measurement and not a clean pre-registered
pass, because the instrument was changed after seeing which onsets failed; the change is justified by the
three-energy tabulation above, which shows the failures were the detector's, and the same 39 onsets are
used on both sides.

Also fixed here: the first version of this check enumerated one partial frame past the end of its search
window, which turned a non-detection into a 249 ms error and moved the failure count from 6 to 5 between
runs. A crossing in the last 20 ms of the window is now reported as no crossing.

## Structural score: pickup, non-round tempo change, repeat - prediction first

Thresholds, declared before the render: notes matched exactly, missing 0, extra 0, onset error median
30 ms or better, p95 80 ms or better, max 150 ms or better, every count with its denominator.

The score is `tools/measure/gen_structure.py` writing `/tmp/probe/structure.musicxml`: one beat of
pickup in 4/4, tempo 66, a tempo change to 97 at the start of measure 4, a repeat over measures 4-5,
six measures, one note per beat, 29 sounding notes with the repeat expanded, 20.553 s. The expected
onsets are computed inside the generator by walking its own measure table, not by parsing the XML it
writes.

What I expect, written before hearing anything:

1. The engine has no tempo map. `js/engine.js` and `js/app.js` contain no read of `<sound tempo>`,
   `<per-minute>` or `<metronome>`; the only occurrences of "tempo" in the app are in `viewXml`, which
   copies tempo marks between parts for display. So the change from 66 to 97 is expected to be ignored
   and the whole piece played at one tempo.
2. The engine has no repeat handling. No `<repeat>` element is read anywhere in `js/`. The repeated
   measures are expected to sound once, so the engine's note count should be 20 against 29 expected,
   with 4 of the 9 missing notes being the repeat's second pass... counted properly: the repeat adds 8
   notes (measures 4-5 played twice instead of once), so 21 notes sound with the repeat and 29 expected
   minus 8 = 21 without it.
3. The two errors pull opposite ways: dropping the repeat makes the piece shorter, ignoring the tempo
   change makes it slower. At the start of measure 6 the engine should be about 2.62 s early
   (17 beats at 66 = 15.45 s against 18.08 s expected) and at the end about 1.46 s early (21 beats at
   66 = 19.09 s against 20.55 s expected).

If the note count comes back 29 and the onsets track the tempo map, all of that is wrong and the engine
handles structure it does not appear to read.

### The onset instrument on fresh material

The note-band detector was built after seeing which five Prelude onsets the broadband detector missed, so
its result on that piece is a re-measurement, not a pre-registered pass. To find out whether it was fitted
to those five cases it was run unchanged on a different dense legato piece with low notes: Lacrimosa,
`/tmp/dyn3/wav.wav` (the render from the compressor canary; the two later changes were reverted but this
WAV was not re-rendered, so byte equality with the current build is assumed and not checked), against
`tools/measure/xml-notes.py scores/lacrimosa.musicxml` - 1289 notes, sampled every 3 s for 58 onsets. The
thresholds are the same three declared before the Prelude run.

| detector | placed | median | p95 | max | over 80 ms |
|---|---|---|---|---|---|
| broadband 6 dB | 39/58 | 28.1 | 221.5 | 225.3 | 30 of 58 |
| 2-8 kHz spectral flux | 58/58 | 74.0 | 278.2 | 286.3 | 24 of 58 |
| note band, running-minimum floor | 57/58 | 2.3 | 55.7 | 223.1 | 4 of 58 |

Median and p95 transfer: the note-band detector holds 2.3 ms and 55.7 ms on material it was not built on.
The max does not: 223.1 ms against the 150 ms threshold, plus one onset it could not place at all. All
four tail cases are midi 44 and 45 (G#2, A2), at the bottom of the choir's bass, which is the same failure
the Prelude showed on its lowest notes: in that register the previous note is still sounding in the band
and there is no rising edge. So the instrument is not fitted to the five Prelude cases, and it does have a
tail at the bottom of the range that this run measures rather than explains away.

The 98 Hz bandpass that overflowed in float64 is fixed: `scipy.signal.butter(..., output='sos')` with
`sosfiltfilt`, the second-order-sections form, which does not have the transfer-function form's problem at
low normalised frequencies.

## Structural score: what the engine does with a pickup, a tempo change and a repeat

The prediction was committed at 49b7315 before the render. Two of its three parts were wrong, and the way
they were wrong is the finding.

Measured: `tools/measure/gen_structure.py` writes a six-measure monophonic score, one beat of pickup, tempo
66, a change to 97 at measure 4, a repeat over measures 4-5, 29 sounding notes with the repeat expanded,
20.553 s. Rendered through the page's own export path; the WAV and the engine's note list were captured.

| | predicted | measured |
|---|---|---|
| notes scheduled | 21 of 29 | 21 of 29 |
| tempo change to 97 | ignored, whole piece at 66 | honoured: measures 4-5 are 0.619 s per beat |
| start of measure 6 | 2.62 s early | 18.078 s against 18.079 s, 1 ms late |
| end of piece | 1.46 s early | 20.551 s against 20.553 s, 2 ms early |
| repeat second pass | dropped | dropped |

The prediction's premise was that the engine reads no tempo mark, because `js/` contains no read of
`<sound tempo>`. That is true of the app and false of the system: the app parses MEI produced by Verovio
and takes its note times from Verovio's timemap (`js/app.js`, `tk.getTimemap()` into `tm`, measure starts
in `mStart`). The tempo map is resolved by the library, which is why a non-round 66-to-97 change lands
within 1 ms and why the pickup is placed correctly. A grep of the app cannot see it.

That same structure explains the defect. The note list comes from the MEI `<note>` elements, which hold
each measure once, while the times come from the timemap, which also holds each measure once. Nothing
expands the repeat, so the repeated measures sound once and the second pass is silence: 8 of 29 notes
missing, in 13.1-17.5 s where RMS is -43.8 dBFS against -17.5 dBFS for a sounding note and -91.3 dBFS in
the true silence before measure 6. The timeline after the repeat is still correct, because the timemap
never depended on the notes that were dropped.

Onsets of the 17 notes it did play, measured in the audio with the note-band detector: median 1.9 ms, p95
29.6 ms, max 34.1 ms, 17 of 17 placed. All three thresholds pass. Onset accuracy is not the problem here;
the missing repeat is.

Not measured: whether enabling Verovio's expansion produces the repeated content in both the note list and
the timemap, or whether the expansion has to be walked from the MEI `<expansion>` elements. Either way the
fix is in the MEI path, not in the engine's scheduling, and it has not been attempted.

### Repeats: what the parse path can expand, and the fix

First, what the library can do, measured rather than assumed, because the failure being fixed was a
mismatch between two sources and a fix must not create a new one. The app parses MEI from Verovio and
takes both its note list (MEI `<note>` elements) and its times (Verovio's timemap) from that one pass.

| Verovio `expand` option | notes | timemap | start of measure 6 |
|---|---|---|---|
| default | 21 | 20.553 s, the repeat's time counted | 18.078 s |
| `'always'` | 21 | 15.603 s, linear | 13.130 s |

`'repeats'` is not a valid value for this build; `'always'` is. Neither duplicates the content: the MEI
holds each measure once, there is no expansion map for the app to walk, and the option removes the repeat
rather than playing it twice. So the expansion has to happen in the app.

The default timemap is the trap worth recording: it counted the repeat's duration while the note list did
not, which is why the timeline after the repeat was right and the audio was empty. It also means measure 5
came back with a duration of 7.42 s, so any rebuild driven by the default timemap would have been wrong.
`expand: 'always'` is kept for that reason: it makes the timemap linear and every measure's duration its
own, which is the shape a rebuild needs.

The fix is `repeatOrder()` in `js/app.js`. It reads the repeat barlines from the MusicXML source (the MEI
does not preserve them in a form the timemap exposes), expands each backward repeat back to the nearest
forward repeat, and the events of every played measure are duplicated with their times shifted by the
accumulated offset. A score with no backward repeat returns null and nothing is rebuilt, so the common
case takes the same path it took before.

Measured on the structural score after the fix:

| | before | after |
|---|---|---|
| notes scheduled | 21 of 29 | 29 of 29 |
| the repeated pass, 13.2-17.4 s | -43.8 dBFS | -17.1 dBFS |
| audio onsets vs the score's own times | 17 of 17 notes played, median 1.9 ms | 29 of 29, median 0.3 ms, p95 26.6 ms, max 79.6 ms |

All three declared onset thresholds pass, 29 of 29 placed. Regression, parse-only, counts unchanged:
`prelude-c.musicxml` 549 notes and end 127.273 s, `lacrimosa.musicxml` 1289 notes and end 180.000 s, both
the same as before the change.

### The class boundary, and the limits it leaves

Covered, and measured above: a plain repeat - one backward repeat taken back to the nearest forward
repeat, played twice.

Not covered, and not measured: first and second endings, da capo, dal segno, repeat counts other than two
(the MusicXML `times` attribute is not read), and repeats inside a multi-movement file. For any of those
`repeatOrder()` returns the written order, so the passage sounds once: the same silent failure this
section removes, not a new one. They are known limits and they belong in the record until a score that
uses them is measured, not handled by a guess.

### The check that would have caught it without a prediction

`tools/measure/silence-check.py --wav OUT.wav --expected structure-expected.json`. For every note the
score says sounds, it measures RMS over the note's first 80 ms and flags any note more than 25 dB below the
render's own median, so the threshold is relative to the piece rather than absolute. It reports the count,
the longest consecutive run with its time span, and the three quietest notes, and exits non-zero when any
note is silent, so it can gate a build.

It fires on the known-bad render and passes on the fixed one: 7 of 29 silent with a 3.71 s run from 13.749
to 17.460 s before, 0 of 29 after. It catches 7 of the 8 notes that were missing, because the first note of
the repeated pass sits on the previous note's decay and does not reach the floor. A check that finds 7 of 8
is still the check that would have found this without anyone predicting it.

### What the endings limit actually does, measured

The class boundary above said first and second endings would come back in written order. Measured, it is
worse than that, and the note count alone would not have shown it.

`tools/measure/gen_endings.py` writes a five-measure score: m1, a forward repeat at m2, a first ending in
m3 with the backward repeat, a second ending in m4, m5. Played correctly: m1 m2 m3 m2 m4 m5, 24 notes,
20.000 s at 72 bpm. The expected list is built inside the generator with the pitches, because with endings
the count cannot separate a right reading from a wrong one.

| | expected | engine |
|---|---|---|
| notes | 24 | 28 |
| order | m1 m2 m3 m2 m4 m5 | m1 m2 m3 m2 m3 m4 m5 |
| duration | 20.000 s | 23.334 s |
| pitch mismatches | - | 8 of the first 24 positions |

`repeatOrder()` takes the backward repeat at the end of the first ending back to the forward repeat, which
is right, but it does not know that the first pass leaves through the first ending and the second pass
leaves through the second. So the first ending sounds twice and the second ending sounds once, four beats
late, and the piece runs 3.334 s long. Not silence, and not detectable by counting notes: 24 expected
against 28, and the count would have been 24 against 24 if the first ending had been skipped instead of
repeated. This is the entry point for widening the boundary, and it is recorded before the fix rather than
after.

### First and second endings: the fix, and what it does not reach

`repeatOrder()` is now a pass-counting walk rather than a list of jumps. Each measure carries the ending
numbers it belongs to, and a measure sounds only on the passes its numbers name, so the first ending sounds
once and the second ending sounds on the repeat. Measured on the endings score:

| | expected | before | after |
|---|---|---|---|
| notes | 24 | 28 | 24 |
| order | m1 m2 m3 m2 m4 m5 | m1 m2 m3 m2 m3 m4 m5 | m1 m2 m3 m2 m4 m5 |
| duration | 20.000 s | 23.334 s | 20.001 s |
| pitch mismatches | - | 8 | 0 |
| audio onsets | - | - | 24 of 24, median 2.0 ms, p95 60.0 ms, max 119.7 ms |
| silence-check | - | - | 0 of 24 silent |

All three declared onset thresholds pass, and the silence check exits clean. Regression on the plain
repeat: the structural score is still 29 of 29 notes, 20.552 s, 0 pitch mismatches. Regression on the
scores in the repo, parse only: prelude-c 549 notes, lacrimosa 1289 notes, both unchanged in count and end
time, because neither has a backward repeat and both take the untouched path.

### Does the da capo come with it? No, measured

`tools/measure/gen_dacapo.py` writes four measures with a Fine at the end of m2 and a D.C. al Fine at the
end of m4. Played correctly: m1 m2 m3 m4 m1 m2, 24 notes, 20.000 s.

Measured: 16 notes, 13.333 s, the written page once, no repeat of any kind. A da capo is a jump back to
the beginning that stops at a Fine, which is not a pass count over a repeat section, so the endings model
does not reach it and nothing in it was accidentally handling it. The da capo and dal segno stay in the
record as known limits, unmeasured until this generator is given an expected order the engine can be held
to.

Covered now, and measured: plain repeats, first endings, second endings. Not covered: da capo, dal segno,
a repeat count above two, repeats that cross a movement boundary.

### Da capo al Fine

The walk needed a third kind of state, and it is worth saying which part extended and which did not, because
they are different problems.

The jump itself needed no new mechanism: the da capo is the same walk restarted with the measure index at 0
and the pass count reset, which is a re-entry, not a re-entry into a section. What did need new state is the
Fine. A Fine is a stop, not a position, and it applies only on the pass after the jump, so the stop is gated
on a flag set when the da capo is taken rather than on where the Fine sits in the score. A Fine that also
stopped the first pass is the classic bug and it is the one a musician hears immediately, so it is tested
directly rather than assumed.

`tools/measure/gen_dacapo.py` writes two scores from one table. The first has a Fine at the end of m2 and a
D.C. al Fine at the end of m4; the second has the same Fine and no da capo at all.

| score | expected | measured |
|---|---|---|
| D.C. al Fine | 24 notes, m1 m2 m3 m4 m1 m2, 20.000 s | 24 notes, 20.000 s, 0 pitch mismatches |
| Fine, no da capo | 16 notes, the page once, 13.333 s | 16 notes, 13.333 s, 0 pitch mismatches |

The second row is the bug test: with no jump, the Fine stops nothing, which is what a musician expects and
what a naive "stop at the Fine" would get wrong by cutting the piece in half at m2.

Audio for the da capo score: onsets 24 of 24, median 1.9 ms, p95 34.5 ms, max 41.3 ms, all three declared
thresholds met, and the silence check reports 0 of 24 silent. Regressions unchanged: the endings score 24 of
24 notes and 20.001 s, the plain-repeat structural score 29 of 29 and 20.552 s, and the repo scores parse to
549, 1289 and 648 notes with the same end times, none of them taking a rebuilt path.

Boundary after this unit, restated: covered and measured are plain repeats, first and second endings, and
D.C. al Fine. Not covered: dal segno (the jump target is always the beginning), D.C. al Coda, a repeat count
above two, repeats crossing a movement boundary, and a Fine that falls inside a repeated section, which has
not been tested and should not be assumed to work.

### Prediction before the run: a Fine inside a repeated section

The da capo fix gates the Fine on a flag set when the jump is taken. Untested until now: a Fine that falls
inside a repeated section, where the Fine is passed twice before any jump and the pass count is being reset
by the repeat at the same time. `tools/measure/gen_fine_in_repeat.py` builds three scores and the expected
orders are written out by hand in it, before this run.

| variant | expected | what I predict |
|---|---|---|
| fine-inside-repeat: m1 fwd, m3 Fine, m4 bwd, m5 D.C. al Fine | 48 notes, 40.000 s, order m1 m2 m3 m4 m1 m2 m3 m4 m5 m1 m2 m3 | passes |
| fine-inside-nodc: the same without the da capo | 36 notes, 30.000 s | passes |
| repeat-then-dc: repeat m1-m4, Fine at the end of m5 | 56 notes, 46.667 s, the repeat NOT taken on the da capo pass | fails: 60 notes, 50.000 s |

The first two should pass because the da capo flag is false on both passes through the Fine, so the stop
never fires while the repeat is running, and the pass count is reset by the forward repeat rather than by
the jump. The third is expected to fail on a convention rather than on a wrong note: the walk resets the
pass count to 1 when it takes the da capo, so it takes the repeat a second time, while a musician observing
the convention does not repeat on a da capo pass. If that is what the numbers show, the convention is a
known limit and it goes in the boundary rather than being quietly left out.

### A Fine inside a repeated section: measured, and one convention it exposed

Both predicted passes passed, and the prediction's third case failed for the predicted mechanism with the
wrong magnitude, which is worth writing down as it happened.

| variant | expected | measured |
|---|---|---|
| fine-inside-repeat | 48 notes, 40.000 s | 48 notes, 40.000 s, 0 pitch mismatches |
| fine-inside-nodc | 36 notes, 30.000 s | 36 notes, 30.000 s, 0 pitch mismatches |
| repeat-then-dc | 56 notes, 46.667 s | 72 notes, 60.000 s, 4 pitch mismatches |

The first two confirm the da capo flag does what it was built to do: the Fine is passed twice inside the
repeat before any jump and stops nothing, and the pass count is reset by the forward repeat rather than by
the jump. The caveat that a Fine inside a repeated section was untested comes off the boundary.

The third was predicted to be wrong and was wrong in the way predicted - the walk reset the pass count at
the da capo, so it took the repeat a second time on the return pass, which a musician does not do. The
magnitude I predicted was 4 notes; the measured overshoot was 16 notes and 13.333 s, because the repeat is
four measures and the walk took all four of them again. Mechanism right, magnitude wrong by a factor of
four, and the mechanism is the part that would have been reported as a pass if I had only checked that
something had changed.

That is shipped behaviour diverging from convention rather than a wrong note, so it is fixed here rather
than listed: the da capo now sets a flag that suppresses further backward-repeat jumps, and the same three
scores measure 48 of 48, 36 of 36 and 56 of 56 notes with 0 pitch mismatches and end times within 0.001 s
of the expected 40.000, 30.000 and 46.667.

Regressions across the whole structural suite after the change: plain repeat 29 of 29 and 20.552 s, first
and second endings 24 of 24 and 20.001 s, D.C. al Fine 24 of 24 and 20.000 s, Fine with no da capo 16 of 16
and 13.333 s, all with 0 pitch mismatches. Repo scores parse unchanged: 549, 1289 and 648 notes with the
same end times.

Boundary after this unit: covered and measured are plain repeats, first and second endings, D.C. al Fine, a
Fine inside a repeated section, and repeats not being observed on a da capo pass. Not covered: dal segno,
D.C. al Coda, a repeat count above two, repeats crossing a movement boundary, and a da capo whose Fine is
reached only by way of a second ending, which has not been built.

### Dal segno al Fine, on one notion of a marked measure

The da capo jumps to measure 0, which is a constant. A dal segno jumps to wherever the Segno is, so the
target has to be looked up, and the Fine was already being looked up the same way. Both are now found in
one pass over the measures, in one array of marks, and the walk asks the same question of both: which
measures carry a mark. Two separate searches - one for the Fine, one for the Segno - would have been two
places for the same bug and they drift the moment one learns a case the other does not.

| score | expected | measured |
|---|---|---|
| D.S. al Fine: m1, Segno at m2, Fine at m3, D.S. at m4 | 24 notes, order m1 m2 m3 m4 m2 m3, 20.000 s | 24 notes, 20.000 s, 0 pitch mismatches |
| Segno and Fine with no D.S. | 16 notes, the page once, 13.333 s | 16 notes, 13.333 s, 0 pitch mismatches |

The second row is the bug test in the same shape as the da capo's: a Segno with no jump must not jump, and a
Fine with no jump must not stop. Without the gate on the flag, the Fine at m3 would have cut that score to
three measures.

Honest note on this run: unlike the Fine-in-repeat unit at 0ad85f4, the hand-worked orders here were written
into the generator before the measurement but the generator was committed after it. The expectation was not
adjusted to fit the result - the file's timestamp precedes the run and the orders in it are the ones the
engine was measured against - but the commit-before-run habit is what makes that checkable from the outside,
and this unit did not have it.

Regression over every score in the suite, after the change: plain repeat 29 of 29 at 20.552 s, endings 24 of
24 at 20.001 s, D.C. al Fine 24 of 24 at 20.000 s, Fine with no da capo 16 of 16 at 13.333 s, Fine inside a
repeat 48 of 48 at 40.000 s, Fine inside a repeat without a da capo 36 of 36 at 30.000 s, repeat followed by
D.C. al Fine 56 of 56 at 46.667 s, D.S. al Fine 24 of 24 at 20.000 s, Segno with no D.S. 16 of 16 at
13.333 s. Every one has 0 pitch mismatches. Repo scores parse unchanged: 549, 1289 and 648 notes with the
same end times.

### The limits, one line each

- D.C. al Coda: not built. The Coda is a second marked position and a second jump; nothing here handles it.
- A repeat count above two: not built. The MusicXML `times` attribute is not read, so a repeat marked three
  times plays twice.
- Repeats crossing a movement boundary: not built. The walk is over one part's measures with no notion of a
  movement, so a repeat that crosses one would take every measure between the barlines.
- A da capo whose Fine is only reached through a second ending: not built. The Fine sits where the first
  pass never goes, so reaching it depends on which ending was taken, which is a dependency between the two
  mechanisms this walk keeps separate.

### Prediction before the run: a da capo whose Fine is only reached through a second ending

`tools/measure/gen_dc_second_ending.py`: a forward repeat at m1, a first ending at m3 with the backward
repeat, a second ending at m4 carrying the Fine, and D.C. al Fine at m5. The Fine is at the end of the
second ending, so the first pass through the repeat never reaches it.

Expected, worked out by hand: the repeat is taken (m1 m2 m3, then m1 m2 m4), the Fine at m4 is inert
because no jump has happened, m5, then the da capo, on which repeats are not observed and the first ending
is therefore passed over so the second ending is taken: m1 m2 m4 and stop.

  order m1 m2 m3 m1 m2 m4 m5 m1 m2 m4 = 11 measures, 44 notes, 36.667 s.

What I predict the engine does now: on the return pass it resets the pass count to 1, so it plays the first
ending again, skips the second ending, never meets the Fine, and runs on into m5. That is
m1 m2 m3 m1 m2 m4 m5 m1 m2 m3 m5 - also 11 measures and also 44 notes, with eight notes wrong and the piece
ending in the wrong place. The count and the duration agree exactly, which is why the expected list carries
the pitches and why a count-only check would report this as a pass.

The fix I expect to be right, stated before measuring: on a pass that does not take repeats, the pass
count is 2 rather than 1, because the traversal that skips repeats is the traversal that reads the second
ending.

### The da capo through a second ending: measured, and the prediction corrected

The mechanism prediction was exactly right and the arithmetic in it was wrong, so both go in the record.

What the engine did before the fix, against the committed prediction at 1e66db5: it produced
m1 m2 m3 m1 m2 m4 m5 m1 m2 m3 m5, which is the order the prediction named in advance, with 0 mismatches
against that order and 4 against the hand-worked one. The return pass reset the pass count to 1, so it took
the first ending again, skipped the second ending, never met the Fine, and ran on into m5.

What the prediction got wrong about itself: I wrote "11 measures, 44 notes, 36.667 s" for the correct
reading and said the count and duration would agree exactly with the wrong one. The correct reading is
10 measures, 40 notes, 33.333 s. The wrong reading is one measure longer, 44 notes, because running on past
the second ending adds a measure. So the count would have caught this case, and the claim that it could not
was wrong. The generator computed 40 and 33.333 correctly from the hand-worked order; the prose around it
miscounted the measures, which is exactly the failure this lane keeps recording - the number that was
computed was right and the number that was written down was not.

The fix: on a pass that does not take repeats, the pass count is 2 rather than 1, because the traversal
that skips repeats is the traversal that reads the second ending. One line, and the reason it is one line is
that the ending logic already knew what to do with a pass count; the jump was the part that was lying to it.

Measured after the fix: 40 of 40 notes, 33.334 s against 33.333, 0 pitch mismatches.

Regression, all ten structural scores and the three repo scores, after the change: plain repeat 29/29 at
20.552, endings 24/24 at 20.001, D.C. al Fine 24/24 at 20.000, Fine with no da capo 16/16 at 13.333, Fine
inside a repeat 48/48 at 40.000, the same without a da capo 36/36 at 30.000, repeat followed by D.C. al Fine
56/56 at 46.667, D.S. al Fine 24/24 at 20.000, Segno with no D.S. 16/16 at 13.333, da capo through a second
ending 40/40 at 33.334. Zero pitch mismatches on all ten. Repo scores 549, 1289 and 648 with unchanged end
times.

Evidence class for this unit: the expectation was committed at 1e66db5 before the run, and the run
contradicted the expectation's own prose on the count. That is the strongest evidence class in the batch,
and it is the one that found a mistake in my reasoning rather than only in the code.

### Prediction before the run: D.C. al Coda

`tools/measure/gen_dc_coda.py`: m1, a To Coda at the end of m2, m3, D.C. al Coda at the end of m4, and the
Coda at m5. Two marks this walk has never seen: the To Coda is a jump that applies only on the pass after
the da capo, which is the same gate the Fine has, and the Coda is a marked position like the Segno.

| score | expected | what I predict now |
|---|---|---|
| D.C. al Coda | m1 m2 m3 m4 m1 m2 m5, 28 notes, 23.333 s | 36 notes, 30.000 s: the To Coda is ignored, so the return pass runs through m3, m4 and on into the Coda measure |
| To Coda with no da capo | m1 m2 m3 m4 m5, 20 notes, 16.667 s | 20 notes, 16.667 s, because nothing jumps without a jump having happened |

The second row is the bug test and the count separates the failure cleanly here: a walk that took the To
Coda without a prior jump would play m1 m2 m5, 12 notes, against 20.

The fix I expect, stated before measuring: the Coda is looked up exactly as the Segno is, from the same
array of marks, and the To Coda is gated on the da capo flag exactly as the Fine is. If that is what it
takes, the three marks are one mechanism and not three, which is the test of whether the architecture is
right.

### D.C. al Coda: the prediction was right, and the fourth mark went in the same mechanism

| score | predicted | measured |
|---|---|---|
| D.C. al Coda | 36 notes, 30.000 s, the To Coda ignored | 36 notes, 30.000 s, 4 pitch mismatches |
| To Coda with no da capo | 20 notes, 16.667 s | 20 notes, 16.667 s, 0 mismatches |

The prediction was right on both, including the count, which is the part that went wrong in the previous
unit. The fix is the one the prediction named: the To Coda is gated on the da capo flag exactly as the Fine
is, and the Coda is looked up from the same array of marks the Segno comes from. That makes four marks - a
Fine that stops, a To Coda that jumps, a Segno that is a target, and a Coda that is a target - all one
mechanism, with two flags for whether a jump has happened and none of them with a search of its own.

After the fix: 28 of 28 notes, 23.334 s against 23.333, 0 pitch mismatches.

Regression, twelve structural scores and three repo scores: D.C. al Coda 28/28 at 23.334, To Coda with no
da capo 20/20 at 16.667, da capo through a second ending 40/40 at 33.334, plain repeat 29/29 at 20.552,
endings 24/24 at 20.001, D.C. al Fine 24/24 at 20.000, Fine with no da capo 16/16 at 13.333, Fine inside a
repeat 48/48 at 40.000, the same without a da capo 36/36 at 30.000, repeat followed by D.C. al Fine 56/56 at
46.667, D.S. al Fine 24/24 at 20.000, Segno with no D.S. 16/16 at 13.333. Zero pitch mismatches on all
twelve. Repo scores 549, 1289 and 648 with unchanged end times.

D.C. al Coda comes off the limits list. What remains: a repeat count above two, which is the next unit, and
repeats across a movement boundary, which needs the walk to have a notion of a movement and is a design
question rather than a bug.

### Prediction before the run: a repeat marked three times

`tools/measure/gen_repeat_times.py` writes two scores from one page: a forward repeat at m1, m2, and a
backward repeat at m3 carrying `times="3"` in the first and `times="2"` in the second.

| score | expected | what I predict now |
|---|---|---|
| times="3" | m1 m2 m3 played three times, 36 notes, 30.000 s | 24 notes, 20.000 s: `times` is not read and the walk jumps once |
| times="2" control | m1 m2 m3 twice, 24 notes, 20.000 s | 24 notes, 20.000 s, already correct |

The control is the point. A fix that made every backward repeat play three times would pass the first score
and break the control, and the control is the only thing in the pair that can catch that.

### The repeat count: measured before the fix, which is left for the next window

| score | predicted | measured |
|---|---|---|
| times="3" | 24 notes, 20.000 s, `times` not read | 24 notes, 20.000 s, 0 pitch mismatches against the first two passes |
| times="2" control | 24 notes, 20.000 s, already correct | 24 notes, 20.000 s, 0 pitch mismatches |

Both rows came out as predicted: the attribute is not read, the walk jumps once per backward repeat, and the
control is unaffected. The fix is not in this commit. It is one piece of state - a jump counter per backward
repeat compared against `times` - but a unit that is half finished is worth less than one started cleanly,
and the batch of seven structural fixes is ready to hand over as it stands. What the next window inherits is
the expectation, committed at 646d258 before this run, the baseline above, and a control that a wrong fix
cannot pass.

## The notation harness, after the critic could not reproduce the claim

The grade was 6.5 and the reason was specific: "12 structural scores, 0 mismatches" could not be reproduced
from the tree. The scores were generated into `/tmp`, and the walk was driven through a headless browser
from a script that lived outside the repository. A stranger cloning this tree found four MusicXML files in
`scores/`, seven audio suites in `test/`, and no notation harness at all. That is the check-that-cannot-fail
pattern in its purest form: a claim with nothing in the repository able to contradict it.

What was true and what was not: the twelve structural scores existed and were measured, but they existed in
`/tmp`. The seven generators that produce them were committed; the scores and the driver were not. The four
files in `scores/` are the app's demo scores and were never the structural suite, so the count was not
wrong, the storage was - and a claim whose evidence is not in the tree is a claim on my word.

### The harness

`node tools/measure/notation-harness.mjs`. No browser, no dependencies, no served build, stdlib Python for
the generators and node for the driver. Per case it:

1. runs the committed generator to produce the MusicXML and the hand-worked expected order;
2. reads the marks out of the MusicXML independently and checks each one is on the measure the case says;
3. extracts `repeatOrder()` from `js/app.js` at run time - the shipped function, not a copy - and drives it
   through a minimal DOMParser shim, because node has no DOM;
4. asserts the play order and the note count implied by it.

Fourteen cases, thirteen pass, one known-failing, exit 0:

    PASS  structure 12345456        PASS  dalsegno 123423          PASS  tocoda-only 12345
    PASS  endings 123245            PASS  segno-only 1234           XFAIL repeat-times-3 123123
    PASS  dacapo 123412             PASS  dc-second-ending 1231245124   PASS repeat-times-2 123123
    PASS  fine-only 1234            PASS  dc-coda 1234125
    PASS  fine-inside-repeat 123412345123
    PASS  fine-inside-nodc 123412345
    PASS  repeat-then-dc 12341234512345

`repeat-times-3` is listed rather than omitted so the gap is visible on every run. It prints XFAIL and does
not fail the run; an XPASS counts as a failure, so the fix cannot land quietly.

### Proof it can fail

    git show 252c2c0:js/app.js > /tmp/old-app.js
    HARNESS_APPJS=/tmp/old-app.js node tools/measure/notation-harness.mjs

against the app.js from before the Coda fix:

    FAIL  dc-coda  order 123412345
            order 1 2 3 4 1 2 3 4 5 != expected 1 2 3 4 1 2 5
            note count 36 != expected 28
    11 passed, 1 failed, 1 known-failing, 14 cases ... exit 1

That is the same wrong order the prediction at a46d1b4 named before the fix existed, now produced by a
stranger's command rather than by my report of it.

### What it still does not cover

The harness drives the walk and the mark parsing. It does not drive Verovio's MEI handoff or the audio path,
which is where the note list and the timemap come from and where the repeat defect was originally found. That
half is still evidenced only by the browser renders recorded in this file. Stated here rather than left to be
discovered: the harness is a real gate for the traversal, and it is not yet a gate for the pipeline.

### A gate for the traversal, not for the pipeline

Said here in the same words as the harness header, because a gate trusted for more than it covers is worse
than no gate: **the harness drives the walk and the mark parsing and nothing else. It does not drive
Verovio's MEI handoff or the audio path, which is where the note list and the timemap come from and where the
repeat defect was originally found.** "14 passed" covers the traversal. The pipeline half is still evidenced
only by the browser renders in this file.

### The repeat count: `times`, and the XFAIL that told me it was done

The last structural form on the list, and the one the harness was built in time to hold. `times` is read
from the backward repeat and the pass counter is compared against it rather than against the literal 1, so a
section marked three times plays three times.

| | before | after |
|---|---|---|
| harness, repeat-times-3 | XFAIL, order 1 2 3 1 2 3 (24 notes against 36) | PASS, order 1 2 3 1 2 3 1 2 3 |
| harness, repeat-times-2 control | PASS | PASS, unchanged |
| harness, all cases | 13 pass, 1 known-failing | 14 pass, 0 known-failing, exit 0 |
| browser render, repeat-times-3 | - | 36 notes, 30.000 s, 0 pitch mismatches |
| browser render, repeat-times-2 | - | 24 notes, 20.000 s, 0 pitch mismatches |
| repo scores | 549 / 1289 / 648 notes | unchanged, same end times |

The case was listed as `knownFail`, which prints XFAIL without failing the run and counts an XPASS as a
failure. When the fix went in the harness reported XPASS, which is the harness doing the job it was built
for: it told me the listing had to come off in the same commit rather than letting the gap close silently.

Evidence class: the expectation was committed at 646d258 before the baseline was measured, the baseline at
d59575d before the fix, and the fix is confirmed twice - by the harness on the traversal and by a browser
render on the pipeline, which are the two halves this lane has been careful to keep apart.

### Evidence that the XFAIL/XPASS rule works, captured rather than claimed

The critic said it would have had to make `repeat-times-3` pass to test the rule, so the claim was mine.
It is now demonstrated. The fix and the promotion of the case landed in one commit (c254a9d), as they should
- a fix that leaves its known-failing listing behind turns the run red for the right reason but leaves the
record stale. So the intermediate state was captured by restoring the listing in a copy of the harness
against the fixed app.js, which is exactly the state the rule is about: fix in, case still listed.

    $ node tools/measure/.xpass-check.mjs        # a copy of the harness with knownFail restored
    XPASS repeat-times-3              order 123123123
    PASS  repeat-times-2              order 123123
    13 passed, 1 failed, 0 known-failing, 14 cases, walk read from js/app.js
    exit=1

The case passes, the listing says it should not, and the run goes red - so an XPASS is a failure in practice
and not only in the source. The copy was deleted before the commit and `git status` was clean.

The honest limit on this evidence: the state was reconstructed, not observed in the tree, because the fix and
the promotion had to land together. Anyone can reproduce it with the four lines above.

### One commit, two reasons - a deviation, recorded

The instruction was one commit, one reason: the fix, the promotion and the XPASS evidence. c254a9d carries one
more thing, the boundary wording that was asked for in the same message (the harness header's first lines, the
CANARIES paragraph, the README line). It documents the gate rather than changing what the gate does, and it
was asked for in the same breath, but it is a second reason in a commit that was told to have one. Recorded
here rather than left for someone reading `git log` to notice.

## The pipeline gate: marks to walk to note list, runnable headless

The notation harness gates the traversal and said so. The half it did not cover - Verovio's MEI handoff and
the timemap, where the repeat defect was actually found - is now gated too, and it runs headless: the Verovio
build in `lib/` is UMD and requires `node:fs` and `node:crypto`, so it instantiates in node with no DOM, no
browser and no served build. Checked before building anything on it: toolkit created, `loadData` 1, timemap
and MEI returned.

`node tools/measure/pipeline-harness.mjs` asserts, per case, the chain the project has actually broken on:

    marks in the MusicXML -> the app's walk -> Verovio's MEI note list and timemap -> notes to schedule

1. the handoff keeps every written note (MEI note count equals the source's note count) and covers every
   written measure in the timemap;
2. every measure the walk visits exists in the handoff, and the joined note count - notes per measure from
   the handoff, summed over the walk's order - equals the hand-worked expectation;
3. the timemap is monotonic and lands the written pass at the tempo the score declares, within 50 ms.

Fourteen cases, all pass, exit 0:

    14 passed, 0 failed, 14 cases, walk from js/app.js, handoff from lib/verovio-toolkit-wasm.js

### Proof it fails on the defect it was built for

    git show 1897ec1:js/app.js > /tmp/pre-repeat-fix-app.js     # before the repeat expansion
    HARNESS_APPJS=/tmp/pre-repeat-fix-app.js node tools/measure/pipeline-harness.mjs

    FAIL  structure       21 notes, 6 measures in the timemap
            joined note count 21 != expected 29 (order 1 2 3 4 5 6)
    FAIL  dc-coda         20 notes, 5 measures in the timemap
            joined note count 20 != expected 28 (order 1 2 3 4 5)
    FAIL  repeat-times-3   12 notes, 3 measures in the timemap
            joined note count 12 != expected 36 (order 1 2 3)
    3 passed, 11 failed, 14 cases ... exit 1

21 notes against 29 is the exact figure this lane opened with, produced now by a command rather than by a
browser run I described. Against an app.js from before the Coda, second-ending and `times` fixes (252c2c0)
it reports 11 passed, 3 failed, exit 1.

### What is still not gated

The audio path. Nothing in either harness renders a sample, so neither can fail on a render defect, and that
half is still evidenced by the browser renders in this file. The chain is now gated at every join up to the
event list; the last join, event list to audio, is not.

## The export anchor is integrated loudness at -14 LUFS, not an RMS constant

Measured first, then changed. The independent meter (`tools/measure/lufs.mjs`, ITU-R BS.1770-4, calibrated
against EBU Tech 3341 to 0.04 LU on four known inputs) showed the -18 dBFS RMS anchor delivering -15.39,
-14.65 and -13.90 LUFS on three takes: a 1.50 LU spread. Moving the constant would have centred that spread,
so the anchor became the loudness measure itself.

The engine now K-weights the delivered signal and gates it per BS.1770 inside `exportGains`, solves the gain
against -14 LUFS (the level the streaming services normalise to; EBU R128's -23 is the broadcast standard and
would make the download 9 dB quieter, a product decision this lane did not take), and keeps the true-peak
ceiling at -1 dBTP.

| take | before | after | independent meter | peak |
|---|---|---|---|---|
| structural probe, 26 s | -13.90 LUFS | -13.97 LUFS | -13.97 LUFS | -0.989 dBTP |
| Bach Prelude, 131 s | -15.39 LUFS | -14.00 LUFS | -14.00 LUFS | -1.001 dBTP |

Two bugs were found and fixed on the way, both by measuring rather than reading:

1. the in-engine meter summed each channel's blocks separately, which under-reads a stereo take by exactly
   3.01 dB: the engine said -16.83 where the independent meter said -13.82 on the same file. BS.1770 sums the
   channels inside a block.
2. the outer loop broke as soon as the peak was under the ceiling, so on the Prelude the loudness correction
   never ran: the first build delivered -15.39 LUFS, the old figure, with the peak 1.35 dB under. It now
   exits only when both the peak and the loudness are satisfied.

The suite runner is new and it earned its place immediately: `node test/run-all.mjs` reports "8 of 8 files
ran, 1 with an unrun check, 61 assertions passed". The loudness gate prints UNRUN rather than a silent pass
when it has no takes, because a green that means "did not measure" is the failure this lane keeps finding.
The same run also caught two suites that a shell loop had reported as passing: their extraction lists no
longer matched the engine after the change, so they had thrown and printed nothing.

> **A SPECTRAL CLAIM CANNOT GO ABOVE ITS FILE'S NYQUIST.** The critique reported the piece "filtered from 9.5 kHz"
> and this lane replaced it with "nothing above 11 kHz is a property of the sample set". Both were measured on a
> 22.05 kHz copy, whose Nyquist is 11 kHz, so neither could have seen anything above 11 kHz - the number looked like
> a measurement to the last digit and was a fact about the file. Measured on the 44.1 kHz master the bands read
> 11-12k -12.4, 12-14k -14.8, 14-16k -22.4 dB relative to 6.3-8 kHz, and the current tree's samples are 32 kHz, so
> the samples carry it too. Two lanes, two confident and opposite conclusions, one unmeasured band. Before quoting
> any band edge, check the file's sample rate against the band.

> **A LOG THAT SPANS TWO RUNS COUNTS THE FIRST ONE TWICE.** A stem probe logged 118 basses notes against 236 cellos
> notes and looked like half the octave layer was missing; the log had not been cleared between two renders, so the
> cello count was two renders' worth. Every other trap in this file is an instrument measuring the wrong subject;
> this one is a record accumulating across subjects. Clear a log before each run, and print the run count beside any
> total taken from one.

> **IDENTITY OF CONTENT IS NOT IDENTITY OF FILE.** Two files with the same sha256 were taken for one file written at
> one time, and a delivery timestamp was declared wrong on that basis. The render is deterministic, so two runs
> produce the same bytes at different times, and the file the critic held carried its own mtime consistent with its
> own delivery to three seconds. Content identity establishes what was measured, never when or where it was written.

> **A FLOOR THAT BINDS COLLAPSES DISTINCT INPUTS INTO ONE OUTPUT.** The vocal score carried a 340 px width floor, so
> 320, 360 and 375 px cards engraved identically - 10,583 px of score at all three - and measurements taken across
> the range came back equal. The range looked uniform while nothing in it was being varied. Identical numbers across
> conditions that should differ are a clamp, not a result: before believing that the output is the same, check that
> the input was.

> **A RECT MEASURED IN A WIDER LAYOUT VIEWPORT IS A RECT FOR A PAGE NOBODY SAW.** Chrome's mobile emulation lays a
> page out at a multiple of the visual width when the page carries no viewport meta tag - one fleet lane measured
> innerWidth 508 against clientWidth 412 at a 412 px override, the same 1.23x factor at every width, and a mast
> 508 px wide in a 412 px screenshot. The screenshot looks clipped and correct; the rect is not. Assert
> `innerWidth === document.documentElement.clientWidth` before trusting any rect. On this page the two agree at 320
> and 412 px with mobile both true and false, because it carries `width=device-width, initial-scale=1`, and
> `tools/measure/cdp.js` now fails the run when they do not.

> **A HASH COMPARISON IS ONLY MEANINGFUL ON OUTPUT THAT IS DETERMINISTIC.** Two identical loads of the same page,
> same build, 320 px: the SVG came out 1,029,272 characters one time and 1,029,298 the next, and the hashes differed
> with every id stripped. Verovio's ids are not stable across loads, so a hash difference between two builds proves
> nothing about what changed, and a hash match would prove nothing either. Compare the geometry you publish - systems,
> height, staff space, system height - and say that is what was compared.

> **IDENTICAL OUTPUTS ARE A CLAMP ONLY WHEN THE INPUT DID NOT CHANGE.** The clamp canary catches a floor that collapses
> distinct inputs, and its counter-example is a quantisation step: the full score gives 10 systems and 4,734 px at both
> 390 and 412 px, because both land three bars a line, while the engraving differs (page width 352 against 374) and
> 375 px gives 11 systems. Vary the neighbouring input before calling identical outputs a clamp; if the output steps
> rather than flattens, it is the renderer's grid, not a floor.

> **A MEASUREMENT THAT DISAGREES WITH A SCREENSHOT IS A CONTRADICTION TO BE RESOLVED, NOT A CORRECTION TO APPLY.**
> A rect read said the cue's chevron sat 5 px above the card's bottom edge; the frame showed it plainly in the player
> row below the card. The rect was read from a 2x capture and converted by hand, so the conversion was treated as the
> error and the observation withdrawn - which turned a correct observation into a wrong one. When a number and a
> picture disagree about WHERE something is, neither is evidence until both are printed from the same read: print the
> element's rect and the card's rect in one DOM call, and name the element's containing block.
> **A SOURCE IS WHAT ITS PAGES CONTAIN, NOT WHAT ITS CATALOGUE ENTRY SAYS.** The Internet Archive item
> `mozartscelebrate00moza_0` is titled "Mozart's celebrated Requiem: in vocal score with an accompaniment for the
> organ or piano-forte", credited to Mozart, dated 1800, publisher Oliver Ditson & Co. Its PDF is H. Millard's
> **Mass in G**: page 2 is the publisher's advertisement for "Millard's Mass", testimonials dated 1865-66, signed
> S. T. Gordon, 706 Broadway. A search that trusts the catalogue entry reaches for that file and gets a different
> composer's mass.
>
> It was caught on 2026-12-14 by reading the first three pages of the text before using the score to compare dynamic
> layers, and it would otherwise have produced a confident false finding: a vocal score with no Lacrymosa, no `p` at
> the entry and no `sotto voce` at the repeat, reported as "the print does not support the shipped score's marks".
>
> **The two-minute reproduction**, so this is checked rather than taken on trust:
>
>     curl -sSL 'https://archive.org/download/mozartscelebrate00moza_0/mozartscelebrate00moza_0.pdf' -o /tmp/x.pdf
>     pdftotext -f 1 -l 3 -layout /tmp/x.pdf - | head -30
>
> prints "MILLARD'S MASS", "S. T. GORDON, 706 Broadway" and a "Mass in G". A real Requiem vocal score prints
> "MOZART'S REQUIEM" at the head of every page of music; the item that does, `mozartscelebrate0000vinc` (Vincent
> Novello, 1854, Ditson's Uniform Edition), carries the Lacrymosa on printed pp. 34-36.
>
> The rule: before a printed source is used to convict anything, read its own title and its first page of music, and
> name the file by what it contains. A label is a claim about a file, not a property of it.

> **AN INSTRUMENT THAT KILLS ITS OWN KIND LOOKS LIKE CONTENTION, NOT LIKE A FAULT.** Five measurement runs launched in
> parallel came back with holes: three of the five wrote a vocal row and no full-view row, two wrote nothing. The first
> reading was contention - five headless Chrome instances on one machine - and re-running with longer waits reproduced
> the same holes. The cause was the harness: `tools/measure/cdp.js` kills stray Chrome processes on its debugging port
> at start and at cleanup, so each parallel instance was killing the others mid-render. Run sequentially, the same five
> runs complete every time. The tell is that the losses were not random: they always fell on whichever run started last,
> and the runs never failed, they just stopped. When an instrument is expected to be isolated and its results come back
> partial, check what it does to its neighbours before adding a wait.

> **A TOUCH TARGET HAS TWO DIMENSIONS, AND A ONE-DIMENSIONAL ASSERTION PASSES THE DEFECT IT WAS WRITTEN FOR.** The gate
> asserted that the scrub bar was a 44 px target and it passed - because it measured height. The bar was 44 px tall and
> **0.1 px wide**: `flex: 1 1 auto; min-width: 0` had let it collapse beside a 193.9 px time-and-download row, and the
> 109 px of card room that the collapse "bought" was the scrub bar's own width. The defect was passing the assertion
> written to catch it, which is worse than having no assertion, because it stops anyone looking. Every target assertion
> now checks width and height and prints both.
>
> **The general shape:** an assertion is only as strong as the weakest dimension of the thing it measures. When a check
> passes and the artefact still looks wrong, ask which axis the check is blind to before asking whether the artefact is
> wrong.

