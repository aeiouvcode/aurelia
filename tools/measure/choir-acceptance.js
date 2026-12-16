#!/usr/bin/env node
// Choir spectral acceptance test, from docs/SHIPPED-SCORE.md sections 30-34.
//
// One command, five numbers, a threshold beside each and PASS or FAIL per line, so the fix is verified the same way
// every time instead of being re-derived by hand. The windows and the statistics are fixed here on purpose: the whole
// failure mode this guards against is a later run choosing a different window and producing a number that cannot be
// compared with these.
//
//   node tools/measure/choir-acceptance.js                       # against the build served on :8000
//   node tools/measure/choir-acceptance.js --baseline 0.878      # also report the 4-8 kHz share's change
//
// THE RULE THIS FILE EXISTS TO ENFORCE: A THRESHOLD AND THE STATISTIC IT IS APPLIED TO HAVE TO COME FROM THE SAME
// SLICE. Its twin is the trim figure I measured at 22050 Hz when the export runs at 32000 Hz - a number about a render
// nobody exports. Both are the same mistake: a verdict computed on a different view than its baseline.
//
// Thresholds, and where each comes from:
//   presence:air at midi 48 and 60 >= 200:1   the floor of the reference range (201:1 to 1,104:1 over seven recordings)
//   presence:air on the mix inside 200-1,100  the reference range itself
//   4-8 kHz share of the mix                  must FALL against the recorded baseline; 74eb6a0 measured 0.878 % over
//                                             the first 60 s, which is 44-146 times the references' 0.006-0.020 %
//   2.8-3.2 kHz band vs its neighbours >= -6.3 dB   a collapse guard, NOT a target: the choir measured -2.2 dB and
//                                             the references -2.9 to +0.4, so this band cannot show an improvement,
//                                             only a collapse. -6.3 dB is the orchestra bus, the value below which
//                                             the choir has stopped being a voice and become another instrument.
const { spawn } = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('port', +process.env.AURELIA_PORT || (9451 + Math.floor(Math.random() * 300))), SR = +arg('sr', 44100), URL_ = arg('url', 'http://127.0.0.1:8000/?score=lacrimosa');
const BASELINE_4_8K = arg('baseline', null);
const T0 = 35, SPAN = 15;              // the mix window used throughout sections 30-34
// TWO SPEEDS. The fast path scans the two worst windows seen on the shipped build (15 s and 90 s) so the lane's loop
// stays quick; --full scans all five. Any number that goes into docs/SHIPPED-SCORE.md must come from --full, and the
// run says which path it used, so a figure can never be read as a five-window figure when it came from two.
const FULL = process.argv.includes('--full');
const SCAN = FULL ? [0, 15, 35, 60, 90] : [15, 90];

const FLOOR = 200, CEIL = 1100, CLUSTER_FLOOR = -6.3;
// The same-window reference range and the worst-window floor, both derived from the seven recordings with the same
// procedure the test uses (15 s slices, same FFT, same bands). The 200-1,100 range is a WHOLE-TRACK figure (measured
// 240.4 to 914.7 there, which is how it was derived); a 15 s slice is a different view and gets its own range.
const MIX_35_50_LO = 300.4, MIX_35_50_HI = 2919.3;   // seven recordings, window 35-50 s
const WORST_FLOOR = 21.7;                            // lowest worst-window value across the seven (r6.wav)

