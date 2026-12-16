#!/usr/bin/env python3
"""A da capo whose Fine is only reached through a second ending.

The hardest case in the set: the Fine sits at the end of the second ending, so the first pass through the
repeat never goes near it. Reaching the Fine therefore depends on which ending was taken, which is a
dependency between the ending logic and the jump logic - the two mechanisms the walk keeps separate.

  m1 forward repeat, four notes
  m2 four notes
  m3 first ending, four notes, backward repeat
  m4 second ending, four notes, Fine at the end
  m5 four notes, D.C. al Fine

A musician: the repeat is taken, m1 m2 m3 then m1 m2 m4; the Fine at the end of m4 is inert because no jump
has happened; m5; then the da capo, on which repeats are not observed, so the first ending is passed over
and the second ending is taken: m1 m2 m4 and stop at the Fine.

  order = m1 m2 m3 m1 m2 m4 m5 m1 m2 m4  ->  11 measures, 44 notes, 36.667 s at 72 bpm.

The count is the trap: a walk that takes the first ending again on the return pass, and therefore skips the
second ending and never meets the Fine, produces m1 m2 m3 m1 m2 m4 m5 m1 m2 m3 m5 - also 11 measures and
also 44 notes, with eight of them wrong. The expected list carries the pitches for that reason.

usage: gen_dc_second_ending.py OUTDIR
"""
import json
import os
import sys

DIV = 4
BPM = 72.0
NAME = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]

# measure: (number, forward, backward, ending, fine, dacapo, notes)
MEASURES = [
    (1, True, False, None, False, False, [60, 62, 64, 65]),
    (2, False, False, None, False, False, [67, 69, 71, 72]),
    (3, False, True, 1, False, False, [74, 72, 71, 69]),
    (4, False, False, 2, True, False, [65, 64, 62, 60]),
    (5, False, False, None, False, True, [59, 57, 55, 53]),
]
ORDER = [1, 2, 3, 1, 2, 4, 5, 1, 2, 4]
WRONG = [1, 2, 3, 1, 2, 4, 5, 1, 2, 3, 5]


def pitch_of(midi):
    pc = midi % 12
    return NAME[pc], ALT[pc], midi // 12 - 1


def xml():
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" '
           '"http://www.musicxml.org/dtds/partwise.dtd">',
           '<score-partwise version="4.0">',
           '  <part-list><score-part id="P1"><part-name>Cello</part-name></score-part></part-list>',
           '  <part id="P1">']
    for num, fwd, bwd, ending, fine, dc, notes in MEASURES:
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
        if ending == 1:
            out.append('      <barline location="left"><ending number="1" type="start"/></barline>')
        if ending == 2:
            out.append('      <barline location="left"><ending number="2" type="start"/></barline>')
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
            out.append('      <barline location="right"><ending number="1" type="stop"/>'
                       '<repeat direction="backward"/></barline>')
        if ending == 2:
            out.append('      <barline location="right"><ending number="2" type="stop"/></barline>')
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


def build(order):
    by = {m[0]: m[6] for m in MEASURES}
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
    open(os.path.join(outdir, "dc-second-ending.musicxml"), "w").write(xml())
    notes, total = build(ORDER)
    json.dump({"notes": notes, "duration": total, "order": ORDER},
              open(os.path.join(outdir, "dc-second-ending-expected.json"), "w"), indent=1)
    wrong, _ = build(WRONG)
    json.dump({"notes": wrong, "order": WRONG},
              open(os.path.join(outdir, "dc-second-ending-wrongorder.json"), "w"), indent=1)
    print("wrote %s/dc-second-ending.musicxml" % outdir)
    print("  expected %d notes, %.3f s, order %s" % (len(notes), total, ORDER))
    print("  the wrong reading, for comparison: %s - same count, same duration" % WRONG)


if __name__ == "__main__":
    main()
