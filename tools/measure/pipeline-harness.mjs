#!/usr/bin/env node
// A GATE FOR THE PIPELINE HALF: the Verovio handoff, joined to the walk.
//
// WHAT IT COVERS: marks in the MusicXML -> the app's walk -> Verovio's MEI note list and timemap -> the
// notes the engine will schedule. WHAT IT STILL DOES NOT COVER: the audio path. Nothing here renders a
// sample, so nothing here can fail on a render defect; that half is still evidenced by the browser renders
// in docs/CANARIES.md. Read "14 passed" as covering the chain up to the event list and no further.
//
// The notation harness gates the traversal; it does not touch Verovio's MEI handoff or the timemap, which is
// where the note list and the times come from and where the repeat defect was originally found. This closes
// that gap with the same discipline: generate the score, run the real handoff, join it to the walk the app
// performs, and assert the joined result against the hand-worked expectation.
//
// It runs headless: lib/verovio-toolkit-wasm.js is a UMD build that requires node:fs and node:crypto and
// instantiates in node without a DOM, so no browser and no served build are needed. Verified before writing
// this file: toolkit created, loadData 1, timemap and MEI returned.
//
// The chain asserted per case:
//   marks in the MusicXML  ->  the app's walk (repeatOrder, extracted from js/app.js at run time)
//                          ->  Verovio's note list and timemap  ->  notes the engine will schedule
//
// Three assertions:
//   1. the handoff keeps every written note: MEI note count == the score's written note count;
//   2. every measure the walk visits has a timemap start, and the timemap covers every written measure;
//   3. notes-per-measure from the handoff, summed over the walk's order, equals the hand-worked expected
//      note count. This is the join: a walk that drops a repeat and a handoff that drops a note both fail it.
//
// usage: node tools/measure/pipeline-harness.mjs [--keep]
// make it fail:  HARNESS_APPJS=/tmp/old-app.js node tools/measure/pipeline-harness.mjs
//                (git show 252c2c0:js/app.js > /tmp/old-app.js, before the repeat expansion)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const APPJS = process.env.HARNESS_APPJS || path.join(ROOT, 'js', 'app.js');
const KEEP = process.argv.includes('--keep');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pipeline-harness-'));

const CASES = [
  { gen: 'gen_structure.py', files: ['structure'] },
  { gen: 'gen_endings.py', files: ['endings'] },
  { gen: 'gen_dacapo.py', files: ['dacapo', 'fine-only'] },
  { gen: 'gen_fine_in_repeat.py', files: ['fine-inside-repeat', 'fine-inside-nodc', 'repeat-then-dc'] },
  { gen: 'gen_dalsegno.py', files: ['dalsegno', 'segno-only'] },
  { gen: 'gen_dc_second_ending.py', files: ['dc-second-ending'] },
  { gen: 'gen_dc_coda.py', files: ['dc-coda', 'tocoda-only'] },
  { gen: 'gen_repeat_times.py', files: ['repeat-times-3', 'repeat-times-2'] },
];

// ---------- the app's walk, extracted from the shipped file ----------

const appSrc = fs.readFileSync(APPJS, 'utf8');
const start = appSrc.indexOf('function repeatOrder()');
// An app.js from before the repeat expansion has no walk at all: it played the written page once. That is
// the defect this gate exists to catch, so a missing repeatOrder is not an error - it means "written order",
// and the joined note count then fails against the expectation exactly as the shipped app did.
const NO_WALK = start < 0;
if (NO_WALK) console.error('pipeline-harness: no repeatOrder in this app.js - using the written order, which is what the app did before the fix');
let depth = 0, end = -1;
for (let i = NO_WALK ? -1 : appSrc.indexOf('{', start); i >= 0 && i < appSrc.length; i++) {
  if (appSrc[i] === '{') depth++;
  else if (appSrc[i] === '}' && --depth === 0) { end = i + 1; break; }
}
// repeatOrder parses with DOMParser; node has none, so a minimal one is supplied for the mark reading only.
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
const desc = (el, tag, out = []) => { for (const c of el.children) { if (c.tagName === tag) out.push(c); desc(c, tag, out); } return out; };
const wrap = (n) => ({
  tagName: n.tagName, children: n.children.map(wrap),
  getAttribute: (k) => (k in n.attrs ? n.attrs[k] : null),
  querySelector: (s) => { const r = desc(n, s)[0]; return r ? wrap(r) : null; },
  querySelectorAll: (s) => desc(n, s).map(wrap),
});
class ShimDOMParser {
  parseFromString(text) {
    const root = parseXml(text);
    return {
      querySelector: (s) => { const r = desc(root, s)[0]; return r ? wrap(r) : null; },
      querySelectorAll: (s) => desc(root, s).map(wrap),
    };
  }
}
const walkFn = NO_WALK ? null : new Function('sandbox', `
  const DOMParser = sandbox.DOMParser;
  let sourceKind = 'musicxml', source = sandbox.source;
  ${appSrc.slice(start, end)}
  return (xml) => { source = xml; sourceKind = 'musicxml'; return repeatOrder(); };
`)({ DOMParser: ShimDOMParser, source: '' });

// ---------- the real handoff, headless ----------

