// The loudness anchor must be a published standard, measured by a meter that shares no code with the
// engine.
//
// The engine anchors the export on its own RMS measure against EXPORT_RMS_DB = -18 dBFS RMS, a constant
// this lane chose. That is a self-computed target: it can catch a change, it cannot show the delivered
// file sits where anything outside this repository says it should. This test supplies the external half -
// ITU-R BS.1770-4 / EBU R128 integrated loudness, implemented in tools/measure/lufs.mjs - and checks it
// against the recommendation's own calibration signals before using it on anything of ours.
//
// The calibration is the part that must pass: EBU Tech 3341's first test signals read -23.0 LUFS on a
// conforming meter. A meter that is 3 dB out would move an anchor wrongly and look perfectly healthy.
//
//   node test/loudness-standard.test.mjs [take.wav ...]
//
// With takes supplied it also reports each one's integrated loudness, its crest factor, and the spread across
// them. The spread is the measurement that matters for the anchor: a single RMS constant cannot hold a LUFS
// target across material whose crest differs, and the number says by how much - so the crest is printed beside
// every take, and a take whose crest differs by 6 dB is a different test of the anchor than one that differs by
// 0.5.
//
// A take is a whole piece exported through the app's own #wav button, with nothing muted and no dry path. Two
// things that look like takes and are not: a dry sum, which never met the anchor, and a mute-in-mix print, which
// carries the anchor's gain applied to a mix with a bus removed - its level is a property of the muting. Both
// were accepted here before this line was written, and the second one produced a 6.6 LU "shortfall" that did not
// exist (docs/EVIDENCE.md). This test cannot tell them from a master by inspection, so it says what a take is.
//
// Two takes minimum: a spread across one take is always zero and always passes, which is a check that cannot
// fail.
//
// AND THE TAKES MUST BE FROM ONE BUILD. Across two builds the spread measures the builds, not the anchor: the
// served page's build exported the Lacrimosa at -15.16 LUFS and the tree's at -14.06, which is a 1.10 LU build
// difference and not an anchor defect (docs/EVIDENCE.md, "What the live page serves").
//
// AND AT THE MASTER THE SPREAD CHECK IS A REGRESSION MONITOR, NOT A PROOF OF THE ANCHOR. The chain's compressor
// equalises crest on the way in - two masters as different as solo piano and choir with orchestra came out 0.23
// dB apart in crest - so an RMS anchor has almost nothing to disagree with and the spread passes on any
// material (0.06 LU measured). What that means: this check alarms if the compressor stops equalising, and it
// says nothing about how the anchor behaves on material whose crest varies, because at the master such material
// does not arrive. The anchor's behaviour on unequalled crest is measurable at a bus or a stem - two bus prints
// read 1.02 LU apart through the same anchor - and that is a different test, not this one. The crest-equality
// check below is the one here that can fail.
import fs from 'node:fs';
import { integratedLufs } from '../tools/measure/lufs.mjs';

let fail = 0, unrun = false;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };

function readWav(path) {
  const buf = fs.readFileSync(path);
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4), size = buf.readUInt32LE(pos + 4), body = pos + 8;
    if (id === 'fmt ') fmt = { channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    if (id === 'data') { data = buf.subarray(body, Math.min(body + size, buf.length)); break; }
    pos = body + size + (size % 2);
  }
  const bytes = fmt.bits / 8, frames = Math.floor(data.length / (bytes * fmt.channels));
  const chans = Array.from({ length: fmt.channels }, () => new Float64Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < fmt.channels; c++) {
    const o = (i * fmt.channels + c) * bytes;
    chans[c][i] = fmt.bits === 16 ? data.readInt16LE(o) / 32768 : data.readInt32LE(o) / 2147483648;
  }
  return { rate: fmt.rate, channels: chans, frames };
}

function sine(dbfsPerChannel, rate, seconds, channels) {
  const n = rate * seconds, amp = Math.SQRT2 * Math.pow(10, dbfsPerChannel / 20);
  return { rate, frames: n, channels: Array.from({ length: channels }, () => {
    const a = new Float64Array(n);
    for (let i = 0; i < n; i++) a[i] = amp * Math.sin(2 * Math.PI * 1000 * i / rate);
    return a;
  }) };
}

