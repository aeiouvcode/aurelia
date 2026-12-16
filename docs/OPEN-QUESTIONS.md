# Open questions for the owner

One page, one decision per section, with the numbers already measured so the answer is a line rather than a
re-investigation. Nothing here has been acted on. The mix is untouched.

## 1. The contrabass octave: a balance decision, and it is yours

**The finding.** The part labelled Violoncello e Contrabbasso sounds as a cello. The octave-down partner exists and
works: `instrumentFor` maps the part to `{sets: ['cellos', 'basses'], oct: [0, -12]}`, and the basses layer is
pitched correctly - it is the best fit to its sample zones of any set in the piece (2 of 118 notes more than 2
semitones off a zone, worst 4.01).

**The numbers.** Rendered alone, the part's 30-60 Hz band sits **15.6 dB** under its 60-120 Hz band with both layers,
and 24.5 dB under it with the cellos layer only - so the octave layer is worth **11.8 dB** of the part's low end. Its
delivered level against the cellos layer is a fixed **-9.5 dB** (median of `lvl x norm` over the whole work). Over
the whole mix the 30-60 band sits **17.6 dB** (critic's filter convention) to **20.1 dB** (this lane's FFT
convention) under 60-120, because the twelve other parts fill 60-120 and contribute almost nothing at 30-60.

**The three levers, if you want it louder:**

| lever | where | current | what it does |
| --- | --- | --- | --- |
| `MIX.basses` | `js/engine.js`, the `MIX` table | `.8` | the basses sample set's level in the mix |
| `REL.basses` | `js/engine.js`, the `REL` table | `.35` | the release length, which also changes how the low end decays |
| layer gain | `js/engine.js`, the doubled-set call `sampleNote(..., i ? .8 : 1)` | `.8` | the octave layer's level against the cellos, for this part only |

**What any change must not break**, all measured on the current master: true peak at or below -1.0 dBFS (there is
**1.0 dB of headroom**, so a low-end lift has almost nowhere to go), integrated loudness -14.0 LUFS, the nine
dynamic blocks p-f-p-f-p-f-mf-p-f with every p under every f, and the tempo at 5.999 s per bar.

**The question:** do you want the octave partner lifted, and by roughly how much? A 6 dB lift would put it near the
cellos layer rather than 9.5 dB under it; anything that raises the low end will need the master level re-checked
against the 1.0 dB of headroom.

## 2. The choir: air without ring

The choir holds **8.9 per cent of 2.6-3.4 kHz and 72.9 per cent of 5-10 kHz** of the ensemble at its re-entry. That
is air without ring: the upper band is there, the presence band where a choir's ring lives is not. Partial widths
1.3-3.9 Hz at -6 dB, vibrato 5.4 Hz at about +/-15 cents, twelve voices at +/-9 cents.

The top-octave half of this finding is **dead** - the master carries content to 16 kHz and the samples are 32 kHz, so
there is nothing to source and no band to restore. What is left is a distribution, and it is a sound decision rather
than a defect with a fix.

**The question:** is that choir the one you want, or is the presence band something to change?

## 3. Queued, not in the tree: a warning when a note falls outside a sample set's range

A pitch outside a set's recorded range is played from the nearest zone at `rate = 2^(delta/12)`, silently: `pickZone`
has no range check and nothing reports it. The only reporting paths in the engine are the missing-levels warning,
`NORM_CLAMP`, the unmapped-part-name warning and the safety trim.

Judged against this piece's own history rather than in the abstract: on the Lacrimosa, **31 of 1,126 notes (2.8 per
cent)** fall outside their set's range, worst 4.01 semitones (basses), across eight (set, direction) pairs - so a
warning deduplicated per set and direction would print **nine lines**, not 31. A warning on "more than 2 semitones
from a zone" would print **155 lines (13.8 per cent)**, which is noise.

**And it would not have caught the defect that motivated it**: the violin-58-playing-56.99 case was a 1.01-semitone
mismatch between the soft and loud layer's pitch group, not a range violation. That defect is fixed by choosing the
group once, and a range warning would have stayed silent through it. So this is a canary for a class of defect that
has not happened here yet, worth adding only if nine lines on a 30-bar movement is acceptable - which is the owner's
call, not the lane's.

## 4. The soft top octave: a sample sourcing decision, and the only lever left on the dullness

A soft note in this piece is much darker than a loud one, and the cause is not our processing. Measured on two 8 s
windows chosen by rms from the master (soft 112-120 s at -25.1 dBFS, loud 69-77 s at -13.4 dBFS), band RMS in dBFS:

| band | soft, shipped | loud, shipped | difference |
| --- | --- | --- | --- |
| 6-8 kHz | -64.5 | -41.7 | 22.8 dB |
| 8-11.2 kHz | -76.0 | -43.1 | 32.9 dB |
| 11.2-16 kHz | -91.0 | -53.0 | 38.0 dB |

