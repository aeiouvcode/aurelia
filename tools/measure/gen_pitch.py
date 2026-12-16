# Pitch/onset accuracy probe: one instrument, twelve notes, every pitch and onset known exactly.
# 3/4 at 60 bpm, a half note then a quarter rest, so each note occupies a 2 s window and no note
# window touches another. Written for the canary in docs/CANARIES.md.
import sys
NAME = sys.argv[1] if len(sys.argv) > 1 else 'Violino I'
MIDIS = [57, 60, 62, 64, 66, 67, 69, 71, 72, 74, 76, 81]
STEP = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B']
ALTER = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0]
# derived from the MIDI number, not typed by hand: the first version of this file wrote F#5 where
# MIDI 66 (F#4) was meant, so one of the probe's own twelve reference pitches was wrong.
PITCHES = [(m, STEP[m % 12], m // 12 - 1, ALTER[m % 12]) for m in MIDIS]
out = ['<?xml version="1.0" encoding="UTF-8"?>',
'<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
'<score-partwise version="4.0">','<work><work-title>Pitch probe</work-title></work>','<part-list>',
'<score-part id="P1"><part-name>%s</part-name><score-instrument id="P1-I1"><instrument-name>%s</instrument-name></score-instrument></score-part>' % (NAME, NAME),
'</part-list>','<part id="P1">']
for i, (midi, step, octv, alt) in enumerate(PITCHES):
    out.append('<measure number="%d">' % (i + 1))
    if i == 0:
        out.append('<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>')
        out.append('<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>60</per-minute></metronome></direction-type><sound tempo="60"/></direction>')
        out.append('<direction placement="below"><direction-type><dynamics><mf/></dynamics></direction-type></direction>')
    alter = '<alter>1</alter>' if alt else ''
    out.append('<note><pitch><step>%s</step>%s<octave>%d</octave></pitch><duration>8</duration><voice>1</voice><type>half</type></note>' % (step, alter, octv))
    out.append('<note><rest/><duration>4</duration><voice>1</voice><type>quarter</type></note>')
    out.append('</measure>')
out.append('</part></score-partwise>')
open(sys.argv[2] if len(sys.argv) > 2 else 'pitch-probe.musicxml', 'w').write('\n'.join(out))
print('wrote %d notes' % len(PITCHES))
