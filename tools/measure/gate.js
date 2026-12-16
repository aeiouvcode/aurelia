// The gate: the conditions a build must meet before it is worth measuring anything else.
//
// Every one of these is a claim that was made in prose at some point and then quietly stopped being true.
// Runs both views at three viewports, idle and playing, and exits non-zero if any assertion fails.
//
// EXIT CODES, so a number never means two things:
//   0  every assertion passed
//   1  one or more assertions failed - the tree is wrong
//   2  the environment failed (a leaked browser, a port, a dead page) - see the [cdp] line
//   3  a precondition failed before the suite could mean anything, currently only staleness: the page served is not
//      this checkout, or a file changed without tools/stamp.js. A stale run says nothing about the tree either way.
//      When a precondition fails the run stops instead of continuing, because eleven "defects" measured on a stale
//      page are one omission wearing eleven hats.
//
//   start a server at the repo root (python3 -m http.server 8000), then
//   node tools/measure/gate.js [--base http://127.0.0.1:8000] [--specs 320x800,390x844,412x915]
const { spawn, execSync } = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:8000');
const SPECS = arg('specs', '320x800,390x844,412x915').split(',');
// HEARTBEAT. A run that dies at a fixed elapsed time is either doing real work or blocked, and those need
// opposite fixes. A line every ten seconds separates them: if the heartbeats stop early the event loop was
// blocked synchronously (a wait inside a page call); if they run to the end and the process is killed, the
// work is real and slow and the fix is making it smaller.
const T0 = Date.now();
setInterval(() => { process.stderr.write('[gate] alive ' + Math.round((Date.now() - T0) / 1000) + 's\n'); }, 10000).unref();
const PORT = +arg('port', +process.env.AURELIA_PORT || (9402 + Math.floor(Math.random() * 300)));
// THE EXPORT BLOCK IS NOT A SPEC AND IT IS MOST OF THE WALL: it clicks #wav and waits for a real 186 s export at
// a 0.59 render ratio, about 110 s on its own. The three specs together are now about 28 s, so the UI half fits
// in one call and the export half gets its own. --no-export runs the specs only, and the run says which half it
// measured so a partial pass cannot read as a full one.
const NO_EXPORT = process.argv.includes('--no-export');
// THE EXPORT BLOCK TESTED TWO THINGS AT ONCE: that the export path is correct, and that a long render performs.
// Correctness now runs on a short fixture (default four-bar) inside the same call as the UI half; the 186 s render
// is a performance measurement behind --export-full, where its number is printed rather than asserted against a
// wall clock that a slower box would fail. --export-full implies the long score; --export-score overrides it.
const EXPORT_FULL = process.argv.includes('--export-full');
const EXPORT_SCORE = arg('export-score', EXPORT_FULL ? 'lacrimosa' : 'four-bar');
// The port is printed so two consecutive runs can be seen to have used two different ones: a random fallback that
// always lands on the same number has tested the default, not the fallback.
console.log('[gate] port ' + PORT + ' (AURELIA_PORT ' + (process.env.AURELIA_PORT || 'unset') + ')');

// NO ESCAPES INSIDE READ. This block is a template literal, so a backslash-n written anywhere inside it - even in a
// comment - becomes a real line break in the page's source before the page sees it: inside a regex literal that is a
// SyntaxError, and inside a // comment it ends the comment and the next word is parsed as code. The stale-asset plant on
// 2026-12-16 caught both, one after the other, and each time the gate crashed before reporting anything. indexOf plus a
// slice needs no escapes, which is why staleMsg is written that way.
const READ = `(() => {
  const q = s => document.querySelector(s);
  const b = q('.score'), cue = q('.scoreend'), tr = q('.transport');
  const sys = [...b.querySelectorAll('svg svg g.system')];
  const br = b.getBoundingClientRect(), cr = cue.getBoundingClientRect(), trr = tr.getBoundingClientRect();
  const first = sys[0] && sys[0].getBoundingClientRect();
  const hl = [...b.querySelectorAll('g.note.hl')].map(e => e.closest('g.system')).filter(Boolean)[0];
  const hlr = hl && hl.getBoundingClientRect();
  return JSON.stringify({
    // A STALE TREE IS NOT A MEASUREMENT. The page's own stale-asset check compares every ?v= in index.html with the
    // file on disk, so a server pointed at a different checkout - or a file changed without tools/stamp.js - says so
    // here rather than being measured as if it were the tree under test. Proven able to fail before it was trusted:
    // with one byte appended to css/aurelia.css and no re-stamp, this assertion goes red (docs/EVIDENCE.md).
    stale: /stale asset/.test(document.body.innerText),
    // THE MESSAGE, NOT ONLY THE FLAG. js/app.js writes "stale asset: <file> says <page hash>, file is <disk hash>",
    // which is the whole disambiguation in one line: which file, and which side disagrees. A boolean forces a reader
    // to go and find that out by hand.
    staleMsg: (() => { const t = document.body.innerText; const i = t.indexOf('stale asset:'); return i < 0 ? '' : t.slice(i, i + 240).split(String.fromCharCode(10))[0].trim(); })(),
    idle: document.body.classList.contains('idle'),
    card: { top: br.top, bottom: br.bottom, h: br.height, clientH: b.clientHeight, left: br.left, w: br.width },
    cue: { top: cr.top, bottom: cr.bottom, h: +cr.height.toFixed(1), opacity: getComputedStyle(cue).opacity },
    tr: { top: trr.top, bottom: trr.bottom, h: trr.height },
    firstSystem: first ? first.height : null,
    firstSystemBottom: first ? first.bottom : null,
    visibleCardBottom: Math.min(br.top + b.clientTop + b.clientHeight, trr.top, innerHeight),
    // Staff space in CSS px off the first staff's own lines, and the same figure in arcminutes at the design hold: a
    // 411 ppi screen at DPR 2.625, held at 350 mm, where 1 CSS px subtends 1.5915 arcmin. The requirement is stated in
    // arcmin, so the assertion is too - a pixel assertion would pass at 4.10 px with the angle already under the floor.
    staffSpace: (() => { const st = sys[0] && sys[0].querySelector('g.staff'); if (!st) return null;
      const ls = [...st.querySelectorAll('path, line, rect')].map(e => e.getBoundingClientRect().top).sort((a,b) => a-b);
      return ls.length > 1 ? +(ls[1] - ls[0]).toFixed(2) : null; })(),
    staffArcmin: (() => { const st = sys[0] && sys[0].querySelector('g.staff'); if (!st) return null;
      const ls = [...st.querySelectorAll('path, line, rect')].map(e => e.getBoundingClientRect().top).sort((a,b) => a-b);
      return ls.length > 1 ? +((ls[1] - ls[0]) * 1.5915).toFixed(2) : null; })(),
    covered: Math.max(0, br.bottom - trr.top),          // what the player hides of the card's own box
    band: b.clientHeight - Math.max(0, br.bottom - trr.top),
    systems: sys.length,
    hlSystem: hlr ? { top: hlr.top, bottom: hlr.bottom, h: hlr.height } : null,
    caption: (() => { const c = document.querySelector('.cardnote'); if (!c) return null; const r = c.getBoundingClientRect();
      return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), h: +r.height.toFixed(1), text: c.textContent.trim().slice(0, 40) }; })(),
    targets: ['#play', '#seek', '#wav', '#viewSeg button'].map(s => { const e = q(s); if (!e) return { sel: s, h: null, w: null };
      const r = e.getBoundingClientRect(); return { sel: s, h: getComputedStyle(e).display === 'none' ? 'folded' : +r.height.toFixed(1), w: +r.width.toFixed(1) }; }),
    scrollTop: b.scrollTop, scrollH: b.scrollHeight
  });
})()`;


