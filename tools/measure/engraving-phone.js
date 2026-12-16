// The engraving at phone width, measured rather than eyeballed.
//
// Judges the shipped score's page on its own terms: staff space, systems, bars per system, whether the
// panel pans or squeezes, whether the Vocal/Full toggle is a 44 px target, whether the highlight that
// follows the music actually moves, and whether the page scrolls to keep it on screen.
//
// Usage: start `python3 -m http.server 8000` at the repo root, then
//   node tools/measure/engraving-phone.js [--port 9411] [--w 412] [--h 915] [--dpr 2.625] [--secs 20]
const fs = require('fs');
const { spawn } = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('port', 9411), W = +arg('w', 412), H = +arg('h', 915), DPR = +arg('dpr', 2.625);
const SECS = +arg('secs', 20), PREFIX = arg('out', '/downloads/aurelia-engraving-phone');

const MEASURE = `(() => {
  const svg = document.querySelector('#score svg');
  const wrap = document.querySelector('.scorewrap');
  const seg = document.querySelector('#viewSeg');
  const btns = [...document.querySelectorAll('#viewSeg button')];
  const out = {vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio};
  if (svg) {
    const b = svg.getBoundingClientRect();
    out.svg = {w: +b.width.toFixed(1), h: +b.height.toFixed(1)};
    out.systems = svg.querySelectorAll('g.system').length;
    out.barsPerSystem = [...svg.querySelectorAll('g.system')].map(s => s.querySelectorAll('g.measure').length);
    out.stavesPerSystem = [...svg.querySelectorAll('g.system')].map(s => s.querySelectorAll('g.staff').length);
    // staff space in CSS px, read off the rendered boxes of the first staff's five lines. The SVG's own
    // user units are not CSS px - Verovio draws staff lines 180 units apart and the page scales them - so
    // the only honest number is the rendered one.
    const sys = svg.querySelector('g.system');
    const staff = sys && sys.querySelector('g.staff');
    if (staff) {
      const rs = [...staff.querySelectorAll('path')].slice(0, 5).map(p => p.getBoundingClientRect());
      out.staffSpace = rs.length >= 2 ? +(rs[1].top - rs[0].top).toFixed(2) : null;
    }
    out.systemHeights = sys ? [...svg.querySelectorAll('g.system')].map(s => +s.getBoundingClientRect().height.toFixed(1)) : [];
    if (out.systemHeights.length) {
      const h = out.systemHeights.slice().sort((a, b) => a - b);
      out.systemMin = h[0]; out.systemMedian = h[Math.floor(h.length / 2)]; out.systemMax = h[h.length - 1];
    }
  }
  if (wrap) {
    const b = wrap.getBoundingClientRect();
    out.wrap = {w: +b.width.toFixed(1), scrollW: wrap.scrollWidth, clientW: wrap.clientWidth, scrollH: wrap.scrollHeight, clientH: wrap.clientHeight};
    out.pans = wrap.scrollWidth > wrap.clientWidth + 1;
    out.scrolls = wrap.scrollHeight > wrap.clientHeight + 1;
  }
  // The dynamic layer, counted three ways so the numbers say which one they are about:
  //   meiMarks        marks in the MEI, which is what the mixer's level curves read
  //   svgMarks        marks actually drawn on the page
  //   onEmptyStaves   marks that sit on a staff with no note in that bar (in the MEI, where they stay)
  // After the fix svgMarks should equal meiMarks - onEmptyStaves, and meiMarks should be unchanged.
  try {
    const mei = new DOMParser().parseFromString(window.AURELIA_APP.tk.getMEI(), 'application/xml');
    let meiMarks = 0, onEmpty = 0;
    mei.querySelectorAll('measure').forEach(m => {
      const withNotes = new Set();
      m.querySelectorAll(':scope > staff').forEach(st => { if (st.querySelector('note')) withNotes.add(st.getAttribute('n')); });
      m.querySelectorAll(':scope > dynam').forEach(d => {
        meiMarks++;
        const staves = (d.getAttribute('staff') || '').split(/\s+/).filter(Boolean);
        if (!staves.length || staves.some(n => withNotes.has(n))) return;
        onEmpty++;
      });
    });
    out.dynamics = {meiMarks, onEmptyStaves: onEmpty, svgMarks: svg ? svg.querySelectorAll('g.dynam').length : null,
      stripped: window.AURELIA_APP.lastStripped};
  } catch (e) { out.dynamics = {error: String(e).slice(0, 120)}; }
  out.toggle = seg ? {hidden: seg.hasAttribute('hidden'),
    h: btns.length ? +btns[0].getBoundingClientRect().height.toFixed(1) : null,
    labels: btns.map(b => b.textContent.trim()),
    on: btns.filter(b => b.classList.contains('on')).map(b => b.textContent.trim())} : null;
  out.horizOverflow = document.documentElement.scrollWidth > innerWidth + 1;
  return out;
})()`;

