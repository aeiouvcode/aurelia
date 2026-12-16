'use strict';
(() => {
const $ = id => document.getElementById(id);
const LIB = [
  {id:'lacrimosa', file:'scores/lacrimosa.musicxml', title:'Lacrimosa', by:'Mozart · Süssmayr',
   note:'Choir and orchestra · 30 bars · written for Aurelia',
   caption:'Vocal score: voices over a violin-and-cello reduction (Red.)',
   captionFull:'Full score: every part as written, choir and orchestra.'},
  {id:'swan-lake', file:'scores/swan-lake.musicxml', title:'Swan Lake', by:'Tchaikovsky',
   note:'Act II Scene · theme section draft', caption:'Orchestra reduction'},
  {id:'ode', file:'scores/ode-to-joy.musicxml', title:'Ode to Joy', by:'Beethoven', note:'Theme from the Ninth, arranged for winds and strings'},
  {id:'prelude', file:'scores/prelude-c.musicxml', title:'Prelude in C', by:'J. S. Bach', note:'BWV 846 · piano'},
  // THE SHORT CASE, IN THE LIBRARY ON PURPOSE. The card clamp (height auto, max of the room) cannot be seen on a score
  // that fills the card, and every other score here fills it. Four bars is the case the clamp exists for.
  {id:'four-bar', file:'scores/four-bar.musicxml', title:'Four bars', by:'Aurelia', hidden: true,
   note:'Four bars · the short-score case', caption:'Four bars of one line, for the card clamp'}
];
let tk = null, source = null, sourceKind = 'musicxml', partsXml = [], view = 'vocal', keepOrder = [];
let events = [], parts = [], endSec = 0, dmap = [], dptr = 0, lit = new Set(), raf = 0, lastMeasure = null, seeking = false, loadGen = 0;
// Short names come from the written score. Note identity is separate from labels and display order.
let abbrByName = new Map(), sourceStaffByNote = new Map(), mixerStaffLinks = new Map(), selectedMixerStaff = null;
// A stale-asset warning must not be wiped by the next progress message, so it is sticky: once set, it
// replaces whatever a caller tries to write over it (docs/EVIDENCE.md).
let staleMsg = '';
const status = (t, err) => { const s = $('status'); if (staleMsg && !err) t = staleMsg; s.textContent = t || ''; s.classList.toggle('err', !!err || !!staleMsg); };
const fmt = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
const isPhone = () => window.innerWidth < 720;

// ---------- boot ----------
function bootVerovio() {
  return new Promise((res, rej) => {
    if (!window.verovio) return rej(new Error('engraver missing'));
    // The wasm runtime may already be up (cached) before we get here, and this build exposes no ready flag,
    // so try the toolkit directly, then fall back to the init hook plus a short poll.
    let done = false;
    const attempt = () => { if (done) return true; try { tk = new verovio.toolkit(); done = true; res(); return true; } catch (e) { return false; } };
    if (attempt()) return;
    const prev = verovio.module.onRuntimeInitialized;
    verovio.module.onRuntimeInitialized = () => { prev && prev(); attempt(); };
    let tries = 0; const iv = setInterval(() => { if (attempt() || ++tries > 300) { clearInterval(iv); if (!done) rej(new Error('engraver timeout')); } }, 100);
  });
}

// THE CHOIR AIR TILT'S HANDLE AND ITS EXPORT. The engine reads window.AURELIA_CHOIR_AIR_TILT once per voice, so the
// control writes that flag, the readout shows it, the document carries it as a data attribute, and the exported file is
// NAMED with it when it is not the shipped 0 dB. Without the last one the setting would still be invisible to anything
// outside the page, which is the gap this exists to close. Module scope, because the Aurelia object below is built
// outside the init closure and must be able to set it.
function setAirTilt(v) {
  const db = Math.max(-30, Math.min(0, Math.round(+v || 0)));
  window.AURELIA_CHOIR_AIR_TILT = db;
  document.documentElement.dataset.choirAirTilt = String(db);
  const out = $('airtiltval'); if (out) out.textContent = `${db} dB`;
  const sl = $('airtilt'); if (sl && +sl.value !== db) sl.value = db;
  return db;
}
function wireAirTilt() {
  const sl = $('airtilt'); if (!sl) return;
  sl.addEventListener('input', e => setAirTilt(e.target.value));
  setAirTilt(0);
}

// ---------- score parsing ----------
function levelOf(txt) {
  const t = (txt || '').trim().toLowerCase();
  return ({ppp:.22,pp:.3,p:.42,mp:.54,mf:.66,f:.82,ff:.94,fff:1})[t];
}
function extract() {
  const mei = new DOMParser().parseFromString(tk.getMEI(), 'application/xml');
  const xid = el => el.getAttribute('xml:id');
  // staves and their instruments
  const staffInfo = {};
  mei.querySelectorAll('staffDef').forEach(sd => {
    const n = sd.getAttribute('n');
    let label = sd.getAttribute('label') || (sd.querySelector('label') || {}).textContent || '';
    if (!label) { const g = sd.parentElement; label = g && (g.getAttribute('label') || ((g.querySelector(':scope > label') || {}).textContent)) || ''; }
    if (!staffInfo[n]) staffInfo[n] = {n, label: label.trim() || `Staff ${n}`, abbr: (sd.getAttribute('label.abbr') || '').trim()};
  });
  const staffN = Object.keys(staffInfo);

  const choirOrder = {S:-.24, A:-.08, T:.08, B:.24};
  let vi = 0;
  parts = staffN.map(n => {
    const s = staffInfo[n], inst = Engine.instrumentFor(s.label);
    let pan = 0;
    if (inst.choir) pan = choirOrder[inst.choir];
    else if (inst.sets[0] === 'violins') pan = vi++ ? -.18 : -.42;
    else pan = ({violas:.18, cellos:.32, basses:.42, clarinet:-.1, flute:-.05, oboe:.05, bassoon:.12, horn:-.25, trumpet:.22, trombone:.3, timpani:.35, organ:0, piano:0})[inst.sets[0]] || 0;
    return {n, label: s.label, abbr: s.abbr || abbrByName.get(s.label) || '', ...inst, pan, level: 1};
  });
  rememberMixerNoteSources(mei);
  const partOf = {}; parts.forEach(p => partOf[p.n] = p);
  // notes -> staff, syllable, tie flags
  const noteInfo = {};
  mei.querySelectorAll('note').forEach(nt => {
    const st = nt.closest('staff'); const syl = nt.querySelector('syl');
    const nm = nt.closest('measure');
    noteInfo[xid(nt)] = {staff: st && st.getAttribute('n'), syl: syl ? syl.textContent : null, tie: nt.getAttribute('tie'), m: nm && nm.getAttribute('n')};
  });
  const tieNext = {}, tiedEnd = new Set();
  mei.querySelectorAll('tie').forEach(t => { const a = (t.getAttribute('startid') || '').slice(1), b = (t.getAttribute('endid') || '').slice(1); if (a && b) { tieNext[a] = b; tiedEnd.add(b); } });
  // meter
  const sd = mei.querySelector('scoreDef'); const ms = mei.querySelector('meterSig');
  const mCount = +(sd && sd.getAttribute('meter.count') || ms && ms.getAttribute('count') || 4);
  // timemap
  const tm = tk.renderToTimemap({includeMeasures: true});
  const mStart = {}, mOrder = [];
  tm.forEach(e => { if (e.measureOn) { mStart[e.measureOn] = e.tstamp; mOrder.push(e.measureOn); } });
  let lastT = tm.length ? tm[tm.length - 1].tstamp : 0;
  const mDur = {}; mOrder.forEach((m, i) => mDur[m] = (i + 1 < mOrder.length ? mStart[mOrder[i + 1]] : lastT) - mStart[m]);
  // dynamics curves per staff
  const curves = {}; const add = (staffs, pt) => (staffs || '').split(/\s+/).filter(Boolean).forEach(s => (curves[s] = curves[s] || []).push(pt));
  const when = el => { const m = el.closest('measure'); const id = m && xid(m); if (!id || !(id in mStart)) return null; const ts = +(el.getAttribute('tstamp') || 1); return (mStart[id] + (ts - 1) / mCount * mDur[id]) / 1000; };
  mei.querySelectorAll('dynam').forEach(d => { const v = levelOf(d.textContent) ?? (d.getAttribute('val') ? +d.getAttribute('val') / 127 : null); const t = when(d); if (v != null && t != null) add(d.getAttribute('staff'), {t, v}); });
  mei.querySelectorAll('dir, hairpin').forEach(d => {
    const txt = (d.textContent || '').toLowerCase(), form = d.getAttribute('form');
    const dir = form === 'cres' || /cresc/.test(txt) ? 1 : form === 'dim' || /dim|decresc/.test(txt) ? -1 : 0;
    const t = when(d); if (dir && t != null) add(d.getAttribute('staff'), {t, ramp: dir});
  });
  Object.values(curves).forEach(c => c.sort((a, b) => a.t - b.t));
  const levelAt = (staff, t) => {
    const c = curves[staff]; if (!c) return .62;
    let v = .62, ramp = 0, rt = 0;
    for (let i = 0; i < c.length && c[i].t <= t + 1e-4; i++) { if (c[i].ramp) { ramp = c[i].ramp; rt = c[i].t; } else { v = c[i].v; ramp = 0; } }
    if (ramp) { const nx = c.find(p => p.t > t && p.v != null); const target = nx ? nx.v : Math.min(1, Math.max(.2, v + ramp * .25)); const span = nx ? nx.t - rt : 6; v = v + (target - v) * Math.min(1, (t - rt) / span); }
    return v;
  };
  // events
  events = [];
  tm.forEach(e => (e.on || []).forEach(id => {
    const info = noteInfo[id]; if (!info || tiedEnd.has(id) || info.tie === 'm' || info.tie === 't') return;
    const mv = tk.getMIDIValuesForElement(id); if (!mv || mv.pitch == null) return;
    let dur = mv.duration, cur = id, guard = 0;
    while (tieNext[cur] && guard++ < 16) { cur = tieNext[cur]; const m2 = tk.getMIDIValuesForElement(cur); if (m2) dur = m2.time + m2.duration - mv.time; }
    const p = partOf[info.staff]; if (!p) return;
    const t = mv.time / 1000;
    // THE VELOCITY JITTER IS SEEDED FROM THE NOTE, NOT FROM THE RENDERED ELEMENT. It used to hash `id`, the id the
    // renderer allocates, with a comment claiming that was "pure, so the same score draws the same velocity in every
    // session". Measured 2026-12-16: it is not pure, because the renderer's ids are regenerated on every page load -
    // the same 16 notes of four-bar carry v16auv0j/w1d9n9bt/xgyf46z in one load and m1dwquc2/n1pjlbbz/oxmryop in the
    // next - so u was uniform random per load, every note's velocity moved up to +-4 per cent per load, and
    // pickZone's `vel > .62` layer boundary turned that into a different recorded sample: 6 of 16 notes switched
    // layer between two loads, up to 1.0 apart in level, which is why two exports across a reload agreed in no more
    // than 5 of 28 half-second blocks. The identity used now is the note's own: staff, measure, onset and pitch.
    // PREDICTION, recorded before the run that tests it: with this seed, seven loads of four-bar export the same take
    // to the precision two exports of one page already reach (peak 1e-4 relative, RMS 0.01 dB, every 0.5 s block
    // correlation 1.00000); if any block lands below 0.999 the mechanism above is not the whole story.
    // `?stablevel=0` or window.AURELIA_STABLE_VEL === false restores the old id-hashed behaviour for comparison.
    const stableVel = !(window.AURELIA_STABLE_VEL === false || /[?&]stablevel=0\b/.test(location.search));
    const vKey = stableVel ? (info.staff + '|' + info.m + '|' + t.toFixed(4) + '|' + mv.pitch) : id;
    const h = [...vKey].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7), u = (h >>> 0) / 4294967296;
    // _sid is the note's identity in the score, not its position in whatever array a caller renders.
    // render() seeds each note's detune, vibrato, onset and noise draws from it, so a filtered render
    // plays the same take as the full one (docs/EVIDENCE.md, "Stems do not add up").
    events.push({_sid: events.length, t, dur: Math.max(.05, dur / 1000), pitch: mv.pitch, staff: info.staff, part: p, syl: info.syl, choir: p.choir, m: info.m, vel: Math.min(1, levelAt(info.staff, t) * (.95 + u * .08))});
  }));
  // Repeats. The timemap holds each measure once, so with a repeat in the score the repeated measures
  // sound once and the second pass is silence - measured on the structural probe: 8 of 29 notes missing,
  // 4.35 s of silence at -43.8 dBFS where the timemap said there should be sound. Verovio's own expand
  // option does not duplicate the content (measured: 21 notes with expand 'always', the repeat simply
  // removed), so the play order is rebuilt here from the repeat barlines and the events of each repeated
  // measure are duplicated with their times shifted. Reads the MusicXML source, because the MEI carries
  // the measures once and its repeat marks are not preserved in a form the timemap exposes.
  const order = repeatOrder();
  if (order) {
    const nToId = {}; mei.querySelectorAll('measure').forEach(m => { const n = m.getAttribute('n'), id = xid(m); if (n != null && id) nToId[n] = id; });
    const out = []; let acc = 0;
    for (const n of order) {
      const id = nToId[n]; if (!id || !(id in mStart)) continue;
      const s0 = mStart[id] / 1000;
      for (const e of events) if (e.m === n) out.push({...e, t: acc + (e.t - s0)});
      acc += mDur[id] / 1000;
    }
    if (out.length) { events = out; lastT = acc * 1000; }
  }
  events.sort((a, b) => a.t - b.t);
  // choir vowels + legato
  const prevV = {}, last = {};
  for (const e of events) if (e.choir) {
    e.prevVowel = prevV[e.staff] || null;
    e.vowel = Engine.vowelOf(e.syl, e.prevVowel); prevV[e.staff] = e.vowel;
    const l = last[e.staff]; if (l && Math.abs(l.t + l.dur - e.t) < .03) { l.legato = true; e.fromVowel = l.vowel; } last[e.staff] = e;
  }
  endSec = events.reduce((m, e) => Math.max(m, e.t + e.dur), lastT / 1000);

}

// ---------- display ----------
// The measures in the order they are played, with backward repeats expanded to the nearest forward
// repeat. Returns null when the score has no repeat, so nothing is rebuilt for the common case.
// Covers plain repeats. First and second endings, da capo and dal segno are NOT handled: a score using
// them comes back with `order` equal to the written order, which is the same silent failure this
// function exists to fix, so they are listed as known limits in docs/CANARIES.md.
function repeatOrder() {
  if (sourceKind !== 'musicxml' || typeof source !== 'string') return null;
  const d = new DOMParser().parseFromString(source, 'application/xml');
  const part = d.querySelector('part'); if (!part) return null;
  const ms = [];
  [...part.children].forEach(m => {
    if (m.tagName !== 'measure') return;
    let fwd = false, bwd = false, fine = false, dc = false, segno = false, ds = false, coda = false, tocoda = false, times = 2; const ends = new Set();
    m.querySelectorAll('barline').forEach(b => {
      const r = b.querySelector('repeat');
      if (r) {
        if (r.getAttribute('direction') === 'forward') fwd = true;
        else { bwd = true; const t = parseInt(r.getAttribute('times'), 10); if (t > 1) times = Math.min(t, 16); }
      }
      const e = b.querySelector('ending');
      if (e) (e.getAttribute('number') || '').split(/[,\s]+/).filter(Boolean).forEach(x => ends.add(+x));
    });
    m.querySelectorAll('sound').forEach(sd => {
      if (sd.getAttribute('dacapo') === 'yes') dc = true;
      if (sd.getAttribute('fine') === 'yes') fine = true;
      if (sd.getAttribute('segno') != null) segno = true;
      if (sd.getAttribute('dalsegno') != null) ds = true;
      if (sd.getAttribute('coda') != null) coda = true;
      if (sd.getAttribute('tocoda') != null) tocoda = true;
    });
    if (m.querySelector('segno')) segno = true;
    if (m.querySelector('coda')) coda = true;
    const words = [...m.querySelectorAll('words')].map(w => (w.textContent || '').trim());
    if (words.some(w => /^D\.?\s*C\.?\b/i.test(w))) dc = true;
    if (words.some(w => /^fine\b/i.test(w))) fine = true;
    if (words.some(w => /^(D\.?\s*S\.?|dal\s+segno)/i.test(w))) ds = true;
    if (words.some(w => /^to\s+coda/i.test(w))) tocoda = true;
    ms.push({n: m.getAttribute('number'), fwd, bwd, fine, dc, segno, ds, coda, tocoda, times, ends: [...ends]});
  });
  if (!ms.some(m => m.bwd) && !ms.some(m => m.dc) && !ms.some(m => m.ds) && !ms.some(m => m.tocoda)) return null;
  // The jump target is a marked measure, not a constant. The Fine is the same kind of thing - a mark on a
  // measure rather than a position the walk counts - so both are found here once, from the same array, and
  // the walk asks the same question of both: which measures carry a mark.
  const segnoAt = ms.findIndex(m => m.segno);
  const codaAt = ms.findIndex(m => m.coda);
  // The play order, as a walk with three kinds of state, because they are three different things:
  //   pass     - which time round the repeat section we are, so a measure with an ending number sounds
  //              only on the passes that number names;
  //   dc       - whether the da capo has been taken;
  //   fine     - a stop that applies ONLY on the pass after the da capo. A Fine that stops the first pass
  //              is the classic bug and it is the one a musician hears immediately, so the stop is gated
  //              on dc rather than on the Fine's position.
  // Covers plain repeats, first and second endings, and D.C. al Fine. NOT covered: dal segno (the jump
  // target is always the beginning), a repeat count above two, and repeats crossing a movement boundary.
  const order = [];
  let i = 0, pass = 1, guard = 0, jumped = false, dc = false, ds = false, noRep = false, codaDone = false;
  while (i < ms.length && guard++ < 20000) {
    const m = ms[i];
    if (m.fwd && !jumped) pass = 1;
    jumped = false;
    if (m.ends.length && !m.ends.includes(pass)) { i++; continue; }
    order.push(m.n);
    if ((dc || ds) && m.fine) break;
    // To Coda is a jump gated on the same flag the Fine is: inert until the da capo has been taken, and
    // the Coda is a marked measure looked up exactly as the Segno is. Measured before the fix: 36 notes
    // against 28, the return pass running straight past the To Coda and through the Coda measure.
    if (dc && m.tocoda && !codaDone && codaAt >= 0) { codaDone = true; i = codaAt; jumped = true; continue; }
    // A backward repeat is played `times` times, not twice: the pass counter is compared against the
    // attribute rather than against the literal 1. Measured on gen_repeat_times: times="3" played twice
    // (24 notes against 36) until this compared the counter instead of the constant.
    if (m.bwd && pass < (m.times || 2) && !noRep) {
      let j = i; while (j > 0 && !ms[j].fwd) j--;
      pass = pass + 1; i = j; jumped = true; continue;
    }
    // A da capo pass does not observe repeats - measured on the repeat-then-dc probe, where taking them
    // again made the piece 4 measures and 13.333 s long. noRep carries that from the jump.
    // The return pass does not take repeats, and the pass that does not take repeats is the pass that
    // reads the second ending. Measured on dc-second-ending: with the pass reset to 1 the walk took the
    // first ending again, skipped the second ending, never met the Fine and ran on into the next measure,
    // which is the order the prediction at 1e66db5 named in advance.
    if (m.dc && !dc) { dc = true; noRep = true; pass = 2; i = 0; jumped = true; continue; }
    // Dal segno: the same restart as a da capo with the target taken from the mark instead of 0.
    if (m.ds && !ds && segnoAt >= 0) { ds = true; noRep = true; pass = 2; i = segnoAt; jumped = true; continue; }
    i++;
  }
  return order;
}
function listPartsXml(xml) {
  const d = new DOMParser().parseFromString(xml, 'application/xml');
  return [...d.querySelectorAll('part-list > score-part')].map(sp => ({id: sp.getAttribute('id'), name: (sp.querySelector('part-name') || {}).textContent || sp.getAttribute('id'),
    abbr: ((sp.querySelector('part-abbreviation') || {}).textContent || '').trim()}));
}
// Preserve authored IDs. For a MusicXML score with duplicate names, fill missing note IDs both the
// playback and display imports can carry through Verovio. Never rebuild correspondence from names,
// staff position after reordering, or Verovio's generated IDs (which can change between imports).
function addMixerNoteIds(xml) {
  const d = new DOMParser().parseFromString(xml, 'application/xml');
  const used = new Set([...d.querySelectorAll('[id]')].map(e => e.getAttribute('id')));
  let seq = 0;
  for (const n of d.querySelectorAll('note:not([id])')) {
    let id;
    do { id = `aurelia-mix-note-${++seq}`; } while (used.has(id));
    used.add(id);
    n.setAttribute('id', id);
  }
  return new XMLSerializer().serializeToString(d);
}
function collidingParts() {
  const named = new Map(), collisions = new Map();
  for (const p of parts) {
    if (!named.has(p.label)) named.set(p.label, []);
    named.get(p.label).push(p.n);
  }
  for (const group of named.values()) if (group.length > 1) {
    group.forEach((n, i) => collisions.set(n, { short: `${i+1}/${group.length}`,
      words: group.length === 2 ? (i === 0 ? 'upper staff' : 'lower staff') : `staff ${i+1} of ${group.length}` }));
  }
  return collisions;
}
function rememberMixerNoteSources(mei) {
  sourceStaffByNote.clear();
  if (!collidingParts().size) return;
  const repeated = new Set();
  for (const note of mei.querySelectorAll('staff note')) {
    const id = note.getAttribute('xml:id'), n = note.closest('staff').getAttribute('n');
    if (!id || !n) continue;
    if (sourceStaffByNote.has(id)) repeated.add(id);
    sourceStaffByNote.set(id, n);
  }
  for (const id of repeated) sourceStaffByNote.delete(id);
}
function linkMixerStaffs(box) {
  mixerStaffLinks.clear();
  if (!sourceStaffByNote.size) return;
  const collisions = collidingParts();
  const mei = new DOMParser().parseFromString(tk.getMEI(), 'application/xml');
  const byDisplayStaff = new Map(), displayById = new Map(), used = new Map();
  for (const staff of mei.querySelectorAll('measure > staff')) {
    const displayN = staff.getAttribute('n'), id = staff.getAttribute('xml:id');
    if (!displayN) continue;
    if (id) displayById.set(id, displayN);
    if (!byDisplayStaff.has(displayN)) byDisplayStaff.set(displayN, { owners:new Set(), unknown:false });
    const ref = byDisplayStaff.get(displayN);
    for (const note of staff.querySelectorAll('note')) {
      const origin = sourceStaffByNote.get(note.getAttribute('xml:id'));
      if (origin) ref.owners.add(origin); else ref.unknown = true;
    }
  }
  // No exact match for a combined or omitted staff, or for a staff the renderer cannot identify.
  for (const ref of byDisplayStaff.values()) for (const owner of ref.owners) used.set(owner, (used.get(owner) || 0) + 1);
  for (const drawn of box.querySelectorAll('g.staff')) {
    const ref = byDisplayStaff.get(displayById.get(drawn.id));
    if (!ref || ref.unknown || ref.owners.size !== 1) continue;
    const [n] = ref.owners;
    if (!collisions.has(n) || used.get(n) !== 1) continue;
    drawn.dataset.mixStaff = n;
    // A staff is five 1 px rules, so the painted area a thumb can hit is almost none of the staff. A transparent
    // rectangle over the staff's own box is the hit area, and it is a rect rather than `pointer-events:bounding-box`
    // because Safari does not implement that value: there the property is dropped and the whole affordance goes with
    // it. The rect is painted first, so a note under the pointer still wins the hit and still seeks.
    const bb = drawn.getBBox();
    const hit = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    hit.setAttribute('class', 'mix-staff-hit');
    hit.setAttribute('x', bb.x); hit.setAttribute('y', bb.y);
    hit.setAttribute('width', bb.width); hit.setAttribute('height', bb.height);
    // AN INLINE STYLE, NOT A CLASS RULE AND NOT A PRESENTATION ATTRIBUTE. Verovio injects its own stylesheet
    // carrying `#id ellipse, path, polygon, polyline, rect { stroke: currentcolor }`, specificity (1,0,1), which
    // beats any class rule however specific, and a presentation attribute loses to every CSS rule there is. So the
    // attribute stroke="none" measured rgb(34,30,26) at 1 px and the class rule did too: the rect drew a faint ink
    // box around the selected staff, invisible to the DOM and obvious in a frame. A style attribute beats an ID
    // selector. Measured on the fixed tree: computed stroke none, and removing all four rects changes 0 pixels.
    // vector-effect is stated rather than inherited: it computes to `none` today, and the next person should not
    // have to establish that before deciding whether a stroke on this rect scales with the card.
    hit.setAttribute('style', 'fill:transparent;stroke:none;vector-effect:none');
    drawn.insertBefore(hit, drawn.firstChild);
    if (!mixerStaffLinks.has(n)) mixerStaffLinks.set(n, []);
    mixerStaffLinks.get(n).push(drawn);
  }
  selectMixerStaff(selectedMixerStaff);
}
function selectMixerStaff(n) {
  for (const el of $('score').querySelectorAll('.mix-staff-selected')) el.classList.remove('mix-staff-selected');
  for (const el of $('mixer').querySelectorAll('.mix-row-selected')) el.classList.remove('mix-row-selected');
  selectedMixerStaff = n;
  for (const el of mixerStaffLinks.get(n) || []) el.classList.add('mix-staff-selected');
  const row = [...$('mixer').children].find(el => el.dataset.mixStaff === n);
  if (row) row.classList.add('mix-row-selected');
  return row;
}
function viewXml() {
  if (sourceKind !== 'musicxml') return source;
  const keep = new Set();
  let red = null;
  if (view === 'full') {
    // the full score keeps every part, but it still needs the printed staff order and the family
    // brackets, so it goes through the same path instead of being returned untouched
    partsXml.forEach(p => keep.add(p.id));
  } else {
    const voc = partsXml.filter(p => Engine.instrumentFor(p.name).choir);
    if (!voc.length) return source;
    voc.forEach(p => keep.add(p.id));
    const v1 = partsXml.find(p => /violin|violino/i.test(p.name)); if (v1) keep.add(v1.id);
    const bass = [...partsXml].reverse().find(p => /cello|contrab|basso(?!\w)|continuo|bass(?!oon)/i.test(p.name) && !Engine.instrumentFor(p.name).choir); if (bass) keep.add(bass.id);
    if (v1 && bass) red = { top: v1.id, bottom: bass.id };
  }
  const d = new DOMParser().parseFromString(source, 'application/xml');
  // A tempo mark lives in ONE part's measures, and the display sort moves that part down the page,
  // which is why "Larghetto" ended up above the third staff. So the mark is captured here by measure
  // number, before any part is dropped, and placed on whatever staff is first after the sort.
  const tempos = new Map();
  d.querySelectorAll('score-partwise > part > measure').forEach(m => {
    const dir = [...m.querySelectorAll(':scope > direction')].find(x => x.querySelector('sound[tempo], metronome'));
    if (dir && !tempos.has(m.getAttribute('number'))) tempos.set(m.getAttribute('number'), dir.cloneNode(true));
  });
  d.querySelectorAll('part-list > score-part, score-partwise > part').forEach(el => { if (!keep.has(el.getAttribute('id'))) el.remove(); });
  // Groups are classified from the FULL part names, so this must run before the abbreviations below
  // replace them: measured, classifying after the rewrite put the first violin inside the choir
  // bracket, because "Vl. I" matches none of the instrument patterns while "S." does
  // (docs/EVIDENCE.md).
  d.querySelectorAll('part-list > part-group').forEach(el => el.remove());
  // The full score takes the printed order and the family brackets. The vocal view takes the reduction
  // order: the choir first, then the pair the singer reads under it, bracketed together and named
  // Reduction. That reorder was dropped once because it lost staves from four of the 29 systems at one
  // bar a line (docs/EVIDENCE.md); at two bars a line it keeps 6 staves per bar in every system, which
  // tools/measure/engraving-phone.js prints. It also needs spaceTiers() to open its tier gap below the
  // choir instead of above it, which is why that function no longer refuses a choir-first order.
  sortForDisplay(d, keep, red);
  addGroups(d, keep, red);
  if (red) {
    // Both names: the phone layout rewrites part-name from part-abbreviation after this point, so
    // setting only part-name left the pair labelled "Vl. I" on the page.
    const top = [...d.querySelectorAll('part-list > score-part')].find(sp => sp.getAttribute('id') === red.top);
    if (top) {
      const nm = top.querySelector('part-name'); if (nm) nm.textContent = 'Reduction';
      const ab = top.querySelector('part-abbreviation'); if (ab) ab.textContent = 'Red.';
    }
  }
  placeTempo(d, tempos);
  keepOrder = [...d.querySelectorAll('part-list > score-part')].map(sp => sp.getAttribute('id'));
  if (isPhone()) d.querySelectorAll('part-list > part-score, part-list > score-part').forEach(sp => { const ab = sp.querySelector('part-abbreviation'), nm = sp.querySelector('part-name'); if (ab && nm && ab.textContent.trim()) nm.textContent = ab.textContent; });
  return new XMLSerializer().serializeToString(d);
}

// A system is a system because its staves are bracketed and spaced as one object. The score has no
// part-groups, and this function used to delete any that existed, so the staves came out as six
// independent rows with nothing saying they belong together - measured at 390 CSS px: zero bracket
// elements against 180 staves (docs/EVIDENCE.md). Groups are inserted here, from the instruments the
// app already classifies, rather than hand-written into the score.
// The printed order of a Mozart-era orchestral-choral score, read off the Breitkopf & Hartel full
// score: basset horns, bassoons, trumpets, trombones, timpani, the strings, the choir, then the
// continuo. The Tromboni position is the one thing no page in that edition settles - Dies irae and
// Sanctus print them colla parte beside the choir, Domine Jesu prints them in the orchestral block
// after the fagotti, and no movement prints trombones together with trombe and timpani - so their
// place among the brass follows the standard grouping rather than a reading (docs/EVIDENCE.md).
const FAM_RANK = { winds: 0, brass: 1, perc: 2, strings: 3, choir: 4, cont: 5, other: 6 };
function partFamily(name) {
  const n = String(name || '');
  if (Engine.instrumentFor(n).choir) return 'choir';
  if (/timpan|timp\b/i.test(n)) return 'perc';
  if (/tromb/i.test(n)) return 'brass';
  if (/tromba|trombe|trumpet|tpt/i.test(n)) return 'brass';
  if (/basset|fagott|bassoon|flaut|flauto|oboe|clarinet|picc/i.test(n)) return 'winds';
  if (/corno|corni|horn/i.test(n)) return 'brass';
  if (/violin|violino|viola/i.test(n)) return 'strings';
  if (/cello|violonc|contrab|contrabb|basso|continuo/i.test(n)) return 'cont';
  return 'other';
}
// Rendering-only order: the parts are reordered in the copy that gets engraved, never in the source,
// because the staff ids key the level table, the anchors and every measured curve (docs/EVIDENCE.md).
function sortForDisplay(d, keep, red) {
  const list = d.querySelector('part-list');
  if (!list) return;
  const sps = [...list.querySelectorAll(':scope > score-part')].filter(sp => keep.has(sp.getAttribute('id')));
  if (sps.length < 2) return;
  const nameOf = id => { const sp = sps.find(p => p.getAttribute('id') === id); return sp ? ((sp.querySelector('part-name') || {}).textContent || '') : ''; };
  const rank = id => (red && id === red.top) ? FAM_RANK.cont : FAM_RANK[partFamily(nameOf(id))];
  const order = sps.map((sp, i) => ({ id: sp.getAttribute('id'), r: rank(sp.getAttribute('id')), i }))
    .sort((a, b) => a.r - b.r || a.i - b.i).map(o => o.id);
  const pos = new Map(order.map((id, i) => [id, i]));
  [...d.querySelectorAll('score-partwise > part')]
    .sort((a, b) => (pos.get(a.getAttribute('id')) ?? 99) - (pos.get(b.getAttribute('id')) ?? 99))
    .forEach(p => p.parentNode.appendChild(p));
  const byId = new Map(sps.map(sp => [sp.getAttribute('id'), sp]));
  const others = [...list.children].filter(el => el.tagName !== 'score-part');
  const frag = d.createDocumentFragment();
  order.forEach(id => frag.appendChild(byId.get(id)));
  others.forEach(el => frag.appendChild(el));
  list.innerHTML = '';
  list.appendChild(frag);
}
// A vocal score shows one accompaniment object under the choir, drawn with a brace because a brace
// joins staves one player reads together (a bracket joins a section of like instruments). The pair
// here is the outer-voice reduction the view already builds - highest and lowest line, not a real
// keyboard reduction - so it is labelled Reduction and not piano reduction (docs/EVIDENCE.md).
function labelReduction(d, red) {
  const list = d.querySelector('part-list');
  if (!list) return;
  [...list.querySelectorAll(':scope > score-part')].forEach(sp => {
    const id = sp.getAttribute('id');
    if (id !== red.top && id !== red.bottom) return;
    sp.querySelectorAll('part-abbreviation').forEach(el => el.remove());
    const nm = sp.querySelector('part-name');
    if (nm) nm.textContent = id === red.top ? 'Reduction' : '';
  });
}
function placeTempo(d, tempos) {
  const parts = [...d.querySelectorAll('score-partwise > part')];
  const first = parts[0];
  if (!first || !tempos.size) return;
  [...first.querySelectorAll(':scope > measure')].forEach(m => {
    const t = tempos.get(m.getAttribute('number'));
    if (t && !m.querySelector('sound[tempo], metronome')) m.insertBefore(t.cloneNode(true), m.firstChild);
  });
  // the mark now sits on the first staff, so the part it came from must not keep its own copy
  parts.slice(1).forEach(p => p.querySelectorAll(':scope > measure > direction').forEach(dir => {
    if (dir.querySelector('sound[tempo], metronome')) dir.remove();
  }));
}
function addGroups(d, keep, red) {
  const list = d.querySelector('part-list');
  if (!list) return;
  const parts = [...list.querySelectorAll(':scope > score-part')].filter(sp => keep.has(sp.getAttribute('id')));
  if (parts.length < 2) return;
  const fam = id => {
    if (red && id === red.top) return 'cont';
    const sp = parts.find(p => p.getAttribute('id') === id);
    return partFamily(sp ? ((sp.querySelector('part-name') || {}).textContent || '') : '');
  };
  let n = 0;
  for (let i = 0; i < parts.length;) {
    const k = fam(parts[i].getAttribute('id'));
    let j = i; while (j + 1 < parts.length && fam(parts[j + 1].getAttribute('id')) === k) j++;
    if (j > i) {
      const pair = red && j - i === 1 && fam(parts[i].getAttribute('id')) === 'cont';
      n++;
      const start = d.createElement('part-group');
      start.setAttribute('type', 'start'); start.setAttribute('number', String(n));
      // A brace is the right symbol for two staves one player reads together, but Verovio drops
      // staves from four of the 29 systems when the reduction pair is braced in the sorted order
      // (docs/EVIDENCE.md), so the pair is bracketed until that is fixed.
      const sym = d.createElement('group-symbol'); sym.textContent = 'bracket'; start.appendChild(sym);
      const bl = d.createElement('group-barline'); bl.textContent = 'yes'; start.appendChild(bl);
      list.insertBefore(start, parts[i]);
      const stop = d.createElement('part-group');
      stop.setAttribute('type', 'stop'); stop.setAttribute('number', String(n));
      parts[j].insertAdjacentElement('afterend', stop);
    }
    i = j + 1;
  }
}
// test hook: the engraving is measured from outside, so the toolkit and the view pipeline are
// reachable without driving the UI. Read-only; nothing in the app uses it.
window.AURELIA_APP = { get tk() { return tk; }, get view() { return view; }, get sourceKind() { return sourceKind; }, renderScore: () => renderScore(), viewXml: () => viewXml(), isPhone: () => isPhone() };


// Two-tier spacing: Verovio spaces every staff evenly, so the choir reads as part of the string block.
// The gap is inserted after the render, and three things make it correct or wrong:
//   - ATTACHMENT: dynamics and the tempo are siblings of the staff groups inside g.measure, so they are
//     moved with their own staff or the notes move and the marks stay behind;
//   - UNITS: a translate() inside the SVG is in user units, and one staff space is 180 units against
//     5.96 CSS px at phone scale, so a shift written in px has to be converted (docs/EVIDENCE.md);
//   - REFUSAL: an early return here is indistinguishable from success, so every bail records why and a
//     pass that moves nothing throws instead of returning quietly.
function choirStaffRange(svg) {
  const meas = svg.querySelector('g.system > g.measure');
  if (!meas) return { why: 'no g.measure in the first system' };
  const n = meas.querySelectorAll(':scope > g.staff').length;
  const ids = [...keepOrder];
  if (!ids.length) return { why: 'no engraved part order' };
  if (n !== ids.length) return { why: `staves ${n} != parts ${ids.length}` };
  const fams = ids.map(id => { const p = partsXml.find(x => x.id === id); return p ? partFamily(p.name) : 'other'; });
  const first = fams.indexOf('choir');
  if (first < 0) return { why: 'no choir staff in the engraved order' };
  let last = first; while (last + 1 < fams.length && fams[last + 1] === 'choir') last++;
  // The reduction order puts the choir first, with the pair the singer reads below it. There is no space
  // to open above the choir in that order; the gap belongs between the choir block and what follows, and
  // `below` says so rather than refusing the order outright (which is what threw "Aurelia could not start
  // in this browser" on the reorder build).
  return { first, last, fams, below: first < 1 };
}
function spaceTiers() {
  const UP_PX = 21, DOWN_PX = 12;
  const svg = document.querySelector('#score svg');
  if (!svg) throw new Error('spaceTiers: no score svg');
  if (!isPhone()) return;                       // desktop keeps Verovio's uniform spacing
  if (view !== 'vocal') return;                 // the full score's brackets are positioned by Verovio itself
  const r = choirStaffRange(svg);
  if (r.why) throw new Error('spaceTiers: ' + r.why);
  const firstStaff = svg.querySelector('g.system > g.measure > g.staff');
  const u = firstStaff.getBBox().height / firstStaff.getBoundingClientRect().height;   // user units per CSS px
  if (!isFinite(u) || u <= 0) throw new Error('spaceTiers: bad unit factor ' + u);
  const dyFor = k => (r.below ? (k > r.last ? UP_PX + DOWN_PX : 0) : (k >= r.first ? UP_PX + (k > r.last ? DOWN_PX : 0) : 0)) * u;
  const total = (UP_PX + DOWN_PX) * u;
  let shift = 0, moved = 0;
  [...svg.querySelectorAll('g.system')].forEach(sys => {
    const meas = sys.querySelector(':scope > g.measure');
    if (!meas) return;
    if (shift) sys.setAttribute('transform', 'translate(0 ' + shift + ')');
    const staves = [...meas.querySelectorAll(':scope > g.staff')];
    if (staves.length <= r.first) throw new Error('spaceTiers: a system lost staves before the pass');
    const tops = staves.map(g => g.getBoundingClientRect().top);
    const owner = el => { const t = el.getBoundingClientRect().top + 1; let k = -1; tops.forEach((y, i) => { if (y <= t) k = i; }); return k; };
    const move = (el, k) => { const dy = dyFor(k); if (!dy) return; el.setAttribute('transform', 'translate(0 ' + dy + ')'); moved++; };
    staves.forEach((el, k) => move(el, k));
    [...meas.children].forEach(el => {
      const cls = el.getAttribute('class') || '';
      if (cls === 'staff' || cls === 'barLine') return;
      const k = owner(el); if (k < 0) return;
      move(el, k);
    });
    const grow = p => {
      const dd = p.getAttribute('d') || '';
      const m = dd.match(/^(M[\d.\- ]+L)([\d.\- ]+)$/);
      if (!m) return false;
      const xy = m[2].trim().split(/\s+/).map(Number);
      p.setAttribute('d', m[1] + xy[0] + ' ' + (xy[1] + total));
      return true;
    };
    // The family brackets are children of g.system, not of g.measure, so they do not move with the
    // staves they group. Each one is translated by the shift of the staves it covers, and a bracket
    // that straddles the tier boundary throws rather than being stretched (docs/EVIDENCE.md).
    [...sys.querySelectorAll(':scope > g.grpSym')].forEach(gs => {
      const gr = gs.getBoundingClientRect();
      const covered = [];
      staves.forEach((st, k) => {
        const r = st.getBoundingClientRect();
        const mid = (r.top + r.bottom) / 2;
        if (mid >= gr.top - 2 && mid <= gr.bottom + 2) covered.push(k);
      });
      if (!covered.length) throw new Error('spaceTiers: a bracket covers no staff');
      const d0 = dyFor(covered[0]), dN = dyFor(covered[covered.length - 1]);
      if (Math.abs(d0 - dN) > 0.5) throw new Error('spaceTiers: a bracket straddles the tier boundary');
      if (d0) gs.setAttribute('transform', 'translate(0 ' + d0 + ')');
    });
    const line = sys.querySelector(':scope > path');
    if (line && !grow(line)) throw new Error('spaceTiers: system line did not match the expected path');
    const bl = meas.querySelector(':scope > g.barLine path'); if (bl) grow(bl);
    shift += total;
  });
  if (!moved) throw new Error('spaceTiers: nothing was moved');
  // `shift` is in USER UNITS (each system is pushed down by `total = (UP_PX + DOWN_PX) * u`), and the height
  // attribute is in CSS px. Adding one to the other grew the canvas by 28,710 px for 11,294 px of music: the
  // SVG became 40,293 px tall with the score centred in it, which left 14,705 px of blank card above the first
  // bar - reachable by scrolling up, and the first thing anyone could do with the card
  // (docs/EVIDENCE.md, "Retraction: the score does follow the sound. The blank space above it is the defect.").
  window.__tier = { moved, unitFactor: +u.toFixed(2), up: +(UP_PX * u).toFixed(0), total: +total.toFixed(0) };
}
// Both heights come from the rendered content bottom, not from the shift counter. The counter described the pushes
// the loop above made; the inner definition-scale svg clips at its OWN viewBox, so growing only the outer svg's
// height left the last system's bottom staves unpaintable and unreachable at any scroll position - 230 px of the
// final system at 412 px, the lower choir staves and the bass (docs/EVIDENCE.md, "The last system cannot be
// revealed"). Measured through the last system's own screen CTM, so it is a property of the drawing rather than a
// claim about it. Iterated, because the inner svg's letterbox depends on the box height: one measurement is a
// guess, two are a measurement. Throws if it cannot converge, like every other refusal in this file.
function fitHeight(box) {
  // 28 px of air under the last staff: flush is not wrong, but a staff whose bottom line sits on the card's border reads
  // as cut even when it is complete - the same ambiguity the bottom-edge cue exists to remove - and the cue itself is
  // 24 px tall and sticky at the card's bottom edge, so less than that leaves it over the last system at full scroll.
  const AIR = 28;
  const outer = box.querySelector('svg'), inner = outer && outer.querySelector('svg');
  const last = inner && [...inner.querySelectorAll('g.system')].pop();
  if (!last) throw new Error('fitHeight: no systems to fit');
  // viewport y of the last system's own bbox bottom, relative to the outer svg's top
  const bottomPx = () => { const b = last.getBBox(), m = last.getScreenCTM();
    return (b.y + b.height) * m.d + m.f - outer.getBoundingClientRect().top; };
  let added = 0;
  for (let i = 0; i < 4; i++) {
    const over = bottomPx() - (box.scrollHeight - AIR);
    if (over <= 0.5) { window.__fit = { added: +added.toFixed(1), iters: i, over: +over.toFixed(2) }; return; }
    const m = last.getScreenCTM();
    const vb = (inner.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || !(vb[3] > 0)) throw new Error('fitHeight: the inner svg has no viewBox to grow');
    vb[3] += over / m.d;                                     // cover the content in its own units, or it is clipped
    inner.setAttribute('viewBox', vb.join(' '));
    outer.setAttribute('height', String((parseFloat(outer.getAttribute('height')) || outer.getBoundingClientRect().height) + over));
    added += over;
  }
  const over = bottomPx() - (box.scrollHeight - AIR);
  throw new Error('fitHeight: the last system still ends ' + over.toFixed(1) + ' px below the end of the scroller after 4 passes');
}
// The card's height is the room above the fixed transport, measured rather than assumed: the transport is 125 px tall
// at the bottom of the viewport and a 62vh card ran 42 px under it, hiding the bottom cue entirely. Set as a CSS
// variable so the stylesheet keeps ownership of the bounds; called on load, on resize and after every render, because
// the header's height changes with the title and the view toggle.
// THE CARD'S HEIGHT MUST NOT DEPEND ON THE TRANSPORT'S STATE. The card's height is the variable that decides whether a
// system fits, so a fit that evaporates when playback starts is a fit while idle, which is a different claim. The room
// is therefore always measured against the transport's IDLE height: the playing transport folds the download away and
// is the shorter of the two, so it never covers the card's bottom edge, and the card is the same 549 px at 320 px
// before, during and after play (docs/EVIDENCE.md, "The card does not reflow on play").
function idleTransportHeight(tr) {
  const body = document.body, wasIdle = body.classList.contains('idle');
  if (!wasIdle) body.classList.add('idle');
  const h = tr.getBoundingClientRect().height;      // read forces the style, but the class is restored before any paint
  if (!wasIdle) body.classList.remove('idle');
  return h;
}
// The right margin the engraving needs for the label column to be mirrored on both sides, in Verovio units. Returns 0
// when the two margins are already within 2 px of each other.
function matchRightMargin(box, engraving) {
  const inner = box.querySelector('svg svg'); if (!inner) return 0;
  const vb = (inner.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  const svgW = inner.getBoundingClientRect().width;
  if (!(vb[2] > 0) || !(svgW > 0)) return 0;
  // Verovio's page margins are in tenths of a staff space, not in SVG user units: pageMarginLeft 30 is three staff
  // spaces, which at scale 29 is 15.7 px, and the rest of the 41 px left margin is the label column drawn inside it.
  const unitsPerPx = 10 / (0.1805 * (engraving.scale || 29));
  const br = box.getBoundingClientRect();
  const staves = [...inner.querySelectorAll('g.staff')];
  if (!staves.length) return 0;
  const left = Math.min(...staves.map(s => s.getBoundingClientRect().left)) - br.left;
  const right = br.right - Math.max(...staves.map(s => s.getBoundingClientRect().right));
  if (Math.abs(left - right) <= 2) return 0;
  return Math.max(0, Math.round(engraving.pageMarginRight + (left - right) * unitsPerPx));
}
function fitCardRoom() {
  const box = $('score'), tr = document.querySelector('.transport');
  if (!box || !tr) return;
  const wrap = box.parentElement, br = box.getBoundingClientRect();
  // THE ROOM IS MEASURED, NOT ENUMERATED. It used to subtract a list of remembered things - the caption's height and the
  // gap above it - and the status line under the caption was never on that list: at 412x915 it sat at 832-848 against a
  // player starting at 842 and was clipped by it, the third time the room had been computed against a list. So the room
  // now subtracts the measured height and margins of every element the DOM actually places between the card and the
  // first collapsible section: the caption, the status, and anything added between them next month, without anyone
  // having to remember it. The first `<details>` is the boundary because that is what the sections are - page furniture
  // that lives below the fold by design - and it is a structural boundary rather than a name. A y-based boundary is not
  // available here: the sections sit above the player's top edge in document order, so "above the player" would have
  // swallowed all four of them and collapsed the card to nothing (measured: band 561 -> 219 at 320x800 full).
  let gapH = 0;
  for (let n = wrap.nextElementSibling; n && n !== tr && !n.contains(tr); n = n.nextElementSibling) {
    if (n.tagName === 'DETAILS') break;
    const r = n.getBoundingClientRect(), cs = getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    gapH += r.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
  }
  // THE BAR'S HEIGHT IS A LAYOUT INPUT, NOT JUST A SUBTRACTION. main's bottom padding is the bar's own measured height,
  // so the last line of the page can always be scrolled clear of it (docs/EVIDENCE.md, "One position in both states").
  document.documentElement.style.setProperty('--barH', Math.round(idleTransportHeight(tr)) + 'px');
  const room = Math.floor(window.innerHeight - idleTransportHeight(tr) - br.top - gapH - 2);
  document.documentElement.style.setProperty('--cardRoom', Math.max(60, room) + 'px');
}
function renderScore() {
  const box = $('score'), w = Math.max(200, box.clientWidth - 2);
  // Staff space in CSS px is 0.1805 x scale, measured off the rendered SVG (5.233 px at scale 29, 3.62 px at 20).
  // THE FLOOR IS ANGULAR, AND AN ANGLE NEEDS A VIEWING DISTANCE. Legibility is the angle a staff space subtends, so
  // the pixel floor depends on the screen and on how far it is held: 6.4 arcmin measured off six rendered sizes in the
  // 96 ppi / 600 mm test condition (docs/EVIDENCE.md, "The floor, located") is 3.28 px on a 411-CSS-px phone held at
  // 300 mm, 4.22 px on that monitor and 7.74 px on a 264 ppi tablet at 400 mm. THE DESIGN HOLD IS 35 CM, not 30: at
  // 3.43 px (scale 19) the floor was 6.38 arcmin at 300 mm and only 5.47 at 350 mm, so scale 19 was a floor at one
  // viewing distance and nothing else - a number pretending to be a threshold. 6.4 arcmin at 350 mm needs 4.00 px,
  // which is scale 22.2; 23 is the first integer above it (4.15 px, 6.94 arcmin at 350 mm, and it still clears 6.4
  // out to 380 mm). On a phone, staff space is 0.1805 x scale.
  // THE TWO VIEWS NEED DIFFERENT SCALES, because the floor is a minimum and they carry different amounts of music. The
  // vocal score has fewer staves and the words; the full score has thirteen staves a system. One number for both forces
  // the vocal view down to whatever the full view needs, which is backwards: at a single 19 the vocal score was engraved
  // a third smaller (staff space 3.43 px against 4.98) to buy density in a view that did not need it, while the full view
  // - the one that was below the floor at 3.61 px - barely moved (docs/EVIDENCE.md, "Per-view phone scales").
  // The floor is 4.02 px (6.4 arcmin at the 35 cm design hold). Vocal 29 = 5.23 px, above it, and it is what shipped
  // live; full 23 = 4.15 px, the first integer above the floor, up from 20 (3.61 px, below it).
  // window.AURELIA_PHONE_SCALE overrides both for a measurement (a number, or {full, vocal}), in the same shape as
  // AURELIA_CONTENT_W and AURELIA_OPTS.
  const o = window.AURELIA_PHONE_SCALE;
  const PHONE_SCALE = { full: 23, vocal: 29 };
  if (typeof o === 'number') { PHONE_SCALE.full = PHONE_SCALE.vocal = o; } else if (o) Object.assign(PHONE_SCALE, o);
  const scale = isPhone() ? (PHONE_SCALE[view] || PHONE_SCALE.vocal) : (view === 'full' ? 26 : 36);
  // On a phone both scores are engraved to the card's own width. The full score used to carry a 660 px floor and
  // the vocal score a 340 px one; each hid part of every system behind a horizontal scroll - the gesture that
  // breaks reading a line - and both measurements say fitting costs height, not legibility: staff space is 10.32 px
  // for the full score whether the content is 660 or 376 wide and 13.43 px for the vocal score at 282, because
  // Verovio reflows the bars instead of scaling the notes (docs/EVIDENCE.md, "The full score at phone width,
  // measured both ways" and "The vocal score at 320 px: 58 px of pan, and what fitting costs instead").
  // window.AURELIA_CONTENT_W overrides it for a measurement.
  const contentW = window.AURELIA_CONTENT_W || w;
  // A test hook for the engraving options, in the same shape as the audio ones (AURELIA_XO, AURELIA_PRESENCE): the
  // defaults below are the shipped values, and window.AURELIA_OPTS can override any of them for a measurement
  // without editing this line. Measuring systems-per-bar needs several renders of the same score.
  // (The `expand: 'always'` option that used to head this object was a no-op: Verovio prints "Expansion ID 'always' not
  // found. Nothing expanded." on every render, which is what the console check found. Removed; the engraving is
  // unchanged, and the systems and first-system heights at 320 and 390 are the same before and after.)
  // At phone width one 12/8 bar filled a whole system: 29 systems for 30 bars, 12,252 px of score to read with a
  // 565 px card. Verovio's note spacing is what decides how many bars fit a line, and 0.15 / 0.4 is the gentlest
  // setting that fits two: measured at 412 px it gives 15 systems for the same 30 bars and 6,408 px, while 0.10 /
  // 0.3 gives the same 15 and nothing tighter buys a third bar. Desktop keeps the defaults
  // (docs/EVIDENCE.md, "Two bars to a line at phone width").
  const phoneSpacing = isPhone() ? {spacingLinear: 0.15, spacingNonLinear: 0.4} : {};
  const engraving = Object.assign({pageWidth: Math.round(contentW * 100 / scale), pageHeight: 60000, adjustPageHeight: true, scale, breaks: 'auto', header: 'none', footer: 'none',
    pageMarginLeft: 30, pageMarginRight: 30, pageMarginTop: 40, pageMarginBottom: 30, spacingSystem: isPhone() ? 10 : 14, lyricSize: 4.2, justifyVertically: false}, phoneSpacing, window.AURELIA_OPTS || {});
  tk.setOptions(engraving);
  const data = viewXml();
  const ok = data instanceof ArrayBuffer ? tk.loadZipDataBuffer(data) : tk.loadData(data);
  if (!ok) throw new Error('unreadable');
  let html = '';
  for (let i = 1; i <= tk.getPageCount(); i++) html += `<div class="page">${tk.renderToSVG(i)}</div>`;
  const cueEl = $('scoreend');                 // the card's children are replaced by the render, so the cue is re-appended
  box.innerHTML = html;
  if (cueEl) box.appendChild(cueEl);
  linkMixerStaffs(box);
  // THE LEFT MARGIN IS SUPPOSED TO BE WIDER: in engraved music it carries the instrument labels, and a full score with
  // mirrored margins looks wrong to anyone who reads scores. The critic read the asymmetry as unfinished because the
  // card had not established its own surface; with a real card and a real fade, a wide label column reads as a label
  // column. The engraving stays at 30/30, the content keeps its 263.1 px width at 320, and the right edge is settled by
  // the scrollbar and the card's own border instead (docs/EVIDENCE.md, "The margins are asymmetric on purpose").
  // Both sides of the merge: their dynamic-strip fix runs on the rendered SVG before the tiers are spaced, and the card
  // room is read after everything that can change the header or the transport has settled (docs/EVIDENCE.md).
  stripMarksOnEmptyStaves(box);
  spaceTiers(); fitHeight(box); cue(); fitCardRoom();
  dmap = tk.renderToTimemap({includeMeasures: true});
  clearLit(); dptr = 0; lastMeasure = null;
  syncHighlight(Engine.now() * 1000, true);
}
// The bottom-edge cue: shown while there is score below the card's bottom edge, hidden at the end of it. The
// 2 px tolerance absorbs the scroller's rounding; a cue left on at the bottom would claim content that is not
// there, which is the same lie as a cut system with no cue at all.
// A dynamic belongs to the staff that plays it. The arrangement gives every part the same nine marks
// (NOTICE.txt: every orchestral part is derived from one reduction), so the full score printed a p under ten
// staves that are resting at m1, an f under nine at m21 and an mf under four at m24 - 32 of the score's 117
// marks sit on a staff with no note in that bar (docs/SHIPPED-SCORE.md section 4).
//
// Hidden in the ENGRAVING only, and that distinction is the whole point: the MEI feeds the mixer's level
// curves (levelAt reads every dynam in it), so a mark deleted there would change what a later note sounds
// like - the m21 f on a resting choir staff is the level the choir enters on at m22. The marks stay in the
// MEI and the DOM nodes are removed after the page is rendered, so the audio is bit-for-bit the same and the
// page stops telling a resting staff to play softly.
function stripMarksOnEmptyStaves(box) {
  let mei;
  try { mei = new DOMParser().parseFromString(tk.getMEI(), 'application/xml'); } catch (e) { return 0; }
  // In the MEI a dynam is a child of the measure with a @staff, not a child of the staff, so the test is
  // per measure: which staves of this bar carry a note, and does the mark belong to one of them.
  const ids = new Set();
  const idOf = el => el.getAttribute('xml:id') || el.getAttributeNS('http://www.w3.org/XML/1998/namespace', 'id');
  mei.querySelectorAll('measure').forEach(m => {
    const withNotes = new Set();
    m.querySelectorAll(':scope > staff').forEach(st => { if (st.querySelector('note')) withNotes.add(st.getAttribute('n')); });
    m.querySelectorAll(':scope > dynam').forEach(d => {
      const staves = (d.getAttribute('staff') || '').split(/\s+/).filter(Boolean);
      if (!staves.length || staves.some(n => withNotes.has(n))) return;
      const id = idOf(d); if (id) ids.add(id);
    });
  });
  if (!ids.size) return 0;
  let n = 0;
  box.querySelectorAll('g.dynam').forEach(g => { if (ids.has(g.id)) { g.remove(); n++; } });
  window.AURELIA_APP.lastStripped = n;
  return n;
}
function cue() {
  const box = $('score'), wrap = box && box.closest('.scorewrap');
  if (!wrap) return;
  // THE STATE CLASS IS `has-more`, NOT `more`. `.more` is the details sections' styling hook (index.html has four of
  // them), so a wrapper carrying it inherited their border-top and 10px 2px padding: 20 px of the card's room spent on
  // a div that draws nothing, and a hairline across the card that nobody asked for. A state flag and a styling hook
  // must not share a name (docs/EVIDENCE.md, "A state flag and a styling hook cannot share a name").
  wrap.classList.toggle('has-more', box.scrollHeight - box.scrollTop - box.clientHeight > 2);
}
function clearLit() { lit.forEach(el => el.classList.remove('hl')); lit.clear(); }
let active = new Set();
function syncHighlight(ms, jump) {
  if (jump) { clearLit(); dptr = 0; active = new Set(); }
  let measure = null, changed = jump;
  while (dptr < dmap.length && dmap[dptr].tstamp <= ms + 20) {
    const e = dmap[dptr++]; changed = true;
    (e.off || []).forEach(id => active.delete(id));
    (e.on || []).forEach(id => active.add(id));
    if (e.measureOn) measure = e.measureOn;
  }
  if (changed) {
    lit.forEach(el => { if (!active.has(el.id)) { el.classList.remove('hl'); lit.delete(el); } });
    active.forEach(id => { const el = document.getElementById(id); if (el && !lit.has(el)) { el.classList.add('hl'); lit.add(el); } });
  }
  if (measure && measure !== lastMeasure) { lastMeasure = measure; follow(measure, jump); }
}
// Follow: the view glides to the sounding system over a FIXED duration, so how fast it moves does not depend on how
// tall the score is. Measured at 412 px, the browser's own smooth scroll moved 772 px in about half a second - a
// peak of 5,050 px/s against a full score that is 68.5 px/s of music - and it read as the view running away. A
// fixed 900 ms glide makes every system change take the same time whatever the system height: the peak rate is
// distance / 0.45 s, about 1,700 px/s for a 763 px system and 860 px/s for the vocal score's 385 px one.
let glide = 0, lastWrite = -1;
// A scroll event whose position is the one we just wrote is ours; anything else is the reader's. A flag reset by a
// timer does not work here: the browser dispatches the scroll event after the timer, so every glide cancelled
// itself on its own first frame.
function writeScroll(v) { lastWrite = v; $('score').scrollTop = v; }
function glideTo(target, ms) {
  const box = $('score');
  cancelAnimationFrame(glide);
  const from = box.scrollTop, t0 = performance.now();
  if (Math.abs(target - from) < 1) return;
  const step = now => {
    const k = Math.min(1, (now - t0) / ms);
    const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;   // ease in and out
    writeScroll(from + (target - from) * e);
    if (k < 1) glide = requestAnimationFrame(step);
  };
  glide = requestAnimationFrame(step);
}
function follow(mid, jump) {
  if (!$('follow').checked) return;
  const el = document.getElementById(mid); if (!el) return;
  const sys = el.closest('.system') || el, box = $('score');
  const r = sys.getBoundingClientRect(), br = box.getBoundingClientRect();
  // THE PLAYER COVERS THE CARD'S BOTTOM EDGE, so the band a system has to fit is the card's height minus what the
  // transport covers. The card's height is fixed (it does not depend on the transport's state); the visible band is
  // not, and this is the only place that has to know.
  const tr = document.querySelector('.transport');
  const covered = tr ? Math.max(0, br.bottom - tr.getBoundingClientRect().top) : 0;
  const bandTop = br.top + 4, bandBottom = br.top + box.clientHeight - covered - 8;
  // A system taller than the band cannot be followed by its top edge without its lower staves going under the player,
  // so a tall system is followed by the SOUNDING NOTE instead: the reader tracks the note, and the note is the thing the
  // player must never cover (docs/EVIDENCE.md, "The player covers the card's bottom edge").
  const lit = sys.querySelector('g.note.hl');
  const fits = r.height <= bandBottom - bandTop;
  const target_ = () => {
    if (fits || !lit) return Math.max(0, Math.min(box.scrollHeight - box.clientHeight, box.scrollTop + (r.top - br.top) - 10));
    const lr = lit.getBoundingClientRect();
    let d = 0;
    if (lr.bottom > bandBottom) d = lr.bottom - bandBottom;
    else if (lr.top < bandTop) d = lr.top - bandTop;
    return Math.max(0, Math.min(box.scrollHeight - box.clientHeight, box.scrollTop + d));
  };
  if (!jump && !(r.top < br.top + 4 || r.bottom > bandBottom)) return;
  const target = target_();
  if (jump) { cancelAnimationFrame(glide); writeScroll(target); }
  else glideTo(target, 900);
}

// ---------- transport ----------
// A reader's own scroll wins: a scroll event the glide did not write stops it.
$('score').addEventListener('scroll', () => {
  const box = $('score');
  cue();
  if (Math.abs(box.scrollTop - lastWrite) > 1) cancelAnimationFrame(glide);
}, { passive: true });
function tick() {
  const t = Engine.now();
  if (!seeking) $('seek').value = endSec ? Math.round(t / endSec * 1000) : 0;
  $('time').textContent = `${fmt(Math.min(t, endSec))} / ${fmt(endSec)}`;
  syncHighlight(t * 1000, false);
  if (Engine.isPlaying()) raf = requestAnimationFrame(tick);
}
// The default still loads samples after rendering. Two test hooks change when that starts:
// ?lazysamples=1 waits for a playback/export request; &prefetch=1 starts loading during idle time instead.
const LAZY_SAMPLES = /[?&]lazysamples=1\b/.test(location.search);
const PREFETCH_SAMPLES = LAZY_SAMPLES && /[?&]prefetch=1\b/.test(location.search);
async function ensureSamples(gen) {
  const need = [...new Set(parts.flatMap(p => p.sets || []))];
  let done = 0;
  for (const s of need) {
    if (gen != null && gen !== loadGen) return; // a newer score load owns the status line now
    status(`Tuning the ${s}… ${done}/${need.length}`); await Engine.loadSet(s); done++;
  }
  if (gen != null && gen !== loadGen) return;
  status('');
}
async function playFrom(t) {
  await ensureSamples(null);
  await Engine.play(events, parts, t, endSec);
  setPlayIcon(true); cancelAnimationFrame(raf); syncHighlight(t * 1000, true); tick();
}
// THE TRANSPORT IS ONE ROW WHILE NOTHING IS PLAYING, which is most of the time a reader spends on the page: the scrub
// bar, the play button, the time and Download WAV fit on a line, and the sentence about the room's tail comes back with
// the time display when the transport expands on play. The card's room is re-derived here because the transport's
// height is what the room is measured against, and the card gains about 110 px at 320 px, which is more than the 84 px
// the full score's first system was short (docs/EVIDENCE.md, "The transport is one row while idle").
function setPlayIcon(p) { $('play').classList.toggle('on', p); $('play').setAttribute('aria-label', p ? 'Pause' : 'Play');
  document.body.classList.toggle('idle', !p); fitCardRoom(); }
Engine.onEnd = () => { setPlayIcon(false); cancelAnimationFrame(raf); clearLit(); $('seek').value = 0; };
let resumeAt = 0;
async function toggle() {
  try {
    if (Engine.isPlaying()) { resumeAt = Engine.now(); Engine.stop(); setPlayIcon(false); return; }
    await playFrom(resumeAt >= endSec - .2 ? 0 : resumeAt);
  } catch (e) { console.error(e); status('Audio could not start on this device. Tap play again.', true); setPlayIcon(false); }
}
function seekTo(frac) {
  const t = frac * endSec; resumeAt = t;
  if (Engine.isPlaying()) { Engine.stop(); playFrom(t); } else { $('time').textContent = `${fmt(t)} / ${fmt(endSec)}`; syncHighlight(t * 1000, true); }
}

// ---------- loading ----------
async function loadSource(data, kind, meta) {
  Engine.stop(); setPlayIcon(false); cancelAnimationFrame(raf); resumeAt = 0; const gen = ++loadGen;
  // the live master carries the same anchor gain the export solves for this score, so the page and
  // the download play at the same level; an opened file has no measured entry and runs at unity
  Engine.setAnchor(meta && meta.id ? meta.id : null);
  selectedMixerStaff = null;
  sourceKind = kind;
  partsXml = kind === 'musicxml' ? listPartsXml(data) : [];
  const names = partsXml.map(p => p.name.trim());
  source = names.length !== new Set(names).size ? addMixerNoteIds(data) : data;
  abbrByName = new Map(partsXml.filter(p => p.abbr && p.name).map(p => [p.name.trim(), p.abbr]));
  const ok = source instanceof ArrayBuffer ? tk.loadZipDataBuffer(source) : tk.loadData(source);
  if (!ok) throw new Error('unreadable');
  // `expand: 'always'` was here and in the engraving object, and Verovio does not recognise it: it prints
  // "Expansion ID 'always' not found. Nothing expanded." once per render, which is the only thing the console ever said
  // on this page. It did nothing, so removing it changes nothing - the systems and first-system heights are identical
  // before and after at 320 and 390. A console with three known warnings is a console where a fourth arrives silently.
  tk.setOptions({scale: 40, breaks: 'none'});
  extract();
  if (!events.length) { status('That score has no notes Aurelia can play.', true); source = null; return; }
  $('title').textContent = meta.title || 'Untitled score';
  $('by').textContent = meta.by || '';
  // A CAPTION UNDER A CARD DESCRIBES THE CARD. What a reader cannot get from the picture - that this is a reduction -
  // is the caption, on its own line; the forces, the bar count and the provenance are metadata and live with the other
  // provenance in the fine print. The claim used to be the fifth of five mid-dot facts in a run-on sentence, which is
  // the same as being buried.
  // THE CAPTION DESCRIBES THE VIEW THAT IS ON THE SCREEN. It was set once at load, so the full score - every part as
  // written, no reduction - carried the vocal view's sentence: "Vocal score: voices over a violin-and-cello reduction
  // (Red.)" under a card showing thirteen staves. Measured: the tab's fill convention is right (the selected tab is the
  // dark one), the caption was simply static, so the page told the reader the opposite of what was selected. The vocal
  // view keeps the reduction disclosure, which is what the reader cannot see from the picture; the full view carries the
  // score's own note instead, because there is no reduction to disclose there.
  lastMeta = meta;
  setCaption();
  // THE SUBSTITUTIONS ARE NAMED, FROM THE PARTS THEMSELVES. `substituted` was set by the engine for the harp and for the
  // basset horns and read by nobody, so the page said nothing while the data knew. Built from `parts` rather than written
  // as a sentence, so an instrument added tomorrow appears here without anyone remembering to add it.
  const subst = $('subst');
  if (subst) {
    const seen = new Set(), names = [];
    for (const p of parts) { if (p.substituted && !seen.has(p.substituted)) { seen.add(p.substituted); names.push(p.substituted); } }
    if (names.length) { subst.textContent = names.map(t => t.charAt(0).toUpperCase() + t.slice(1)).join(' · '); subst.hidden = false; }
    else { subst.textContent = ''; subst.hidden = true; }
    fitCardRoom();
  }
  // the caption's height is part of the card's room, and the height it has depends on the font: re-derive the room once
  // the font has settled, or the caption grows a line and goes back under the player.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitCardRoom());
  const pv = $('provenance'); if (pv) pv.textContent = meta.note || '';
  const hasChoir = partsXml.some(p => Engine.instrumentFor(p.name).choir);
  $('viewSeg').hidden = !(hasChoir && kind === 'musicxml');
  view = hasChoir ? 'vocal' : 'full'; markView();
  renderScore(); buildMixer();
  $('time').textContent = `0:00 / ${fmt(endSec)}`; $('seek').value = 0;
  // After SVG insertion and transport setup, mark the next frame opportunity with the score ready.
  window.__aureliaEngravedAt = performance.now();
  window.__aureliaScoreFrameAt = null;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (gen === loadGen) window.__aureliaScoreFrameAt = performance.now();
  }));
  const wantSamples = () => ensureSamples(gen).catch(() => { if (gen === loadGen) status('Some instruments could not load.', true); });
  if (!LAZY_SAMPLES) wantSamples();
  else if (PREFETCH_SAMPLES) {
    // IDLE, NOT IMMEDIATELY: the engraving and the first paint come first, and the samples fill in behind them.
    const idle = window.requestIdleCallback || (f => setTimeout(f, 1200));
    idle(() => { if (gen === loadGen) wantSamples(); }, { timeout: 4000 });
  }
}
async function loadLib(id) {
  const item = LIB.find(x => x.id === id) || LIB[0];
  status('Opening the score…');
  const r = await fetch(item.file); if (!r.ok) throw new Error('missing');
  await loadSource(await r.text(), 'musicxml', item);
}
function kindOf(text) { if (/<score-partwise|<score-timewise/.test(text)) return 'musicxml'; if (/<mei[\s>]/.test(text)) return 'mei'; if (/^\s*X:/m.test(text)) return 'abc'; return 'other'; }
async function openFile(f) {
  try {
    status(`Reading ${f.name}…`);
    if (/\.mxl$/i.test(f.name)) return await loadSource(await f.arrayBuffer(), 'mxl', {title: f.name.replace(/\.\w+$/, '')});
    const txt = await f.text(), k = kindOf(txt);
    if (k === 'other') return status('That file is not MusicXML, MEI or ABC.', true);
    const t = (txt.match(/<work-title>([^<]+)/) || txt.match(/^T:(.+)$/m) || [])[1];
    await loadSource(txt, k, {title: (t || f.name.replace(/\.\w+$/, '')).trim(), note: 'Your score'});
    $('pick').value = '';
  } catch (e) { console.error(e); status('Aurelia could not read that score.', true); }
}
async function openAbc() {
  const txt = $('abc').value.trim();
  if (!/^\s*X:/m.test(txt)) return status('ABC needs a header, starting with X:1', true);
  try { const t = (txt.match(/^T:(.+)$/m) || [])[1]; await loadSource(txt, 'abc', {title: (t || 'Your tune').trim(), note: 'Written in ABC'}); $('pick').value = ''; $('abcBox').open = false; }
  catch (e) { console.error(e); status('That ABC did not parse. Check the header and bar lines.', true); }
}

