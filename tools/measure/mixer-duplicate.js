#!/usr/bin/env node
'use strict';
// Open two fixtures through the file input and check what the mixer says and what it points at.
//
// Arm one, two parts with the SAME name: the two rows must not carry the same accessible name, the position cue
// must be a position rather than a second numeral, each row must be tied to the staff it controls in BOTH
// directions (slider focus highlights the staff, a staff tap selects the row), and the two sliders must still drive
// two separate live native gain parameters. Arm two, two parts with DIFFERENT names: no suffix at all and no staff
// link, which is the arm that catches numbering everything.
//
// Focus is emulated because headless Chrome suppresses focus events on a page whose window is not focused:
// `input.focus()` sets activeElement and dispatches nothing, which reads as a broken product rather than a harness
// artefact. The same flag is set in test/page-loads.test.mjs.
//
// Usage: node tools/measure/mixer-duplicate.js [screenshot-prefix] (local server on port 8000).
const cdp = require('./cdp');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ROWS = `[...document.querySelectorAll('#mixer label')].map(r => ({
  name: r.querySelector('input').getAttribute('aria-label'),
  long: r.querySelector('.long').textContent,
  short: r.querySelector('.short').textContent,
  staff: r.dataset.mixStaff || null,
  selected: r.classList.contains('mix-row-selected')
}))`;
const STAVES = `[...document.querySelectorAll('#score g.staff')].map(s => ({
  mix: s.dataset.mixStaff || null,
  hit: !!s.querySelector(':scope > rect.mix-staff-hit'),
  selected: s.classList.contains('mix-staff-selected')
}))`;

async function openFile(page, xml, title) {
  await page.ev(`(() => {
    const input = document.querySelector('#file');
    const dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(xml)}], 'fixture.musicxml', {type: 'application/xml'}));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', {bubbles: true}));
  })()`);
  for (let i = 0; i < 120; i++) {
    if (await page.ev(`document.querySelector('#title').textContent === ${JSON.stringify(title)} && document.querySelectorAll('#mixer input').length > 0`)) {
      await sleep(500);
      return;
    }
    await sleep(100);
  }
  throw new Error('fixture did not load: ' + title);
}