// A HARD CUT CANNOT PASS THIS. The card's bottom 16 px must not carry content at full strength: the fade's job is to
// make a partial system read as a glimpse. Measured from the rendered pixels rather than from the CSS, because the
// question is what the reader sees, and a gradient that only covers the last few pixels would satisfy a style check.
const STRIP = `async (b64) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const lum = [];
  for (let i = 0; i < d.length; i += 4) lum.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
  lum.sort((a, b) => a - b);
  const p = q => lum[Math.min(lum.length - 1, Math.floor(lum.length * q))];
  return JSON.stringify({ spread: +(p(0.95) - p(0.05)).toFixed(1), p05: +p(0.05).toFixed(1), p95: +p(0.95).toFixed(1), n: lum.length });
}`;

const GAP = `(() => {
  const box = document.querySelector('.score'), tr = document.querySelector('.transport');
  const wrap = box.parentElement, trTop = tr.getBoundingClientRect().top, between = [];
  for (let n = wrap.nextElementSibling; n && n !== tr && !n.contains(tr); n = n.nextElementSibling) {
    if (n.tagName === 'DETAILS') break;
    const r = n.getBoundingClientRect(), cs = getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    between.push({ tag: n.tagName.toLowerCase() + (n.id ? '#' + n.id : ''), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1) });
  }
  return JSON.stringify({ trTop: +trTop.toFixed(1), between });
})()`;