// ---------- mixer ----------
function buildMixer() {
  const m = $('mixer'); m.replaceChildren();
  const collisions = collidingParts();
  parts.forEach(p => {
    const row = document.createElement('label'); row.className = 'mix';
    const where = collisions.get(p.n);
    const long = document.createElement('span'); long.className = 'long';
    const short = document.createElement('span'); short.className = 'short';
    long.textContent = where ? `${p.label} · ${where.words}` : p.label;
    const abbrev = p.abbr || p.label;
    short.textContent = where ? `${abbrev} · ${where.short}` : abbrev;
    const slider = document.createElement('input'); slider.type = 'range'; slider.min = 0; slider.max = 150;
    slider.value = Math.round(p.level * 100); slider.setAttribute('aria-label', long.textContent);
    slider.oninput = ev => { p.level = ev.target.value / 100; Engine.setLevel(p.n, p.level); };
    if (where) {
      row.classList.add('mix-pos');
      row.dataset.mixStaff = p.n;
      slider.addEventListener('focus', () => selectMixerStaff(p.n));
      row.addEventListener('pointerdown', () => selectMixerStaff(p.n));
    }
    row.append(long, short, slider); m.append(row);
  });
}
let lastMeta = null;
function setCaption() {
  const note = $('note'); if (!note) return;
  const m = lastMeta || {};
  const text = view === 'vocal' ? (m.caption || m.note || '') : (m.captionFull || m.note || '');
  if (note.textContent !== text) { note.textContent = text; fitCardRoom(); }
}
function markView() { document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === view)); setCaption(); }

