#!/usr/bin/env python3
"""A score with first and second endings, to measure what the repeat expansion does with them.

`repeatOrder()` in js/app.js handles plain repeats. This score is the class boundary: a repeat whose first
pass ends in a first ending and whose second pass ends in a second ending.

  m1  four notes
  m2  forward repeat, four notes
  m3  first ending, four notes, backward repeat
  m4  second ending, four notes
  m5  four notes

Played correctly: m1 m2 m3 m2 m4 m5 = 24 notes, and the second ending sounds once. If the expansion takes
the backward repeat back to the forward repeat without knowing about endings, it plays m1 m2 m3 m2 m3 m4 m5:
also 24 notes, but the first ending sounds twice and the second ending sounds once at the wrong point. The
note count alone cannot tell the two apart, which is why the expected list here carries the pitches.

usage: gen_endings.py OUTDIR -> OUTDIR/endings.musicxml, OUTDIR/endings-expected.json
"""
import json
import os
import sys

DIV = 4
TYPE = {0.25: "16th", 0.5: "eighth", 1.0: "quarter", 2.0: "half", 4.0: "whole"}
SHARP = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
NAME = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]
BPM = 72.0

# measure: (number, repeat_forward, ending, repeat_backward, notes)
MEASURES = [
    (1, False, None, False, [60, 62, 64, 65]),
    (2, True, None, False, [67, 69, 71, 72]),
    (3, False, 1, True, [74, 72, 71, 69]),
    (4, False, 2, False, [65, 64, 62, 60]),
    (5, False, None, False, [59, 57, 55, 53]),
]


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
    for num, fwd, ending, bwd, notes in MEASURES:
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
        if bwd:
            out.append('      <barline location="right"><ending number="1" type="stop"/>'
                       '<repeat direction="backward"/></barline>')
        if ending == 2:
            out.append('      <barline location="right"><ending number="2" type="stop"/></barline>')
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


def expected():
    """The order a musician plays: m1 m2 m3 m2 m4 m5."""
    order = [1, 2, 3, 2, 4, 5]
    spb = 60.0 / BPM
    notes, t = [], 0.0
    by = {m[0]: m[4] for m in MEASURES}
    for n in order:
        for midi in by[n]:
            notes.append({"t": round(t, 6), "midi": midi, "measure": n, "dur": round(spb, 6), "bpm": BPM})
            t += spb
    return notes, round(t, 6)


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "/tmp/probe"
    os.makedirs(outdir, exist_ok=True)
    open(os.path.join(outdir, "endings.musicxml"), "w").write(xml())
    notes, total = expected()
    json.dump({"notes": notes, "duration": total},
              open(os.path.join(outdir, "endings-expected.json"), "w"), indent=1)
    print("wrote %s/endings.musicxml" % outdir)
    print("%d sounding notes, %.3f s, order m1 m2 m3 m2 m4 m5" % (len(notes), total))


if __name__ == "__main__":
    main()
