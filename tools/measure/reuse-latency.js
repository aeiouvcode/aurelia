#!/usr/bin/env node
// PRESS TO FIRST SOUND ON A REUSED CONTEXT, MEASURED AT THE OUTPUT RATHER THAN AT THE CLOCK.
//
// WHY THIS EXISTS. The worklet clock (tools/measure/press-to-sound.js) finds the first block above a threshold
// and maps its timestamp to wall time through a fitted line. On a reused context it has no pre-note window to
// take a floor from: the context is suspended before the press, so the clock's early blocks are digital silence,
// and the instrument refuses with "the quiet window is digital silence (floor 0)" - measured, three runs of three
// on 2026-12-16. A floor of zero makes every threshold zero and every block a crossing.
//
// So this instrument taps the graph's master with an AnalyserNode and polls it. The sample time is
// performance.now() at the poll, so there is no clock map, no fitted slope and no clock offset: the figure is
// wall time. Two costs, both stated with the figure: the poll interval bounds how late a crossing can be seen
// (4 ms), and getFloatTimeDomainData returns the last fftSize samples, so a crossing seen at wall T happened
// somewhere in [T - window, T]. fftSize 256 is 5.8 ms at 44.1 kHz.
//
// THE THRESHOLD COMES FROM TWO LEVELS MEASURED ON THIS TREE, not from the run: the room tone (onset.LEVELS.tone,
// 0.001768) and the first note's attack (0.0074), 4.18x apart. detect() refuses a threshold with less than 3 dB
// on either side, so a threshold that does not sit between them cannot be reported.
//
// PREDICTION, recorded before the run that tested it: the reused context should put the first sound at 160-180 ms
// wall, below the fresh-context figure of 207.1 ms, because the only thing reuse removes is the context creation
// and resume inside play().
//
// MEASURED 2026-12-16, lacrimosa from 0, three runs each, same session, same instrument, 44100 Hz, poll 4 ms,
// analyser window 5.8 ms, threshold 0.003617 (6.22 dB over the tone and 6.22 dB under the first attack):
//
//   reused context   193.8, 192.4, 248.5 ms   median 193.8 (lower bounds 188.0, 186.6, 242.7)
//   fresh per press  196.5, 196.8, 196.9 ms   median 196.8 (lower bounds 190.7, 191.0, 191.1)
//
// THE PREDICTION FAILED. Reuse is worth 3.0 ms, which is inside the analyser window, and it carries a 1-in-3 tail
// of +55 ms that the fresh path did not show. So on this box the device negotiation is not where the 200 ms goes:
// press to first sound is ~195 ms either way, and what it is made of is the 150 ms head start plus the note's rise
// plus the scheduling path, not the context. The reuse flag buys no latency and the shipped path is right to keep
// making a fresh context per press.
//
// The two instruments agree on the fresh path to within their own uncertainty: 196.8 ms at the output here against
// 207.1 ms from the worklet clock and its fitted map, and that map carried a measured 78 ms clock offset.
//
// Usage: node tools/measure/reuse-latency.js [--runs N] [--fresh]   (--fresh uses a context per press)

