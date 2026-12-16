# harness/guards.py

Five mechanisms from the catalogue, as one dependency-free file any lane can copy. Standard library
only: no project imports, no browser, no network at import and none in any function here.

**What to copy:** `guards.py`, one file, into the lane's harness directory (usually `harness/` or
`tools/`). Nothing else is needed and nothing else should be vendored with it.

**How to use it, in one line:**

```python
from guards import assert_population, Probe, compare_outputs, fetch_url
```

Then run `python3 guards.py` in that lane to confirm the copy is intact. It prints five lines and
exits non-zero if any of them is `BROKEN`.

## The five, and what each makes impossible

| mechanism | replaces | catalogue |
| --- | --- | --- |
| `assert_population(collection, label)` | a loop over a filter that matched nothing | entry 20, rule 32 |
| `Probe(transport, timeout_s).ask(payload)` | a probe that returns a stale reply as a value, and a timeout the probe enforces on itself | rule 32, entry 91 |
| `compare_outputs(regen_a, regen_b, committed)` | a `--check` that compares the artifact to its template and passes on a reverted page | entry 115 |
| `fetch_url(url, fetch)` | a harness with a code path that opens a local file, or reads a bare URL and calls yesterday's bytes live | rules 15 and 22, entries 17 and 114 |
| `python3 guards.py --mutate NAME` | a guard whose test would pass without the guard | rule 29, rule 32 |

`assert_population` returns the list the loop must consume. Iterate the return value, not the
argument, or the assertion is decoration:

```python
for row in assert_population(rows_matching(pattern), "charge rows"):
    ...
```

`compare_outputs` takes two regenerations and the committed artifact, because determinism cannot be
judged from one run. It returns both answers as a tuple, so there is no single-answer call to reach
for.

## The subject of the check determines the transport

A lane legitimately has two subjects: the deployed artifact and the working tree. `fetch_url` is for the
first - a check whose subject is what is served goes through it and cannot open a file. A check whose
subject is the working tree opens the file and says so in its first line, so a reader knows which
object the number is about. That is the mechanism applied where both subjects are real, not a
weakening of it: forcing every rig through `fetch_url` makes the local checks test the deployed
artifact, which is the wrong object, and dropping the guard makes the deployed checks test a path.

## Why each one ships with a mutant

`python3 guards.py --mutate nonce` neuters the nonce check and then runs the self-test. The command
exits 0 only if the self-test now FAILS. If it still passes, the test was not testing the mechanism,
and the command says so and exits 1.

That is not a hypothetical. The first version of the `compare` arm never flagged anything: it
asserted that a call raised, and `compare_outputs` returns both answers rather than raising. The
self-test printed `caught-with=False ... BROKEN` on the first run, which is the whole argument for
having one. A guard whose test passes without the guard is the same defect one level up.

## Writing a checker that reads prose

If a lane adds a check that reads prose - a count in a README, a range in a header, a reference to an
entry - three rules keep it from becoming noise, and a checker that becomes noise gets switched off
and then lies by being green. All three came from this repository's own prose check failing on its
first run, in this order.

1. **A number inside backticks is a quotation, not a claim.** A README that documents its own guards
   quotes their error messages, and those messages contain numbers that are supposed to be wrong.
   Strip the backticked spans before reading a line. The check failed first on its own guard table.
2. **Evidence is not a claim.** A catalogue entry may quote an old count on purpose, and correcting it
   would destroy the record. Scan the part of a document that describes itself and leave the evidence
   alone - in that catalogue, everything before the first entry.
3. **Every exception is visible.** A number that cannot be computed - a frozen copy's count, a date, a
   version - belongs in a declared allowlist with its reason attached, and the pass line prints how
   many were declared. A silent allowlist is how a checker becomes decoration: green, and nobody can
   tell what it stopped checking.

Ship it with a positive control that writes a wrong number into a copy and fails unless the check names
the file and the line, and run that control in the build. The check these rules came from found a stale
range in the introduction on its own first run, after four counts had been fixed by hand in one day.

## What this file does not do

It cannot name the right control population, decide which object a number is about, choose where in
an object to sample, say which contributor owns an aggregate, or mark a claim PRINTED, DERIVED or
UNVERIFIED. Those are the six judgement calls at the top of `PRE-FLIGHT.md`, and no module can make
them.
