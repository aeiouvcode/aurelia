# Canaries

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