const vrv = require(path.join(ROOT, 'lib', 'verovio-toolkit-wasm.js'));
// The wasm runtime initialises on the event loop, so this must yield between attempts: a busy wait blocks
// the very callback it is waiting for and the toolkit never appears.
async function toolkit() {
  for (let i = 0; i < 120; i++) {
    try { return new vrv.toolkit(); } catch { await new Promise(r => setTimeout(r, 250)); }
  }
  console.error('pipeline-harness: Verovio toolkit never initialised');
  process.exit(2);
}
const TK = await toolkit();
TK.setOptions({ scale: 40, breaks: 'none', expand: 'always' });

function handoff(xml) {
  if (!TK.loadData(xml)) throw new Error('Verovio refused the score');
  const mei = TK.getMEI();
  const tm = TK.renderToTimemap({ includeMeasures: true });
  const perMeasure = {};
  for (const m of mei.matchAll(/<measure\b[^>]*\bn="([^"]+)"[^>]*>([\s\S]*?)<\/measure>/g)) {
    perMeasure[m[1]] = (m[2].match(/<note\b/g) || []).length;
  }
  const starts = tm.filter(e => e.measureOn).map(e => ({ n: e.measureOn, t: e.tstamp / 1000 }));
  return { perMeasure, starts, tm };
}

// ---------- run ----------

let passes = 0, failures = 0;
const rows = [];
for (const c of CASES) {
  const r = spawnSync('python3', [path.join(ROOT, 'tools', 'measure', c.gen), TMP], { encoding: 'utf8' });
  if (r.status !== 0) { console.error('pipeline-harness: %s failed: %s', c.gen, (r.stderr || '').slice(0, 300)); process.exit(2); }
  for (const name of c.files) {
    const xml = fs.readFileSync(path.join(TMP, name + '.musicxml'), 'utf8');
    const exp = JSON.parse(fs.readFileSync(path.join(TMP, name + '-expected.json'), 'utf8'));
    const problems = [];
    let detail = '';

    // written measures in the source, and the written note count
    const written = [...xml.matchAll(/<measure number="(\d+)"/g)].map(m => m[1]);
    const writtenNotes = (xml.match(/<note\b/g) || []).length;

    const h = handoff(xml);
    const meiNotes = Object.values(h.perMeasure).reduce((a, b) => a + b, 0);

    // 1. the handoff keeps every written note, and covers every written measure. The timemap keys measures
    // by xml:id, not by number, so the coverage check is on the count and the order rather than the names.
    if (meiNotes !== writtenNotes) problems.push(`handoff note count ${meiNotes} != written ${writtenNotes}`);
    for (const n of written) if (!(n in h.perMeasure)) problems.push(`measure ${n} missing from the MEI`);
    if (h.starts.length !== written.length) problems.push(`timemap covers ${h.starts.length} measures, score has ${written.length}`);

    // 2. the walk, joined to the handoff
    const order = (walkFn ? walkFn(xml) : null) || written.map(Number);
    const joined = order.reduce((sum, n) => sum + (h.perMeasure[n] || 0), 0);
    if (joined !== exp.notes.length) problems.push(`joined note count ${joined} != expected ${exp.notes.length} (order ${order.join(' ')})`);
    detail = `${joined} notes, ${h.starts.length} measures in the timemap`;

    // 3. the timemap is monotonic and lands the written pass at the tempo the score declares
    for (let i = 1; i < h.starts.length; i++) {
      if (!(h.starts[i].t > h.starts[i - 1].t)) { problems.push(`timemap not increasing at measure ${h.starts[i].n}`); break; }
    }
    // the written pass at the tempo the score declares: notes in the measure times the note duration the
    // generator worked out. Read from the source, not from the expected list, which carries the repeats.
    const noteDurOf = {};
    for (const nt of exp.notes) if (noteDurOf[nt.measure] == null) noteDurOf[nt.measure] = nt.dur;
    const bodies = [...xml.matchAll(/<measure number="(\d+)"[^>]*>([\s\S]*?)<\/measure>/g)].map(m => [m[1], m[2]]);
    let writtenPass = 0;
    for (const [n, body] of bodies) writtenPass += (body.match(/<note\b/g) || []).length * (noteDurOf[n] || 0);
    if (h.starts.length && bodies.length) {
      const [lastN, lastBody] = bodies[bodies.length - 1];
      const lastCount = (lastBody.match(/<note\b/g) || []).length;
      const span = h.starts[h.starts.length - 1].t + lastCount * (noteDurOf[lastN] || 0);
      if (Math.abs(span - writtenPass) > 0.05) problems.push(`written pass ${writtenPass.toFixed(3)} s != timemap span ${span.toFixed(3)} s`);
    }

    const ok = problems.length === 0;
    ok ? passes++ : failures++;
    rows.push({ case: name, detail, ok, problems });
  }
}

const w = Math.max(...rows.map(r => r.case.length));
for (const r of rows) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.case.padEnd(w)}  ${r.detail}`);
  for (const p of r.problems) console.log(`        ${p}`);
}
console.log(`\n${passes} passed, ${failures} failed, ${rows.length} cases, walk from ${path.relative(ROOT, APPJS) || APPJS}, handoff from lib/verovio-toolkit-wasm.js`);
if (!KEEP) fs.rmSync(TMP, { recursive: true, force: true });
process.exit(failures ? 1 : 0);