// #score is the scroller, not .scorewrap: the wrapper has no overflow, so reading its scrollTop reports a
// flat zero and looks like the page does not follow the music. Measured the wrong element once; the check
// now names the element it reads.
const TRACK = `(() => {
  const hl = [...document.querySelectorAll('#score g.note.hl')];
  const scroller = document.querySelector('#score');
  const wr = scroller.getBoundingClientRect();
  const r = hl.length ? hl[0].getBoundingClientRect() : null;
  return {n: hl.length,
    x: r ? +r.left.toFixed(1) : null, y: r ? +r.top.toFixed(1) : null,
    inView: r ? (r.left >= wr.left - 2 && r.right <= wr.right + 2 && r.bottom > wr.top && r.top < wr.bottom) : null,
    scrollLeft: Math.round(scroller.scrollLeft), scrollTop: Math.round(scroller.scrollTop),
    pageScrollY: Math.round(scrollY),
    status: (document.querySelector('#status') || {}).textContent.trim().slice(0, 80)};
})()`;

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/ep' + PORT,
    '--autoplay-policy=no-user-gesture-required', '--window-size=' + W + ',' + H, 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 120000 });
  await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: DPR, mobile: true });
  const BASE = arg('base', 'http://127.0.0.1:8000/');
  await page.open(BASE + '?score=lacrimosa&v=' + Date.now(), 12000);
  for (let i = 0; i < 40; i++) {
    if (await page.ev(`!!document.querySelector('#score svg path')`)) break;
    await sleep(500);
  }
  const shot = async name => {
    const s = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(PREFIX + '-' + name + '.png', Buffer.from(s.data, 'base64'));
    return PREFIX + '-' + name + '.png';
  };

  const vocal = await page.ev(MEASURE);
  const shotVocal = await shot('vocal');

  // switch to the full score
  await page.ev(`(() => { const b = document.querySelector('#viewSeg button[data-v="full"]'); if (b) b.click(); return true; })()`);
  await sleep(4000);
  const full = await page.ev(MEASURE);
  const shotFull = await shot('full');

  // back to vocal, play, and watch the highlight follow the music
  await page.ev(`(() => { const b = document.querySelector('#viewSeg button[data-v="vocal"]'); if (b) b.click(); return true; })()`);
  await sleep(3000);
  await page.ev(`(() => { const p = document.querySelector('#play'); if (p) p.click(); return true; })()`);
  const track = [];
  const steps = Math.round(SECS * 1000 / 500);
  for (let i = 0; i < steps; i++) { await sleep(500); track.push(await page.ev(TRACK)); }
  const shotPlaying = await shot('playing');
  await page.ev(`(() => { const p = document.querySelector('#play'); if (p && p.classList.contains('on')) p.click(); return true; })()`);
  await sleep(300);

  const moving = track.filter(t => t.n > 0);
  const summary = {
    layout: {vocal, full},
    highlight: {
      samples: track.length,
      samplesWithLitNote: moving.length,
      distinctX: [...new Set(moving.map(t => t.x))].length,
      xFirst: moving.length ? moving[0].x : null,
      xLast: moving.length ? moving[moving.length - 1].x : null,
      allInView: moving.every(t => t.inView),
      scrollTopFirst: track[0].scrollTop,
      scrollTopLast: track[track.length - 1].scrollTop,
      anyStatus: [...new Set(track.map(t => t.status).filter(Boolean))],
    },
    screenshots: [shotVocal, shotFull, shotPlaying],
  };
  console.log(JSON.stringify(summary, null, 1));
  page.close();
  process.exit(0);
})();
