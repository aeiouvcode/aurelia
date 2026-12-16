#!/usr/bin/env python3
"""Independent note parse of a MusicXML file: onsets in seconds and MIDI pitch.

Written for the score diff in docs/CANARIES.md, deliberately NOT the app's parser, so the two can
disagree. Tied continuations are dropped (the sounding note is the tie's start), grace notes are
dropped, <chord/> shares the previous onset, <backup>/<forward> move the cursor for multi-voice parts.

usage: xml-notes.py FILE.musicxml  -> prints JSON [{t, midi, voice, measure}]
"""
import sys, json
import xml.etree.ElementTree as ET

STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

def parse(path):
    root = ET.parse(path).getroot()
    bpm = 120.0
    for el in root.iter('sound'):
        if el.get('tempo'):
            bpm = float(el.get('tempo')); break
    out = []
    for part in root.findall('part'):
        divisions = 1
        t = 0.0
        measure_no = 0
        for meas in part.findall('measure'):
            measure_no += 1
            for el in meas:
                if el.tag == 'attributes':
                    d = el.find('divisions')
                    if d is not None: divisions = int(d.text)
                elif el.tag == 'backup':
                    t -= int(el.find('duration').text) / divisions * 60.0 / bpm
                elif el.tag == 'forward':
                    t += int(el.find('duration').text) / divisions * 60.0 / bpm
                elif el.tag == 'note':
                    dur_el = el.find('duration')
                    dur = int(dur_el.text) if dur_el is not None else 0
                    secs = dur / divisions * 60.0 / bpm
                    if el.find('grace') is not None:
                        continue
                    if el.find('rest') is not None:
                        if el.find('chord') is None: t += secs
                        continue
                    p = el.find('pitch')
                    ties = [te.get('type') for te in el.findall('tie')]
                    onset = out[-1]['t'] if (el.find('chord') is not None and out) else t
                    if 'stop' in ties and 'start' not in ties:
                        if el.find('chord') is None: t += secs
                        continue
                    midi = (int(p.find('octave').text) + 1) * 12 + STEP[p.find('step').text] + int(p.find('alter').text if p.find('alter') is not None else 0)
                    out.append({'t': round(onset, 6), 'midi': midi,
                                'voice': (el.find('voice').text if el.find('voice') is not None else '1'),
                                'measure': measure_no})
                    if el.find('chord') is None: t += secs
    out.sort(key=lambda r: (r['t'], r['midi']))
    return out

if __name__ == '__main__':
    notes = parse(sys.argv[1])
    print(json.dumps(notes))
