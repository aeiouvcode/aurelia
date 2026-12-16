#!/usr/bin/env python3
"""A score with a da capo al Fine, to find out whether the repeat-pass model reaches it.

The endings fix in js/app.js is a pass-counting walk over the measures. A da capo is a different kind of
jump - back to the beginning, stopping at a Fine - so this generator exists to answer one question with a
number: does the endings work carry the da capo with it, or is it a special case?

  m1 four notes
  m2 four notes, Fine at the end
  m3 four notes
  m4 four notes, D.C. al Fine at the end

Played correctly: m1 m2 m3 m4 m1 m2 = 24 notes, and it stops at the Fine in m2 the second time.
Not played at all: 16 notes, the written page once.

A second file is written with the Fine but no da capo (--no-dacapo), because a Fine on its own must not
stop anything: that is the classic bug, and the expected list for that variant is the whole page once.

usage: gen_dacapo.py OUTDIR [--no-dacapo]
      -> OUTDIR/dacapo.musicxml, OUTDIR/dacapo-expected.json
      -> OUTDIR/fine-only.musicxml, OUTDIR/fine-only-expected.json
"""
import json
import os
import sys

DIV = 4
BPM = 72.0
NAME = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]

# measure: (number, fine_at_end, dacapo_at_end, notes)
MEASURES = [
    (1, False, False, [60, 62, 64, 65]),
    (2, True, False, [67, 69, 71, 72]),
    (3, False, False, [74, 72, 71, 69]),
    (4, False, True, [65, 64, 62, 60]),
]


def pitch_of(midi):
    pc = midi % 12
    return NAME[pc], ALT[pc], midi // 12 - 1


def xml(no_dacapo=False):
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" '
           '"http://www.musicxml.org/dtds/partwise.dtd">',
           '<score-partwise version="4.0">',
           '  <part-list><score-part id="P1"><part-name>Cello</part-name></score-part></part-list>',
           '  <part id="P1">']
    for num, fine, dc, notes in MEASURES:
        out.append('    <measure number="%d">' % num)
        if num == 1:
            out.append('      <attributes><divisions>%d</divisions><key><fifths>0</fifths></key>'
                       '<time><beats>4</beats><beat-type>4</beat-type></time>'
                       '<clef><sign>F</sign><line>4</line></clef></attributes>' % DIV)
            out.append('      <direction placement="above"><direction-type><metronome>'
                       '<beat-unit>quarter</beat-unit><per-minute>%d</per-minute></metronome>'
                       '</direction-type><sound tempo="%s"/></direction>' % (round(BPM), BPM))
        for midi in notes:
            step, alt, octv = pitch_of(midi)
            out.append('      <note><pitch><step>%s</step>%s<octave>%d</octave></pitch>'
                       '<duration>%d</duration><type>quarter</type></note>'
                       % (step, ('<alter>%d</alter>' % alt) if alt else '', octv, DIV))
        if fine:
            out.append('      <direction placement="above"><direction-type><words>Fine</words>'
                       '</direction-type><sound fine="yes"/></direction>')
        if dc and not no_dacapo:
            out.append('      <direction placement="above"><direction-type><words>D.C. al Fine</words>'
                       '</direction-type><sound dacapo="yes"/></direction>')
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


def expected(no_dacapo=False):
    """m1 m2 m3 m4, then back to m1 and stop after m2's Fine. Without the da capo, the page once."""
    order = [1, 2, 3, 4] if no_dacapo else [1, 2, 3, 4, 1, 2]
    by = {m[0]: m[3] for m in MEASURES}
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
    open(os.path.join(outdir, "dacapo.musicxml"), "w").write(xml())
    notes, total = expected()
    json.dump({"notes": notes, "duration": total},
              open(os.path.join(outdir, "dacapo-expected.json"), "w"), indent=1)
    print("wrote %s/dacapo.musicxml" % outdir)
    print("  %d sounding notes, %.3f s, order m1 m2 m3 m4 m1 m2 (stops at the Fine)" % (len(notes), total))
    open(os.path.join(outdir, "fine-only.musicxml"), "w").write(xml(no_dacapo=True))
    notes, total = expected(no_dacapo=True)
    json.dump({"notes": notes, "duration": total},
              open(os.path.join(outdir, "fine-only-expected.json"), "w"), indent=1)
    print("wrote %s/fine-only.musicxml" % outdir)
    print("  %d sounding notes, %.3f s, a Fine with no da capo must not stop anything" % (len(notes), total))


if __name__ == "__main__":
    main()
