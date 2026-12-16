# Measurement scripts behind docs/CANARIES.md

Five hypotheses about the attack bursts are dead. Each was killed by one of these, and they are here
so the next person re-runs what killed them instead of re-deriving it.

- `frame-stats.py FILE...` - the one statistic every claim uses: 50 ms windows, hop 25 ms, energy-weighted
  shares, gated to frames within 30 dB of the 95th percentile. The gate is the point: without it a
  percentile over a real recording measures its room tone. It bounds magnitude (how far below the loud frames
  a frame may sit and still count) and cannot see extent (how many frames survive it) - so print the surviving
  count beside the shares, or a statistic computed on a handful of loud frames reads as one about the file.
- `gen_dyn.py` - writes the 17-note dynamics probe (cello, three registers, five written levels, fixed
  duration, one note per measure with a rest after it). Measured the sampler defect at 0.01 / 0.38 /
  0.62 dB per dB written, now 0.87 / 1.15 / 0.92.
- `gen_satb.py OUT.musicxml` - the four-staff SATB chord probe. Forty-eight voices on a chord do not
  reproduce the burst, which is why voice count is not the mechanism.
- `levelpath.js` - one bar range rendered five ways (S, A, T, B alone, then all four) in one page session,
  printing every gain between the note and the sample for each path. A level difference between two renders
  gets read off its table instead of inferred from a mix.
- `band-abs.py FILE...` - absolute third-octave levels in dBFS, on a mean (energy) or median average.
  `--avg mean` for anything that will be added up; `--avg median` for "what does a typical frame look like".
- `sum-check.py` - the standing regression: is the ensemble still its parts added? Full-band rms against the
  energy sum, then the per-band sum on energy, then the same on a median as the contrast. Run it after every
  level change. It prints numbers, not a verdict.

## A statistic is a window too

Same failure as the window rule, wearing different clothes. A median PSD is computed over frames, and the
frames it picks for four different parts are four different frames; the ensemble's median frame is one where
the whole choir is sounding. **A median is not additive.** Adding four parts' median spectra and comparing
the sum with an ensemble render came out 27 dB short in the 630 Hz band and read as a gain defect in the
render path. On the same bars with an energy average the sum matched to 0.7 dB median, 2.6 dB worst band,
and the full-band rms matched to 0.05 dB the whole time - which was the cheap check available before any of
the mixing. The invented energy landed in the low band because that is where the parts occupy the spectrum
at different times, which is what the error predicts.

- A sum check is done on energy. A median answers "what does a typical frame look like", never "where is
  the power".
- Print both files' full-band level before comparing bands. Two renders 4 dB apart in rms cannot be 27 dB
  apart in one band for a level reason.
- When two renders disagree, name the stage (`levelpath.js`) before naming a cause.

## A tap is not a comparison until it is coherent

Same failure a third time, now across stages instead of across parts or windows. Two renders of the same
bars, one taken at the body node and one at the destination, differed by 14.3 and 17.9 dB in the 4-8 kHz
bands while agreeing within 1 dB from 400 Hz to 2 kHz, and no stage between them can lift anything. The
cross-spectrum settled it: **flat at -9.7 dB with coherence 0.98 / 0.93 / 0.78 from 630 Hz to 1.25 kHz,
then coherence 0.09 / 0.06 / 0.04 / 0.05 at 3.15 / 4 / 6.3 / 8 kHz.** A filter preserves coherence. A
direct tap and a path through biquads, a panner and a master do not share sample alignment, and a few
samples of offset destroy coherence at 8 kHz (period 2.75 samples at 22050 Hz) while leaving 630 Hz
(period 35 samples) intact. The high band is also the burstiest part of a musical excerpt, so an unaligned
band comparison reads the difference between two moments, not between two stages.

- Check comparability first: same render call, same rate, same analyser, same normalisation. If the taps
  are not comparable, the anomaly disappears and the run is saved.
- Before blaming a stage, measure the transfer: magnitude AND coherence. Magnitude with no coherence is
  two unrelated signals.
- A chain question at high frequency is measured with a STATIONARY input - the `AURELIA_PROBE` white-noise
  hook through each stage - where alignment does not matter.

## The notation harness

