#!/usr/bin/env python3
"""D.C. al Coda: a second marked position and a second jump.

The last structural form a real score commonly uses. Two marks this walk has not seen: a "To Coda" point,
which is a jump that applies only on the pass after the da capo, and the Coda itself, which is a marked
position like the Segno.

  m1 four notes
  m2 four notes, To Coda at the end
  m3 four notes
  m4 four notes, D.C. al Coda at the end
  m5 the Coda, four notes

A musician: m1 m2 m3 m4, and the To Coda at the end of m2 is NOT taken on the first pass - no jump has
happened yet, the same gate as the Fine - then the da capo, m1 m2, take the To Coda, jump to the Coda, m5.

  order = m1 m2 m3 m4 m1 m2 m5  ->  7 measures, 28 notes, 23.333 s at 72 bpm.

The second score is the bug test: the same page with the To Coda but no da capo at all. Nothing may jump, so
the page plays straight through in written order including the Coda measure at the end = 5 measures,
20 notes, 16.667 s. A walk that jumps at the To Coda without a prior jump would play m1 m2 m5 = 12 notes,
which the count separates immediately.

usage: gen_dc_coda.py OUTDIR
"""
import json
import os
import sys

DIV = 4
BPM = 72.0
NAME = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]

# measure: (number, tocoda, coda, dacapo, notes)
DC_CODA = [
    (1, False, False, False, [60, 62, 64, 65]),
    (2, True, False, False, [67, 69, 71, 72]),
    (3, False, False, False, [74, 72, 71, 69]),
    (4, False, False, True, [65, 64, 62, 60]),
    (5, False, True, False, [59, 57, 55, 53]),
]
TOCODA_ONLY = [
    (1, False, False, False, [60, 62, 64, 65]),
    (2, True, False, False, [67, 69, 71, 72]),
    (3, False, False, False, [74, 72, 71, 69]),
    (4, False, False, False, [65, 64, 62, 60]),
    (5, False, True, False, [59, 57, 55, 53]),
]

VARIANTS = [
    ("dc-coda", DC_CODA, [1, 2, 3, 4, 1, 2, 5], "D.C. al Coda: the To Coda is inert until the da capo"),
    ("tocoda-only", TOCODA_ONLY, [1, 2, 3, 4, 5], "a To Coda with no da capo must not jump"),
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
    for num, tocoda, coda, dc, notes in measures:
        out.append('    <measure number="%d">' % num)
        if num == 1:
            out.append('      <attributes><divisions>%d</divisions><key><fifths>0</fifths></key>'
                       '<time><beats>4</beats><beat-type>4</beat-type></time>'
                       '<clef><sign>F</sign><line>4</line></clef></attributes>' % DIV)
            out.append('      <direction placement="above"><direction-type><metronome>'
                       '<beat-unit>quarter</beat-unit><per-minute>%d</per-minute></metronome>'
                       '</direction-type><sound tempo="%s"/></direction>' % (round(BPM), BPM))
        if coda:
            out.append('      <direction placement="above"><direction-type><coda/></direction-type>'
                       '<sound coda="coda1"/></direction>')
        for midi in notes:
            step, alt, octv = pitch_of(midi)
            out.append('      <note><pitch><step>%s</step>%s<octave>%d</octave></pitch>'
                       '<duration>%d</duration><type>quarter</type></note>'
                       % (step, ('<alter>%d</alter>' % alt) if alt else '', octv, DIV))
        if tocoda:
            out.append('      <direction placement="above"><direction-type><words>To Coda</words>'
                       '</direction-type><sound tocoda="coda1"/></direction>')
        if dc:
            out.append('      <direction placement="above"><direction-type><words>D.C. al Coda</words>'
                       '</direction-type><sound dacapo="yes"/></direction>')
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


def build(measures, order):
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
        notes, total = build(measures, order)
        json.dump({"notes": notes, "duration": total, "order": order, "why": why},
                  open(os.path.join(outdir, name + "-expected.json"), "w"), indent=1)
        print("%-12s %2d notes  %7.3f s  measures %s" % (name, len(notes), total, order))


if __name__ == "__main__":
    main()
