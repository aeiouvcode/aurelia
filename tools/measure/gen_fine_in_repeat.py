#!/usr/bin/env python3
"""A Fine inside a repeated section, and what happens to a repeat after a da capo.

The da capo fix stops at a Fine only once the jump has been taken, gated on a flag rather than on the
Fine's position. That left one case untested and unclaimed: a Fine that falls inside a repeated section,
where the Fine is passed twice on the first traversal and the pass count is also being reset by the
repeat. This generator builds three scores around that case, and the expected orders are written out here
by hand, before the run, so the engine has something independent to disagree with.

  A  fine-inside-repeat  m1 fwd | m2 | m3 Fine | m4 bwd | m5 D.C. al Fine
     A musician: m1 m2 m3 m4 (the Fine is inert, no jump has happened), the repeat taken,
     m1 m2 m3 m4 again, m5, then the da capo: m1 m2 m3 and stop at the Fine.
     = 12 measures, 48 notes, 40.000 s at 72 bpm.

  B  fine-inside-nodc   the same without the da capo.
     A musician: m1 m2 m3 m4, repeat, m1 m2 m3 m4, m5. The Fine stops nothing.
     = 9 measures, 36 notes, 30.000 s.

  C  repeat-then-dc     m1 fwd | m2 | m3 | m4 bwd | m5 D.C. al Fine, Fine at the end of m5.
     A musician: m1 m2 m3 m4, repeat, m1 m2 m3 m4, m5, da capo, and repeats are NOT observed on a da
     capo pass, so m1 m2 m3 m4 then m5 and stop at the Fine.
     = 14 measures, 56 notes, 46.667 s.
     This is the convention the model is expected to get wrong, because the walk resets the pass count
     at the start of the da capo and will take the repeat a second time. It is here to measure that,
     not because it is covered.

usage: gen_fine_in_repeat.py OUTDIR
"""
import json
import os
import sys

DIV = 4
BPM = 72.0
NAME = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]

# measure: (number, forward, backward, fine, dacapo, notes)
A = [
    (1, True, False, False, False, [60, 62, 64, 65]),
    (2, False, False, False, False, [67, 69, 71, 72]),
    (3, False, False, True, False, [74, 72, 71, 69]),
    (4, False, True, False, False, [65, 64, 62, 60]),
    (5, False, False, False, True, [59, 57, 55, 53]),
]
B = [
    (1, True, False, False, False, [60, 62, 64, 65]),
    (2, False, False, False, False, [67, 69, 71, 72]),
    (3, False, False, True, False, [74, 72, 71, 69]),
    (4, False, True, False, False, [65, 64, 62, 60]),
    (5, False, False, False, False, [59, 57, 55, 53]),
]
C = [
    (1, True, False, False, False, [60, 62, 64, 65]),
    (2, False, False, False, False, [67, 69, 71, 72]),
    (3, False, False, False, False, [74, 72, 71, 69]),
    (4, False, True, False, False, [65, 64, 62, 60]),
    (5, False, False, True, True, [59, 57, 55, 53]),
]

VARIANTS = [
    ("fine-inside-repeat", A, [1, 2, 3, 4, 1, 2, 3, 4, 5, 1, 2, 3],
     "the Fine is inert until the da capo, then stops the return pass inside the repeat"),
    ("fine-inside-nodc", B, [1, 2, 3, 4, 1, 2, 3, 4, 5],
     "a Fine inside a repeat with no da capo stops nothing"),
    ("repeat-then-dc", C, [1, 2, 3, 4, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5],
     "repeats are not observed on a da capo pass - the convention, which the walk is expected to break"),
]


def pitch_of(midi):
    pc = midi % 12
    return NAME[pc], ALT[pc], midi // 12 - 1


def xml(measures):
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" '
           '"http://www.musicxml.org/dtds/partwise.dtd">',
           '<score-partwise version="4.0">',
           '  <part-list><score-part id="P1"><part-name>Cello</part-name></score-part></part-list>',
           '  <part id="P1">']
    for num, fwd, bwd, fine, dc, notes in measures:
        out.append('    <measure number="%d">' % num)
        if num == 1:
            out.append('      <attributes><divisions>%d</divisions><key><fifths>0</fifths></key>'
                       '<time><beats>4</beats><beat-type>4</beat-type></time>'
                       '<clef><sign>F</sign><line>4</line></clef></attributes>' % DIV)
            out.append('      <direction placement="above"><direction-type><metronome>'
                       '<beat-unit>quarter</beat-unit><per-minute>%d</per-minute></metronome>'
                       '</direction-type><sound tempo="%s"/></direction>' % (round(BPM), BPM))
        if fwd:
            out.append('      <barline location="left"><repeat direction="forward"/></barline>')
        for midi in notes:
            step, alt, octv = pitch_of(midi)
            out.append('      <note><pitch><step>%s</step>%s<octave>%d</octave></pitch>'
                       '<duration>%d</duration><type>quarter</type></note>'
                       % (step, ('<alter>%d</alter>' % alt) if alt else '', octv, DIV))
        if fine:
            out.append('      <direction placement="above"><direction-type><words>Fine</words>'
                       '</direction-type><sound fine="yes"/></direction>')
        if dc:
            out.append('      <direction placement="above"><direction-type><words>D.C. al Fine</words>'
                       '</direction-type><sound dacapo="yes"/></direction>')
        if bwd:
            out.append('      <barline location="right"><repeat direction="backward"/></barline>')
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


def expected(measures, order):
    by = {m[0]: m[5] for m in measures}
    spb = 60.0 / BPM
    notes, t = [], 0.0
    for n in order:
        for midi in by[n]:
            notes.append({"t": round(t, 6), "midi": midi, "measure": n, "dur": round(spb, 6), "bpm": BPM})
            t += spb
    return notes, round(t, 6)


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "/tmp/probe"
    os.makedirs(outdir, exist_ok=True)
    for name, measures, order, why in VARIANTS:
        open(os.path.join(outdir, name + ".musicxml"), "w").write(xml(measures))
        notes, total = expected(measures, order)
        json.dump({"notes": notes, "duration": total, "order": order, "why": why},
                  open(os.path.join(outdir, name + "-expected.json"), "w"), indent=1)
        print("%-20s %2d notes  %7.3f s  measures %s" % (name, len(notes), total, order))


if __name__ == "__main__":
    main()
