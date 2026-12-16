#!/usr/bin/env node
// WHAT THE PAGE FETCHES BEFORE ANY GESTURE, AND WHETHER PLAY STILL ANSWERS AFTERWARDS.
//
// The unit is a deferral, so the measurement has two halves and a deferral measured only in bytes is half a result:
//
//   1. BYTES BEFORE THE GESTURE. A fresh browser profile per arm, the page loaded and settled, and the resource
//      entries read before anything is clicked. Reported as count, bytes and how many of them are sample MP3s.
//   2. THE FEATURE STILL WORKS. The play press is measured to the first sound at the output, with the same
//      AnalyserNode tap as tools/measure/reuse-latency.js, so a deferral that stalls the play button is visible as a
//      number rather than as a hope.
//
// BASELINE, MEASURED 2026-12-16 on the load arm (lacrimosa, 412x915, fresh profile, python http.server, RAW bytes):
//   38 requests, 14,386 KB before any gesture, of which 27 are sample fetches totalling 6,570 KB
//   first sound after the first press of play: 324.2 ms (window-corrected 318.4-324.2)
// That 324.2 ms is a COLD press - the earlier 196.8 ms figure was a warm one, measured after a prior play in the same
// page. The deferral's cost, if any, will land on this cold number, which is why it is the one recorded here.
//
// Usage: node tools/measure/sample-load.js --arm defer|defer-prefetch [--pairs N] [--throttle]
// PAIR_OFFSET=1 reverses the opening pair when runs are split across invocations.
//
// Compare paired differences at a fixed Play timing. Alternating which arm goes first helps show order effects;
// it does not prove their absence. The score-ready proxy is the second rAF after SVG insertion, not a pixel capture.
// Completed Resource Timing entries before Play are a snapshot, not the total number of requests already started.
// Audio is an analyser threshold crossing (256 time-domain samples, nominal 4 ms poll), not speaker output.
// Loading-state frames are DOM observations in rAF, not direct compositor measurements.
//
// A BYTE COUNT WITHOUT ITS TRANSFER ENCODING IS NOT A BYTE COUNT. These figures are `transferSize` from a python
// http.server, which does not compress: they are RAW bytes. Comparing one against a compressed figure (the 2,329 KB
// toolkit number was gzipped) compares two encodings and is not a comparison.

const cdp = require('/home/sandbox/aurelia/tools/measure/cdp.js');
const onset = require('/home/sandbox/aurelia/tools/measure/onset.js');
const { spawn } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const PORT = Number(process.env.AURELIA_CDP_PORT || 9674);
// THREE ARMS, NOT TWO. Load as today, deferred with nothing prefetched, and deferred with the idle prefetch after
// engraving - the third is what most readers will actually experience, so a two-arm comparison would report the cost
// of the worst case and call it the deferral's cost.
const ARM = (() => { const i = process.argv.indexOf('--arm'); return i > 0 ? process.argv[i + 1] : (process.argv.includes('--defer') ? 'defer' : 'load'); })();
const ARM_Q = { load: '', defer: '&lazysamples=1', 'defer-prefetch': '&lazysamples=1&prefetch=1' }[ARM];
if (ARM_Q === undefined) { console.log('unknown --arm ' + ARM + '; use load, defer or defer-prefetch'); process.exit(2); }

const POLL_MS = 4, FFT = 256;
// A THROTTLED NUMBER WITHOUT ITS PROFILE IS NOT A NUMBER. 5 Mbps down with 150 ms RTT is a defensible mediocre
// connection: 6,570 KB of samples is about 10 s there rather than the ~600 ms localhost gives.
const THROTTLE = process.argv.includes('--throttle') ? { latency: 150, downloadThroughput: 625000, uploadThroughput: 312500 } : null;
const PROFILE = THROTTLE ? '5 Mbps down / 2.5 Mbps up / 150 ms CDP latency' : 'localhost, no throttle';

