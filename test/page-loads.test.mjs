// PAGE-LEVEL: does the app actually boot, parse a score and make audio?
//
// Every other check in this suite reads js/*.js as text. That is a source-level check and it cannot see the page:
// it cannot catch a page that fails to boot, a score that stops parsing, or an engine that returns silence. This
// one boots the real page from a local static server, in headless Chrome, and checks what a regex cannot see:
// the score parses, the score view has the parts the score has, a short render is not silent, and the card width,
// staff space and system height the record publishes for both views at 320 and 412 px.
//
// It asserts nothing about the deployed site. The public page is a separate availability question, checked by
// hand and recorded in docs/EVIDENCE.md, not by this suite.
//
// If Chrome is not available this prints UNRUN rather than PASS: a page check that cannot open a page has not
// measured the page.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.musicxml': 'application/xml', '.xml': 'application/xml', '.css': 'text/css', '.wav': 'audio/wav', '.jpg': 'image/jpeg',
};
const PORT_DBG = 9461;

let fail = 0, unrun = false, chrome = null;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };
const unrunCheck = name => { console.log('UNRUN  ' + name); unrun = true; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const p = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!p.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(p, (e, b) => {
    if (e) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
    res.end(b);
  });
});

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  let cdp;
  try { cdp = (await import('../tools/measure/cdp.js')).default; } catch (e) { unrunCheck('tools/measure/cdp.js is not importable'); return; }

  // Every exit path removes the profile, including the early returns below: a chrome profile is 70-170 MB and this box
  // is shared.
  process.on('exit', () => { try { cdp.removeProfiles(); } catch (e) {} });

  // A stray check BEFORE measuring, not only a report after: another lane's leftover browser moves every number taken
  // beside it, and a contention verdict produced by our own leftovers is not a result about the page.
  const strays = cdp.straysOnPort(PORT_DBG);
  if (strays.length) {
    console.log(`note: ${strays.length} stray browser process(es) on port ${PORT_DBG} before the run - killing them`);
    for (const pid of strays) { try { process.kill(pid, 'SIGKILL'); } catch (e) {} }
    await sleep(500);
  }

  let died = false;
  try {
    chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
      '--remote-debugging-port=' + PORT_DBG, '--user-data-dir=' + cdp.profileDir('gate'),
      '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  } catch (e) {
    unrunCheck('headless Chrome is not available on this box');
    return;
  }
  chrome.on('exit', () => { died = true; });
  await sleep(6000);
  if (died) { unrunCheck('headless Chrome exited before the page could be opened'); return; }


  let page;
  try {
    page = await cdp.connect({ port: PORT_DBG, callTimeoutMs: 120000 });
    // Headless Chrome suppresses focus events on a page whose window is not focused: input.focus() sets
    // activeElement and dispatches nothing. The mixer's slider-to-staff link is a focus handler, so the check below
    // would read a broken product. Emulate focus instead of calling the handler by hand.
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.open(`http://127.0.0.1:${port}/?score=lacrimosa`, 20000);
  } catch (e) {
    unrunCheck('the page could not be opened: ' + String(e.message || e).slice(0, 120));
    return;
  }

  let notes = 0;
  for (let i = 0; i < 120 && !notes; i++) {
    notes = await page.ev('(window.Aurelia && Aurelia.events.length) || 0').catch(() => 0);
    if (!notes) await sleep(500);
  }
  check('the page parses the Lacrimosa', notes > 0, notes + ' events');

  const parts = await page.ev('(window.Aurelia && Aurelia.parts && Aurelia.parts.length) || 0').catch(() => 0);
  check('the score view has the parts the score has', parts === 13, parts + ' parts, expected 13');

  const peak = await page.ev(`(async()=>{
    const ev = Aurelia.events.filter(e => e.t < 0.25).map(e => Object.assign({}, e, {t: e.t}));
    if (!ev.length) return -1;
    const seen = new Set(), ps = []; for (const e of ev) if (e.part && !seen.has(e.part.n)) { seen.add(e.part.n); ps.push(e.part); }
    const b = await Engine.render(ev, ps, 0.3, 22050);
    const L = b.getChannelData(0); let p = 0;
    for (let i = 0; i < L.length; i++) { const a = Math.abs(L[i]); if (a > p) p = a; }
    return p;
  })()`).catch(() => -2);
  check('a render from the page is not silent', peak > 1e-4, 'peak ' + (peak < 0 ? String(peak) : peak.toFixed(4)));

  // Measure the five rendered rules, not the bounding box of the staff group (which includes notation).
  // The positive criterion is the existing legibility floor, independent of the renderer's current scale.
  const legibilityFloorArcmin = 6.4;
  const arcminPerCssPx = 1.5915; // same 35 cm / 411 ppi / DPR 2.625 design hold as tools/measure/gate.js
  const legible = m => Number.isFinite(m.staffSpace) && m.staffSpace * arcminPerCssPx >= legibilityFloorArcmin;
  const MEAS = `(() => {
    const card = document.querySelector('.score'), cue = card.querySelector('#scoreend');
    const first = card.querySelector('g.system'), staff = first.querySelector('g.staff');
    const rules = [...staff.querySelectorAll(':scope > path, :scope > line')]
      .map(e => e.getBoundingClientRect()).filter(b => b.width > 1 && b.height < 1);
    const y = rules.map(b => b.top).sort((a,b) => a-b);
    const gaps = y.slice(1).map((p,i) => p-y[i]);
    const evenlySpaced = y.length === 5 && gaps.every(n => n > 0 && Math.abs(n-gaps[0]) < 0.1);
    const playable = Math.min(card.getBoundingClientRect().bottom, document.querySelector('.transport').getBoundingClientRect().top);
    const clearBottom = playable;
    return { staffSpace: evenlySpaced ? (y.at(-1)-y[0])/4 : null, ruleCount: y.length,
      bottomSlack: clearBottom - first.getBoundingClientRect().bottom, viewport: [innerWidth, innerHeight] };
  })()`;
  const frames = () => page.ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
  const measure = async () => { await frames(); return page.ev(MEAS); };
  const detail = m => `${m.ruleCount} lines; ${m.staffSpace?.toFixed(2) ?? 'unmeasured'} px = ${((m.staffSpace ?? 0)*arcminPerCssPx).toFixed(2)} arcmin; first system clears the visible card bottom by ${m.bottomSlack.toFixed(1)} px`;
  const AFFORDANCE = `(() => {
    const card = document.querySelector('.score'), cue = card.querySelector('#scoreend');
    const b = card.getBoundingClientRect(), c = cue.getBoundingClientRect();
    const first = card.querySelector('g.system'), last = [...card.querySelectorAll('g.system')].at(-1);
    const firstBottom = first.getBoundingClientRect().bottom;
    const overflow = card.scrollHeight - card.clientHeight - card.scrollTop;
    const style = getComputedStyle(cue), arrow = getComputedStyle(cue, '::after');
    const fade = Number(style.opacity) > 0.95 && style.backgroundImage.includes('gradient');
    const chevron = Number(style.opacity) > 0.95 && arrow.content !== 'none' && parseFloat(arrow.borderRightWidth) > 0 && parseFloat(arrow.borderBottomWidth) > 0;
    const linesInFade = [...first.querySelectorAll('g.staff > path, g.staff > line')].map(e => e.getBoundingClientRect())
      .filter(r => r.width > 1 && r.height < 1 && r.top >= c.top && r.top < c.bottom).length;
    return {systems:card.querySelectorAll('g.system').length, scrollHeight:card.scrollHeight, clientHeight:card.clientHeight, overflow, fade, chevron, linesInFade, firstBottom, fadeTop:c.top, fadeBottom:c.bottom,
      opacity:Number(style.opacity), lastInsideCard:last.getBoundingClientRect().bottom <= b.bottom};
  })()`;
  let overflowing;
  for (const [width,height] of [[320,800],[412,915]]) {
    await page.setViewport({width,height});
    const state = await page.open(`http://127.0.0.1:${port}/?score=lacrimosa&v=${width}`,15000,
      'window.Aurelia && Aurelia.events.length > 0 && document.querySelector(".score g.system")');
    if (!state.ready) throw new Error(`Score not ready at ${width}x${height}`);
    for (const view of ['vocal','full']) {
      await page.ev(`document.querySelector('#viewSeg button[data-v="${view}"]').click()`);
      // Wait for the sticky fade and card-room calculation to settle before using their bounds.
      await sleep(300);
      const m = await measure();
      if (width === 320 && view === 'full') {
        overflowing = await page.ev(AFFORDANCE);
        if (process.env.AURELIA_AFFORDANCE_FRAMES) fs.writeFileSync(path.join(process.env.AURELIA_AFFORDANCE_FRAMES, 'aurelia-fade-continues-320.png'), Buffer.from(await page.screenshot({beyondViewport:false}), 'base64'));
      }
      check(`${view} at ${width}x${height} clears the legibility floor and fits the first system within the visible card`,
        m.viewport[0] === width && m.viewport[1] === height && legible(m) && m.bottomSlack >= 0, detail(m));
    }
  }
  // Plant a smaller engraving via the existing measurement hook. It must still have five staff rules,
  // so a missing selector or failed render cannot impersonate a legibility rejection.
  await page.ev(`window.AURELIA_PHONE_SCALE = 20; document.querySelector('#viewSeg button[data-v="full"]').click()`);
  const planted = await measure();
  check('the legibility predicate rejects deliberately undersized rendered staff spacing',
    Number.isFinite(planted.staffSpace) && !legible(planted), detail(planted));

  // A first system that fits does not imply the whole score fits. Use the Four bars fixture here.
  const fits = await page.open(`http://127.0.0.1:${port}/?score=four-bar`,15000,
    'window.Aurelia && Aurelia.endSec > 0 && Aurelia.endSec < 10 && document.querySelector(".score g.system")');
  if (!fits.ready) throw new Error('Four bars did not load');
  await sleep(300); await frames();
  const fitted = await page.ev(AFFORDANCE);
  if (process.env.AURELIA_AFFORDANCE_FRAMES) fs.writeFileSync(path.join(process.env.AURELIA_AFFORDANCE_FRAMES, 'aurelia-fade-fits-412.png'), Buffer.from(await page.screenshot({beyondViewport:false}), 'base64'));
  check('scroll affordance appears with overflowing score ink and disappears when the score fits',
    overflowing.overflow > 2 && overflowing.fade && overflowing.chevron && overflowing.linesInFade > 0 &&
      overflowing.firstBottom > overflowing.fadeTop && overflowing.firstBottom <= overflowing.fadeBottom &&
      fitted.scrollHeight === fitted.clientHeight && fitted.overflow === 0 && fitted.lastInsideCard && fitted.opacity < 0.01 && !fitted.fade && !fitted.chevron,
    `overflow ${JSON.stringify(overflowing)}; fit ${JSON.stringify(fitted)}`);

  // THE MIXER'S NAMES AND ITS LINK TO THE SCORE, both arms. Two parts with the same name must be told apart by a
  // relationship and tied to the staff each slider controls, in both directions; two parts with different names
  // must get no suffix at all and no staff link. The second arm is what catches numbering everything.
  const ROWS = `[...document.querySelectorAll('#mixer label')].map(r => ({name: r.querySelector('input').getAttribute('aria-label'), short: r.querySelector('.short').textContent, staff: r.dataset.mixStaff || null, selected: r.classList.contains('mix-row-selected')}))`;
  // The rect's stroke is read, not assumed: Verovio injects `#id … rect { stroke: currentcolor }`, which beats any
  // class rule and every presentation attribute, so a class-based stroke:none measures ink and paints a faint box
  // around the selected staff. Only an inline style wins, and this assertion is what keeps that true.
  const STAVES = `[...document.querySelectorAll('#score g.staff')].map(s => { const r = s.querySelector(':scope > rect.mix-staff-hit'); return {mix: s.dataset.mixStaff || null, selected: s.classList.contains('mix-staff-selected'), rectStroke: r ? getComputedStyle(r).stroke : null}; })`;
  const openFixture = async (file, title) => {
    const xml = fs.readFileSync(path.join(ROOT, 'test/fixtures', file), 'utf8');
    await page.ev(`(() => { const input = document.querySelector('#file'); const dt = new DataTransfer();
      dt.items.add(new File([${JSON.stringify(xml)}], ${JSON.stringify(file)}, {type: 'application/xml'}));
      input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles: true})); })()`);
    for (let i = 0; i < 120; i++) {
      if (await page.ev(`document.querySelector('#title').textContent === ${JSON.stringify(title)} && document.querySelectorAll('#mixer input').length > 0`)) { await sleep(400); return; }
      await sleep(100);
    }
    throw new Error('fixture did not load: ' + title);
  };
  await openFixture('duplicate-violin.musicxml', 'Duplicate part names');
  await page.ev(`document.querySelector('#mixer').closest('details').open = true; document.querySelectorAll('#mixer input')[0].focus()`);
  await sleep(300);
  const dup = await page.ev(`(() => ({rows: ${ROWS}, staves: ${STAVES}}))()`);
  check('two identically named parts get distinct relationship names and each row names its staff',
    JSON.stringify(dup.rows.map(r => r.name)) === JSON.stringify(['Violino I · upper staff', 'Violino I · lower staff']) &&
      JSON.stringify(dup.rows.map(r => r.short)) === JSON.stringify(['Vl. I · 1/2', 'Vl. I · 2/2']) &&
      JSON.stringify(dup.rows.map(r => r.staff)) === JSON.stringify(['1', '2']),
    JSON.stringify(dup.rows));
  check('slider focus highlights the staff it controls, in every system, and no other staff',
    JSON.stringify(dup.rows.map(r => r.selected)) === JSON.stringify([true, false]) &&
      dup.staves.filter(s => s.mix).length === 4 &&
      dup.staves.every(s => !s.mix || s.rectStroke === 'none') &&
      JSON.stringify(dup.staves.map(s => s.selected)) === JSON.stringify([true, false, true, false]),
    JSON.stringify(dup.staves));
  await openFixture('distinct-parts.musicxml', 'Distinct part names');
  await page.ev(`document.querySelector('#mixer').closest('details').open = true; document.querySelectorAll('#mixer input')[0].focus()`);
  await sleep(300);
  const plain = await page.ev(`(() => ({rows: ${ROWS}, staves: ${STAVES}}))()`);
  check('differently named parts get no suffix and no staff link, so the cue is not numbering everything',
    JSON.stringify(plain.rows.map(r => r.name)) === JSON.stringify(['Violino I', 'Violoncello']) &&
      JSON.stringify(plain.rows.map(r => r.short)) === JSON.stringify(['Vl. I', 'Vc.']) &&
      plain.rows.every(r => r.staff === null && !r.selected) && plain.staves.every(s => !s.mix && !s.selected),
    JSON.stringify(plain.rows));
}

const watchdog = setTimeout(() => { console.log('FAIL  page check exceeded 180 s'); try { chrome && chrome.kill('SIGKILL'); } catch (e) {} process.exit(1); }, 180000);

try { await main(); } catch (e) { console.log('FAIL  ' + String(e.message || e).slice(0, 200)); fail++; }
clearTimeout(watchdog);
try { chrome && chrome.kill('SIGKILL'); } catch (e) {}
await sleep(300);                       // let the killed browser release its profile files before removing them
try { cdp.removeProfiles(); } catch (e) {}
server.close();
console.log(unrun ? `\n${fail} failed, 1 unrun` : (fail ? `\n${fail} failed` : '\nall page checks pass'));
process.exit(fail || unrun ? 1 : 0);
