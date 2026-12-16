#!/usr/bin/env python3
"""token-diff.py BEFORE.txt AFTER.txt - did a change to a tool's output lose a number?

A formatting change is the edit most likely to drop a measurement without anyone noticing: the numbers are
still printed, they are just printed fewer times, and a diff of the code reads as tidy. This compares the
multiset of numeric tokens in two captured outputs and says what was added and what was removed.

    python3 tools/measure/token-diff.py before.txt after.txt
    python3 tools/measure/token-diff.py before.txt after.txt --allow '0,-4000'   # declared, on purpose

Exit 0 when nothing was lost, 1 when a token disappeared without being declared, 2 on a refusal. Added tokens
never fail the run: a format change that prints more (a time beside each value, a bound beside each figure) is
the usual good outcome. What must not happen is a number quietly going missing.

Why not just read the diff: because the question is not whether the output looks different, it is whether every
number that was there is still there, and that is a multiset question a human reads badly and a machine reads
exactly.
"""
import collections
import re
import sys

TOKEN = re.compile(r'-?\d+(?:\.\d+)?')


def refuse(msg):
    sys.stderr.write('REFUSED: %s\n' % msg)
    sys.exit(2)


def main(argv):
    allow = set()
    args = []
    i = 0
    while i < len(argv):
        if argv[i] == '--allow':
            if i + 1 >= len(argv):
                refuse('--allow needs a comma-separated list of tokens')
            allow = {t.strip() for t in argv[i + 1].split(',') if t.strip()}
            i += 2
            continue
        args.append(argv[i])
        i += 1
    if len(args) != 2:
        refuse('need exactly two files: BEFORE.txt AFTER.txt')
    try:
        before = collections.Counter(TOKEN.findall(open(args[0]).read()))
        after = collections.Counter(TOKEN.findall(open(args[1]).read()))
    except OSError as e:
        refuse(str(e))

    lost = before - after
    added = after - before
    undeclared = {t: n for t, n in lost.items() if t not in allow}

    print('%s: %d numeric tokens' % (args[0], sum(before.values())))
    print('%s: %d numeric tokens' % (args[1], sum(after.values())))
    print('')
    print('lost     %s' % (', '.join('%s x%d' % (t, n) for t, n in sorted(lost.items())) or 'none'))
    print('added    %s' % (', '.join('%s x%d' % (t, n) for t, n in sorted(added.items())) or 'none'))
    if allow:
        print('allowed  %s' % ', '.join(sorted(allow)))
    print('')
    if undeclared:
        print('LOST WITHOUT BEING DECLARED: %s' % ', '.join('%s x%d' % (t, n) for t, n in sorted(undeclared.items())))
        return 1
    print('nothing was lost without being declared')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
