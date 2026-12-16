#!/usr/bin/env python3
"""Measure the shipped Lacrimosa and print the table in docs/SHIPPED-SCORE.md.

Every number is read from the MusicXML. Nothing is inferred: a bar that the file
does not mark is reported as unmarked, and a part that has no note in a bar is
reported as 0.

usage: python3 tools/score-table.py [--file scores/lacrimosa.musicxml] [--markdown]
"""
import argparse
import xml.etree.ElementTree as ET

SEMI = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NAMES = {'C': 'C', 'D': 'D', 'E': 'E', 'F': 'F', 'G': 'G', 'A': 'A', 'B': 'B'}


def midi(pitch):
    step = pitch.findtext('step')
    alt = pitch.findtext('alter')
    octv = pitch.findtext('octave')
    if step is None or octv is None:
        return None
    return int(octv) * 12 + SEMI[step] + (int(alt) if alt else 0)


SHARP = {0: 'C', 1: 'C#', 2: 'D', 3: 'D#', 4: 'E', 5: 'F',
         6: 'F#', 7: 'G', 8: 'G#', 9: 'A', 10: 'A#', 11: 'B'}


def name(m):
    if m is None:
        return '-'
    octv, semi = divmod(m, 12)
    return '%s%d' % (SHARP[semi], octv)


def measure_notes(measure):
    """Pitched notes, chord members included once per sounding pitch."""
    out = []
    for n in measure.findall('note'):
        p = n.find('pitch')
        if p is not None:
            out.append(n)
    return out


def dynamics(measure):
    out = []
    for d in measure.findall('direction'):
        for dt in d.findall('direction-type'):
            for ch in dt:
                if ch.tag == 'dynamics':
                    out.append('+'.join(x.tag for x in ch))
                elif ch.tag == 'words':
                    out.append('"%s"' % (ch.text or '').strip())
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', default='scores/lacrimosa.musicxml')
    ap.add_argument('--markdown', action='store_true')
    a = ap.parse_args()

    root = ET.parse(a.file).getroot()
    parts = root.findall('part')
    plist = root.find('part-list')
    names = {}
    for sp in plist:
        names[sp.get('id')] = sp.findtext('part-name') or sp.get('id')
    ids = [p.get('id') for p in parts]
    bars = [int(m.get('number')) for m in parts[0].findall('measure')]

    # per part aggregates
    print('## Shape\n')
    print('| part | name | notes | lowest | highest | eighths | tie pairs | beams |')
    print('| --- | --- | --- | --- | --- | --- | --- | --- |')
    agg = {}
    for p in parts:
        pid = p.get('id')
        notes = 0
        ps = []
        eighths = 0
        ties = 0
        beams = len(list(p.iter('beam')))
        for m in p.findall('measure'):
            for n in measure_notes(m):
                notes += 1
                v = midi(n.find('pitch'))
                if v is not None:
                    ps.append(v)
                if n.findtext('duration') == '1' and n.find('chord') is None:
                    eighths += 1
            ties += len([t for t in m.iter('tie') if t.get('type') == 'start'])
        agg[pid] = dict(notes=notes, low=min(ps) if ps else None, high=max(ps) if ps else None,
                        eighths=eighths, ties=ties, beams=beams)
        print('| %s | %s | %d | %s | %s | %d | %d | %d |' % (
            pid, names.get(pid, ''), notes, name(min(ps)) if ps else '-',
            name(max(ps)) if ps else '-', eighths, ties, beams))

    # dynamics
    print('\n## The dynamic layer\n')
    print('| bar | marks | parts carrying it | parts with no note in that bar |')
    print('| --- | --- | --- | --- |')
    for b in bars:
        marks = set()
        carriers = []
        empty = []
        for p in parts:
            m = [x for x in p.findall('measure') if int(x.get('number')) == b][0]
            d = dynamics(m)
            if d:
                carriers.append(p.get('id'))
                marks.update(d)
            if not measure_notes(m):
                empty.append(p.get('id'))
        if marks:
            print('| %d | %s | %d | %s |' % (
                b, ', '.join(sorted(marks)), len(carriers),
                ', '.join(empty) if empty else '-'))

    # bar matrix
    print('\n## Notes per part per bar\n')
    print('| bar | ' + ' | '.join(ids) + ' |')
    print('| --- | ' + ' | '.join('---' for _ in ids) + ' |')
    for b in bars:
        row = []
        for p in parts:
            m = [x for x in p.findall('measure') if int(x.get('number')) == b][0]
            row.append(str(len(measure_notes(m))))
        print('| %d | %s |' % (b, ' | '.join(row)))


if __name__ == '__main__':
    main()
