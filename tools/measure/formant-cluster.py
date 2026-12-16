#!/usr/bin/env python3
"""Read the choir formant table's upper formants and where the score's harmonics land in them.

No render. Two questions, both answerable from js/engine.js and scores/lacrimosa.musicxml:

  1. Do F4 and F5 sit close enough to F3 to sum into one broad peak (the singer's formant), or are they
     spread into separate narrow resonances?
  2. For each choir note, does any harmonic n*f0 land inside F3's -3 dB band?

Rendered frequencies are table frequencies times the per-singer tract scale TRACT[g].s (0.94 / 1 / 1.065),
because that is what the filter is built from (js/engine.js, `const fk = ff[k] * TRACT[g].s`).
A resonator with Q = fk/(bw*2.2) has its -3 dB half width at fk/(2Q) = 1.1*bw.

PREDICTION, written before this ran (2026-12-13 21:07, before any value was read):
  - F4-F3 and F5-F4 will each be a few hundred Hz, not a few tens: the upper formants are separate
    resonances, so no singer's-formant cluster.
  - F3 half width will be 110-140 Hz for S/A and 140-160 for T/B (bw 100-145 Hz in the table).
  - In the choir the soprano f0 will be high enough that the nearest harmonic to F3 sits OUTSIDE the
    -3 dB band on most notes (nearest harmonic distance up to f0/2, i.e. 200-400 Hz, against a 130 Hz
    half width), and the bass, at f0 100-200 Hz, will have a harmonic inside the band on essentially
    every note. So the F3 band is excited for the low parts and starved for the top ones.
"""
import re, sys, json
from xml.etree import ElementTree as ET

ENG = 'js/engine.js'
XML = 'scores/lacrimosa.musicxml'
TRACT = [0.94, 1.0, 1.065]

def table():
    s = open(ENG).read()
    b = re.search(r'  const F = \{.*?\n  \};\n', s, re.S).group(0)
    out = {}
    for part in 'SATB':
        seg = b.split(part + ':{', 1)[1].split('},', 1)[0]
        out[part] = {}
        for v in 'aeiou':
            m = re.search(v + r':\[\[([^\]]*)\],\[([^\]]*)\]\]', seg)
            if not m:
                continue
            f = [float(x) for x in m.group(1).split(',')]
            bw = [float(x) for x in m.group(2).split(',')]
            out[part][v] = (f, bw)
    return out

def vowel_of(syl):
    if not syl:
        return 'a'
    t = re.sub(r'[^a-zäöüéèàíóú]', '', syl.lower())
    t = re.sub(r'^qu', 'q', t).replace('ae', 'e')
    mp = {'y': 'i', 'ä': 'e', 'ö': 'e', 'ü': 'u', 'é': 'e', 'è': 'e', 'à': 'a', 'í': 'i', 'ó': 'o', 'ú': 'u'}
    seq = [mp.get(c, c) for c in t if re.match(r'[aeiouyäöüéèàíóú]', c)]
    return seq[0] if seq else 'a'

def score_notes():
    tree = ET.parse(XML)
    root = tree.getroot()
    parts = {}
    for p in root.findall('part'):
        pid = p.get('id')
        rows = []
        for m in p.findall('measure'):
            for n in m.findall('note'):
                if n.find('rest') is not None or n.find('pitch') is None:
                    continue
                st = n.find('staff')
                if st is not None and st.text not in (None, '1'):
                    continue  # staff 2 of a grand-staff part is not a voice
                pt = n.find('pitch')
                step = pt.find('step').text
                alt = pt.find('alter')
                octv = int(pt.find('octave').text)
                semi = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[step]
                if alt is not None:
                    semi += int(alt.text)
                midi = 12 * (octv + 1) + semi
                syl = None
                ly = n.find('lyric')
                if ly is not None:
                    sy = ly.find('syllabic')
                    tx = ly.find('text')
                    if tx is not None and tx.text:
                        syl = tx.text
                dur = float(n.find('duration').text or 0)
                rows.append({'midi': midi, 'syl': syl, 'dur': dur})
        parts[pid] = rows
    return parts

