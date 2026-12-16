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
import { integratedLufs } from '../tools/measure/lufs.mjs';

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
const consts = src.match(/const EXPORT_RMS_DB = [^;]+;/)[0] + '\n' + src.match(/const EXPORT_LUFS = [^;]+;/)[0] + '\n' + src.match(/const SINC_PHASES = [^;]+;/)[0] + '\nlet lastExport = null;';
const factory = new Function(`${consts}\n${extract('kWeights')}\n${extract('integratedLoudness')}\n${extract('truePeakEnv')}\n${extract('sincTruePeak')}\n${extract('limitFor')}\n${extract('exportGains')}\nreturn {exportGains, EXPORT_RMS_DB, EXPORT_LUFS, EXPORT_TP_DB, get lastExport() { return lastExport; }};`);
const eng = factory();
const {exportGains, EXPORT_RMS_DB, EXPORT_LUFS, EXPORT_TP_DB} = eng;

const SR = 44100, SECS = 20, N = SR * SECS;
// The delivered loudness, measured by the independent BS.1770 meter rather than the engine's own.
const lufsOf = (chans, g) => integratedLufs({ rate: SR, channels: chans.map(c => { const o = new Float64Array(c.length); for (let i = 0; i < c.length; i++) o[i] = c[i] * g[i]; return o; }) });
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
  // The anchor is integrated loudness to BS.1770 at EXPORT_LUFS, measured by the independent meter.
  const lufs = lufsOf(cs, g);
  check('steady take hits the loudness anchor', Math.abs(lufs - EXPORT_LUFS) < 0.2, `${lufs.toFixed(2)} LUFS vs ${EXPORT_LUFS}`);
  check('steady take stays under the ceiling', db(peak(cs, g)) <= eng.lastExport.ceilDb + 0.01, `${db(peak(cs, g)).toFixed(2)} dBFS`);
}

// 2. same score, brighter timbre and a sharper transient (the canary case)
{
  const cs = chans(tune(220, true));
  cs[0][SR * 5] = 1.30; cs[1][SR * 5] = 1.30;   // a transient that would have driven peak normalisation
  const g = exportGains(cs, N, 2, SR);
  const r = db(rms(cs, g)), p = db(peak(cs, g));
  const lufsT = lufsOf(cs, g);
  check('timbre change keeps the delivered loudness', Math.abs(lufsT - EXPORT_LUFS) < 0.6, `${lufsT.toFixed(2)} LUFS vs ${EXPORT_LUFS}`);
  check('transient is held under the ceiling', p <= eng.lastExport.ceilDb + 0.01, `${p.toFixed(2)} dBFS`);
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

// 4. crest sweep: delivered loudness must hold across takes whose crest factor spans the
// range real material covers. A single-pass limiter fails this: its gain comes from the
// pre-limiter RMS and the peak constraint then drags the whole take down (measured 5.6 dB
// low on a real render whose raw peak was 1.7655).
for (const target of [6, 9, 12, 14, 16]) {
  const base = chans((i) => 0.12 * Math.sin(2 * Math.PI * 180 * i / SR) + 0.06 * Math.sin(2 * Math.PI * 1730 * i / SR));
  let imp = 0.5;
  for (let pass = 0; pass < 3; pass++) {
    const cs = base.map(c => Float32Array.from(c));
    for (let k = 0; k < SECS * 2; k++) { const i = Math.floor(k * SR / 2); cs[0][i] += imp; cs[1][i] -= imp; }
    let ss = 0, np = 0, pk = 0;
    for (const c of cs) for (let i = 0; i < c.length; i++) { ss += c[i] * c[i]; np++; pk = Math.max(pk, Math.abs(c[i])); }
    const crest = db(pk / Math.sqrt(ss / np));
    imp *= Math.pow(10, (target - crest) / 20);
  }
  const cs = base.map(c => Float32Array.from(c));
  for (let k = 0; k < SECS * 2; k++) { const i = Math.floor(k * SR / 2); cs[0][i] += imp; cs[1][i] -= imp; }
  let ss = 0, np = 0, pk = 0;
  for (const c of cs) for (let i = 0; i < c.length; i++) { ss += c[i] * c[i]; np++; pk = Math.max(pk, Math.abs(c[i])); }
  const crest = db(pk / Math.sqrt(ss / np));
  const g = exportGains(cs, N, 2, SR);
  const r = db(rms(cs, g)), p = db(peak(cs, g));
  const lufsC = lufsOf(cs, g);
  check(`crest ${crest.toFixed(1)} dB: delivered loudness holds`, Math.abs(lufsC - EXPORT_LUFS) <= 0.5, `${lufsC.toFixed(2)} LUFS vs ${EXPORT_LUFS}`);
  check(`crest ${crest.toFixed(1)} dB: peak under the ceiling`, p <= eng.lastExport.ceilDb + 0.01, `${p.toFixed(2)} dBFS`);
}

let bad = 0;
for (const c of cases) { if (!c.ok) bad++; console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}  (${c.detail})`); }
console.log(bad ? `${bad} FAILED` : 'all export-level checks pass');
process.exit(bad ? 1 : 0);