**The voicing filter accounts for about 1 dB of that 23-33 dB gap** in the band where a soft instrument's air lives
(6-11.2 kHz). Opening its corner from the shipped velocity setting to a fixed 9 kHz buys 1.3 dB there and 2.5 dB at
11.2-16 kHz; bypassing it entirely buys 1.1 dB and 12.5 dB, and that 12.5 dB is 12.5 dB of almost nothing - the
loud passage itself sits at -53 dBFS in that band and the soft one at -91. So no filter corner, no synthesis and no
mix move puts back what was never recorded: **the soft velocity layers in the sample set are simply darker than a
real instrument's**, and that is a property of the recording.

**The decision:** a string or wind library with real velocity layers is the only remaining lever on the dullness.
That is a spend, which makes it the owner's, and it is recorded here rather than in a message because a decision
that lives only in a conversation has to be made twice. The processing side of this project is finished - this was
the last filter that could plausibly have been the cause, and it measured as not the cause.

## 5. The published page is the 11 December build, and everything since is unshipped

**The finding.** `aeiouvcode.github.io/aurelia` serves the public repo's `main` at `83fd509` (11 December 2026,
12:16 IST) byte for byte: every file the page loads hashes identically whether it is fetched from the URL or from
`main`. Nothing is broken and nothing on the page's own side is stale. The page is behind this tree only, and every
commit in that distance is unpublished.

**The check anyone can re-run in a minute.** Fetch the five files the page loads, hash them, compare with the tree
and with public `main` at `83fd509`:

| file | served | tree | served sha256 (first 16) |
| --- | --- | --- | --- |
| `js/app.js` | 20,161 | 53,974 | `96ef229c85c70769` |
| `js/engine.js` | 54,032 | 82,459 | `7705b6eaaf9bd0b0` |
| `index.html` | 3,634 | 3,770 | `6094a58945a852be` |
| `css/aurelia.css` | 4,878 | 5,880 | `e0e410ef48d3b06e` |
| `scores/lacrimosa.musicxml` | 288,104 | 288,104 | `a26ae4ab168233ef` |

For every row above the served file is byte-identical to the same path on public `main` at `83fd509`; the tree
column is this branch, which nothing has published.

**What that means concretely.** The served `app.js` contains no occurrence of the two engraving changes made on
14 December - the bracketed reduction pair in the vocal score, and the suppression of dynamic marks on staves that are
resting. So a visitor tonight sees the violin line above the choir with no bracketed pair, and the full score printing
a `p` under ten empty staves at m1. The score file is byte-identical, so the music is the same; the page around it is
not. The served build's own export also measures -15.16 LUFS at 16.69 dB crest against the tree's -14.06 at 15.91,
so the two builds do not even sound the same.

**How far behind, and behind what.** 269 commits separate this tree's tip from `0fc926a`, the commit the lane named
when it identified the served build by behaviour. Counted against the ref the page actually tracks - public `main` at
`83fd509` - the distance is zero. Both numbers are true, and only the second one is about the deploy.

**The rule this produces.** A staleness claim names the ref it compared against. The same hashes support "current"
and "269 commits behind" depending on whose tip the word means, and both were true here. Any line that says a page is
behind names the ref, the way a measurement names its units.

**Corroborated, not new.** The lane recorded this at 05:06 on 14 December in `0633df8`, identifying the served build
as `0fc926a` by behaviour and by code path. This is a second, independent measurement - fetching what the URL
returns and hashing it - and the two agree on the files. The commit it named is right about the bytes and wrong about
the publisher: `0fc926a` is unpublished and changed docs only, so the files it carries at those five paths are
`83fd509`'s. That is also why the served files hash the same against both commits.

**The question:** publish the tree, or accept that the URL shows the 11 December build until you do? This lane cannot
do either: the page is served from the public repo and this project is barred from touching it.

**And one question this raises beyond Aurelia.** If this page froze on 11 December, when did the others? The
measurement is the table above, run once per project.

## 6. The legibility floor, the viewing distance, and the one thing it costs

The floor is 6.4 arcmin of staff space, and an angle is meaningless without a distance. At the 35 cm design hold the
floor is 4.02 CSS px on a 411-CSS-px phone; the shipped scales are vocal 29 (5.22 px, 6.94 arcmin at 350 mm) and full
23 (4.14 px, 6.88 arcmin at 350 mm), and 23 still clears 6.4 arcmin out to about 380 mm. The 30 cm hold that produced
the earlier 3.43 px figure was never stated, which is how a number calibrated to exactly one viewing distance spent two
hours reading as a threshold.

The decision is yours because the alternative is a real one: **PHONE_SCALE full 19** (3.42 px) is the conservative
option. It is below the floor at 35 cm and only clears it to 31 cm, and it buys the whole-system fit at 320 px - the
full score's first system is 439.2 px there against a 440 px card, six pixels short rather than 84.2. The shipped
answer is the floor, with the layout paying the 84 px back by collapsing the transport while idle, not by shrinking the
notes.

Two things only you can settle: whether the score should be legible at a comfortable hold (this answer) or at a close
one (the 19 alternative), and whether the vocal score should keep its size at 29 or come down with the full score. The
vocal view at 29 is the shipped behaviour and was never the problem; it is listed here because a reader who prefers
density to size has no switch for it.
