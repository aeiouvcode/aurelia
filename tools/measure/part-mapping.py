#!/usr/bin/env python3
"""Every written part name in every shipped score, and the sample set(s) it resolves to.

The engine maps a score's printed part name to sample sets with `instrumentFor` (js/engine.js), a chain of
substring tests ending in a catch-all. A name that reaches the catch-all is not an error and prints nothing, so
a part can be played by a set nobody chose and no file records it. This prints the mapping for every name in
scores/*.musicxml and names the catch-all cases.

It evaluates the SHIPPED function, not a copy: the source text of `instrumentFor` is extracted from
js/engine.js and run in node. The function now marks its own fallback (`unmapped:true`) and its own
substitutions (`substituted:'...'`), so this reads those fields instead of inferring them from the text.

It is a gate: exit 1 if any shipped part name reaches the catch-all, 0 if every name is mapped or an explicit
substitution.

PREDICTION, written before this ran (2026-12-14 00:56 IST):
  - the Swan Lake harp ('Arpa') reaches the catch-all and is played as a piano, and nothing says so
  - the two Piano parts in prelude-c reach the catch-all as well, because there is no explicit piano branch,
    so the same line serves a deliberate mapping and a missing one
  - every set a name resolves to exists in MIX, REL and ATT, so nothing plays at an undefined gain
  - 'organ' is reached by no shipped score
"""
import glob, json, re, subprocess, sys
from xml.etree import ElementTree as ET

src = open('js/engine.js').read()
m = re.search(r'(  function instrumentFor\(label\) \{.*?\n  \}\n)', src, re.S)
if not m:
    sys.exit('instrumentFor not found in js/engine.js - the tool refuses rather than guessing')
fn = m.group(1)
if 'unmapped:true' not in fn:
    sys.exit('instrumentFor no longer marks its fallback - this tool refuses rather than guessing')

def tbl(name):
    t = re.search(r'const ' + name + r' = \{([^}]*)\}', src).group(1)
    return {k.split(':')[0].strip().strip("'") for k in t.split(',') if k.strip()}

MIX, REL, ATT = tbl('MIX'), tbl('REL'), tbl('ATT')
names = []
for f in sorted(glob.glob('scores/*.musicxml')):
    r = ET.parse(f).getroot()
    for sp in r.findall('.//score-part'):
        names.append((f.split('/')[-1], sp.find('part-name').text))
uniq = sorted({n for _, n in names})

js = fn + "\nconst names = " + json.dumps(uniq) + ";\nconsole.log(JSON.stringify(names.map(n => [n, instrumentFor(n)])));"
out = subprocess.run(['node', '-e', js], capture_output=True, text=True)
if out.returncode != 0:
    sys.exit('node refused: ' + out.stderr.strip()[:400])
res = dict(json.loads(out.stdout))

print('part name -> sets, for every name in every shipped score (%d names, %d parts)' % (len(uniq), len(names)))
print('every name that is not a plain mapping is printed below; the rest resolve to the set named.')
bad = []
fb = []
for f, n in names:
    r = res[n]
    sets = r.get('sets') or ['choir ' + r.get('choir', '?')]
    tag = ''
    if r.get('unmapped'):
        tag = '   <-- CATCH-ALL: no branch names this instrument'
        if n not in fb:
            fb.append(n)
    if r.get('substituted'):
        tag = '   <-- substitution: ' + r['substituted']
    missing = [s for s in sets if not s.startswith('choir ') and s not in MIX]
    if missing:
        tag += '   MISSING FROM MIX: %s' % missing
        bad.append((f, n, missing))
    if tag:
        print('  %-26s %-30s %s%s' % (f, n, '+'.join(sets), tag))
print()
print('catch-all cases: %d unique name(s): %s' % (len(fb), ', '.join(fb) if fb else 'none'))
print('names resolving to a set absent from MIX: %d' % len(bad))
reached = set()
for n in uniq:
    r = res[n]
    for s in (r.get('sets') or []):
        reached.add(s)
print('sets in MIX never reached by a shipped score: %s' % (', '.join(sorted(MIX - reached)) or 'none'))
print('verdict: %s' % ('PASS - every shipped part name is mapped or an explicit substitution' if not fb and not bad
                       else 'FAIL - %d catch-all, %d missing-set' % (len(fb), len(bad))))
sys.exit(1 if (fb or bad) else 0)
print('REL keys %d, ATT keys %d, MIX keys %d; every REL/ATT key in MIX: %s' % (
    len(REL), len(ATT), len(MIX), REL <= MIX and ATT <= MIX))
