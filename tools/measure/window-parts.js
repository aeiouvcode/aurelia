// What does a render window actually contain? Per part: events, sounding seconds, pitch range.
//
// Why: a window compared against a change to the choir is only a test of the choir if the choir sings in it.
// An A/B on a window with no soprano in it comes back null for a reason that has nothing to do with the edit,
// which is the same failure as a null guaranteed by the code path. This prints the window's contents first.
//
//   node tools/measure/window-parts.js --t0 41.81 --span 6 --pre 8 [--url http://127.0.0.1:8001/?score=lacrimosa]
const { spawn } = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const T0 = +arg('t0', 41.81), SPAN = +arg('span', 6), PRE = +arg('pre', 8), PORT = +arg('port', 9396);
const URL_ = arg('url', 'http://127.0.0.1:8000/?score=lacrimosa');

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/wp' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill);
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 300000 });
  await page.open(URL_ + '&v=' + Date.now(), 12000);
  let notes = 0;
  for (let i = 0; i < 240 && !notes; i++) { notes = await page.ev('(window.Aurelia && Aurelia.events.length) || 0'); if (!notes) await sleep(500); }
  if (!notes) throw new Error('the page never parsed a score');
  const got = await page.ev(`(()=>{
    const lo = ${T0} - ${PRE}, hi = ${T0} + ${SPAN};
    const ev = Aurelia.events.filter(e => e.t < hi && e.t + e.dur > lo);
    const by = {};
    for (const e of ev) {
      const n = (e.choir ? 'choir ' : 'inst ') + (e.choir || (e.part && e.part.n) || '?');
      by[n] = by[n] || {n: 0, secs: 0, lo: 1e9, hi: -1e9};
      by[n].n++; by[n].secs += Math.min(e.dur, hi - Math.max(e.t, lo));
      if (e.pitch) { by[n].lo = Math.min(by[n].lo, e.pitch); by[n].hi = Math.max(by[n].hi, e.pitch); }
    }
    return JSON.stringify({lo, hi, total: ev.length, by});
  })()`);
  const o = JSON.parse(got);
  console.log('window ' + o.lo.toFixed(2) + ' to ' + o.hi.toFixed(2) + ' s of piece time, ' + o.total + ' events, ' + URL_);
  const rows = Object.entries(o.by).sort((a, b) => b[1].secs - a[1].secs);
  for (const [k, v] of rows) {
    const pr = v.hi >= 0 ? 'MIDI ' + v.lo + '-' + v.hi : 'unpitched';
    console.log('  ' + k.padEnd(18) + ' events ' + String(v.n).padStart(4) + '   sounding ' + v.secs.toFixed(2).padStart(6) + ' s   ' + pr);
  }
})();