const fails = [], lines = [];
const check = (spec, view, state, name, ok, detail) => {
  lines.push(`${ok ? 'PASS' : 'FAIL'} ${spec} ${view} ${state} ${name}${detail ? ' - ' + detail : ''}`);
  if (!ok) fails.push(`${spec} ${view} ${state} ${name} ${detail || ''}`);
};

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port=' + PORT,
    '--user-data-dir=' + cdp.profileDir('gate'),'--autoplay-policy=no-user-gesture-required','--hide-scrollbars',
    // A FRESH PROFILE CAN OPEN CHROME'S FIRST-RUN TERMS PAGE, and a harness that waits for the app waits forever while
    // looking at a terms screen. Two runs here died with no output tonight and were blamed on port contention; this is the
    // other cause of the same symptom, and both flags are free.
    '--no-first-run','--no-default-browser-check','about:blank'], {stdio:'ignore'});
  process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch (e) {} });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 180000 });
  // WHERE THE 110 SECONDS GO. The heartbeat proves the run is not blocked; it cannot say which phase is slow.
  // One line per phase attributes the cost, so "make the specs fit" is aimed at a measured term instead of a guess.
  let phaseT = Date.now();
  const phase = (label) => { const now = Date.now(); process.stderr.write('[gate] phase ' + label + ' ' + (now - phaseT) + ' ms\n'); phaseT = now; };
  for (const spec of SPECS) {
    const [W, H] = spec.split('x').map(Number);
    await page.setViewport({ width: W, height: H, mobile: W < 700 });
    const specT0 = Date.now();
    phaseT = Date.now();
    const opened = await page.open(BASE + '/?score=lacrimosa&v=' + Date.now(), 15000, 'window.Aurelia && Aurelia.events.length > 0 && document.querySelectorAll("svg svg g.system").length > 0');
    phase('open ' + spec + ' (ready ' + opened.ready + ' in ' + opened.waitedMs + ' ms)');
    // THE POLL IS A SLEEP WEARING A HAT: eleven polls at 400 ms is 4.4 s of waiting that a shorter first
    // interval would cut. Its count and interval are printed so the cost is visible rather than assumed.
    let n = 0, polls = 0;
    for (let i = 0; i < 60 && !n; i++) { polls++; n = await page.ev('(window.Aurelia&&Aurelia.events.length)||0').catch(()=>0); if (!n) await sleep(400); }
    phase('events present ' + spec + ' (' + polls + ' polls at 400 ms, ' + (polls - 1) * 400 + ' ms waited)');
    await sleep(2500);
    phase('fixed 2500 ms settle ' + spec);
    for (const v of ['vocal', 'full']) {
      // A VIEW SWITCH IS A RE-RENDER, NOT A FIVE SECOND WAIT. Wait for the system count to be non-zero and
      // the same on two polls 200 ms apart, with 5000 ms as the deadline it always should have been.
      const vt0 = Date.now();
      await page.ev(`(()=>{document.querySelector('#viewSeg button[data-v="${v}"]').click();return 1})()`);
      let last = -1, stable = 0;
      while (Date.now() - vt0 < 5000) {
        const c = await page.ev('document.querySelectorAll("svg svg g.system").length').catch(() => -1);
        if (c > 0 && c === last) { stable++; if (stable >= 2) break; } else stable = 0;
        last = c;
        await sleep(200);
      }
      phase('re-render after view ' + v + ' ' + spec + ' (' + (Date.now() - vt0) + ' ms, ' + last + ' systems)');
      const idle = JSON.parse(await page.ev(READ));
      // the playing state, as the app sets it: no idle class, and the card room re-derived
      await page.ev(`(()=>{document.body.classList.remove('idle'); if (window.fitCardRoom) fitCardRoom(); return 1})()`);
      await sleep(700);
      const play = JSON.parse(await page.ev(READ));
      // The sounding measure must be inside the card's visible band after the app's own scroll to its system. follow()
      // is not on window, so its geometry is replicated here: the system's top goes to the card's top + 10, clamped to
      // the scroller's bounds. Every measure is swept, not a sample, because the critic's from-top samples were the
      // half that never got checked.
      // Every note, not a sample: for each note, the app's own follow geometry is applied (a system that fits the band
      // is followed by its top edge, a taller one by the sounding note) and the note is then checked against the
      // player's top edge and the card's top edge. The critic's from-top samples were the half nobody had checked.
      const lit = JSON.parse(await page.ev(`(() => {
        const b = document.querySelector('.score'), tr = document.querySelector('.transport');
        const notes = [...b.querySelectorAll('g.note')];
        const save = b.scrollTop; let worst = null; const bad = [];
        for (const nt of notes) {
          const sys = nt.closest('g.system'); if (!sys) continue;
          const br = b.getBoundingClientRect(), sr = sys.getBoundingClientRect();
          const covered = Math.max(0, br.bottom - tr.getBoundingClientRect().top);
          const bandTop = br.top + 4, bandBottom = br.top + b.clientHeight - covered - 8;
          const fits = sr.height <= bandBottom - bandTop;
          let d = 0;
          if (fits) d = (sr.top - br.top) - 10;
          else { const nr = nt.getBoundingClientRect(); if (nr.bottom > bandBottom) d = nr.bottom - bandBottom; else if (nr.top < bandTop) d = nr.top - bandTop; }
          b.scrollTop = Math.max(0, Math.min(b.scrollHeight - b.clientHeight, b.scrollTop + d));
          const r = nt.getBoundingClientRect(), br2 = b.getBoundingClientRect(), trr = tr.getBoundingClientRect();
          const slack = trr.top - r.bottom;
          if (worst === null || slack < worst) worst = slack;
          if (!(r.bottom <= trr.top - 0.5 && r.top >= br2.top - 0.5)) bad.push({ id: nt.id, top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), playerTop: +trr.top.toFixed(1) });
        }
        b.scrollTop = save;
        return JSON.stringify({ notes: notes.length, worstSlack: +worst.toFixed(1), bad: bad.slice(0, 5), badCount: bad.length });
      })()`));
      // The fade, from the rendered pixels. The strips exclude the centre 60 px, where the chevron and its patch of card
      // colour sit: the chevron is meant to be there, and measuring it as "content at full strength" would fail a
      // correct fade. The reference strip is taken inside the first system, where staff lines are guaranteed - a strip at
      // the card's middle can land in the white gap between systems, where the spread is zero and the ratio is undefined.
      const half = Math.max(20, Math.round(idle.card.w / 2) - 70);
      const strips = (y) => [
        { x: idle.card.left + 8, y, width: half, height: 16, scale: 1 },
        { x: idle.card.left + idle.card.w - 8 - half, y, width: half, height: 16, scale: 1 }
      ];
      const spreadAt = async (y) => {
        let best = 0;
        for (const clip of strips(y)) {
          const shot = await page.send('Page.captureScreenshot', { format: 'png', clip });
          const st = JSON.parse(await page.ev('(' + STRIP + ')(' + JSON.stringify(shot.data) + ')'));
          if (st.spread > best) best = st.spread;
        }
        return best;
      };
      // The reference is the strongest strip among a few offsets inside the first system: at 390 and 412 in the vocal
      // view a single fixed offset lands in the white space under the tempo mark, where the spread is zero and the ratio
      // is undefined rather than passing.
      let refSpread = 0;
      for (const dy of [50, 80, 110, 140]) refSpread = Math.max(refSpread, await spreadAt(Math.round(idle.card.top + dy)));
      const botSpread = await spreadAt(Math.round(idle.card.bottom - 16));
      // and the ramp itself, 40 px up: a fade that is visible as a fade has less contrast there than the score above it
      // and more than the fully covered bottom. The bottom-16 sample alone cannot see the depth of the ramp, which is
      // why deepening the gradient from a 55 to a 42 per cent stop left it at 16 per cent either way.
      // The fade's profile, sampled from the card's bottom edge upwards. Sampled in the playing state, which is sound
      // because the card and the transport are the same height in both states (asserted below): the edge being measured
      // does not move. A fixed offset cannot carry an ordering
      // assertion on its own: at 320 px in the full view the partial system's ink sits about 20 px above the edge, so
      // 40 px up lands in blank paper (spread 1.2) and a monotonic test would fail on a correct fade. What the profile
      // can say is where the content has been reduced, and that is what the assertion checks.
      const profile = [];
      for (const dy of [16, 24, 32, 40]) profile.push({ dy, spread: await spreadAt(Math.round(idle.card.bottom - dy)) });
      // THE DISJUNCTION IS THE ASSERTION. The card's bottom edge either lands where there is no content - in which case
      // there is nothing to fade and nothing to hide - or it has content in the last 16 px, and then that content must be
      // reduced below 35 per cent of the score's own contrast. The earlier version took the minimum over a range, which
      // blank paper between systems satisfies without any fade existing; this one cannot be passed by emptiness.
      const botProfile = profile.find(p => p.dy === 16).spread;
      // THE WAY TO LOOK AT THE BAND IS A 4x CROP of the card's bottom edge at 320 px, which is where the thresholds
      // above were located; the crop is the critic's, taken from their 6477fd5, and it is the one piece of that commit
      // this tree keeps. A crop is evidence a person reads once. The two assertions it sits beside are the ones that
      // fail on their own, which is why the crop is here as a comment and not as the check.
      check(spec, v, 'play', 'the card\'s bottom edge is a fade or empty, never a hard cut',
        botProfile < 2 || botProfile < 0.35 * refSpread,
        `bottom 16 px ${botProfile} vs reference ${refSpread} (${(100 * botProfile / refSpread).toFixed(0)} per cent); profile ` + profile.map(p => `${p.dy}px ${p.spread}`).join(', '));
      check(spec, v, 'idle', "the card's bottom edge is a fade, not a hard cut",
        refSpread > 0 && botSpread < 0.35 * refSpread,
        `bottom ${botSpread} vs first-system reference ${refSpread} (${refSpread ? (100 * botSpread / refSpread).toFixed(0) : 'n/a'} per cent, limit 35)`);
      check(spec, v, 'idle', 'staff space clears the 6.4 arcmin floor', idle.staffArcmin != null && idle.staffArcmin >= 6.4, `${idle.staffSpace} px = ${idle.staffArcmin} arcmin at the 35 cm hold`);
      // THE CAPTION MUST BE READABLE AT REST. It sat under the fixed player because the card's room filled the space
      // above the player exactly, which made the one sentence the card's caption exists for invisible on first screen.
      // THE CAPTION NAMES THE VIEW IT IS UNDER, AND NOT THE OTHER ONE. It was set once at load, so the full score carried
      // the vocal view's reduction disclosure under a card showing thirteen staves - the page told the reader the
      // opposite of what was selected. Captured to 160 characters so a caption that grows a third clause cannot slip
      // past the comparison.
      const cap = (idle.caption ? idle.caption.text : '').slice(0, 160);
      const wants = v === 'vocal' ? 'Vocal score' : 'Full score';
      const other = v === 'vocal' ? 'Full score' : 'Vocal score';
      check(spec, v, 'idle', `the caption names the ${v} view and not the other`, cap.includes(wants) && !cap.includes(other),
        `"${cap}"`);
      check(spec, v, 'idle', 'the caption is not under the player',
        idle.caption && idle.caption.bottom <= idle.tr.top + 0.5 && idle.caption.top >= idle.card.bottom - 0.5,
        idle.caption ? `caption ${idle.caption.top}-${idle.caption.bottom}, card ends ${idle.card.bottom.toFixed(1)}, player starts ${idle.tr.top.toFixed(1)}` : 'no caption');
      check(spec, v, 'idle', 'cue inside card', idle.cue.bottom <= idle.card.bottom + 0.5 && idle.cue.top >= idle.card.top - 0.5, `cue ${idle.cue.top.toFixed(1)}-${idle.cue.bottom.toFixed(1)} card ${idle.card.top.toFixed(1)}-${idle.card.bottom.toFixed(1)}`);
      // Measure bottom-to-bottom in CSS coordinates. A height difference omits the top inset of the first system.
      // The fade is an affordance, not the clipping boundary; its positive and negative arms are in page-loads.test.mjs.
      // STALENESS IS A PRECONDITION, NOT ONE ASSERTION AMONG THE OTHERS. When the served page is not this tree, every
      // assertion after this one is measuring something else, and a count that mixes "this tree is wrong" with "I
      // measured a tree that is not this tree" cannot carry either claim: on 2026-12-16 a single unstamped engine
      // change produced 6 stale failures and 11 layout failures that were all the same defect, and a reader had to
      // separate them by hand. So the run stops here, names the file and both hashes, and exits 3 - a stale run means
      // there is nothing to read yet, which is a different thing from a red run, which means the tree is wrong.
      check(spec, v, 'idle', 'the served page is the tree on disk (no stale asset)', idle.stale === false,
        idle.stale ? ('PRECONDITION FAILED: ' + (idle.staleMsg || 'the page reports a stale asset') + ' - the server is not serving this checkout, or a file changed without tools/stamp.js') : 'stamps agree');
      if (idle.stale) {
        console.error('[gate] PRECONDITION FAILED on ' + spec + ' ' + v + ': ' + (idle.staleMsg || 'the page reports a stale asset'));
        console.error('[gate] stopping with exit 3. Nothing after this would be a measurement of this tree. Run tools/stamp.js, then re-run.');
        process.exit(3);
      }
      for (const [state, m] of [['idle', idle], ['play', play]]) {
        check(spec, v, state, 'first system bottom is inside the visible score card',
          m.firstSystemBottom != null && m.firstSystemBottom <= m.visibleCardBottom,
          `system bottom ${m.firstSystemBottom?.toFixed(1)}, visible card bottom ${m.visibleCardBottom.toFixed(1)} CSS px`);
      }
      check(spec, v, 'play', 'card does not reflow on play', Math.abs(play.card.h - idle.card.h) < 0.5, `idle ${idle.card.h.toFixed(1)} play ${play.card.h.toFixed(1)}`);
      check(spec, v, 'play', 'every sounding note clears the player', lit.badCount === 0,
        `${lit.notes} notes, worst clearance ${lit.worstSlack} px` + (lit.badCount ? `, ${lit.badCount} under: ${JSON.stringify(lit.bad)}` : ''));
      // A TOUCH TARGET HAS TWO DIMENSIONS. This assertion used to check height alone, and the scrub bar it passed was
      // 0.1 px wide - the defect was passing the assertion written to catch it. Both dimensions now.
      // A SKIP CONDITION THAT IS ALWAYS TRUE IS A CHECK NOBODY RUNS. `#wav` lives inside the folded Download section, so
      // this loop skipped it in every idle state at every spec - the target assertion for the one control the download
      // action depends on never ran in the suite at all. It is exercised in the open spec below, on every run, so the
      // honest line is "0 skipped, one conditional check exercised with the section open" rather than "1 skipped, passes
      // when opened by hand".
      for (const t of idle.targets) {
        if (t.h === 'folded' || t.h == null) continue;
        check(spec, v, 'idle', `${t.sel} is a 44 px target in both dimensions`, t.h >= 44 && t.w >= 44, `${t.w} x ${t.h} px`);
      }
      phase('assertions done ' + v + ' ' + spec);
    }
    process.stderr.write('[gate] spec ' + spec + ' total ' + (Date.now() - specT0) + ' ms (call budget 115 s)\n');
  }
  // NOTHING BETWEEN THE CARD AND THE PLAYER OVERLAPS THE PLAYER, for every score in the library at both phone widths.
  // This is the card room's own boundary measured from the other side: the room subtracts the measured height of the
  // elements between the card and the first <details>, and this asserts that none of them ends below the player's top
  // edge. The status line this was written for only has something to say while a score is loading, so a frame taken at
  // rest cannot see it - an assertion can. Every score, because the caption and the status are not the same height on
  // every score.
  for (const score of ['lacrimosa', 'swan-lake', 'ode', 'prelude', 'four-bar']) {
    for (const [W, H] of [[320, 800], [412, 915]]) {
      await page.setViewport({ width: W, height: H, mobile: true });
      phaseT = Date.now();
      const o2 = await page.open(BASE + '/?score=' + score + '&v=' + Date.now(), 15000, 'window.Aurelia && Aurelia.events.length > 0 && document.querySelectorAll("svg svg g.system").length > 0');
      phase('open score ' + score + ' (ready ' + o2.ready + ' in ' + o2.waitedMs + ' ms)');
      let k = 0; for (let i = 0; i < 60 && !k; i++) { k = await page.ev('(window.Aurelia&&Aurelia.events.length)||0').catch(()=>0); if (!k) await sleep(400); }
      await sleep(600);
      const g = JSON.parse(await page.ev(GAP));
      check(`${W}x${H}`, score, 'idle', 'nothing between the card and the player overlaps the player',
        g.between.every(e => e.bottom <= g.trTop + 0.5),
        `${g.between.map(e => `${e.tag} ${e.top}-${e.bottom}`).join(', ')} vs player ${g.trTop}`);
    }
  }
  // This must be reachable in the first viewport with the accordion still closed. Test the position,
  // icon and hit ownership together; existence below the fold is not availability.
  const downloadAtRest = [];
  for (const [W,H] of [[390,844],[412,915],[320,568]]) {
    await page.setViewport({width:W,height:H,mobile:true});
    const open = await page.open(BASE + '/?score=lacrimosa&v=' + Date.now(),15000,
      'window.Aurelia && Aurelia.events.length > 0 && document.querySelector(".score g.system")');
    const r = await page.ev(`(() => {
      const btn = document.querySelector('#wavTransport'), accordion = document.querySelector('#downloadBox');
      if (!btn) return { ok:false, reason:'missing control' };
      const r = btn.getBoundingClientRect(), t = btn.closest('.transport').getBoundingClientRect();
      const icon = btn.querySelector('svg path'), i = icon && icon.getBoundingClientRect();
      const centre = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
      const seek = document.querySelector('#seek').getBoundingClientRect(), time = document.querySelector('#time').getBoundingClientRect();
      const visibleW = Math.min(innerWidth, window.visualViewport?.width ?? innerWidth);
      const visibleH = Math.min(innerHeight, window.visualViewport?.height ?? innerHeight);
      const ok = scrollX === 0 && scrollY === 0 && !accordion.open && !btn.disabled &&
        r.left >= 0 && r.top >= 0 && r.right <= visibleW && r.bottom <= visibleH &&
        r.top >= t.top && r.bottom <= t.bottom && r.width >= 44 && r.height >= 44 &&
        seek.right <= time.left && time.right <= r.left && centre && btn.contains(centre) &&
        btn.getAttribute('aria-label') === 'Download WAV' && i && i.width > 0 && i.height > 0 && getComputedStyle(icon).stroke !== 'none';
      return {ok:!!ok, rect:[r.left,r.top,r.right,r.bottom], seek:seek.width, viewport:[visibleW,visibleH], scrollY};
    })()`);
    downloadAtRest.push({spec:W+'x'+H, ...r, ok:open.ready && r.ok});
    if (W === 390 && process.env.AURELIA_DOWNLOAD_FRAME) {
      const fs = require('fs');
      fs.writeFileSync(process.env.AURELIA_DOWNLOAD_FRAME, Buffer.from(await page.screenshot({beyondViewport:false}),'base64'));
    }
  }
  check('390x844/412x915/320x568', 'transport', 'idle', 'the named WAV shortcut is in the first viewport and hit-testable at every requested size',
    downloadAtRest.every(r => r.ok), JSON.stringify(downloadAtRest));
  // THE OPEN SPEC. Every other assertion measures the page at rest, where the Download section is folded; this one opens
  // it and measures the WAV action where a reader would actually reach for it, at both phone widths.
  for (const [W, H] of [[320, 800], [412, 915]]) {
    await page.setViewport({ width: W, height: H, mobile: true });
    await page.open(BASE + '/?score=lacrimosa&v=' + Date.now(), 15000, 'window.Aurelia && Aurelia.events.length > 0 && document.querySelectorAll("svg svg g.system").length > 0');
    let k = 0; for (let i = 0; i < 60 && !k; i++) { k = await page.ev('(window.Aurelia&&Aurelia.events.length)||0').catch(()=>0); if (!k) await sleep(400); }
    const w = JSON.parse(await page.ev(`(() => { const d = document.getElementById('downloadBox'); d.open = true;
      const e = document.getElementById('wav'); const r = e.getBoundingClientRect();
      return JSON.stringify({ w: +r.width.toFixed(1), h: +r.height.toFixed(1) }); })()`));
    check(`${W}x${H}`, 'download', 'open', '#wav is a 44 px target in both dimensions', w.h >= 44 && w.w >= 44, `${w.w} x ${w.h} px`);
  }
  // THE EXPORT, MEASURED FROM THE FILE RATHER THAN FROM A BUFFER. This engine renders in parallel slices, each with its
  // own OfflineAudioContext, so the first startRendering to resolve is a slice and not the mix - a captured buffer here
  // reads 93.14 s on a 186 s export and looks exactly like a truncated file. The two things the slice architecture cannot
  // fake are the app's own status line and the blob's byte count, so the assertions read those.
  if (!NO_EXPORT) {
    const W = 412, H = 915;
    await page.setViewport({ width: W, height: H, mobile: true });
    await page.open(BASE + '/?score=' + EXPORT_SCORE + '&v=' + Date.now(), 20000, 'window.Aurelia && Aurelia.events.length > 0 && document.querySelectorAll("svg svg g.system").length > 0');
    let k = 0; for (let i = 0; i < 90 && !k; i++) { k = await page.ev('(window.Aurelia&&Aurelia.events.length)||0').catch(()=>0); if (!k) await sleep(400); }
    // CAPTURE THE DELIVERED FILE, NOT THE APP'S DESCRIPTION OF IT. Every number the old block asserted came from
    // the app's own status line, saved line or console warning, so a single arithmetic error inside the app would
    // satisfy both sides of every comparison. The blob handed to the download is the file itself.
    await page.ev(`(() => { window.__warns = []; window.__blobs = []; const w = console.warn;
      console.warn = function (...a) { window.__warns.push(a.map(String).join(' ')); w.apply(console, a); };
      const oc = URL.createObjectURL.bind(URL); URL.createObjectURL = function (b) { window.__blobs.push(b); return oc(b); };
      return 1; })()`);
    const t0 = Date.now();
    await page.ev(`(() => { document.getElementById('wavTransport').click(); return 1; })()`);
    let st = '';
    for (let i = 0; i < 150; i++) { st = await page.ev("document.getElementById('status').textContent").catch(()=>''); if (/Rendered/.test(st)) break; await sleep(1000); }
    const wall = (Date.now() - t0) / 1000;
    const ex = JSON.parse(await page.ev(`JSON.stringify({ status: document.getElementById('status').textContent,
      saved: (document.getElementById('saved')||{}).textContent || '', warns: window.__warns, endSec: Aurelia.endSec })`));
    const mm = /Rendered (\d+):(\d+) of audio/.exec(ex.status || '');
    const reported = mm ? +mm[1] * 60 + +mm[2] : null;
    const mb = /\u00b7 ([\d.]+) MB/.exec(ex.saved || '');
    const bytes = mb ? Math.round(parseFloat(mb[1]) * 1048576) : null;
    const frames = bytes ? (bytes - 44) / 4 : null;
    const fromBytes = frames ? frames / 32000 : null;
    const trim = (() => { for (const w of ex.warns || []) { const t = /safety trim applied: (-?[\d.]+) dB/.exec(w); if (t) return +t[1]; } return 0; })();
    const f = JSON.parse(await page.ev(`(async () => {
      const b = (window.__blobs || []).slice(-1)[0];
      if (!b) return JSON.stringify({ err: 'no blob captured' });
      const buf = await b.arrayBuffer(); const dv = new DataView(buf);
      const riff = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
      const channels = dv.getUint16(22, true), rate = dv.getUint32(24, true), bits = dv.getUint16(34, true);
      const dataBytes = buf.byteLength - 44, frameBytes = channels * (bits / 8), n = dataBytes / frameBytes;
      let peak = 0, sum = 0, clipped = 0;
      for (let i = 0; i < n; i++) { const v = dv.getInt16(44 + i * frameBytes, true) / 32768; const a = Math.abs(v);
        if (a > peak) peak = a; sum += v * v; if (a >= 0.999) clipped++; }
      // THE BYTES THEMSELVES, hashed: two runs of this gate can then be compared by digest, which is the only
      // check that can see a nondeterministic render. Assertion structure can be identical while the audio differs.
      const dg = await crypto.subtle.digest('SHA-256', buf);
      const hex = [...new Uint8Array(dg)].map(b => b.toString(16).padStart(2, '0')).join('');
      // FOUR BAND ENERGIES, through the browser's own filters: a property that moves if anything real changes.
      const bands = [[20,120],[120,500],[500,2000],[2000,8000]], bandsDb = [];
      const sr = rate;
      for (const [lo, hi] of bands) {
        const oc = new OfflineAudioContext(2, Math.min(1 << 22, buf.byteLength / 4), sr);
        const src = oc.createBufferSource(); src.buffer = await oc.decodeAudioData(buf.slice(0));
        const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = lo; hp.Q.value = 0.707;
        const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = hi; lp.Q.value = 0.707;
        src.connect(hp); hp.connect(lp); lp.connect(oc.destination); src.start(0);
        const o = await oc.startRendering(); const d = o.getChannelData(0);
        let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i];
        bandsDb.push(+(10 * Math.log10(e / d.length + 1e-30)).toFixed(4));
      }
      return JSON.stringify({ riff, bytes: buf.byteLength, channels, rate, bits, frames: n, dur: n / rate,
        peak: +peak.toFixed(5), rmsDb: +(20 * Math.log10(Math.sqrt(sum / n) || 1e-9)).toFixed(2), clipped, sha256: hex, bandsDb });
    })()`));
    check(`${W}x${H}`, 'export', 'idle', 'the delivered bytes decode to the duration the app claims',
      !f.err && reported != null && Math.abs(f.dur - reported) <= 0.1,
      f.err || `${f.bytes} B, ${f.channels} ch at ${f.rate} Hz, ${f.frames} frames = ${f.dur.toFixed(2)} s against the app's ${reported} s`);
    check(`${W}x${H}`, 'export', 'idle', 'the delivered file is the whole piece, measured from its own samples',
      !f.err && Math.abs(f.dur - (ex.endSec + 6)) <= 1,
      f.err || `${f.dur.toFixed(2)} s decoded against endSec ${ex.endSec} + 6 s tail`);
    check(`${W}x${H}`, 'export', 'idle', 'the delivered samples sit under the ceiling and are not clipped',
      !f.err && f.peak <= 0.9 && f.clipped === 0,
      f.err || `peak ${f.peak} (${(20 * Math.log10(f.peak)).toFixed(2)} dBFS), rms ${f.rmsDb} dBFS, ${f.clipped} samples at or above full scale`);
    process.stderr.write('[gate] delivered file sha256 ' + (f.sha256 || 'n/a') + ' (' + f.bytes + ' B)\n');
    // AN EXPORT CANNOT BE REGRESSION-TESTED BY ITS HASH - two runs differ in their last bits (rms 5.5e-9 against a
    // signal rms of 5.2e-2, -139 dB). It CAN be tested by its measured properties, which are stable run to run to
    // the figures below. The tolerances are two orders above the observed spread rather than chosen: peak and band
    // energies were identical to six and four decimals across two renders, so 1e-5 relative and 0.05 dB catch a real
    // change and ignore the rounding.
    // --baseline points the whole baseline machinery at a copy, which is how the write path is exercised without
    // moving the real record: a scratch copy is reseeded, its history is checked, and the real file is compared by
    // hash afterwards.
    const basePath = arg('baseline', 'tools/measure/export-baseline.json');
    const propsNow = { score: EXPORT_SCORE, bytes: f.bytes, frames: f.frames, dur: +f.dur.toFixed(4), peak: f.peak, rmsDb: f.rmsDb, bandsDb: f.bandsDb };
    let base = null;
    try { base = JSON.parse(fs.readFileSync(basePath, 'utf8')); } catch (e) { base = null; }
    // A BASELINE MOVES DELIBERATELY OR NOT AT ALL. These bounds are tight enough to catch a 3 dB regression, which is
    // the point of them, and tight enough that the first legitimate change to the mix will trip them. The dangerous
    // path is the easy one - widen the bound until it passes - because a widened bound silently undoes the assertion.
    // So a baseline is never written by a run that merely failed: it is written by `--new-baseline --why "<reason>"`,
    // the reason goes in the file's history with the date and the tip, and the old numbers stay in that history.
    // What justifies it: a deliberate change to the mix or the render path, recorded in the same commit. What does
    // not: an assertion that failed.
    const reseed = process.argv.includes('--new-baseline');
    const why = arg('why', '');
    // THE COMMIT THAT JUSTIFIED THE MOVE GOES IN THE SAME ENTRY, so the chain from a baseline to the change behind it
    // is one hop. Defaults to the tip the baseline was measured on; a dirty tree is recorded as dirty, because an
    // uncommitted measurement is not a change anybody can go back and read.
    let mixCommit = arg('mix-commit', ''), dirty = false;
    try { dirty = execSync('git status --porcelain', { cwd: __dirname }).toString().trim().length > 0; } catch (e) {}
    if (mixCommit) {
      try { mixCommit = execSync('git rev-parse --verify --short ' + JSON.stringify(mixCommit) + '^{commit}', { cwd: __dirname }).toString().trim(); }
      catch (e) { mixCommit = null; }
    }
    if (reseed || !base || base.score !== EXPORT_SCORE) {
      if (!why || mixCommit === null) {
        check(`${W}x${H}`, 'export', 'idle', 'a new export baseline states why it was recorded, and which commit', false,
          (mixCommit === null ? 'no such commit: --mix-commit must name a commit in this repository. ' : '') +
          'no baseline move without a reason: run with --new-baseline --why "<what changed>" [--mix-commit <sha>]' +
          (reseed ? '' : ' (no baseline for ' + EXPORT_SCORE + ' at ' + basePath + ')'));
      } else {
        let tip = 'unknown';
        try { tip = execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim(); } catch (e) {}
        const hist = (base && base.history) || [];
        // THE NUMBERS A RESEED REPLACES GO INTO THE HISTORY FIRST. A file written before history was kept has its
        // numbers at the top level and nowhere else, so a reseed over it would drop the only record of them - the exact
        // silent loss the history exists to prevent. Measured on a scratch copy 2026-12-16: without this line the
        // reseeded file had one entry, its own, and 0.88876 was gone.
        if (base && !hist.some(h => h.peak === base.peak && h.rmsDb === base.rmsDb)) {
          hist.push({ date: base.date || 'pre-history', tip: base.tip || 'unknown', mixCommit: base.mixCommit || null,
            dirty: !!base.dirty, peak: base.peak, rmsDb: base.rmsDb, bandsDb: base.bandsDb,
            why: base.why || '(recorded before the history was kept)' });
        }
        hist.push({ date: new Date().toISOString().slice(0, 10), tip, mixCommit: mixCommit || tip, dirty,
          peak: propsNow.peak, rmsDb: propsNow.rmsDb, bandsDb: propsNow.bandsDb, why });
        fs.writeFileSync(basePath, JSON.stringify(Object.assign({}, propsNow, { history: hist }), null, 1) + '\n');
        process.stderr.write('[gate] export baseline moved at ' + tip + ': ' + why + '\n');
        check(`${W}x${H}`, 'export', 'idle', 'the export baseline was moved deliberately and the old numbers kept', true,
          'history entries: ' + hist.length + '; newest ' + JSON.stringify({ date: hist[hist.length-1].date, tip, mixCommit: mixCommit || tip, dirty, why }));
        base = propsNow;
      }
    }
    if (base) {
      const rel = (a, b) => (a === b ? 0 : Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b) || 1));
      const bandWorst = Math.max(...(base.bandsDb || []).map((v, i) => Math.abs(v - f.bandsDb[i])));
      // TWO TESTS, BECAUSE THEY MEASURE DIFFERENT THINGS. Within one session two exports are stable to 0.0001 dB in
      // the band energies and identical in peak to six decimals (measured 2026-12-16); across sessions the same file
      // has been seen at peak 0.887878, 0.88876 and 0.89124, up to 0.03 dB apart, which is a thousand times the float
      // rounding and is not yet explained. So: a tight within-run comparison, and a recorded-baseline comparison whose
      // tolerance is the session-to-session spread rather than a number chosen for comfort.
      const b2 = JSON.parse(await page.ev(`(async () => {
        const before = (window.__blobs || []).length;
        document.getElementById('downloadBox').open = true;
        document.getElementById('wav').click();
        for (let i = 0; i < 200; i++) { const st = document.getElementById('status').textContent;
          if (/Rendered/.test(st) && (window.__blobs || []).length > before) break; await new Promise(r => setTimeout(r, 100)); }
        await new Promise(r => setTimeout(r, 200));
        const b = (window.__blobs || []).slice(-1)[0];
        const buf = await b.arrayBuffer(); const dv = new DataView(buf);
        const channels = dv.getUint16(22, true), rate = dv.getUint32(24, true), bits = dv.getUint16(34, true);
        const frameBytes = channels * (bits / 8), n = (buf.byteLength - 44) / frameBytes;
        let peak = 0, sum = 0;
        for (let i = 0; i < n; i++) { const v = dv.getInt16(44 + i * frameBytes, true) / 32768; if (Math.abs(v) > peak) peak = Math.abs(v); sum += v * v; }
        return JSON.stringify({ peak: +peak.toFixed(6), rmsDb: +(20 * Math.log10(Math.sqrt(sum / n))).toFixed(4), frames: n });
      })()`));
      check(`${W}x${H}`, 'export', 'idle', 'transport and accordion WAV exports agree in the same run',
        rel(f.peak, b2.peak) <= 1e-4 && Math.abs(f.rmsDb - b2.rmsDb) <= 0.01 && f.frames === b2.frames,
        `peak ${f.peak} vs ${b2.peak} (rel ${rel(f.peak, b2.peak).toExponential(1)}), rms ${f.rmsDb} vs ${b2.rmsDb} dB, frames ${f.frames} vs ${b2.frames}`);
      // THE PEAK IS LOOSELY ASSERTED, NOT MERELY RECORDED, because a recorded value nobody checks cannot fail: a
      // regression that dropped the peak by 3 dB would pass. The bound is 1.5 dB, above the 0.9 dB session-to-session
      // spread measured here (peak 0.80368, 0.887878, 0.88876, 0.89124 at constant RMS), so it catches anything
      // material and never fails a healthy export.
      //
      // WHAT THAT SPREAD IS, MEASURED 2026-12-16: it is not a phase relationship, it is a different set of recorded
      // sample layers. The note-id hash that jitters velocity (js/app.js) is taken over a rendered element id that is
      // regenerated on every page load - measured, the same 16 notes carry ids v16auv0j/w1d9n9bt/... in one load and
      // m1dwquc2/n1pjlbbz/... in the next - so each note's velocity moves up to +-4 per cent per load, and
      // pickZone's `vel > .62` boundary then selects the loud or the soft recording. Measured: 6 of 16 notes switched
      // layer between two loads, and two exports across a reload agree in no more than 5 of 28 half-second blocks
      // (correlation 0.03-0.75 where they differ, energy +-1.9 dB). Within one page two exports agree in all 28.
      // THE BOUNDS WENT LOOSE AND CAME BACK, AND BOTH MOVES ARE RECORDED. 0.05 dB RMS was set from four sessions that
      // landed within 0.03 dB; it failed on the fifth (-17.36 against a recorded -17.45 on a healthy export) because the
      // velocity jitter above moved RMS up to 0.11 dB per load, and the bound went to 0.25 dB with peak at 1.5 dB to
      // cover a 0.9 dB spread. The stable velocity seed removes that: measured across six loads, every 0.5 s block
      // correlates 1.000000, block energy differs by 0.0000 dB, peak 0.890747 and RMS -17.4535 dB in all six, and the
      // control with ?stablevel=0 varies again (three loads, block correlation -0.024, block energy 5.15 dB apart). So
      // the bounds are back to 0.05 dB RMS and 0.1 dB peak: tight enough to catch a 3 dB regression, loose enough for
      // the float rounding that remains.
      const peakDb = (a, b) => 20 * Math.log10(Math.max(a, b) / Math.max(Math.min(a, b), 1e-9));
      check(`${W}x${H}`, 'export', 'idle', 'the delivered file matches its recorded duration and level',
        Math.abs(f.rmsDb - base.rmsDb) <= 0.05 && f.frames === base.frames && Math.abs(f.dur - base.dur) <= 1e-4 &&
        peakDb(f.peak, base.peak) <= 0.1,
        `rms ${f.rmsDb} vs ${base.rmsDb} dB, frames ${f.frames} vs ${base.frames}, duration ${f.dur} vs ${base.dur} s; ` +
        `peak ${f.peak} vs ${base.peak} (${peakDb(f.peak, base.peak).toFixed(3)} dB, bound 0.1), bands worst ${bandWorst.toFixed(3)} dB`);
    }
    // A PERFORMANCE NUMBER, NOT A CORRECTNESS ASSERTION. The old block asserted wall < 240 s on the 186 s render,
    // which is a wall clock a slower box fails - and a step that fails intermittently is a step that gets disabled.
    process.stderr.write('[gate] export ' + EXPORT_SCORE + ': ' + wall.toFixed(1) + ' s of wall for ' + reported +
      ' s of audio, ' + (reported ? (wall / reported).toFixed(2) : 'n/a') + ' s of render per second of audio\n');
    if (EXPORT_FULL) check(`${W}x${H}`, 'export', 'full', 'the full export finishes at all', reported != null && wall > 0,
      `${wall.toFixed(1)} s of wall for ${reported} s of audio`);
  }
  try { chrome.kill('SIGKILL'); } catch (e) {}
  await sleep(300); cdp.removeProfiles();
  lines.forEach(l => console.log(l));
  const total = lines.length;
  console.log(`\n${total - fails.length} of ${total} assertions passed`);
  // THE EXIT CODE CARRIES THE VERDICT ON ITS OWN: 1 is a failed assertion and nothing else, 2 is the environment
  // (a leaked browser from an earlier run, a port already held), 0 is clean. The reason is printed as the last line so
  // "97 of 97 assertions passed, exit 2" reads without opening the log.
  if (fails.length) {
    fails.forEach(f => console.error('FAILED: ' + f));
    console.error(`exit 1: ${fails.length} of ${total} assertions failed`);
    process.exit(1);
  }
  if (process.exitCode === 2) {
    console.error(`exit 2: ${total} of ${total} assertions passed, the environment failed - see the [cdp] line above`);
    process.exit(2);
  }
  console.log(`exit 0: ${total} of ${total} assertions passed, environment clean`);
  process.exit(0);
})();