// ---------- WAV ----------
async function download() {
  const btn = $('wav'), shortcut = $('wavTransport');
  if (btn.disabled || !events.length) return;
  btn.disabled = shortcut.disabled = true;
  try {
    const wasPlaying = Engine.isPlaying(); if (wasPlaying) { resumeAt = Engine.now(); Engine.stop(); setPlayIcon(false); }
    await ensureSamples(null);
    // ONE RATE ON EVERY PLATFORM, AND IT IS THE LIBRARY'S OWN. All fourteen sample files are 32000 Hz mono MP3, so
    // 44100 on desktop spent 1.38x the frames upsampling material that has nothing above 16 kHz to begin with
    // (623,700 frames against 452,480 for the 14.14 s Lacrimosa render). The two platforms had no reason to differ.
    const sr = 32000;
    status('Rendering the performance… 0%');
    const buf = await Engine.render(events, parts, endSec, sr, f => status(`Rendering the performance… ${Math.min(99, Math.round(f * 100))}%`));
    const blob = Engine.wav(buf), url = URL.createObjectURL(blob);
    // The tilt is part of what the file IS, so the name carries it whenever it is not the shipped 0 dB.
    const air = Math.round(+window.AURELIA_CHOIR_AIR_TILT || 0);
    const name = `${$('title').textContent} - Aurelia${air ? ` ${air}dB air` : ''}.wav`.replace(/[^\w .-]+/g, '').replace(/\s+/g, '-');
    const a = $('saved'); a.href = url; a.download = name; a.textContent = `Save ${name} · ${(blob.size / 1048576).toFixed(1)} MB`; a.hidden = false;
    a.click();
    status(`Rendered ${fmt(buf.duration)} of audio.`);
  } catch (e) { console.error(e); status('Rendering needs more memory than this device allowed.', true); }
  finally { btn.disabled = shortcut.disabled = false; }
}