`node tools/measure/notation-harness.mjs` - the only script here that is a pass/fail gate rather than a
measurement. It generates every structural score from the generators below, reads the marks out of the
MusicXML independently, then runs **the app's own `repeatOrder()`**, extracted from `js/app.js` at run
time, through a minimal DOMParser shim (node has none). It asserts the play order, the note count and the
mark positions per case, prints PASS / FAIL / XFAIL per case and exits non-zero on a failure. No browser,
no dependencies, no served build.

    node tools/measure/notation-harness.mjs                     # 14 pass, exit 0
    git show 252c2c0:js/app.js > /tmp/old-app.js                # app.js from before the Coda fix
    HARNESS_APPJS=/tmp/old-app.js node tools/measure/notation-harness.mjs   # dc-coda FAILs, exit 1

That second command is the point of the harness: it is the recipe for making its own check fail, and the
observed failure is the wrong order (1 2 3 4 1 2 3 4 5 against 1 2 3 4 1 2 5, 36 notes against 28).

A case can be listed as `knownFail`: it then prints XFAIL and does not fail the run, and an XPASS counts
as a failure, so a fix cannot land quietly. `repeat-times-3` was listed that way until the `times` fix went
in, and the XPASS is what told the fix's author to take the listing off in the same commit.

`node tools/measure/pipeline-harness.mjs` - the other half of the gate. It runs the real Verovio handoff
headless (the UMD build requires `node:fs` and `node:crypto` and instantiates in node without a DOM),
then joins the handoff's note list and timemap to the same walk the notation harness uses, and asserts the
joined note count against the hand-worked expectation. It covers marks -> walk -> MEI note list and
timemap. It does not cover the audio path.

    node tools/measure/pipeline-harness.mjs                                   # 14 pass, exit 0
    git show 1897ec1:js/app.js > /tmp/pre-repeat-fix-app.js                   # before the repeat expansion
    HARNESS_APPJS=/tmp/pre-repeat-fix-app.js node tools/measure/pipeline-harness.mjs
    # FAIL structure: joined 21 notes != expected 29; 3 passed, 11 failed, exit 1

The notation harness drives the walk and the mark parsing; it does not drive the handoff, which is why the
pipeline harness exists. Neither of them renders audio.

Structural score generators, all stdlib-only Python: `gen_structure.py` (pickup, non-round tempo change,
repeat), `gen_endings.py` (first and second endings), `gen_dacapo.py` (D.C. al Fine, and a Fine with no
jump), `gen_fine_in_repeat.py` (a Fine inside a repeat, with and without a da capo, and a repeat followed
by a da capo), `gen_dalsegno.py` (D.S. al Fine, and a Segno with no jump), `gen_dc_second_ending.py` (a
da capo whose Fine is only reached through a second ending), `gen_dc_coda.py` (D.C. al Coda, and a To Coda
with no jump), `gen_repeat_times.py` (a repeat marked three times, with a two-times control).

The mute-bisect and ablation renders were driven through the page's own export path with a hook that
filters or rewrites the event list before `Engine.render`, for example:

    HOOKS='(()=>{const o=Engine.render.bind(Engine);Engine.render=(e,p,...a)=>o(e.filter(x=>["9","10","11","12"].includes(String(x.staff))),p,...a);return "choir only"})()'

Swap the filter for `.map(x=>{x.pitch=69;return x;})` to ablate pitch, `x.vowel="a"` for the vowel, and
set `window.AURELIA_EXPORT_NOLIM=1` for the export limiter. The reference measurement uses the
Haimovitz Bach Suite No. 1 Prelude FLAC from the Internet Archive.

## Do not read staff order out of the SVG DOM

The order of `g.label` / `g.labelAbbr` groups in the rendered SVG is NOT the top-to-bottom staff
order, and neither is the order of `g.staff` inside a `g.system` when systems nest. Two measurements
in this lane disagreed with the frame that way: a label list that put the timpani below the basso, and
a staff count that reported 12 staves in a 6-staff system. Both were artifacts of the extraction, not
of the engraving.

Staff order and staff counts come from the generated XML (`window.AURELIA_APP.viewXml()`, read the
`part-list` order) or from looking at the frame. The DOM is good for geometry - positions, sizes,
staff-space from staff-line y values - and not for ordering.

## Two instruments that disagree may both be right