function bands(x, sr) {                // x: Float64Array mono
  const win = 2048, hop = 1024;
  const frames = [];
  for (let s = 0; s + win <= x.length; s += hop) frames.push(x.subarray(s, s + win));
  const nf = frames.length, bins = win / 2 + 1, P = new Float64Array(bins);
  const re = new Float64Array(win), im = new Float64Array(win);
  for (let f = 0; f < nf; f++) {
    for (let i = 0; i < win; i++) { re[i] = frames[f][i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (win - 1))); im[i] = 0; }
    for (let i = 1, j = 0; i < win; i++) {          // iterative radix-2 FFT
      let bit = win >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; }
    }
    for (let len = 2; len <= win; len <<= 1) {
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < win; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const ur = re[i + k], ui = im[i + k];
          const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
          const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
          const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
    for (let k = 0; k < bins; k++) P[k] += (re[k] * re[k] + im[k] * im[k]) / nf;
  }
  const df = sr / win;
  const share = (lo, hi) => { let s = 0; for (let k = Math.ceil(lo / df); k < Math.min(bins, hi / df); k++) s += P[k]; return s; };
  const tot = share(20, 10000);
  return {
    presence: share(1000, 2000) / tot * 100,
    air: share(5000, 10000) / tot * 100,
    fourToEight: share(4000, 8000) / share(20, 8000) * 100,
    cluster: 10 * Math.log10((share(2800, 3200) + 1e-20) / ((share(2200, 2800) + share(3200, 4000)) / 2 + 1e-20)),
  };
}

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/ca' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch (e) {} });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 600000 });
  await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
  await page.open(URL_ + '&v=' + Date.now(), 20000);
  let n = 0; for (let i = 0; i < 240 && !n; i++) { n = await page.ev('(window.Aurelia && Aurelia.events.length) || 0'); if (!n) await sleep(500); }
  if (!n) throw new Error('the page never parsed a score');

  const get = async (expr) => Float64Array.from(await page.ev(expr));
  const rows = [];
  for (const pitch of [48, 60, 72]) {
    const x = await get(`(async()=>{const base=Aurelia.events.find(e=>e.choir==='S'); const part=Object.assign({},base.part);
      const ev=[{_sid:0,t:0,dur:2.0,pitch:${pitch},staff:base.staff,part:part,syl:'a',choir:'S',m:1,vel:0.8}];
      const b=await Engine.render(ev,[part],3.0,${SR}); const L=b.getChannelData(0); const o=[]; for(let i=0;i<L.length;i++) o.push(L[i]); return o;})()`);
    const st = bands(x.subarray(Math.floor(0.4 * SR)), SR);
    rows.push({ label: `choir note midi ${pitch} (single voice, 0.4-2.4 s of a 2 s note)`, ...st, ratio: st.presence / Math.max(st.air, 1e-12) });
  }
  const mix = await get(`(async()=>{const t0=${T0},span=${SPAN}; const seen=new Set(),parts=[],ev=[];
    for (const e0 of Aurelia.events.filter(x=>x.t<t0+span && x.t+x.dur>t0)) { const e=Object.assign({},e0,{t:+(e0.t-t0).toFixed(6)});
      if(e.part){ let p=parts.find(q=>q.n===e.part.n); if(!p){p=Object.assign({},e.part);parts.push(p);} e.part=p; } ev.push(e); }
    const lastEnd=Math.max(...ev.map(e=>e.t+e.dur)); const b=await Engine.render(ev,parts,lastEnd+1,${SR});
    const L=b.getChannelData(0); const o=[]; for(let i=0;i<L.length;i++) o.push(L[i]); return o;})()`);
  const mixSt = bands(mix, SR);
  rows.push({ label: `whole mix, window ${T0}-${T0 + SPAN} s`, ...mixSt, ratio: mixSt.presence / Math.max(mixSt.air, 1e-12) });
  // The collapse guard is measured on the CHOIR BUS, not the mix: the orchestra dilutes the band and a mix-based
  // value cannot distinguish a collapsed choir from a loud orchestra (measured: choir bus -2.2 dB, mix -6.8 dB on the
  // same build, and the mix value would fail the guard while the choir was intact).
  const choirBus = await get(`(async()=>{const t0=${T0},span=${SPAN}; const seen=new Set(),parts=[],ev=[];
    for (const e0 of Aurelia.events.filter(x=>x.t<t0+span && x.t+x.dur>t0 && x.choir)) { const e=Object.assign({},e0,{t:+(e0.t-t0).toFixed(6)});
      if(e.part){ let p=parts.find(q=>q.n===e.part.n); if(!p){p=Object.assign({},e.part);parts.push(p);} e.part=p; } ev.push(e); }
    const lastEnd=Math.max(...ev.map(e=>e.t+e.dur)); const b=await Engine.render(ev,parts,lastEnd+1,${SR});
    const L=b.getChannelData(0); const o=[]; for(let i=0;i<L.length;i++) o.push(L[i]); return o;})()`);
  const choirSt = bands(choirBus, SR);

  // THE MIX RATIO IS NOT WINDOW-STABLE, so a single window cannot carry the pass/fail: measured on the shipped build
  // it reads 3.7:1 at 0-15 s, 1.5:1 at 15-30 s, 9.1:1 at 35-50 s, 12.1:1 at 60-75 s and 1.3:1 at 90-105 s - a 9x
  // spread that is the music, not the build. The scan below reports the worst window, which is window-independent by
  // construction and is what a listener hears at its worst.
  const worst = [];
  for (const wt of SCAN) {
    const x = await get(`(async()=>{const t0=${wt},span=15; const seen=new Set(),parts=[],ev=[];
      for (const e0 of Aurelia.events.filter(x=>x.t<t0+span && x.t+x.dur>t0)) { const e=Object.assign({},e0,{t:+(e0.t-t0).toFixed(6)});
        if(e.part){ let p=parts.find(q=>q.n===e.part.n); if(!p){p=Object.assign({},e.part);parts.push(p);} e.part=p; } ev.push(e); }
      const lastEnd=Math.max(...ev.map(e=>e.t+e.dur)); const b=await Engine.render(ev,parts,lastEnd+1,${SR});
      const L=b.getChannelData(0); const o=[]; for(let i=0;i<L.length;i++) o.push(L[i]); return o;})()`);
    const st = bands(x, SR);
    worst.push({ t0: wt, ratio: st.presence / Math.max(st.air, 1e-12) });
  }
  const worstRatio = Math.min(...worst.map(w => w.ratio));
  const worstAt = worst.find(w => w.ratio === worstRatio).t0;

  const line = (ok, label, value, rule) =>
    `${ok === null ? 'INFO' : ok ? 'PASS' : 'FAIL'}  ${label.padEnd(24)} ${value.padStart(10)}   ${rule}`;
  const out = [];
  let failed = 0;
  const check = (ok, label, value, rule) => { out.push(line(ok, label, value, rule)); if (ok === false) failed++; };
  const at48 = rows[0], at60 = rows[1], at72 = rows[2], mixR = rows[3];
  check(at48.ratio >= FLOOR, 'presence:air, midi 48 voice', `${at48.ratio.toFixed(1)}:1`, `>= ${FLOOR}:1 (the binding test)`);
  check(at60.ratio >= FLOOR, 'presence:air, midi 60 voice', `${at60.ratio.toFixed(1)}:1`, `>= ${FLOOR}:1`);
  check(mixR.ratio >= MIX_35_50_LO && mixR.ratio <= MIX_35_50_HI, `presence:air, mix ${T0}-${T0 + SPAN} s`, `${mixR.ratio.toFixed(1)}:1`,
    T0 === 35 ? `inside ${MIX_35_50_LO}-${MIX_35_50_HI}:1 (seven recordings, this same window)` : `no same-window reference derived for this slice`);
  out.push(line(null, 'presence:air, midi 72 voice', `${at72.ratio.toFixed(1)}:1`, `INFO - above ${CEIL}:1 means the top is over-corrected`));
  if (BASELINE_4_8K !== null) {
    check(mixR.fourToEight < +BASELINE_4_8K, `4-8 kHz share, mix ${T0}-${T0 + SPAN} s`, `${mixR.fourToEight.toFixed(3)} %`,
      `< baseline ${(+BASELINE_4_8K).toFixed(3)} % (must fall)`);
  } else {
    out.push(line(null, '4-8 kHz share of the mix', `${mixR.fourToEight.toFixed(3)} %`, 'INFO - pass --baseline <value> from the pre-fix run'));
  }
  check(choirSt.cluster >= CLUSTER_FLOOR, `singer's-formant band, choir bus ${T0}-${T0 + SPAN} s`, `${choirSt.cluster.toFixed(1)} dB`, `>= ${CLUSTER_FLOOR} dB (collapse guard, not a target)`);
  // WORST window against the recordings' WORST window, not against the fixed-window floor: a real recording's worst
  // 15 s slice goes as low as 21.7:1, so the fixed-window floor applied here would fail all seven references.
  check(worstRatio >= WORST_FLOOR, `presence:air, mix WORST of ${SCAN.length} window(s) (${worstAt}-${worstAt + 15} s)`, `${worstRatio.toFixed(1)}:1`,
    `>= ${WORST_FLOOR}:1 (lowest worst-window value across the seven recordings); per-window: ` +
    worst.map(w => `${w.t0}s ${w.ratio.toFixed(1)}`).join(', '));
  out.push('');
  out.push(`presence 1-2 kHz / air 5-10 kHz, shares of 20 Hz-10 kHz; cluster 2.8-3.2 kHz vs 2.2-2.8 and 3.2-4 kHz.`);
  out.push(`windows scanned: ${SCAN.map(w => w + '-' + (w + 15) + ' s').join(', ')}` +
    (FULL ? ' (--full: valid for the record)' : ' (fast path: NOT valid for a number in the record - rerun with --full)'));
  out.push(`reference ranges, seven recordings, same procedure: whole track ${FLOOR}:1 to ${CEIL}:1 (measured 240.4-914.7);`);
  out.push(`  35-50 s slice ${MIX_35_50_LO}:1 to ${MIX_35_50_HI}:1; worst 15 s slice ${WORST_FLOOR}:1 to 309.8:1; per-recording`);
  out.push(`  slice-to-slice spread 2.6x to 45.9x, so the spread itself is the music and only like-for-like slices compare.`);
  console.log(out.join('\n'));
  page.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log('ERROR ' + e.message); process.exit(2); });
