// True-peak ceiling test: the delivered true peak must land on -1 dBTP for ANY take,
// not just the one the margin was measured on.
//
// The defect this guards: the limiter held the 4x cubic envelope at a fixed -1.30 dB internal
// ceiling, calibrated from one score. The cubic envelope under-reads a real true-peak meter by an
// amount that depends on the material at the peak (measured 0.31 dB on Lacrimosa, 1.20 dB with a
// +12 dB shelf above 8 kHz, 3.9 dB on broadband noise), so a fixed margin is only correct for the
// take it was measured on. exportGains now measures each take's own under-read and sets the ceiling
// from it; this test checks the delivered peak on three very different takes, using an independent
// detector (Blackman window, 64 taps, 32 phases) that shares no code with the engine's.
//
//   node test/truepeak-margin.test.mjs

import fs from 'node:fs';

const src = fs.readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
function extract(name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`${name} not found in js/engine.js`);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
}
const consts = src.match(/const EXPORT_RMS_DB[^;]*;/)[0] + '\n' + src.match(/const EXPORT_LUFS[^;]*;/)[0] + '\n' + src.match(/const SINC_PHASES[^;]*;/)[0] + '\nlet lastExport = null;';
const eng = new Function(`${consts}\n${extract('kWeights')}\n${extract('integratedLoudness')}\n${extract('truePeakEnv')}\n${extract('sincTruePeak')}\n${extract('limitFor')}\n${extract('exportGains')}\nreturn {exportGains, EXPORT_RMS_DB, EXPORT_TP_DB, get lastExport() { return lastExport; }};`)();
const {exportGains, EXPORT_TP_DB} = eng;

// ---- independent detector: Blackman window, 64 taps, 32 phases ----
const PH = 32, TAP = 64;
const kern = [];
for (let p = 0; p < PH; p++) {
  const f = p / PH, k = new Float64Array(TAP);
  let sum = 0;
  for (let t = 0; t < TAP; t++) {
    const x = t - TAP / 2 + 1 - f;
    const s = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * (t + 0.5) / TAP) + 0.08 * Math.cos(4 * Math.PI * (t + 0.5) / TAP);
    k[t] = s * w; sum += k[t];
  }
  for (let t = 0; t < TAP; t++) k[t] /= sum;
  kern.push(k);
}
function measureTruePeak(chans, n) {
  const cand = [];
  for (let i = 1; i < n - 1; i++) {
    const a = Math.max(Math.abs(chans[0][i]), Math.abs(chans[1][i]));
    const l = Math.max(Math.abs(chans[0][i - 1]), Math.abs(chans[1][i - 1]));
    const r = Math.max(Math.abs(chans[0][i + 1]), Math.abs(chans[1][i + 1]));
    if (a >= l && a >= r) cand.push(i);
  }
  cand.sort((x, y) => Math.max(Math.abs(chans[0][y]), Math.abs(chans[1][y])) - Math.max(Math.abs(chans[0][x]), Math.abs(chans[1][x])));
  const K = Math.min(cand.length, 4000);
  let peak = 0;
  for (let j = 0; j < K; j++) {
    const i = cand[j];
    for (let c = 0; c < 2; c++) {
      const d = chans[c];
      for (let p = 0; p < PH; p++) {
        const k = kern[p];
        let acc = 0;
        for (let t = 0; t < TAP; t++) {
          const idx = i - TAP / 2 + 1 + t;
          acc += k[t] * d[idx < 0 ? 0 : idx >= n ? n - 1 : idx];
        }
        const a = Math.abs(acc);
        if (a > peak) peak = a;
      }
    }
  }
  return peak;
}

const SR = 44100, SECS = 8, N = SR * SECS;
const db = x => 20 * Math.log10(Math.max(x, 1e-12));
let fail = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };

// Deterministic pseudo-random so the test is reproducible run to run.
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; };

// Each take has to be peaky enough that the ANCHOR does not settle the level, or the ceiling never
// engages and the test proves nothing. Lacrimosa delivers a -1.30 peak against -18.008 rms, a 16.7 dB
// crest, so these sit around 20 dB: a quiet bed plus sparse loud events.
const PERIOD = Math.floor(SR / 2);
const bed = (i, amp, f) => amp * Math.sin(2 * Math.PI * f * i / SR);
// Hann-windowed, not hard-gated: a rectangular gate is a step discontinuity, and two different
// interpolators disagree on steps by more than a decibel, which made the test fail for a reason that
// had nothing to do with the ceiling.
const win = (i, len) => (i % PERIOD < len) ? 0.5 * (1 - Math.cos(2 * Math.PI * (i % PERIOD) / len)) : 0;
const burst = (i, amp, f, len) => amp * Math.sin(2 * Math.PI * f * i / SR) * win(i, len);
const takes = {
  music: (i) => bed(i, 0.05, 110) + burst(i, 1.0, 2000, 8),
  bright: (i) => bed(i, 0.05, 110) + burst(i, 1.0, 10500, 6),
  noise: (i) => bed(i, 0.02, 110) + 0.9 * rnd() * win(i, 220),
};
const make = (name) => [Float32Array.from({length: N}, (_, i) => takes[name](i)), Float32Array.from({length: N}, (_, i) => takes[name](i * 7 + 3))];

for (const name of Object.keys(takes)) {
  const chans = make(name);
  const g = exportGains(chans, N, 2, SR);
  const out = chans.map((c) => Float32Array.from(c, (v, i) => v * g[i]));
  const tp = db(measureTruePeak(out, N));
  const m = eng.lastExport;
  const last = m.passes[m.passes.length - 1];
  check(`${name}: the ceiling was set by measuring the DELIVERED peak`,
    m.passes.length >= 1 && Math.abs(m.finalTpDb - EXPORT_TP_DB) < 0.05,
    `${m.passes.length} pass(es), engine measured ${m.finalTpDb.toFixed(2)} dBTP, ceiling ${last.ceilDb.toFixed(2)} dB`);
  check(`${name}: delivered true peak lands on ${EXPORT_TP_DB} dBTP`,
    Math.abs(tp - EXPORT_TP_DB) <= 0.2 && tp <= EXPORT_TP_DB + 0.05,
    `${tp.toFixed(2)} dBTP measured independently`);
}

// A single fixed ceiling cannot serve these takes: the converged ceilings differ by more than the
// tolerance the old constant was measured to. That is the reason the per-take measurement exists.
{
  const ceilings = {};
  for (const name of Object.keys(takes)) {
    exportGains(make(name), N, 2, SR);
    const m = eng.lastExport;
    ceilings[name] = m.passes[m.passes.length - 1].ceilDb;
  }
  const spread = Math.max(...Object.values(ceilings)) - Math.min(...Object.values(ceilings));
  check('one fixed ceiling cannot serve every take',
    spread > 0.3,
    Object.entries(ceilings).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ') + ` (spread ${spread.toFixed(2)} dB)`);
}

console.log(fail ? `${fail} FAILED` : 'all true-peak margin checks pass');
process.exit(fail ? 1 : 0);