`getBBox()` reports an element's box in its OWN user space, before its own transform. `getBoundingClientRect()`
reports where it is actually rendered. A staff with `translate(0 21)` has an unchanged bbox and a rect that
moves - both correct, measuring different spaces. Different numbers are not evidence of a contradiction,
in the same way that identical numbers are not evidence that nothing happened.

## Units inside an SVG are not pixels

A `translate()` inside an SVG is in user units. At phone scale one staff space is 180 user units and
5.96 CSS px, so one CSS px is about 30 units and `translate(0 21)` moves a staff 0.7 px. A shift written
in px has to be converted: units = px x (viewBox width / rendered width). A report that says "shift 957
(33 px x 29 systems)" is quoting units and labelling them px, which is how a 0.7 px shift passed for a
33 px one three times.

## A pass that returns early is indistinguishable from a pass with nothing to do

Every early return in a post-render adjustment either throws with the reason or bumps a refusal counter
the caller must see. Three attempts at one spacing change were lost to guards that returned quietly:
`if (!svg || !isPhone()) return;`, `if (!r || r.first < 1) return;`, and a `viewBox` check that returns
when the attribute is absent. None of them could be told apart from success.

## A median is not additive, and a level question is not a shape question

`ltas.py` reports each file's spectrum normalised to its own 400-2500 Hz median: the typical frame, which
is what a colour question wants. `band-abs.py` reports absolute third-octave levels in dBFS and can
average by mean (energy) or median. They answer different questions and only one of them can be added up.

Adding four solo parts and comparing the sum with the ensemble render came out 27 dB short in the 630 Hz
band on a median PSD, and inside 0.7 dB on the same bars with an energy average. A median is not additive:
each part's median frame is a different frame, and the ensemble's median frame is one where everything is
sounding, so summing medians invents energy wherever the parts occupy the spectrum at different times.
Nothing was wrong with the render. The full-band rms agreed to 0.05 dB the whole time, which was the
cheap check available before any of the mixing.

Rules this produced:
- A sum check is done on energy (`band-abs.py --avg mean`). A median answers "what does a typical frame
  look like", never "where is the power".
- Print the full-band level of both files before comparing bands. Two renders whose rms differ by 4 dB
  cannot differ by 27 dB in one band for a level reason.
- When two renders disagree, name the stage. `levelpath.js` prints every gain between the note and the
  sample for each path (bus level, pan, body peak, singers, per-singer base, tract out, source trim,
  master gain, anchor, limiter, wet, dropped routes), so a path difference is read off a table instead of
  inferred from a mix.

## A neutral change is a null, not a hash

`null-step.py A.wav B.wav [C.wav ...]` compares every pair sample by sample. The criterion has two bounds:
max |diff| at or under one quantisation step of the file's own format, and the fraction of samples that moved
under 5 per cent. Each is blind to the other's failure - a magnitude bound passes a render that moved every
sample by a step, an extent bound passes a single sample that moved by 14 - so both are required. The rms of
the difference prints as reference. Three outcomes, kept apart: exit 0 PASS, exit 1 FAIL, exit 2 REFUSED
for a pair that cannot be compared at all (length, rate, channels or sample type) - a refusal means no
comparison happened and is never a pass. It exists because a
sha256 of a 16-bit export answered "did any byte move" when the question was "did anything audible move":
three renders of identical code produced three hashes, and the null showed a 1-LSB difference at -118.5
dBFS, 16 dB under the format's own quantisation floor. Run the same-code pair first - that is the
instrument's own null, and if it fails, the renderer is not reproducible enough for the test.

## The prediction is what catches the plausible wrong number

A tool written to check a record's numbers was checked by them on its first run, because the expected value
was already written down. `mp3-vs-wav.py` used the power dB (10 log10) for rms and peak, which are amplitudes,
and printed -11.65 dBFS for a file whose rms is -23.30. Without the committed prediction that number would have
looked plausible for a codec null and would have gone into the record as a finding. The cheapest defence
against a plausible wrong number is having written down what the right one is before the tool ran.

## When two sections disagree, ask what statistic each is

-23.30 and -22.86 were both true of one file: the first is its mono downmix, the second its stereo rms. A
reader comparing across sections would have diagnosed a contradiction that did not exist. Every number in a
record should carry the statistic it is - max, rms, peak, per band, per channel, over which window - or it
will eventually be read against one it is not. The same discipline wants the extent beside every maximum:
"max |diff| 0.000031" says one thing, "and 18.124 per cent of samples move by at most one step" says what a
maximum alone cannot.

