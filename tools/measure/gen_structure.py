#!/usr/bin/env python3
"""A score whose structure the engine has never been asked to handle.

Every score in this repo is constant tempo, no repeats, no pickup. The Bach Prelude score diff could
not test any of those: both sides of that comparison divide the same accumulated durations by the same
constant, so a tempo map would have had to be exercised by a score that has one.

This writes a short monophonic piece with all three at once:

  - a pickup measure (implicit, one beat of 4/4)
  - a tempo change from 66 to 97 at the start of measure 4 - deliberately not a round number, because a
    tempo map that divides evenly hides an accumulator bug
  - a repeat over measures 4 and 5

and, beside the MusicXML, the onset list it should produce, computed here by walking the measure list
with its own arithmetic. That list is not a parse of the XML: the XML is written from the same table, so
a bug in the writer shows up as a disagreement between the two.

usage: gen_structure.py OUTDIR  -> OUTDIR/structure.musicxml, OUTDIR/structure-expected.json
"""
import json
import os
import sys

DIV = 4  # divisions per quarter

# measure: (number, implicit, beats, tempo_from_here, repeat_forward, repeat_backward, [(midi, beats)])
MEASURES = [
    (1, True, 1, 66.0, False, False, [(60, 1)]),
    (2, False, 4, None, False, False, [(62, 1), (64, 1), (65, 1), (67, 1)]),
    (3, False, 4, None, False, False, [(69, 1), (71, 1), (72, 1), (74, 1)]),
    (4, False, 4, 97.0, True, False, [(72, 1), (71, 1), (69, 1), (67, 1)]),
    (5, False, 4, None, False, True, [(65, 1), (64, 1), (62, 1), (60, 1)]),
    (6, False, 4, None, False, False, [(59, 1), (57, 1), (55, 1), (53, 1)]),
]

TYPE = {0.25: "16th", 0.5: "eighth", 1.0: "quarter", 2.0: "half", 4.0: "whole"}


def xml():
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" '
           '"http://www.musicxml.org/dtds/partwise.dtd">',
           '<score-partwise version="4.0">',
           '  <part-list><score-part id="P1"><part-name>Cello</part-name></score-part></part-list>',
           '  <part id="P1">']
    for num, implicit, beats, tempo, fwd, bwd, notes in MEASURES:
        attrs = '<attributes><divisions>%d</divisions><key><fifths>0</fifths></key>' \
                '<time><beats>4</beats><beat-type>4</beat-type></time>' \
                '<clef><sign>F</sign><line>4</line></clef></attributes>' % DIV
        imp = ' implicit="yes"' if implicit else ''
        out.append('    <measure number="%d"%s>' % (num, imp))
        if num == 1:
            out.append('      ' + attrs)
        if tempo is not None:
            out.append('      <direction placement="above"><direction-type><metronome>'
                       '<beat-unit>quarter</beat-unit><per-minute>%d</per-minute></metronome>'
                       '</direction-type><sound tempo="%s"/></direction>' % (round(tempo), tempo))
        if fwd:
            out.append('      <barline location="left"><repeat direction="forward"/></barline>')
        for midi, dur in notes:
            step, alt, octv = pitch_of(midi)
            out.append('      <note><pitch><step>%s</step>%s<octave>%d</octave></pitch>'
                       '<duration>%d</duration><type>%s</type></note>'
                       % (step, ('<alter>%d</alter>' % alt) if alt else '', octv,
                          int(dur * DIV), TYPE[float(dur)]))
        if bwd:
            out.append('      <barline location="right"><repeat direction="backward"/></barline>')
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


SHARP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NAME = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B']
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]


def pitch_of(midi):
    pc = midi % 12
    return NAME[pc], ALT[pc], midi // 12 - 1


def expected():
    """Walk the measure table, applying the tempo map and expanding the repeat."""
    notes, t, order = [], 0.0, []
    tempo = None
    # first pass: which measures sound, in order, and at what tempo they start
    i = 0
    while i < len(MEASURES):
        num, implicit, beats, tchange, fwd, bwd, ns = MEASURES[i]
        if tchange is not None:
            tempo = tchange
        order.append((i, tempo))
        if bwd:
            # replay from the measure carrying the forward repeat
            j = i
            while not MEASURES[j][4]:
                j -= 1
            for k in range(j, i + 1):
                order.append((k, tempo))
        i += 1
    for idx, bpm in order:
        num, implicit, beats, tchange, fwd, bwd, ns = MEASURES[idx]
        spb = 60.0 / bpm
        for midi, dur in ns:
            notes.append({"t": round(t, 6), "midi": midi, "measure": num,
                          "dur": round(dur * spb, 6), "bpm": bpm})
            t += dur * spb
    return notes, round(t, 6)


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "/tmp/probe"
    os.makedirs(outdir, exist_ok=True)
    open(os.path.join(outdir, "structure.musicxml"), "w").write(xml())
    notes, total = expected()
    json.dump({"notes": notes, "duration": total}, open(os.path.join(outdir, "structure-expected.json"), "w"), indent=1)
    print("wrote %s/structure.musicxml" % outdir)
    print("%d sounding notes, %.3f s" % (len(notes), total))
    for n in notes:
        print("  %7.3f  midi %3d  m%d  %.3f s at %d" % (n["t"], n["midi"], n["measure"], n["dur"], n["bpm"]))


if __name__ == "__main__":
    main()
