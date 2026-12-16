#!/usr/bin/env node
// A GATE FOR THE TRAVERSAL, NOT FOR THE PIPELINE. This drives the walk and the mark parsing and nothing
// else: it does not drive Verovio's MEI handoff or the audio path, which is where the note list and the
// timemap come from and where the repeat defect was originally found. A gate trusted for more than it
// covers is worse than no gate, so read "13 passed" as covering the traversal only.
//
// Notation structure harness: does the app's repeat/jump walk produce the order a musician plays?
//
// The critic's finding was that "12 structural scores, 0 mismatches" could not be reproduced from this
// repository: the scores were generated into /tmp and the walk was driven through a browser, so a stranger
// cloning the tree had no harness, no scores and no way to make the claim fail. This file is that harness.
//
// What it does, per case:
//   1. runs the committed generator (tools/measure/gen_*.py, stdlib only) to produce the MusicXML and the
//      hand-worked expected order;
//   2. checks the marks the score is supposed to carry are where the case says they are, by reading the
//      MusicXML independently of the app;
//   3. runs THE APP'S OWN repeatOrder() - the function is extracted from js/app.js at run time, not copied
//      here - with a minimal DOMParser shim, because node has none;
//   4. asserts the resulting play order equals the expected order, and that its measure count and note
//      count match.
//
// It exits non-zero on any mismatch, and it prints pass/fail per case.
//
// BOUNDARY, stated because it is the difference between a check and a decoration: this drives the walk and
// the app's mark parsing (the whole of repeatOrder). It does NOT drive the app's audio path or the MEI
// handoff from Verovio, which is where the note list and the timemap come from. Those are exercised by the
// browser renders recorded in docs/CANARIES.md, and this harness cannot fail on them.
//
// MAKE IT FAIL, so you know it can:
//   HARNESS_APPJS=/tmp/old-app.js node tools/measure/notation-harness.mjs
// with an app.js from before a fix, e.g.
//   git show 252c2c0:js/app.js > /tmp/old-app.js
//   node tools/measure/notation-harness.mjs                      -> all pass
//   HARNESS_APPJS=/tmp/old-app.js node tools/measure/notation-harness.mjs -> dc-coda fails, exit 1
//
// usage: node tools/measure/notation-harness.mjs [--keep]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const APPJS = process.env.HARNESS_APPJS || path.join(ROOT, 'js', 'app.js');
const KEEP = process.argv.includes('--keep');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'notation-harness-'));

// ---------- a minimal XML reader and the few DOM methods repeatOrder uses ----------

function parseXml(text) {
  const root = { tagName: '#root', attrs: {}, children: [], parent: null };
  let cur = root;
  const re = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/([\w:-]+)\s*>|<([\w:-]+)((?:\s+[\w:-]+\s*=\s*"[^"]*")*)\s*(\/?)>/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) { if (cur.parent) cur = cur.parent; continue; }
    if (!m[2]) continue;
    const el = { tagName: m[2], attrs: {}, children: [], parent: cur };
    for (const a of m[3].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) el.attrs[a[1]] = a[2];
    cur.children.push(el);
    if (!m[4]) cur = el;
  }
  return root;
}

const descendants = (el, tag, out = []) => {
  for (const c of el.children) { if (c.tagName === tag) out.push(c); descendants(c, tag, out); }
  return out;
};
function wrap(node) {
  const o = {
    tagName: node.tagName,
    attrs: node.attrs,
    children: node.children.map(wrap),
    getAttribute(n) { return n in node.attrs ? node.attrs[n] : null; },
    querySelector(sel) { const r = descendants(node, sel)[0]; return r ? wrap(r) : null; },
    querySelectorAll(sel) { return descendants(node, sel).map(wrap); },
  };
  return o;
}
class ShimDOMParser {
  parseFromString(text) {
    const root = parseXml(text);
    return {
      querySelector(sel) { const r = descendants(root, sel)[0]; return r ? wrap(r) : null; },
      querySelectorAll(sel) { return descendants(root, sel).map(wrap); },
    };
  }
}

