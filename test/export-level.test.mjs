// Export-level test: the delivered WAV must keep a stable loudness for the same
// score even when a change alters the timbre or the peak of the take.
//
// The old export path scaled the whole take by 0.98/peak, so a sharper
// transient moved the level of the entire piece. This test runs the real
// exportGains() from js/engine.js against synthetic takes that differ the way
// a timbre change differs (brighter high band, higher peak) and asserts the
// delivered loudness and ceiling hold.
//
//   node test/export-level.test.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '..', 'js', 'engine.js'), 'utf8');

// Pull the real implementation out of the browser module (no copy to drift).
function extract(name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`exportGains not found in js/engine.js`);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) break;
  }
  return src.slice(start, i + 1);
}
const consts = src.match(/const EXPORT_RMS_DB = [^;]+;/)[0];
const factory = new Function(`${consts}\n${extract('exportGains')}\nreturn {exportGains, EXPORT_RMS_DB, EXPORT_CEIL_DB};`);
const {exportGains, EXPORT_RMS_DB, EXPORT_CEIL_DB} = factory();

const SR = 44100, SECS = 20, N = SR * SECS;
const chans = (fn) => [Float32Array.from({length: N}, (_, i) => fn(i, 0)), Float32Array.from({length: N}, (_, i) => fn(i, 1))];
const rms = (cs, g) => {
  let s = 0, n = 0;
  for (const c of cs) for (let i = 0; i < c.length; i++) { const v = c[i] * g[i]; s += v * v; n++; }
  return Math.sqrt(s / n);
};
const peak = (cs, g) => { let p = 0; for (const c of cs) for (let i = 0; i < c.length; i++) p = Math.max(p, Math.abs(c[i] * g[i])); return p; };
const db = x => 20 * Math.log10(x);
const tune = (f0, bright) => (i) => 0.25 * Math.sin(2 * Math.PI * f0 * i / SR) + (bright ? 0.08 * Math.sin(2 * Math.PI * 6500 * i / SR) : 0.02 * Math.sin(2 * Math.PI * 900 * i / SR));

const cases = [];
const check = (name, ok, detail) => { cases.push({name, ok, detail}); };

// 1. steady take: delivered RMS lands on the anchor
{
  const cs = chans(tune(220, false));
  const g = exportGains(cs, N, 2, SR);
  const r = db(rms(cs, g));
  check('steady take hits the loudness anchor', Math.abs(r - EXPORT_RMS_DB) < 0.2, `${r.toFixed(2)} dBFS vs ${EXPORT_RMS_DB}`);
  check('steady take stays under the ceiling', db(peak(cs, g)) <= EXPORT_CEIL_DB + 0.01, `${db(peak(cs, g)).toFixed(2)} dBFS`);
}

// 2. same score, brighter timbre and a sharper transient (the canary case)
{
  const cs = chans(tune(220, true));
  cs[0][SR * 5] = 1.30; cs[1][SR * 5] = 1.30;   // a transient that would have driven peak normalisation
  const g = exportGains(cs, N, 2, SR);
  const r = db(rms(cs, g)), p = db(peak(cs, g));
  check('timbre change keeps the delivered loudness', Math.abs(r - EXPORT_RMS_DB) < 0.6, `${r.toFixed(2)} dBFS vs ${EXPORT_RMS_DB}`);
  check('transient is held under the ceiling', p <= EXPORT_CEIL_DB + 0.01, `${p.toFixed(2)} dBFS`);
  const oldGain = 0.98 / Math.max(...cs.map(c => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const oldDb = db(rms(cs, new Float32Array(N).fill(oldGain)));
  check('old peak normalisation would have moved the level', Math.abs(oldDb - EXPORT_RMS_DB) > 0.6, `old path ${oldDb.toFixed(2)} dBFS (regression this test guards)`);
}

// 3. silence must not explode
{
  const cs = chans(() => 0);
  const g = exportGains(cs, N, 2, SR);
  check('silence stays silent', peak(cs, g) === 0, 'peak 0');
}

let bad = 0;
for (const c of cases) { if (!c.ok) bad++; console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}  (${c.detail})`); }
console.log(bad ? `${bad} FAILED` : 'all export-level checks pass');
process.exit(bad ? 1 : 0);
