// The export must stop where the sound stops, and the progress readout must only rise.
//
// Two measured defects behind this test, both from pressing the real Download WAV button:
//   1. The file was 186.0005 s for a 180 s piece, and the last 1.707 s was exact digital
//      zero. Correct tail, pointless padding: every player then shows a duration longer
//      than the piece for no audible reason.
//   2. The readout printed 34, 83, 39, 87, 43, 91, 94, 47 during one export. Slices render
//      in parallel and reported (k + f) / n, so a late slice's early fraction arrived after
//      an early slice's late one.
//
//   node test/wav-export.test.mjs
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
function extract(name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`${name} not found in js/engine.js`);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
}
let fail = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };

// ---- progress reporter: monotonic under out-of-order, interleaved slice reports ----
const reporter = new Function('window', `${extract('progressReporter')}\nreturn progressReporter;`)({});
{
  const seen = [];
  const n = 4, report = reporter(n, f => seen.push(f));
  // the order that produced the backwards readout: a late slice reporting early
  for (const [k, f] of [[3, .1], [0, .9], [2, .05], [1, .5], [3, .4], [0, 1], [2, .6], [1, .95], [3, 1], [2, 1], [1, 1]]) report(k, f);
  let mono = true; for (let i = 1; i < seen.length; i++) if (seen[i] < seen[i - 1] - 1e-12) mono = false;
  check('progress never goes backwards', mono, seen.map(x => Math.round(x * 100) + '%').join(' '));
  check('progress ends at 100%', Math.abs(seen[seen.length - 1] - 1) < 1e-9);
  const rep = reporter(n, null);
  rep(0, 0.5); // no callback must not throw
  check('reporter tolerates a missing callback', true);
}

// ---- wav(): the file stops at the last non-zero sample ----
// Every top-level constant, not a hand-picked two: the first version listed EXPORT_RMS_DB and SINC_PHASES
// and broke the moment exportGains started reading EXPORT_LUFS.
// The engine's own scope is the two-space indent; a deeper const belongs to a function body and must not
// be hoisted here (hoisting one shadowed a generator seed and the module would not even parse).
const consts = (src.match(/\n  const [A-Z_][A-Z0-9_]* = [^;{}()]*;/g) || []).join('\n') + '\nlet lastExport = null;';
// Every function wav() and exportGains() call has to be listed here, and a missing one is a crash at the
// first call, not a compile error: `integratedLoudness` was added to exportGains and left out of this list,
// so the six checks below stopped running while the three above them kept printing PASS.
const wavFn = new Function('window', `${consts}\n${extract('kWeights')}\n${extract('integratedLoudness')}\n${extract('truePeakEnv')}\n${extract('sincTruePeak')}\n${extract('limitFor')}\n${extract('exportGains')}\n${extract('wav')}\nreturn wav;`)({});
{
  const sr = 44100, secs = 3, n = sr * secs, tail = Math.floor(sr * 1.2);
  // The silent region is NOT exact zero: it is sub-LSB noise, the way a hall really decays
  // through its last 90 dB. The first version of this trim tested the float instead of the
  // written sample and cut nothing - this case is what caught it.
  const mk = amp => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = i < n - tail ? amp * Math.sin(2 * Math.PI * 220 * i / sr) : (i % 2 ? 1e-7 : -1e-7); return d; };
  const buf = {length: n, numberOfChannels: 2, sampleRate: sr, getChannelData: c => [mk(.3), mk(.25)][c]};
  const blob = wavFn(buf);
  const ab = await blob.arrayBuffer(), v = new DataView(ab);
  const u32 = o => v.getUint32(o, true), u16 = o => v.getUint16(o, true);
  const dataBytes = u32(40), ch = u16(22), bits = u16(34);
  const frames = dataBytes / (ch * bits / 8);
  check('RIFF/WAVE header written', v.getUint8(0) === 82 && v.getUint8(8) === 87, `${ab.byteLength} bytes`);
  check('chunk sizes agree with the buffer', 36 + dataBytes === ab.byteLength - 8, `declared ${36 + dataBytes}, actual ${ab.byteLength - 8}`);
  check('no trailing digital zero frames', frames <= n - tail + 1 && frames > n - tail - 2, `${frames} frames vs signal end ${n - tail}`);
  check('duration is the sound, not the render window', frames / sr < secs, `${(frames / sr).toFixed(3)} s of a ${secs} s buffer`);
  const pcm = new Int16Array(ab, 44, frames * ch);
  check('last frame is not silent', pcm[frames * ch - 1] !== 0 || pcm[frames * ch - 2] !== 0);
  check('peak respects the -1 dBTP ceiling', Math.abs(pcm.reduce((m, x) => Math.max(m, Math.abs(x)), 0) / 32768) <= Math.pow(10, -1 / 20) + 1e-3);
}

console.log(fail ? `\n${fail} failed` : '\nall checks passed');
process.exit(fail ? 1 : 0);