// ---------- load the app's own repeatOrder ----------

const appSrc = fs.readFileSync(APPJS, 'utf8');
const start = appSrc.indexOf('function repeatOrder()');
if (start < 0) { console.error('harness: repeatOrder() not found in ' + APPJS); process.exit(2); }
let depth = 0, end = -1;
for (let i = appSrc.indexOf('{', start); i < appSrc.length; i++) {
  if (appSrc[i] === '{') depth++;
  else if (appSrc[i] === '}' && --depth === 0) { end = i + 1; break; }
}
const fnSrc = appSrc.slice(start, end);

// repeatOrder reads these two module-level variables and DOMParser.
const sandbox = { sourceKind: 'musicxml', source: '', DOMParser: ShimDOMParser };
const repeatOrder = new Function('sandbox', `
  const DOMParser = sandbox.DOMParser;
  let sourceKind = sandbox.sourceKind, source = sandbox.source;
  ${fnSrc}
  return (xml) => { source = xml; sourceKind = 'musicxml'; return repeatOrder(); };
`)(sandbox);

// ---------- the cases ----------

// generator, and the marks each score is supposed to carry: [measure number, what]
const CASES = [
  { gen: 'gen_structure.py', files: [
    { name: 'structure', marks: [[4, 'repeat forward'], [5, 'repeat backward']] }] },
  { gen: 'gen_endings.py', files: [
    { name: 'endings', marks: [[2, 'repeat forward'], [3, 'ending 1'], [3, 'repeat backward'], [4, 'ending 2']] }] },
  { gen: 'gen_dacapo.py', files: [
    { name: 'dacapo', marks: [[2, 'fine'], [4, 'dacapo']] },
    { name: 'fine-only', marks: [[2, 'fine']] }] },
  { gen: 'gen_fine_in_repeat.py', files: [
    { name: 'fine-inside-repeat', marks: [[1, 'repeat forward'], [3, 'fine'], [4, 'repeat backward'], [5, 'dacapo']] },
    { name: 'fine-inside-nodc', marks: [[1, 'repeat forward'], [3, 'fine'], [4, 'repeat backward']] },
    { name: 'repeat-then-dc', marks: [[1, 'repeat forward'], [4, 'repeat backward'], [5, 'fine'], [5, 'dacapo']] }] },
  { gen: 'gen_dalsegno.py', files: [
    { name: 'dalsegno', marks: [[2, 'segno'], [3, 'fine'], [4, 'dalsegno']] },
    { name: 'segno-only', marks: [[2, 'segno'], [3, 'fine']] }] },
  { gen: 'gen_dc_second_ending.py', files: [
    { name: 'dc-second-ending', marks: [[1, 'repeat forward'], [3, 'ending 1'], [3, 'repeat backward'], [4, 'ending 2'], [4, 'fine'], [5, 'dacapo']] }] },
  { gen: 'gen_dc_coda.py', files: [
    { name: 'dc-coda', marks: [[2, 'tocoda'], [4, 'dacapo'], [5, 'coda']] },
    { name: 'tocoda-only', marks: [[2, 'tocoda'], [5, 'coda']] }] },
  { gen: 'gen_repeat_times.py', files: [
    { name: 'repeat-times-3', marks: [[1, 'repeat forward'], [3, 'repeat backward']] },
    { name: 'repeat-times-2', marks: [[1, 'repeat forward'], [3, 'repeat backward']] }] },
];

function runGenerator(gen) {
  const r = spawnSync('python3', [path.join(ROOT, 'tools', 'measure', gen), TMP], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error('harness: %s failed: %s', gen, (r.stderr || r.stdout || '').trim().slice(0, 400));
    process.exit(2);
  }
}