## A formatting change gets the same proof as a prose edit

`token-diff.py BEFORE.txt AFTER.txt [--allow 'tok,tok']` compares the multiset of numeric tokens in two captured
outputs: exit 0 when nothing was lost, 1 when a token disappeared without being declared, 2 on a refusal. Added
tokens never fail the run - a format change that prints a bound beside each figure, or a time beside each value,
is the usual good outcome. What must not happen is a number quietly going missing, and that is a multiset
question a human reads badly and a machine reads exactly. Capture the output before the edit and after it, then
run this; the proof travels with the change instead of depending on someone remembering to look.

## Every measurement names its input by hash or URL

A performer and a duration identify a recording to a person and to nothing else: the same performer has many
takes, the same take has many encodings, and `/tmp/whatever.wav` stops existing without telling anyone. A number
carries its build, its statistic and its input, and the input is named by a hash of the bytes measured or a URL
that still resolves. The presence section of `docs/EVIDENCE.md` is what its absence costs: six figures that
cannot be re-derived by anyone, resting on a file identified only as "the Ruzickova recording (128.267 s)".

The same rule applies to a tool's own output: a null produced by a query that could not have returned anything
is not a measurement. Asking `note-extract-calibrate.py` for keys it does not use printed `0.00` for both onset
columns, and `0.00` reads as "this tool no longer measures onsets" rather than "this key does not exist". Read
a tool's output against the tool's own contract, not against what the field ought to be called.

## A null that the code path guarantees is not a test

Before building a variant, confirm the value you are changing is read somewhere. Raising a table column that
nothing destructures cannot change the output, so the A/B that raised it was guaranteed to come back null: it
proved the column was dead data and it could not have proved anything else, including the thing it was built to
test. One grep for the destructured name, or one line in the harness that fails when the value is ignored, is
the whole check, and it is cheaper than a branch, two renders and a difference measurement.

The mirror case, from the same tool family: a null produced by a query that could not have returned anything is
not a measurement either. Both look like a clean negative result and neither one measured anything.

## A dead-key verdict from a search that could not have found the reader is not a verdict

The sweep for table keys nothing reads called `report.xo` dead when it searched `js/` alone. The reader was in
`test/master-chain.test.mjs`, which asserts the crossover corner moves under a test hook. Two lessons in one:
name the search domain in the tool's header, and make it every file that can read the value rather than the one
that defines it. The mirror of this is the null from a query that could not have returned anything - both look
like a clean finding and neither measured the thing it claims to.

## When a check can only pass because of an upstream condition, check the upstream condition

Two checks failed this way in one night. The loudness spread check passed on a single take, because a spread
across one take is always zero - the fix was a minimum of two. Then it passed at 0.06 LU across two masters as
different as solo piano and choir with orchestra, because the chain's compressor equalises crest before the
anchor sees it, so an RMS anchor has nothing left to disagree with: the check cannot fail in its shipped domain,
and its green means "the compressor equalised crest", not "the anchor is sound". The fix was a second check on
that upstream condition - the delivered crests must stay within 1.0 dB of each other - which fires if the
equalisation stops and turns the first check's silence into information.

The general form: a check whose pass depends on something upstream holding is a monitor of that upstream
condition, not a proof of the thing it is named after. Say which one it is in the header, and put a check on the
upstream condition beside it so the silence has a meaning that can change.

## An option set that merges makes six arms read as six confirmations

`tk.setOptions()` merges into the previous set: a key left out of the new object keeps the value the last call
gave it, not the engraver's default. A sweep that passes `{spacingLinear: 0.15}` in one arm and `{spacingNonLinear:
0.4}` in the next measures 0.15/0.4 in both, and the table prints as two independent results that agree. It is the
same failure as a null the code path guarantees - the second arm could not have come back different.

Every comparison states every key it depends on, every time, in the same object it passes, and the header says
which keys those are. If an arm means "this key at its default", the default is written into the object
explicitly, because the run inherits whatever the previous arm set. Reading the option back out of the page
(`tk.getOptions()`) and printing it beside the result is the cheap version of the same guard: it shows what the
engraver was actually working with rather than what the arm asked for.