// The piece chip is a select, and a select cannot ellipsise: it clips the string mid-word, which is
// what "Lacrimosa · Mozart · Süs" was. The chip is not too narrow, the label is too long for it, so
// the label is chosen by measuring it rather than by widening the box.
function fitPick() {
  const sel = $('pick'); if (!sel || !sel.options.length) return;
  const opt = sel.options[sel.selectedIndex]; if (!opt) return;
  if (!opt.dataset.full) opt.dataset.full = opt.textContent;
  const parts = opt.dataset.full.split(' · ');
  const c = fitPick.c || (fitPick.c = document.createElement('canvas').getContext('2d'));
  const cs = getComputedStyle(sel);
  c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const avail = sel.clientWidth - 34;
  const pick = [opt.dataset.full, parts.slice(0, 2).join(' · '), parts[0]].find(t => c.measureText(t).width <= avail) || parts[0];
  if (opt.textContent !== pick) opt.textContent = pick;
}

// The ?v= on every asset is derived from that asset's own bytes by tools/stamp.js. A hand-typed version
// drifts: on 2026-12-13 index.html still asked for engine.js?v=9 after five changes to engine.js, and a
// page can then run a file that is not the one it names. This asserts it at startup instead of trusting
// the value, by hashing the file the browser actually loaded and comparing (docs/EVIDENCE.md).
async function verifyStamps() {
  if (!(window.crypto && crypto.subtle)) return;
  const els = [...document.querySelectorAll('script[src*="?v="], link[href*="?v="]')];
  for (const el of els) {
    const url = el.src || el.href;
    const m = url.match(/[?&]v=([0-9a-f]{10})$/);
    if (!m) continue;
    try {
      const buf = await (await fetch(url, { cache: 'no-store' })).arrayBuffer();
      const d = await crypto.subtle.digest('SHA-256', buf);
      const h = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 10);
      if (h !== m[1]) { staleMsg = `stale asset: ${url.split('/').pop()} says ${m[1]}, file is ${h}`; console.error(staleMsg); status(staleMsg, true); }
    } catch (e) { /* offline or blocked is not a staleness signal */ }
  }
}

