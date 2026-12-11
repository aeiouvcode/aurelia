// NEW TEST, written 10 December 2026, after the original was lost with a rebuilt working copy.
// This is not a restoration: it is a fresh measurement of the shipped crossover, and the number
// below was produced by this file on this date. The lost test's own number is not recoverable and
// nothing here claims to be it.
//
// What it checks: the master split at XO with a 4th-order Linkwitz-Riley pair sums flat in
// magnitude, which is the claim the shipped chain rests on. Two cascaded 2nd-order Butterworth
// sections per side is LR4, and LR4 low + high sums to an allpass with unity magnitude.
//
// It reads XO and QX out of js/engine.js rather than restating them, so a change to the shipped
// constants is measured rather than assumed.
//
// The control matters as much as the measurement: Web Audio reads Q in dB for lowpass/highpass,
// so a stage built with Q = 0.7071 linear is not Butterworth. The control computes the sum with
// that mistake and must come out badly not flat. If the control ever reads flat too, this test has
// stopped being able to tell the two apart and it says so.
//
//   node test/crossover-flat.test.mjs
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
const xo = +src.match(/const XO = window\.AURELIA_XO \|\| (\d+)/)[1];
const qx = eval(src.match(/const QX = window\.AURELIA_QX === undefined \? (.+?) : \+window\.AURELIA_QX;/)[1]); // the shipped dB default

// Web Audio biquad (RBJ cookbook). For lowpass/highpass the Q parameter is in dB: Q = 10^(dB/20).
function biquad(type, f0, qDb, sr = 48000) {
  const Q = Math.pow(10, qDb / 20), w = 2 * Math.PI * f0 / sr, c = Math.cos(w), s = Math.sin(w);
  const alpha = s / (2 * Q), a0 = 1 + alpha;
  let b0, b1, b2;
  if (type === 'lowpass') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; }
  else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * c) / a0, a2: (1 - alpha) / a0 };
}
function H(f, coef, sr = 48000) {
  const w = 2 * Math.PI * f / sr, z1 = { re: Math.cos(-w), im: Math.sin(-w) }, z2 = { re: Math.cos(-2 * w), im: Math.sin(-2 * w) };
  const num = { re: coef.b0 + coef.b1 * z1.re + coef.b2 * z2.re, im: coef.b1 * z1.im + coef.b2 * z2.im };
  const den = { re: 1 + coef.a1 * z1.re + coef.a2 * z2.re, im: coef.a1 * z1.im + coef.a2 * z2.im };
  const d = den.re * den.re + den.im * den.im;
  return { re: (num.re * den.re + num.im * den.im) / d, im: (num.im * den.re - num.re * den.im) / d };
}
function worstDeviationDb(qDb) {
  let worst = 0, at = 0;
  for (let i = 0; i <= 4000; i++) {
    const f = 20 * Math.pow(1000, i / 4000); // 20 Hz .. 20 kHz
    const lp = biquad('lowpass', xo, qDb), hp = biquad('highpass', xo, qDb);
    // two cascaded 2nd-order sections per side (that cascade is the LR4), then the sides summed
    const sq = z => ({ re: z.re * z.re - z.im * z.im, im: 2 * z.re * z.im });
    const L = sq(H(f, lp)), Hp = sq(H(f, hp));
    const sum = { re: L.re + Hp.re, im: L.im + Hp.im };
    const mag = 20 * Math.log10(Math.hypot(sum.re, sum.im) + 1e-30);
    if (Math.abs(mag) > Math.abs(worst)) { worst = mag; at = f; }
  }
  return { worst, at };
}

let fail = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };

console.log(`shipped crossover: XO ${xo} Hz, Q ${qx.toFixed(4)} dB (= ${Math.pow(10, qx / 20).toFixed(4)} linear)`);
const shipped = worstDeviationDb(qx);
check('the shipped split sums flat', Math.abs(shipped.worst) < 0.05,
  `worst deviation ${shipped.worst.toFixed(3)} dB at ${shipped.at.toFixed(0)} Hz`);
const control = worstDeviationDb(Math.SQRT1_2); // Q read as linear 0.7071 instead of -3.01 dB
check('control: Q read as linear is NOT flat, so this test can tell them apart', Math.abs(control.worst) > 1,
  `worst deviation ${control.worst.toFixed(3)} dB at ${control.at.toFixed(0)} Hz`);

console.log(fail ? `\n${fail} failed` : '\nall checks passed');
process.exit(fail ? 1 : 0);
