#!/usr/bin/env node
// THE ONSET DETECTOR, AND THE LEVELS IT HAS TO SEPARATE.
//
// Measured on this tree, offline render at 32000 Hz, AURELIA_NOTONE:
//   room tone (always on)     0.001768     bit-identical across runs
//   first note's attack       0.0074       the level 40-50 ms into the piece's first note
//   note body                 0.0249       the same note's peak, reached about 70 ms in
//
// THE 0.0074 IS AN ATTACK, NOT A CONSONANT. This was labelled "consonant burst" until ace21e2+1 and
// that was wrong: the piece's first note has no syllable at all (Aurelia.events[0], syl null, sampled
// part), and the first event in the score carrying a consonant is index 57. So the quietest signal the
// detector has to find is that first note's rise, and the label now says so. The number is unchanged
// and still the right one to separate from the tone.
//
// A CHOIR NOTE'S PRE-ROLL IS A DIFFERENT ANIMAL AND IS NOT SETTLED: event 240 (syl 'ju', pitch 48,
// choir) renders a 20 ms transient at t-0.06 peaking 0.3098, which is 22 dB above that note's own body
// (0.0254) and is NOT reduced by AURELIA_BURST=0 (0.3095). Whether it is the consonant with a hook
// that does not reach it, or a different component, is open. Do not put 0.3098 in a threshold.
//
// So a threshold has to sit between 0.001768 and 0.0074, and there are 12.4 dB of room to do it in.
// The lane used 4x the floor for four measurements in a row. That is 0.00707, which leaves the burst
// 0.40 dB of headroom - it is a threshold chosen for specificity with no measured sensitivity, and it
// missed the burst on the live path, which then read as "the burst is never scheduled".
//
// The default here is the geometric mean of the floor and the quietest signal that must be found:
// sqrt(0.001768 * 0.0074) = 0.003617, which is 6.02 dB above the tone and 6.43 dB below the burst.
// detect() refuses any threshold that leaves less than MIN_MARGIN_DB on either side, so the failure
// above cannot be reported as a result a second time: the instrument exits non-zero instead.
//
// LEVELS ARE MEASUREMENTS, NOT DEFAULTS. A different score, sample rate, velocity or mix moves them.
// Re-measure before trusting them; the selftest below is a synthetic check of the arithmetic, not of
// the engine.

const LEVELS = { tone: 0.001768, firstAttack: 0.0074, body: 0.0249, choirPrerollUnsettled: 0.3098 };
const MIN_MARGIN_DB = 3;
const db = r => 20 * Math.log10(r);

function threshold(floor, quietest) { return Math.sqrt(floor * quietest); }

function margins(floor, quietest, th) {
  return { aboveToneDb: +db(th / floor).toFixed(2), belowSignalDb: +db(quietest / th).toFixed(2) };
}

// blocks: [{t, peak}] or plain peak numbers, in time order. Returns the first crossing and the
// margins it crossed under, or throws when the threshold cannot separate what it was given.
function detect(blocks, opts) {
  const o = opts || {};
  const floor = o.floor != null ? o.floor : LEVELS.tone;
  const quietest = o.quietest != null ? o.quietest : LEVELS.firstAttack;
  const th = o.threshold != null ? o.threshold : threshold(floor, quietest);
  const m = margins(floor, quietest, th);
  const min = o.minMarginDb != null ? o.minMarginDb : MIN_MARGIN_DB;
  if (m.aboveToneDb < min || m.belowSignalDb < min) {
    const e = new Error('threshold cannot separate floor from signal: ' + JSON.stringify(m) +
      ' dB, needs ' + min + ' dB on both sides (floor ' + floor + ', signal ' + quietest + ', threshold ' + th + ')');
    e.margins = m;
    throw e;
  }
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const pk = typeof b === 'number' ? b : b.peak;
    if (pk >= th) return { index: i, t: typeof b === 'number' ? null : b.t, peak: pk, threshold: th, margins: m };
  }
  return { index: -1, t: null, peak: null, threshold: th, margins: m };
}

function selftest() {
  const out = [];
  const pass = (name, cond, note) => { out.push({ name, pass: !!cond, note }); return cond; };

  // 1. tone alone must not fire. 1400 blocks of the measured floor.
  const tone = Array.from({ length: 1400 }, (_, i) => ({ t: i * 128 / 32000, peak: LEVELS.tone }));
  let r = detect(tone);
  pass('tone alone does not fire', r.index === -1, 'margins ' + JSON.stringify(r.margins));

  // 2. tone, then the burst at block 500, then the body. Must fire on the burst block, not the body.
  const sig = tone.slice();
  for (let i = 500; i < 517; i++) sig[i] = { t: i * 128 / 32000, peak: LEVELS.firstAttack };   // 17 blocks = 68 ms
  for (let i = 517; i < 1400; i++) sig[i] = { t: i * 128 / 32000, peak: LEVELS.body };
  r = detect(sig);
  pass('the signal is found on the block where it starts', r.index === 500, 'fired at block ' + r.index + ', signal starts at 500');

  // 3. THE PLANT: the lane's 4x-floor threshold. Must be refused, and the note must say why.
  let refused = false, note = '';
  try { detect(sig, { threshold: LEVELS.tone * 4 }); }
  catch (e) { refused = true; note = e.message; }
  pass('4x the floor is refused (0.39 dB of headroom on the attack)', refused, note);

  // 4. The same signal with the burst 6 dB quieter than the body but still 12 dB over the tone must
  //    still be found: the threshold follows the two measured levels, not a multiple of the floor.
  const quiet = LEVELS.firstAttack * 0.5;   // 0.0037, i.e. 6.4 dB over the tone
  const sig2 = tone.slice();
  for (let i = 300; i < 317; i++) sig2[i] = { t: i * 128 / 32000, peak: quiet };
  r = detect(sig2, { quietest: quiet });
  pass('a signal 6 dB quieter is still found', r.index === 300, 'threshold ' + r.threshold.toFixed(6) + ', margins ' + JSON.stringify(r.margins));

  for (const t of out) console.log((t.pass ? 'PASS  ' : 'FAIL  ') + t.name + (t.note ? '  [' + t.note + ']' : ''));
  const bad = out.filter(t => !t.pass).length;
  console.log((out.length - bad) + '/' + out.length + ' selftest assertions pass');
  return bad === 0;
}

module.exports = { LEVELS, MIN_MARGIN_DB, threshold, margins, detect, selftest };

if (require.main === module) {
  console.log('levels it has to separate: tone ' + LEVELS.tone + ', first attack ' + LEVELS.firstAttack + ', body ' + LEVELS.body);
  console.log('default threshold ' + threshold(LEVELS.tone, LEVELS.firstAttack).toFixed(6) + ' (geometric mean of tone and first attack)');
  console.log('at 4x the floor: ' + JSON.stringify(margins(LEVELS.tone, LEVELS.firstAttack, LEVELS.tone * 4)));
  console.log('');
  process.exit(selftest() ? 0 : 1);
}