(async () => {
  const dup = readFileSync(path.join(__dirname, '../../test/fixtures/duplicate-violin.musicxml'), 'utf8');
  const distinct = readFileSync(path.join(__dirname, '../../test/fixtures/distinct-parts.musicxml'), 'utf8');
  const port = Number(process.env.AURELIA_CDP_PORT || 9731);
  const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required','--remote-debugging-port='+port,'--user-data-dir='+cdp.profileDir('dupmix'),
    'about:blank'], {stdio:'ignore'});
  let page;
  try {
    await sleep(2500);
    page = await cdp.connect({port, callTimeoutMs: 15000});
    await page.send('Emulation.setFocusEmulationEnabled', {enabled: true});
    await page.setViewport({width: 412, height: 915, deviceScaleFactor: 1});
    const opened = await page.open('http://127.0.0.1:8000/?score=four-bar', 12000, 'window.Aurelia && Aurelia.events.length > 0');
    assert.equal(opened.ready, true);

    await openFile(page, dup, 'Duplicate part names');
    const frame = await page.ev(`(() => { const m = document.querySelector('#mixer'); m.closest('details').open = true; m.scrollIntoView({block:'center'}); return {rows: ${ROWS}, staves: ${STAVES}}; })()`);
    assert.deepEqual(frame.rows.map(r => r.name), ['Violino I · upper staff', 'Violino I · lower staff'], 'duplicate names must be told apart by relationship, not by a second numeral');
    assert.deepEqual(frame.rows.map(r => r.short), ['Vl. I · 1/2', 'Vl. I · 2/2'], 'the visible cue must read as a position');
    assert.deepEqual(frame.rows.map(r => r.staff), ['1', '2'], 'each row must name the staff it controls');
    assert.equal(frame.staves.filter(s => s.mix).length, 4, 'every drawn copy of the two staves is linked (two systems here)');
    assert.ok(frame.staves.every(s => !s.mix || s.hit), 'every linked staff carries its own hit rectangle');
    if (process.argv[2]) writeFileSync(process.argv[2] + '-412-duplicate.png', Buffer.from(await page.screenshot({beyondViewport:false}), 'base64'));

    // Slider focus -> the staff it controls, and only that staff.
    await page.ev(`document.querySelectorAll('#mixer input')[0].focus()`);
    await sleep(250);
    const focus0 = await page.ev(`(() => ({rows: ${ROWS}, staves: ${STAVES}}))()`);
    assert.deepEqual(focus0.rows.map(r => r.selected), [true, false], 'focus on the first slider selects the first row');
    assert.deepEqual(focus0.staves.map(s => s.selected), [true, false, true, false], 'focus on the first slider highlights the upper staff in every system');
    await page.ev(`document.querySelectorAll('#mixer input')[1].focus()`);
    await sleep(250);
    const focus1 = await page.ev(`(() => ({rows: ${ROWS}, staves: ${STAVES}}))()`);
    assert.deepEqual(focus1.rows.map(r => r.selected), [false, true]);
    assert.deepEqual(focus1.staves.map(s => s.selected), [false, true, false, true]);

    // Staff tap -> its row, using a real mouse event inside the staff's own box rather than on a note.
    const box = await page.ev(`(() => { const s = document.querySelectorAll('#score g.staff[data-mix-staff]')[0]; s.scrollIntoView({block:'center'}); return null; })()`);
    await sleep(250);
    const g = await page.ev(`(() => { const r = document.querySelectorAll('#score g.staff[data-mix-staff]')[0].getBoundingClientRect(); return {x: Math.round(r.x + r.width - 6), y: Math.round(r.y + r.height - 3)}; })()`);
    const hitTarget = await page.ev(`(() => { const el = document.elementFromPoint(${g.x}, ${g.y}); return {staff: !!(el && el.closest('g.staff[data-mix-staff]')), note: !!(el && el.closest('.note'))}; })()`);
    assert.deepEqual(hitTarget, {staff: true, note: false}, 'the staff box must be tappable outside the notes');
    for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', {type, x: g.x, y: g.y, button: 'left', clickCount: 1});
    await sleep(250);
    const tapped = await page.ev(`(() => ({rows: ${ROWS}, staves: ${STAVES}}))()`);
    assert.deepEqual(tapped.rows.map(r => r.selected), [true, false], 'tapping the upper staff selects its row');
    assert.deepEqual(tapped.staves.map(s => s.selected), [true, false, true, false]);
    if (process.argv[2]) writeFileSync(process.argv[2] + '-412-tap.png', Buffer.from(await page.screenshot({beyondViewport:false}), 'base64'));

    // Two independent native gain routes, still. The spy watches the AudioParam receiver identity.
    const result = await page.ev(`(async () => {
      await Aurelia.toggle();
      if (!Engine.isPlaying()) throw Error('No live graph');
      const nodes = [...document.querySelectorAll('#mixer input')];
      const native = AudioParam.prototype.setTargetAtTime, setLevel = Engine.setLevel;
      let calls = [];
      AudioParam.prototype.setTargetAtTime = function(value, ...rest) { calls.push({param: this, value}); return native.call(this, value, ...rest); };
      const fire = (i, value) => { nodes[i].value = value; nodes[i].dispatchEvent(new Event('input', {bubbles: true})); };
      try {
        fire(0, 40); fire(1, 90);
        const receiverA = calls[0]?.param, receiverB = calls[1]?.param;
        const first = {staffs: Aurelia.parts.map(p => p.n), levels: Aurelia.parts.map(p => p.level),
          events: [...new Set(Aurelia.events.map(e => e.staff))], targets: calls.map(c => c.value), distinct: receiverA !== receiverB};
        calls = [];
        fire(1, 20);
        const second = {levels: Aurelia.parts.map(p => p.level), targets: calls.map(c => c.value), sameB: calls[0]?.param === receiverB};
        calls = [];
        // Negative control: collapse both slider updates onto the first staff. No product change.
        Engine.setLevel = (_staff, value) => setLevel(Aurelia.parts[0].n, value);
        fire(0, 45); fire(1, 75);
        const plant = {targets: calls.map(c => c.value), distinct: calls[0]?.param !== calls[1]?.param};
        return {first, second, plant};
      } finally {
        AudioParam.prototype.setTargetAtTime = native; Engine.setLevel = setLevel; Engine.stop();
      }
    })()`);
    assert.deepEqual(result.first, {staffs: ['1', '2'], levels: [.4, .9], events: ['1', '2'], targets: [.4, .9], distinct: true});
    assert.deepEqual(result.second, {levels: [.4, .2], targets: [.2], sameB: true});
    assert.deepEqual(result.plant, {targets: [.45, .75], distinct: false});

    // Arm two: different names get no suffix and no staff link, so the cue cannot be confused with numbering.
    await openFile(page, distinct, 'Distinct part names');
    await page.ev(`document.querySelector('#mixer').closest('details').open = true; document.querySelectorAll('#mixer input')[0].focus()`);
    await sleep(300);
    const plain = await page.ev(`(() => ({rows: ${ROWS}, staves: ${STAVES}}))()`);
    assert.deepEqual(plain.rows.map(r => r.name), ['Violino I', 'Violoncello']);
    assert.deepEqual(plain.rows.map(r => r.short), ['Vl. I', 'Vc.']);
    assert.deepEqual(plain.rows.map(r => r.staff), [null, null]);
    assert.ok(plain.staves.every(s => !s.mix && !s.hit), 'no staff is linked when the names differ');
    assert.deepEqual(plain.rows.map(r => r.selected), [false, false], 'focusing a slider in the distinct-name fixture selects nothing');
    if (process.argv[2]) writeFileSync(process.argv[2] + '-412-distinct.png', Buffer.from(await page.screenshot({beyondViewport:false}), 'base64'));

    console.log(JSON.stringify({duplicate: {frame, focus0, focus1, tapped, gains: result}, distinct: plain}, null, 2));
    console.log('PASS: relationship names on duplicates only, staff link both directions, separate native gain targets, and same-target plant rejected');
  } finally {
    if (page) page.close();
    chrome.kill('SIGKILL');
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
