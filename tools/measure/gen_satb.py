# Four-staff SATB probe: one whole note per measure per staff, 60 bpm, dynamics f.
# Written for the choir-burst bisect (docs/CANARIES.md): forty-eight voices on a chord do NOT
# reproduce the attack burst that the choir staves of the Lacrimosa do.
import sys
parts=[('P1','Soprano','G',4),('P2','Alto','E',4),('P3','Tenore','C',4),('P4','Basso','G',3)]
out=['<?xml version="1.0" encoding="UTF-8"?>',
'<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
'<score-partwise version="4.0">','<work><work-title>SATB probe</work-title></work>','<part-list>']
for pid,nm,st,oc in parts:
    out.append('<score-part id="%s"><part-name>%s</part-name><score-instrument id="%s-I1"><instrument-name>%s</instrument-name></score-instrument></score-part>'%(pid,nm,pid,nm))
out.append('</part-list>')
for pid,nm,st,oc in parts:
    out.append('<part id="%s">'%pid)
    for m in range(1,5):
        out.append('<measure number="%d">'%m)
        if m==1:
            out.append('<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>')
            out.append('<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>60</per-minute></metronome></direction-type><sound tempo="60"/></direction>')
            out.append('<direction placement="below"><direction-type><dynamics><f/></dynamics></direction-type></direction>')
        out.append('<note><pitch><step>%s</step><octave>%d</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type></note>'%(st,oc))
        out.append('</measure>')
    out.append('</part>')
out.append('</score-partwise>')
open(sys.argv[1] if len(sys.argv)>1 else 'satb-probe.musicxml','w').write('\n'.join(out))
