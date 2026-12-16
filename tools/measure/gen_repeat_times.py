#!/usr/bin/env python3
"""A repeat marked three times: the MusicXML `times` attribute on the backward repeat.

  m1 forward repeat, four notes
  m2 four notes
  m3 four notes, backward repeat with times="3"

A musician plays the section three times: m1 m2 m3, m1 m2 m3, m1 m2 m3 = 9 measures, 36 notes, 30.000 s
at 72 bpm. The walk currently jumps once per backward repeat and does not read `times`, so it should play
the section twice = 6 measures, 24 notes, 20.000 s.

The control score is the same page with times="2", where the current behaviour is already right: 24 notes,
20.000 s. A fix that made every repeat play three times would pass the first score and break the control,
which is why the control is here.

usage: gen_repeat_times.py OUTDIR
"""
import json
import os
import sys

DIV = 4
BPM = 72.0
NAME = ["C", "C", "D", "D", "E", "F", "F", "G", "G", "A", "A", "B"]
ALT = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]
NOTES = [[60, 62, 64, 65], [67, 69, 71, 72], [74, 72, 71, 69]]


def pitch_of(midi):
    pc = midi % 12
    return NAME[pc], ALT[pc], midi // 12 - 1


def xml(times):
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" '
           '"http://www.musicxml.org/dtds/partwise.dtd">',
           '<score-partwise version="4.0">',
           '  <part-list><score-part id="P1"><part-name>Cello</part-name></score-part></part-list>',
           '  <part id="P1">']
    for i, notes in enumerate(NOTES, start=1):
        out.append('    <measure number="%d">' % i)
        if i == 1:
            out.append('      <attributes><divisions>%d</divisions><key><fifths>0</fifths></key>'
                       '<time><beats>4</beats><beat-type>4</beat-type></time>'
                       '<clef><sign>F</sign><line>4</line></clef></attributes>' % DIV)
            out.append('      <direction placement="above"><direction-type><metronome>'
                       '<beat-unit>quarter</beat-unit><per-minute>%d</per-minute></metronome>'
                       '</direction-type><sound tempo="%s"/></direction>' % (round(BPM), BPM))
            out.append('      <barline location="left"><repeat direction="forward"/></barline>')
        for midi in notes:
            step, alt, octv = pitch_of(midi)
            out.append('      <note><pitch><step>%s</step>%s<octave>%d</octave></pitch>'
                       '<duration>%d</duration><type>quarter</type></note>'
                       % (step, ('<alter>%d</alter>' % alt) if alt else '', octv, DIV))
        if i == len(NOTES):
            out.append('      <barline location="right"><repeat direction="backward" times="%d"/>'
                       '</barline>' % times)
        out.append('    </measure>')
    out += ['  </part>', '</score-partwise>', '']
    return '\n'.join(out)


def build(order):
    spb = 60.0 / BPM
    notes, t = [], 0.0
    for n in order:
        for midi in NOTES[n - 1]:
            notes.append({"t": round(t, 6), "midi": midi, "measure": n, "dur": round(spb, 6), "bpm": BPM})
            t += spb
    return notes, round(t, 6)


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "/tmp/probe"
    os.makedirs(outdir, exist_ok=True)
    for name, times in (("repeat-times-3", 3), ("repeat-times-2", 2)):
        open(os.path.join(outdir, name + ".musicxml"), "w").write(xml(times))
        order = [1, 2, 3] * times
        notes, total = build(order)
        json.dump({"notes": notes, "duration": total, "order": order, "times": times},
                  open(os.path.join(outdir, name + "-expected.json"), "w"), indent=1)
        print("%-16s times=%d  %2d notes  %7.3f s  measures %s" % (name, times, len(notes), total, order))


if __name__ == "__main__":
    main()
