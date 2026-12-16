#!/usr/bin/env python3
"""Dal segno al Fine: the jump target is a marked position, not the beginning.

The da capo jumps to measure 0, which is a constant. A dal segno jumps to wherever the Segno is, so the
jump target has to be looked up. The Fine is already looked up the same way - a mark on a measure rather
than a position the walk counts - so both are built on one notion of a marked measure here.

  m1 four notes
  m2 four notes, Segno
  m3 four notes, Fine
  m4 four notes, D.S. al Fine

A musician: m1 m2 m3 m4 (the Fine at m3 is inert, no jump has happened yet), then the dal segno to m2:
m2 m3 and stop at the Fine. = 6 measures, 24 notes, 20.000 s at 72 bpm.

The second score is the bug test: the same page with the Segno but no dal segno at all. Nothing may jump,
so the Fine must not stop anything and the whole page plays once = 4 measures, 16 notes, 13.333 s.

usage: gen_dalsegno.py OUTDIR
"""
import json
import os
import sys

DIV = 4
BPM = 72.0
NAME = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]

# measure: (number, segno, fine, dalsegno, notes)
DS = [
    (1, False, False, False, [60, 62, 64, 65]),
    (2, True, False, False, [67, 69, 71, 72]),
    (3, False, True, False, [74, 72, 71, 69]),
    (4, False, False, True, [65, 64, 62, 60]),
]
SEGNO_ONLY = [
    (1, False, False, False, [60, 62, 64, 65]),
    (2, True, False, False, [67, 69, 71, 72]),
    (3, False, True, False, [74, 72, 71, 69]),
    (4, False, False, False, [65, 64, 62, 60]),
]

VARIANTS = [
    ("dalsegno", DS, [1, 2, 3, 4, 2, 3], "D.S. al Fine: the Fine is inert until the jump, then stops the return"),
    ("segno-only", SEGNO_ONLY, [1, 2, 3, 4], "a Segno and a Fine with no dal segno: nothing jumps, nothing stops"),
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
    for num, segno, fine, ds, notes in measures:
        out.append('    <measure number="%d">' % num)
        if num == 1:
            out.append('      <attributes><divisions>%d</divisions><key><fifths>0</fifths></key>'
                       '<time><beats>4</beats><beat-type>4</beat-type></time>'
                       '<clef><sign>F</sign><line>4</line></clef></attributes>' % DIV)
            out.append('      <direction placement="above"><direction-type><metronome>'
                       '<beat-unit>quarter</beat-unit><per-minute>%d</per-minute></metronome>'
                       '</direction-type><sound tempo="%s"/></direction>' % (round(BPM), BPM))
        if segno:
            out.append('      <direction placement="above"><direction-type><segno/></direction-type>'
                       '<sound segno="seg1"/></direction>')
        for midi in notes:
            step, alt, octv = pitch_of(midi)
            out.append('      <note><pitch><step>%s</step>%s<octave>%d</octave></pitch>'
                       '<duration>%d</duration><type>quarter</type></note>'
                       % (step, ('<alter>%d</alter>' % alt) if alt else '', octv, DIV))
        if fine:
            out.append('      <direction placement="above"><direction-type><words>Fine</words>'
                       '</direction-type><sound fine="yes"/></direction>')
        if ds:
            out.append('      <direction placement="above"><direction-type><words>D.S. al Fine</words>'
                       '</direction-type><sound dalsegno="seg1"/></direction>')
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


def expected(measures, order):
    by = {m[0]: m[4] for m in measures}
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
        print("%-12s %2d notes  %7.3f s  measures %s" % (name, len(notes), total, order))


if __name__ == "__main__":
    main()