// EBU Tech 3341 test signals: a 1 kHz sine whose level is -23 dBFS reads -23.0 LUFS, mono and as a
// stereo pair, and the same relation holds at any level.
const mono23 = integratedLufs(sine(-23, 48000, 5, 1));
check('mono 1 kHz at -23 dBFS reads -23.0 LUFS', Math.abs(mono23 + 23) <= 0.1, mono23.toFixed(2) + ' LUFS');
const st26 = integratedLufs(sine(-26, 48000, 5, 2));
check('stereo pair at -23 dBFS total reads -23.0 LUFS', Math.abs(st26 + 23) <= 0.1, st26.toFixed(2) + ' LUFS');
const mono20 = integratedLufs(sine(-20, 48000, 5, 1));
check('the relation holds at -20 dBFS too', Math.abs(mono20 + 20) <= 0.1, mono20.toFixed(2) + ' LUFS');
const quiet = integratedLufs(sine(-60, 48000, 5, 1));
check('and at -60 dBFS, so the absolute gate is not biting early', Math.abs(quiet + 60) <= 0.2, quiet.toFixed(2) + ' LUFS');

const takes = process.argv.slice(2).filter(f => fs.existsSync(f));
// A spread across one take is always zero and always passes, so one take is UNRUN, not a pass. Two are the
// minimum for the question the check asks, and they should be different material: two exports of the same
// piece on the same build are deterministic to a few LSB and their spread measures nothing.
if (takes.length === 1) {
  console.log('UNRUN  the anchor spread needs at least two takes - one take has no spread to measure');
  unrun = true;
} else if (takes.length) {
  const crest = w => {
    let peak = 0, sum = 0, n = 0;
    for (const c of w.channels) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > peak) peak = a; sum += c[i] * c[i]; n++; }
    const rms = Math.sqrt(sum / Math.max(1, n));
    return { crestDb: 20 * Math.log10(peak / Math.max(1e-12, rms)), rmsDb: 20 * Math.log10(Math.max(1e-12, rms)) };
  };
  const rows = takes.map(f => { const w = readWav(f); return Object.assign({ f, l: integratedLufs(w) }, crest(w)); });
  for (const r of rows) console.log(`      ${r.l.toFixed(2)} LUFS   crest ${r.crestDb.toFixed(2)} dB   rms ${r.rmsDb.toFixed(2)} dBFS   ${r.f}`);
  const spread = Math.max(...rows.map(r => r.l)) - Math.min(...rows.map(r => r.l));
  const crestSpread = Math.max(...rows.map(r => r.crestDb)) - Math.min(...rows.map(r => r.crestDb));
  console.log(`      spread across ${rows.length} takes: ${spread.toFixed(2)} LU, crest differs by ${crestSpread.toFixed(2)} dB`);
  check('the anchor holds one loudness target across takes (0.5 LU)', spread <= 0.5, spread.toFixed(2) + ' LU spread');
  // The spread above is a REGRESSION MONITOR at the master, not a proof: the chain's compressor equalises crest
  // before the anchor sees it, so an RMS anchor has almost nothing to disagree with and the spread stays small
  // on any material. Measured on two masters whose crest differs by 0.23 dB it read 0.06 LU; the same anchor
  // read 1.02 LU apart on two pre-equalisation bus prints. This check is the one with a live failure mode: if
  // the compressor stops equalising crest, the delivered crests separate and this fires, which is what turns
  // the monitor's silence into information.
  check('the chain equalises crest across takes (1.0 dB)', crestSpread <= 1.0, crestSpread.toFixed(2) + ' dB crest spread');
} else {
  // UNRUN, not a pass: with no takes this test has not measured the anchor at all, and a green here would
  // report a total it cannot account for. The runner counts it as unrun and the suite does not go green.
  console.log('UNRUN  the anchor spread needs takes - pass WAV paths: node test/loudness-standard.test.mjs A.wav B.wav');
  unrun = true;
}

console.log(unrun ? `\n${fail} failed, 1 unrun` : (fail ? `\n${fail} failed` : '\nall loudness checks pass'));
process.exit(fail || unrun ? 1 : 0);