const BEFORE = "JSON.stringify((() => {"
  + "const r = performance.getEntriesByType('resource');"
  + "const bytes = r.reduce((a, e) => a + e.transferSize, 0);"
  + "const samples = r.filter(e => /samples\\//.test(e.name));"
  + "const first = samples.length ? Math.min(...samples.map(e => e.startTime)) : null;"
  + "return { n: r.length, bytes, sampleN: samples.length, sampleBytes: samples.reduce((a, e) => a + (e.transferSize || 0), 0), firstSampleMs: first };"
  + "})())";

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + cdp.profileDir('sl'),
    '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch (e) {} });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 900000 });
  if (THROTTLE) await page.throttle(THROTTLE);
  await page.setViewport({ width: 412, height: 915 });
  // ABBA, NOT AABB. A machine drifting warmer, or a page cache settling, must not land on one arm; so within a pair
  // the order alternates, and the pairs alternate too. With a within-arm spread this large one pair cannot tell a real
  // difference from noise, so the report is the MEDIAN OF THE PER-PAIR DIFFERENCES beside both arms' spreads.
  const PAIRS = (() => { const i = process.argv.indexOf('--pairs'); return i > 0 ? Number(process.argv[i + 1]) : 3; })();
  const byArm = { load: [], defer: [], 'defer-prefetch': [] };
  const order = [];
  for (let k = 0; k < PAIRS; k++) {
    const other = ARM === 'load' ? 'defer' : ARM;
    order.push((k + Number(process.env.PAIR_OFFSET || 0)) % 2 ? [other, 'load'] : ['load', other]);
  }
  let refused = 0, runNo = 0, expectedSamples;
  for (let i = 0; i < order.length; i++) {
   for (const arm of order[i]) {
    runNo++;
    const ARM_Q = { load: '', defer: '&lazysamples=1', 'defer-prefetch': '&lazysamples=1&prefetch=1' }[arm];
    const url = 'http://127.0.0.1:8000/?score=lacrimosa' + ARM_Q + '&v=' + Date.now();
    await page.open(url, 300);
    let ready;
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline && !ready) {
      ready = await page.ev(`location.href === ${JSON.stringify(url)} && window.__aureliaScoreFrameAt || null`).catch(() => null);
      if (!ready) await sleep(100);
    }
    if (!ready) throw new Error('No score-ready frame: ' + arm);
    const readyPageMs = await page.ev('window.__aureliaEngravedAt');
    const remaining = Math.max(0, ready + 2500 - await page.ev('performance.now()'));
    await sleep(remaining);
    const before = JSON.parse(await page.ev(BEFORE));
    const r = JSON.parse(await page.ev("(async () => {"
      + "const samples = []; const pressWall = performance.now();"
      + "const statusEl = document.getElementById('status'); const textAtPress = statusEl ? statusEl.textContent : '';"
      + "let frame = 0, paintFrame = /^Tuning the /.test(textAtPress) ? 0 : null, paintWall = paintFrame === 0 ? 0 : null, clearedWall = null;"
      + "const tick = () => { frame++; const t = statusEl ? statusEl.textContent : '';"
      + " if (paintFrame === null && /^Tuning the /.test(t)) { paintFrame = frame; paintWall = +(performance.now() - pressWall).toFixed(1); }"
      + " if (paintFrame !== null && clearedWall === null && !t.trim()) clearedWall = +(performance.now() - pressWall).toFixed(1);"
      + " if (frame < 2000) requestAnimationFrame(tick); };"
      + "requestAnimationFrame(tick);"
      + "const press = Aurelia.toggle(); await press;"
      + "let an = null, buf = null; const tA = performance.now();"
      + "while (!an && performance.now() - tA < 3000) { const m = Engine.master, c = Engine.ctx;"
      + "  if (m && c) { an = c.createAnalyser(); an.fftSize = " + FFT + "; buf = new Float32Array(an.fftSize); m.connect(an); }"
      + "  else await new Promise(res => setTimeout(res, 2)); }"
      + "const ctx = Engine.ctx, sr = ctx && ctx.sampleRate; const t1 = performance.now();"
      + "while (performance.now() - t1 < " + 1000 + ") { if (an) { an.getFloatTimeDomainData(buf); let pk = 0;"
      + "  for (let k = 0; k < buf.length; k++) { const a = Math.abs(buf[k]); if (a > pk) pk = a; }"
      + "  samples.push({ t: +(performance.now() - pressWall).toFixed(2), peak: +pk.toFixed(6) }); }"
      + "  await new Promise(res => setTimeout(res, " + POLL_MS + ")); }"
      + "const after = performance.getEntriesByType('resource');"
      + "const paths = {}, sampleBytes = {}; for (const e of after.filter(e => /samples[\/]/.test(e.name))) {"
      + "const path = new URL(e.name).pathname; paths[path] = (paths[path] || 0) + 1; sampleBytes[path] = e.encodedBodySize; }"
      + "return JSON.stringify({ sr, samples, paintFrame, paintWall, clearedWall, paths, sampleBytes, sampleN: after.filter(e => /samples\\//.test(e.name)).length,"
      + "  bytesAfter: after.reduce((a, e) => a + e.transferSize, 0) });"
      + "})()"));
    if (!r.samples.length) { refused++; console.log('run ' + (i + 1) + ': no analyser samples'); continue; }
    const windowMs = FFT / r.sr * 1000;
    let hit;
    try { hit = onset.detect(r.samples, { floor: onset.LEVELS.tone, quietest: onset.LEVELS.firstAttack }); }
    catch (e) { refused++; console.log('run ' + (i + 1) + ': ' + e.message); continue; }
    // THE GUARD IS ARM-SPECIFIC. A plain deferred arm that still fetches samples before a gesture is not deferred, so
    // it refuses. The prefetch arm is SUPPOSED to fetch them before a gesture - that is the whole point of it - so for
    // that arm the property to measure is WHEN: the first sample request must start after the engraving is done, and
    // the time of it is reported rather than assumed.
    if (arm === 'defer' && before.sampleN > 0) {
      console.log('REFUSED run ' + runNo + ' (pair ' + (i + 1) + ') [' + arm + ']: the page still fetched ' + before.sampleN + ' sample requests (' +
        (before.sampleBytes / 1024).toFixed(0) + ' KB) before any gesture, so this arm is not deferred - the flag is not consumed');
      refused++;
      continue;
    }
    if (arm === 'defer-prefetch') {
      const ok = before.firstSampleMs != null && before.firstSampleMs >= readyPageMs;
      console.log('  prefetch: first sample request at ' + (before.firstSampleMs == null ? 'never' : before.firstSampleMs.toFixed(0) + ' ms') +
        ' page time, engraving done at ' + readyPageMs.toFixed(0) + ' ms - ' + (ok ? 'after the engraving' : 'BEFORE the engraving'));
      if (!ok) { refused++; continue; }
    }
    if (hit.index < 0) { refused++; console.log('No onset crossing in run ' + runNo); continue; }
    console.log('[' + PROFILE + '] score ready at ' + ready.toFixed(1) + ' ms (second rAF after SVG insertion; not pixel capture), engraving complete ' + readyPageMs.toFixed(1) + ' ms');
    const seen = Object.entries(r.paths).sort(([a], [b]) => a.localeCompare(b));
    const manifest = JSON.stringify(seen.map(([path]) => [path, r.sampleBytes[path]]));
    if (!seen.length || seen.some(([, count]) => count !== 1) || (expectedSamples != null && manifest !== expectedSamples)) {
      refused++; console.log('REFUSED: sample URLs/body sizes must match across arms and each URL must be fetched once', JSON.stringify(seen)); continue;
    }
    expectedSamples = manifest;
    console.log('Sample manifest (path, transfer body bytes): ' + manifest);
    byArm[arm].push({ run: runNo, pair: i + 1, ms: +hit.t.toFixed(1) });
    console.log('run ' + runNo + ' (pair ' + (i + 1) + ') [' + arm + ']' + (r.paintFrame != null ? ', loading state frame ' + r.paintFrame + ' (' + r.paintWall + ' ms), duration after press ' + (r.clearedWall == null ? 'unmeasured' : (r.clearedWall - r.paintWall).toFixed(1) + ' ms') : ', no loading state observed') +
      ': before any gesture ' + before.n + ' requests, ' + (before.bytes / 1024).toFixed(0) + ' KB raw, of which samples ' +
      before.sampleN + ' (' + (before.sampleBytes / 1024).toFixed(0) + ' KB); first sound after the press at ' +
      hit.t.toFixed(1) + ' ms (' + (hit.t - windowMs).toFixed(1) + '-' + hit.t.toFixed(1) + '); samples fetched by then ' +
      r.sampleN + ', ' + (r.bytesAfter / 1024).toFixed(0) + ' KB raw in total');
    }
  }
  const med = a => { const s2 = a.slice().sort((x, y) => x - y); return s2.length ? +((s2[(s2.length - 1) >> 1] + s2[s2.length >> 1]) / 2).toFixed(1) : null; };
  const spread = a => (a.length > 1 ? +(Math.max(...a) - Math.min(...a)).toFixed(1) : null);
  for (const k of Object.keys(byArm)) {
    if (!byArm[k].length) continue;
    const ms = byArm[k].map(o => o.ms);
    console.log(k + ': n ' + byArm[k].length + ', by run ' + byArm[k].map(o => 'run ' + o.run + ' ' + o.ms + ' ms').join(', ') +
      '; median ' + med(ms) + ' ms, spread ' + spread(ms) + ' ms (the pooled median is not the bar)');
  }
  if (!refused && byArm.load.length && byArm[ARM === 'load' ? 'defer' : ARM].length) {
    const other = byArm[ARM === 'load' ? 'defer' : ARM];
    const diffs = byArm.load.flatMap(o => { const peer = other.find(r => r.pair === o.pair); return peer ? [+(peer.ms - o.ms).toFixed(1)] : []; });
    console.log('per-pair difference (' + (ARM === 'load' ? 'defer' : ARM) + ' - load): ' + JSON.stringify(diffs) +
      ', median ' + med(diffs) + ' ms, spread of the differences ' + spread(diffs) + ' ms');
    if (diffs.length > 1 && Math.min(...diffs) < 0 && Math.max(...diffs) > 0) {
      console.log('Paired differences straddle zero at N=' + diffs.length + '; this is not a test of equivalence.');
    }
  }
  console.log('Play targeted 2500 ms after the score-ready frame. Raw HTTP via Python http.server.');
  console.log('profile: ' + PROFILE + (THROTTLE ? ' (' + THROTTLE.downloadThroughput + ' B/s down)' : ''));
  console.log('refused: ' + refused + ' of ' + (order.length * 2));
  await page.close(); process.exit(refused ? 1 : 0);
})();