// independent mark reader: does the MusicXML carry the mark this case claims, on that measure?
function marksIn(xml) {
  const out = [];
  for (const m of xml.matchAll(/<measure number="(\d+)"[^>]*>([\s\S]*?)<\/measure>/g)) {
    const n = +m[1], body = m[2];
    for (const [re, name] of [
      [/<sound[^>]*\bfine="yes"/, 'fine'],
      [/<sound[^>]*\bdacapo="yes"/, 'dacapo'],
      [/<sound[^>]*\bdalsegno=/, 'dalsegno'],
      [/<sound[^>]*\bsegno=|<segno\/>/, 'segno'],
      [/<sound[^>]*\btocoda=/, 'tocoda'],
      [/<sound[^>]*\bcoda=|<coda\/>/, 'coda'],
      [/<ending number="1" type="start"/, 'ending 1'],
      [/<ending number="2" type="start"/, 'ending 2'],
      [/<repeat direction="forward"/, 'repeat forward'],
      [/<repeat direction="backward"/, 'repeat backward'],
    ]) if (re.test(body)) out.push([n, name]);
  }
  return out;
}

let failures = 0, passes = 0, xfails = 0;
const rows = [];
for (const c of CASES) {
  runGenerator(c.gen);
  for (const f of c.files) {
    const name = f.name;
    const xml = fs.readFileSync(path.join(TMP, name + '.musicxml'), 'utf8');
    const exp = JSON.parse(fs.readFileSync(path.join(TMP, name + '-expected.json'), 'utf8'));
    const problems = [];

    // 1. the marks this case says the score carries
    const found = marksIn(xml);
    for (const [n, what] of f.marks) {
      if (!found.some(([mn, mname]) => mn === n && mname === what)) problems.push(`mark "${what}" not on measure ${n}`);
    }

    // the expected order: the generator writes it where it hand-worked one, and every generator's note
    // list carries its measure, so the order can also be read straight off the notes.
    const expOrder = exp.order || (() => {
      const o = [];
      for (const n of exp.notes) if (o[o.length - 1] !== n.measure) o.push(n.measure);
      return o;
    })();

    // 2. the app's own walk
    const raw = repeatOrder(xml);
    // null means the walk found nothing to rebuild and the app plays the written order, which is correct
    // for a score whose only marks are a Fine or a Segno with no jump.
    const written = [...xml.matchAll(/<measure number="(\d+)"/g)].map(m => +m[1]);
    const order = Array.isArray(raw) ? raw : written;
    {
      const got = order.join(' ');
      const want = expOrder.join(' ');
      if (got !== want) problems.push(`order ${got} != expected ${want}`);
    }

    // 3. counts implied by the order: notes per measure taken from the first contiguous run of that
    // measure in the expected list, so a repeated measure is not counted twice over.
    const perMeasure = {};
    for (let i = 0; i < exp.notes.length; i++) {
      const m = exp.notes[i].measure;
      if (exp.notes[i - 1] && exp.notes[i - 1].measure === m) continue;
      let k = 0;
      while (i + k < exp.notes.length && exp.notes[i + k].measure === m) k++;
      perMeasure[m] = k;
    }
    const impliedNotes = order.reduce((sum, n) => sum + (perMeasure[n] || 0), 0);
    if (impliedNotes !== exp.notes.length) problems.push(`note count ${impliedNotes} != expected ${exp.notes.length}`);

    const ok = problems.length === 0;
    let verdict = ok ? 'PASS' : 'FAIL';
    if (f.knownFail) verdict = ok ? 'XPASS' : 'XFAIL';
    if (verdict === 'PASS') passes++;
    else if (verdict === 'XFAIL') { xfails++; problems.length = 0; }
    else failures++;
    rows.push({ case: name + (Array.isArray(raw) ? '' : ' (written order)'), order: order.join(''), verdict, problems });
  }
}

const w = Math.max(...rows.map(r => r.case.length));
for (const r of rows) {
  console.log(`${r.verdict.padEnd(5)} ${r.case.padEnd(w)}  order ${r.order}`);
  for (const p of r.problems) console.log(`        ${p}`);
}
console.log(`\n${passes} passed, ${failures} failed, ${xfails} known-failing, ${rows.length} cases, walk read from ${path.relative(ROOT, APPJS) || APPJS}`);
if (!KEEP) fs.rmSync(TMP, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