def audit(T):
    print('=== 0. audit: which entries never vary across the five vowels ===')
    for part in 'SATB':
        vs = [v for v in 'aeiou' if v in T[part]]
        nf = min(len(T[part][v][0]) for v in vs)
        for k in range(nf):
            vals = [T[part][v][0][k] for v in vs]
            tag = 'CONSTANT' if len(set(vals)) == 1 else ''
            print('  %s F%d  %-28s %s' % (part, k + 1, ' '.join('%d' % x for x in vals), tag))
        for k in range(min(len(T[part][v][1]) for v in vs)):
            vals = [T[part][v][1][k] for v in vs]
            if len(set(vals)) == 1:
                print('  %s bw%d %-28s CONSTANT' % (part, k + 1, ' '.join('%d' % x for x in vals)))
    print('  vowels in column order: %s' % ' '.join('aeiou'))

def main():
    T = table()
    if '--audit' in sys.argv:
        audit(T)
        print()
        return
    parts = score_notes()
    names = {}
    root = ET.parse(XML).getroot()
    for sp in root.findall('.//score-part'):
        names[sp.get('id')] = sp.find('part-name').text
    print('=== 1. upper formants as rendered, per part and vowel (table x tract scale) ===')
    for part in 'SATB':
        for v in 'aeiou':
            if v not in T[part]:
                continue
            f, bw = T[part][v]
            lo = [x * TRACT[0] for x in f]
            hi = [x * TRACT[-1] for x in f]
            print('  %s /%s/  F1-F5 %s  bw %s' % (
                part, v,
                ' '.join('%d' % x for x in f), ' '.join('%d' % x for x in bw)))
            if len(f) >= 5:
                print('       rendered F3 %.0f-%.0f  F4 %.0f-%.0f  F5 %.0f-%.0f   F4-F3 %+.0f  F5-F4 %+.0f  '
                      'F3 -3dB half width %.0f Hz' % (
                          lo[2], hi[2], lo[3], hi[3], lo[4], hi[4], f[3] - f[2], f[4] - f[3], 1.1 * bw[2]))
    print()
    print('=== 2. does a harmonic land inside F3\'s band, per part, over the whole score ===')
    for pid in parts:
        nm = names.get(pid, pid)
        key = {'Soprano': 'S', 'Alto': 'A', 'Tenore': 'T', 'Basso': 'B'}.get(nm)
        if not key:
            continue
        part = key
        rows = parts[pid]
        if not rows:
            continue
        inside = 0
        tot = 0
        worst = []
        for r in rows:
            v = vowel_of(r['syl'])
            if v not in T[part]:
                v = 'a'
            f, bw = T[part][v]
            if len(f) < 3:
                continue
            f0 = 440 * 2 ** ((r['midi'] - 69) / 12)
            for s in TRACT:
                f3 = f[2] * s
                hw = 1.1 * bw[2]
                n = max(1, round(f3 / f0))
                d = abs(n * f0 - f3)
                tot += 1
                if d <= hw:
                    inside += 1
                worst.append(d)
        if tot:
            print('  %s: %d notes, f0 %d-%d Hz (MIDI %d-%d); a harmonic inside F3\'s -3 dB band on %d of %d '
                  '(%.1f%%); nearest-harmonic distance median %.0f Hz, max %.0f Hz' % (
                      nm, len(rows),
                      round(440 * 2 ** ((min(r['midi'] for r in rows) - 69) / 12)),
                      round(440 * 2 ** ((max(r['midi'] for r in rows) - 69) / 12)),
                      min(r['midi'] for r in rows), max(r['midi'] for r in rows),
                      inside, tot, 100.0 * inside / tot,
                      sorted(worst)[len(worst) // 2], max(worst)))
    print()
    print('instrument: tools/measure/formant-cluster.py  table js/engine.js  score scores/lacrimosa.musicxml')

main()
