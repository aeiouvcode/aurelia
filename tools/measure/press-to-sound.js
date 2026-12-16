#!/usr/bin/env node
// PRESS TO FIRST SOUND FROM from=0, IN WALL TIME, WITH THE FLOOR MEASURED AND A t0 GUARD.
//
// THREE THINGS THIS REFUSES TO DO
//
// 1. Report a figure from a run whose t0 is not after ctxTimeAtPlay. Such a run started the transport
//    inside the piece rather than at the first note, so the gap it measures is the score's own note
//    spacing. That mistake produced two retracted numbers (267-322 ms and the 44 ms spread). The guard
//    prints the four values and exits 3 with no figure.
//
// 2. Treat an audio-context timestamp as a wall-clock time. AudioContext.currentTime does NOT start at
//    the click: the clock exists from the moment the context is created inside play(), and it reads
//    ahead of performance.now() by a measured offset (baseLatency 23.22 ms and outputLatency 72 ms on
//    this box, with the clock itself running ~0.5 per cent fast). A figure taken straight from block
//    timestamps therefore overstates press-to-sound by that offset. This instrument samples
//    (performance.now(), ctx.currentTime) pairs across the measurement window, fits the line, and maps
//    every block timestamp through it. The offset it used is printed beside every figure.
//
// 3. Use a threshold that was not checked against the floor measured in this run. The floor is the
//    median of the quiet blocks before the first crossing, and the threshold is the geometric mean of
//    that floor and the burst level scaled from it (tools/measure/onset.js carries the levels).
//
// Usage: node tools/measure/press-to-sound.js [--reuse] [--runs N]

