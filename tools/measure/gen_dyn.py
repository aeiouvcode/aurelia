regs = [(36,'C2'),(48,'C3'),(60,'C4')]
levels = ['p','mp','mf','f','ff']
seq = []
for i in range(15):
    seq.append((regs[i%3], levels[(i//3)%5]))
seq.append((regs[1],'mf')); seq.append((regs[1],'mf'))
steps={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def name(m):
    octv = m//12 - 1
    pc = m%12
    for k,v in steps.items():
        if v==pc: return k, octv
    raise SystemExit('accidental pitch %d'%m)
out = ['<?xml version="1.0" encoding="UTF-8"?>',
'<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
'<score-partwise version="4.0">','<work><work-title>Dynamics probe</work-title></work>','<part-list>',
'<score-part id="P1"><part-name>Violoncello</part-name><part-abbreviation>Vc.</part-abbreviation>',
'<score-instrument id="P1-I1"><instrument-name>Violoncello</instrument-name></score-instrument></score-part>',
'</part-list>','<part id="P1">']
for i,(reg,lv) in enumerate(seq):
    step,octv = name(reg[0])
    out.append('<measure number="%d">'%(i+1))
    if i==0:
        out.append('<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef></attributes>')
        out.append('<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>60</per-minute></metronome></direction-type><sound tempo="60"/></direction>')
    out.append('<direction placement="below"><direction-type><dynamics><%s/></dynamics></direction-type></direction>'%lv)
    out.append('<note><pitch><step>%s</step><octave>%d</octave></pitch><duration>8</duration><voice>1</voice><type>half</type></note>'%(step,octv))
    out.append('<note><rest/><duration>4</duration><voice>1</voice><type>quarter</type></note>')
    out.append('</measure>')
out.append('<measure number="%d"><note><rest/><duration>12</duration><voice>1</voice><type>half</type></note></measure>'%(len(seq)+1))
out.append('</part></score-partwise>')
open('/tmp/probe/dyn-grid.musicxml','w').write('\n'.join(out))
print('notes', len(seq))
for i,(r,l) in enumerate(seq): print(i+1, r[1], l, 't=%.1f'%(i*3.0))