const cdp = require('/home/sandbox/aurelia/tools/measure/cdp.js');
const onset = require('/home/sandbox/aurelia/tools/measure/onset.js');
const { spawn } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const PORT = Number(process.env.AURELIA_CDP_PORT || 9623);
const FRESH = process.argv.includes('--fresh');
const RUNS = (() => { const i = process.argv.indexOf('--runs'); return i > 0 ? Number(process.argv[i + 1]) : 3; })();
const POLL_MS = 4, FFT = 256;

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=' + cdp.profileDir('rl'),
    '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch (e) {} });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 600000 });
  const rows = [];
  let refused = 0;
  for (let i = 0; i < RUNS; i++) {
    await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 15000);
    let n = 0; for (let k = 0; k < 120 && !n; k++) { n = await page.ev('(window.Aurelia && Aurelia.events.length) || 0'); if (!n) await sleep(250); }
    if (!FRESH) await page.ev('window.AURELIA_REUSE_CTX = 1');
    // warm press, stop, settle, rewind: the measured press must start at the first note and from silence
    await page.ev(`(async () => { document.getElementById('play').click(); await new Promise(r => setTimeout(r, 2500)); document.getElementById('play').click(); await new Promise(r => setTimeout(r, 1600)); Aurelia.seekTo(0); await new Promise(r => setTimeout(r, 300)); return 1; })()`);
    const r = JSON.parse(await page.ev(`(async () => {
      const samples = []; const pressWall = performance.now();
      const press = Aurelia.toggle();
      const afterPlayWall = performance.now() - pressWall;
      await press;
      // THE GRAPH DOES NOT EXIST UNTIL play() RETURNS: reading Engine.master before the await gave null and the
      // instrument refused itself three runs of three. Attach after, and record when, because a crossing before the
      // attach would be invisible.
      let an = null, buf = null, attachWall = null;
      const tA = performance.now();
      while (!an && performance.now() - tA < 3000) {
        const m = Engine.master, c = Engine.ctx;
        if (m && c) { an = c.createAnalyser(); an.fftSize = ${FFT}; buf = new Float32Array(an.fftSize); m.connect(an); attachWall = +(performance.now() - pressWall).toFixed(2); }
        else await new Promise(res => setTimeout(res, 2));
      }
      const ctx = Engine.ctx;
      const t1 = performance.now();
      while (performance.now() - t1 < 1500) {
        if (an) { an.getFloatTimeDomainData(buf); let pk = 0; for (let k = 0; k < buf.length; k++) { const a = Math.abs(buf[k]); if (a > pk) pk = a; }
          samples.push({ wall: +(performance.now() - pressWall).toFixed(2), pk: +pk.toFixed(6) }); }
        await new Promise(res => setTimeout(res, ${POLL_MS}));
      }
      return JSON.stringify({ afterPlayWall, attachWall, state: ctx && ctx.state, sr: ctx && ctx.sampleRate, samples, arm: window.__arm });
    })()`));
    if (!r.samples.length) { refused++; console.log('REFUSED run ' + (i + 1) + ': no analyser samples (master or context missing)'); continue; }
    const windowMs = FFT / r.sr * 1000;
    const floor = Math.max(onset.LEVELS.tone, Math.min(...r.samples.slice(0, 6).map(s => s.pk)));
    // NOTHING FROM THE PREVIOUS TAKE IN THE FIRST 100 ms: the reuse teardown must have silenced it.
    const early = r.samples.filter(s => s.wall <= 100).reduce((a, s) => Math.max(a, s.pk), 0);
    let hit;
    try { hit = onset.detect(r.samples.map(s => ({ t: s.wall, peak: s.pk })), { floor, quietest: onset.LEVELS.firstAttack }); }
    catch (e) { refused++; console.log('REFUSED run ' + (i + 1) + ': ' + e.message); continue; }
    if (hit.index < 0) { refused++; console.log('REFUSED run ' + (i + 1) + ': no sample above ' + hit.threshold.toFixed(6) + ' (max ' + Math.max(...r.samples.map(s => s.pk)).toFixed(6) + ')'); continue; }
    rows.push({ run: i + 1, afterPlayWall: +r.afterPlayWall.toFixed(1), sound: hit.t, low: hit.t - windowMs, floor, threshold: hit.threshold, early, margins: hit.margins });
    console.log('run ' + (i + 1) + ': play() returned at ' + r.afterPlayWall.toFixed(1) + ' ms wall; first sound at wall ' +
      hit.t.toFixed(1) + ' ms (window ' + windowMs.toFixed(1) + ' ms wide, so ' + (hit.t - windowMs).toFixed(1) + '-' + hit.t.toFixed(1) + '); ctx ' +
      r.state + ' at ' + r.sr + ' Hz; floor ' + floor.toFixed(6) + ', threshold ' + hit.threshold.toFixed(6) + ', margins ' + JSON.stringify(hit.margins) +
      '; loudest sample in the first 100 ms ' + early.toFixed(6) + '; analyser attached at wall ' + r.attachWall + ' ms');
  }
  if (rows.length) {
    const med = a => { const s = a.slice().sort((x, y) => x - y); return +s[Math.floor(s.length / 2)].toFixed(1); };
    console.log('MEDIAN over ' + rows.length + ' runs (' + (FRESH ? 'fresh context per press' : 'REUSED context') + '): play() returns at ' +
      med(rows.map(r => r.afterPlayWall)) + ' ms, press->first sound ' + med(rows.map(r => r.sound)) + ' ms wall (window-corrected lower bound ' +
      med(rows.map(r => r.low)) + ' ms), poll ' + POLL_MS + ' ms, analyser window ' + (FFT / 44100 * 1000).toFixed(1) + ' ms');
  }
  console.log('refused: ' + refused + ' of ' + RUNS);
  await page.close(); process.exit(0);
})();