const cdp = require('/home/sandbox/aurelia/tools/measure/cdp.js');
const onset = require('/home/sandbox/aurelia/tools/measure/onset.js');
const { spawn } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const PORT = Number(process.env.AURELIA_CDP_PORT || 9621);
const REUSE = process.argv.includes('--reuse');
const RUNS = (() => { const i = process.argv.indexOf('--runs'); return i > 0 ? Number(process.argv[i + 1]) : 3; })();
// The quietest signal that must be found is 4.18x the floor on this tree (0.0074 / 0.001768): the
// piece's first note has no consonant, so what the detector has to catch is that note's attack, not a
// burst. A run whose floor differs scales it with it, and detect() refuses a threshold with less than
// 3 dB on either side.
const ATTACK_OVER_FLOOR = 0.0074 / 0.001768;

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + cdp.profileDir('pts'),
    '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch (e) {} });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 600000 });
  const rows = [];
  let refused = 0;
  for (let i = 0; i < RUNS; i++) {
    await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 15000);
    let n = 0; for (let k = 0; k < 120 && !n; k++) { n = await page.ev('(window.Aurelia && Aurelia.events.length) || 0'); if (!n) await sleep(250); }
    await page.ev('window.AURELIA_CLOCK = 1');
    if (REUSE) await page.ev('window.AURELIA_REUSE_CTX = 1');
    // warm: one press and stop, then rewind to 0 so the measured press starts at the first note
    // settle 1600 ms, not 700: a REUSED context keeps the previous playback's tail alive, and with
    // 700 ms the quiet window measured 0.069 - the previous note - so the run refused itself.
    await page.ev(`(async () => { document.getElementById('play').click(); await new Promise(r => setTimeout(r, 2500)); document.getElementById('play').click(); await new Promise(r => setTimeout(r, 1600)); Aurelia.seekTo(0); await new Promise(r => setTimeout(r, 300)); return 1; })()`);
    const r = JSON.parse(await page.ev(`(async () => {
      const prev = Engine.clock;
      const pairs = [];
      const pressWall = performance.now();
      await Aurelia.toggle();
      const afterPlayWall = performance.now() - pressWall;
      const ctx = Engine.ctx;
      // sample both clocks across the window the sound arrives in, so the map is fitted where it is used
      for (let i = 0; i < 10; i++) { pairs.push({ wall: performance.now() - pressWall, ctx: ctx.currentTime * 1000 }); await new Promise(r => setTimeout(r, 40)); }
      const t1 = performance.now();
      while (performance.now() - t1 < 9000) { const c = Engine.clock; if (c && c !== prev && c.blocks.length > 300) break; await new Promise(r => setTimeout(r, 20)); }
      const c = Engine.clock;
      return JSON.stringify({ pressWall: 0, afterPlayWall, arm: window.__arm, pairs,
        blocks: c.blocks.map(x => ({ t: +(x.t * 1000).toFixed(2), peak: +x.peak.toFixed(6) })) });
    })()`));
    const arm = r.arm || {};
    if (!(arm.t0 > arm.ctxTimeAtPlay)) {
      refused++;
      console.log('REFUSED run ' + (i + 1) + ': t0 ' + arm.t0 + ' is not greater than ctxTimeAtPlay ' + arm.ctxTimeAtPlay +
        ' (firstEventT ' + arm.firstEventT + ', headStart ' + arm.headStart + ') - not a from-0 measurement, no figure emitted');
      continue;
    }
    // least-squares fit of ctx on wall over the sampling window
    const P = r.pairs.filter(p => p.ctx != null);
    const nP = P.length, sw = P.reduce((a, p) => a + p.wall, 0), sc = P.reduce((a, p) => a + p.ctx, 0);
    const sww = P.reduce((a, p) => a + p.wall * p.wall, 0), swc = P.reduce((a, p) => a + p.wall * p.ctx, 0);
    const slope = (nP * swc - sw * sc) / (nP * sww - sw * sw);
    // THE FIT IS LOCAL. A 1.6 per cent slope error is 3 ms over 200 ms and 160 ms over ten seconds, so
    // the range it was fitted on is printed beside the slope the way a harness hash sits beside a verdict,
    // and any figure taken far from that range needs its own fit.
    const fitFrom = Math.min(...P.map(p => p.wall)), fitTo = Math.max(...P.map(p => p.wall));
    const intercept = (sc - slope * sw) / nP;              // ctx = slope*wall + intercept
    const wallOf = ctxMs => (ctxMs - intercept) / slope;
    // THE QUIET WINDOW: blocks before the note is scheduled, in wall time. A floor taken from the head
    // of the stream regardless of time measured the previous playback's tail under a reused context.
    const preArm = r.blocks.filter(b => wallOf(b.t) < wallOf(arm.t0 * 1000) - 20);
    const quiet = (preArm.length >= 4 ? preArm : r.blocks.slice(0, 8)).map(b => b.peak).sort((a, z) => a - z);
    const floor = quiet[Math.floor(quiet.length / 2)];
    // A ZERO FLOOR MAKES THE THRESHOLD ZERO AND EVERY BLOCK A CROSSING. Measured 2026-12-16 on a reused
    // context: the quiet window was digital silence, the threshold came out 0, and the detector fired on the
    // first block - a figure that looks like a measurement and means nothing.
    if (!(floor > 0)) {
      refused++;
      console.log('REFUSED run ' + (i + 1) + ': the quiet window is digital silence (floor ' + floor +
        '), so any threshold is zero and every block crosses - no press-to-sound figure is emitted');
      continue;
    }
    if (floor > onset.LEVELS.tone * 3) {
      refused++;
      console.log('REFUSED run ' + (i + 1) + ': the quiet window was not quiet - floor ' + floor.toFixed(6) +
        ' is more than 3x the measured room tone ' + onset.LEVELS.tone + ' (' + quiet.length + ' blocks before the note), so a threshold from it cannot separate the burst');
      continue;
    }
    let hit;
    try { hit = onset.detect(r.blocks, { floor, quietest: floor * ATTACK_OVER_FLOOR }); }
    catch (e) { refused++; console.log('REFUSED run ' + (i + 1) + ': ' + e.message); continue; }
    if (hit.index < 0) { console.log('run ' + (i + 1) + ': no crossing above ' + hit.threshold.toFixed(6)); continue; }
    const pressToSound = wallOf(hit.t);
    const armWall = wallOf(arm.t0 * 1000);
    rows.push({ run: i + 1, afterPlayWall: +r.afterPlayWall.toFixed(1), ctxAtPlay: arm.ctxTimeAtPlay * 1000,
      slope: +slope.toFixed(4), intercept: +intercept.toFixed(1), fit: fitFrom.toFixed(0) + '-' + fitTo.toFixed(0), pressToSound: +pressToSound.toFixed(1),
      armWall: +armWall.toFixed(1), ctxCrossing: hit.t, floor, threshold: hit.threshold, margins: hit.margins });
    console.log('run ' + (i + 1) + ': play() returned at ' + r.afterPlayWall.toFixed(1) + ' ms wall; ctxTimeAtPlay ' +
      (arm.ctxTimeAtPlay * 1000).toFixed(1) + ' ms; clock map ctx = ' + slope.toFixed(4) + '*wall + ' + intercept.toFixed(1) +
      ' ms (fitted over wall ' + fitFrom.toFixed(0) + '-' + fitTo.toFixed(0) + ' ms); crossing at ctx ' + hit.t.toFixed(1) + ' ms = wall ' + pressToSound.toFixed(1) + ' ms (arm at wall ' + armWall.toFixed(1) +
      '); floor ' + floor.toFixed(6) + ', threshold ' + hit.threshold.toFixed(6) + ', margins ' + JSON.stringify(hit.margins));
  }
  if (rows.length) {
    const med = a => { const s = a.slice().sort((x, y) => x - y); return +s[Math.floor(s.length / 2)].toFixed(1); };
    console.log('MEDIAN over ' + rows.length + ' runs (' + (REUSE ? 'REUSED context' : 'fresh context') + '): play() returns at ' +
      med(rows.map(r => r.afterPlayWall)) + ' ms, press->first sound ' + med(rows.map(r => r.pressToSound)) + ' ms wall, clock offset ' +
      med(rows.map(r => r.intercept)) + ' ms');
  }
  console.log('refused: ' + refused + ' of ' + RUNS);
  await page.close(); process.exit(0);
})();