// ---------- wire up ----------
window.addEventListener('DOMContentLoaded', async () => {
  // THE PICKER SHOWS THE PIECES, NOT THE FIXTURES. An entry marked `hidden` is still in LIB and still loadable by
  // ?score=, which is how the short-score frames stay reproducible, but it is not offered to a reader who is choosing
  // something to listen to.
  const sel = $('pick'); LIB.filter(x => !x.hidden).forEach(x => sel.insertAdjacentHTML('beforeend', `<option value="${x.id}">${x.title} · ${x.by}</option>`));
  sel.insertAdjacentHTML('beforeend', '<option value="" disabled>Your score…</option>');
  // The label is measured after layout and again once the webfont has settled: a picker measured before the row has a
  // width falls back to the shortest form, and one measured before the font swaps can pick a form that then clips.
  requestAnimationFrame(fitPick);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitPick);
  fitPick();
  window.addEventListener('resize', fitPick);
  sel.onchange = () => { fitPick(); sel.value && loadLib(sel.value).catch(() => status('That score is missing.', true)); };
  verifyStamps();
  $('play').onclick = toggle;
  $('seek').addEventListener('input', () => { seeking = true; $('time').textContent = `${fmt($('seek').value / 1000 * endSec)} / ${fmt(endSec)}`; });
  $('seek').addEventListener('change', () => { seeking = false; seekTo($('seek').value / 1000); });
  $('wav').onclick = $('wavTransport').onclick = download;
  $('file').onchange = e => e.target.files[0] && openFile(e.target.files[0]);
  wireAirTilt();
  document.querySelectorAll('#viewSeg button').forEach(b => b.onclick = () => { view = b.dataset.v; markView(); renderScore(); });
  $('score').addEventListener('click', ev => {
    const n = ev.target.closest('.note');
    const staff = ev.target.closest('g.staff[data-mix-staff]');
    if (staff) {
      const row = selectMixerStaff(staff.dataset.mixStaff);
      if (row && !n) {
        row.closest('details').open = true;
        row.scrollIntoView({block:'nearest'});
      }
    }
    if (!n) return;
    const t = tk.getTimesForElement ? tk.getTimesForElement(n.id) : null;
    const ms = t && (t.realTimeOnsetMilliseconds || [])[0]; if (ms == null) return;
    seekTo(ms / 1000 / endSec);
  });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { fitCardRoom(); tk && source && renderScore(); }, 250); });
  try {
    status('Loading the engraver…');
    await bootVerovio();
    const want = new URLSearchParams(location.search).get('score');
    const known = LIB.find(x => x.id === want);
    const id = known ? want : 'lacrimosa';
    if (!known || !known.hidden) sel.value = id;   // a hidden fixture loads without being offered in the picker
    await loadLib(id);
  } catch (e) { console.error(e); status('Aurelia could not start in this browser.', true); }
});
window.Aurelia = {get events() { return events; }, get parts() { return parts; }, get endSec() { return endSec; },
  get choirAirTilt() { return Math.round(+window.AURELIA_CHOIR_AIR_TILT || 0); }, set choirAirTilt(v) { setAirTilt(v); },
  seekTo, toggle, download};
})();
