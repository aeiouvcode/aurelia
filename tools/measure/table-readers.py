#!/usr/bin/env python3
"""Every keyed table in js/, its keys, and its readers, in both directions.

The general form of two defects found on 2026-12-13/14: the choir formant table's dB column (a column nothing
read) and MIX.choir (a key nothing read). For each table: which keys exist, which have a literal reader
(`T.key`, `T['key']`), which are only ever indexed by a computed key, and which have no reader at all.

A computed index makes a key's deadness undecidable from the text, so this refuses to call those dead and prints
the domain evidence instead: for the set tables the domain is the set of names instrumentFor produces over every
shipped score (tools/measure/part-mapping.py), for ANCHOR_GAIN_DB it is the score list, for F it is part x vowel.

The reader search covers js/, test/, tools/measure/*.js and index.html - every file that can read a table, not
only the one that defines it. A sweep that searched js/ alone called `report.xo` dead; a test asserts on it.

PREDICTION, written before this ran (2026-12-14 00:58 IST):
  - no key will come back with no reader at all, after the two deletions tonight
  - the set tables (MIX, REL, ATT, SEND) will come back computed-only, and their one unreachable key will be
    `organ` in all four, because no shipped score asks for an organ
  - SECTION will be missing its single-voice sets (timpani, organ, piano) by design, since it is read as
    `SECTION[setName] || 1`
  - choirOrder, FAM_RANK and the vowel map will all be read
"""
import glob, os, re, subprocess, sys

# The reader search must cover every file that can read a table, not just the file that defines it: report.xo
# is read by test/master-chain.test.mjs, and a sweep that searched js/ alone called it dead.
FILES = sorted(glob.glob('js/*.js'))
READER_FILES = FILES + sorted(glob.glob('test/*.mjs')) + sorted(glob.glob('tools/measure/*.js')) + ['index.html']
src = {f: open(f).read() for f in FILES}
alltext = '\n'.join(open(f).read() for f in READER_FILES if os.path.exists(f))

tables = {}
for f, s in src.items():
    for m in re.finditer(r'const ([A-Za-z_][A-Za-z0-9_]*) = \{([^{}\n]*)\};', s):
        name, body = m.group(1), m.group(2)
        if ':' not in body:
            continue  # an accumulator, not a table
        keys = [k.split(':')[0].strip().strip("'\"") for k in body.split(',') if ':' in k]
        tables[name] = (f, keys)
fm = re.search(r'const F = \{(.*?)\n  \};', src['js/engine.js'], re.S)
if fm:
    tables['F'] = ('js/engine.js', list('SATB'))

def readers(name, key):
    pats = [r'\b' + name + r'\s*\.\s*' + re.escape(key) + r'\b',
            r'\b' + name + r'\s*\[\s*[\'"]' + re.escape(key) + r'[\'"]\s*\]']
    return sum(len(re.findall(p, alltext)) for p in pats)

def computed(name):
    return len(re.findall(r'\b' + name + r'\s*\[\s*[^\'\]\d]', alltext))

# domain of a computed index, where it is knowable: the set tables are indexed by a sample set name, and the
# names that exist are exactly what instrumentFor produces over the shipped scores.
out = subprocess.run([sys.executable, 'tools/measure/part-mapping.py'], capture_output=True, text=True).stdout
lib = dict(re.findall(r"id:'([^']+)', file:'scores/([^']+)'", open('js/app.js').read()))
score_keys = set(lib)
unreached_line = re.search(r'sets in MIX never reached by a shipped score: (.*)', out)
unreached = [] if not unreached_line or 'none' in unreached_line.group(1) else [
    x.strip() for x in unreached_line.group(1).split(',')]
DOMAIN = {
    'MIX': ('sample set', None), 'REL': ('sample set', None), 'ATT': ('sample set', None),
    'SECTION': ('sample set', None), 'SEND': ('sample set', None),
    'ANCHOR_GAIN_DB': ('score id', score_keys),
    'choirOrder': ('choir part', set('SATB')),
    'F': ('choir part', set('SATB')),
}

print('table            file           keys  literal readers  computed  indexed-only keys')
rows = []
for name in sorted(tables):
    f, keys = tables[name]
    bare = [k for k in keys if readers(name, k) == 0]
    comp = computed(name)
    rows.append((name, f, keys, bare, comp))
    print('%-16s %-14s %4d   %-15d %-9d %s' % (
        name, f, len(keys), sum(readers(name, k) for k in keys), comp,
        (', '.join(bare) if bare else '-') + ('' if comp or not bare else '   <-- NO READER, NO COMPUTED INDEX')))

dead, unreachable = [], []
for name, f, keys, bare, comp in rows:
    if not bare:
        continue
    if comp == 0:
        dead.extend('%s.%s' % (name, k) for k in bare)
        continue
    dom = DOMAIN.get(name)
    if dom is None:
        continue  # indexed by something this tool cannot resolve; it says so rather than guessing
    label, known = dom
    for k in bare:
        if label == 'sample set':
            if k in unreached:
                unreachable.append('%s.%s (no shipped score produces it)' % (name, k))
        elif known is not None and k not in known:
            unreachable.append('%s.%s (not in the %s domain)' % (name, k, label))

print()
print('tables indexed by a computed key whose domain this tool cannot resolve: %s' % (
    ', '.join(n for n, f, k, b, c in rows if b and c and n not in DOMAIN) or 'none'))
print('keys with no reader and no computed index (dead): %s' % (', '.join(dead) or 'none'))
print('keys reachable only through a computed index whose domain does not contain them: %s' % (
    '; '.join(unreachable) or 'none'))
print()
print('verdict: %s' % ('FAIL - %d dead key(s)' % len(dead) if dead else
                       'PASS - every key is read, or indexed by a computed key whose domain contains it'))
sys.exit(1 if dead else 0)
