#!/usr/bin/env node
// Integrated loudness to ITU-R BS.1770-4 / EBU R128, written from the recommendation and sharing no code
// with the engine. This is the independent meter the loudness anchor is now asserted against: the engine
// anchors the export on its own RMS measure, and a target that is only checked by the meter that produced
// it is a regression guard, not a measurement of loudness.
//
// Implementation follows BS.1770-4:
//   - K-weighting: a high-shelf (stage 1) and a high-pass (stage 2), coefficients derived here from the
//     recommendation's analog prototype at the sample rate, not copied from the engine;
//   - mean square per channel over 400 ms blocks with 75 % overlap;
//   - channel weights 1.0 for L and R (the recommendation's G for L/R);
//   - absolute gate at -70 LUFS, then relative gate at -10 LU below the ungated loudness;
//   - loudness = -0.691 + 10 log10(sum of weighted mean squares).
//
// usage: node tools/measure/lufs.mjs FILE.wav [FILE.wav ...]
//        prints integrated LUFS, loudness range is NOT implemented (that needs the short-term distribution)

import fs from 'node:fs';

function readWav(path) {
  const buf = fs.readFileSync(path);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a WAV: ' + path);
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4), size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') fmt = { format: buf.readUInt16LE(body), channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    if (id === 'data') { data = buf.subarray(body, Math.min(body + size, buf.length)); break; }
    pos = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('missing fmt or data chunk');
  const bytes = fmt.bits / 8, frames = Math.floor(data.length / (bytes * fmt.channels));
  const chans = Array.from({ length: fmt.channels }, () => new Float64Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < fmt.channels; c++) {
      const o = (i * fmt.channels + c) * bytes;
      let v;
      if (fmt.bits === 16) v = data.readInt16LE(o) / 32768;
      else if (fmt.bits === 24) v = ((data.readUInt8(o) | (data.readUInt8(o + 1) << 8) | (data.readInt8(o + 2) << 16)) << 8 >> 8) / 8388608;
      else if (fmt.bits === 32 && fmt.format === 3) v = data.readFloatLE(o);
      else if (fmt.bits === 32) v = data.readInt32LE(o) / 2147483648;
      else throw new Error('unsupported bit depth ' + fmt.bits);
      chans[c][i] = v;
    }
  }
  return { rate: fmt.rate, channels: chans, frames };
}

// BS.1770-4 K-weighting, derived from the analog prototype in the recommendation.
function kWeight(rate) {
  // stage 1: high shelf, f0 = 1681.974450955533 Hz, G = 3.999843853973347 dB, Q = 0.7071752369554196
  const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  const K = Math.tan(Math.PI * f0 / rate), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  const a0 = 1 + K / Q + K * K;
  const shelf = {
    b0: (Vh + Vb * K / Q + K * K) / a0, b1: 2 * (K * K - Vh) / a0, b2: (Vh - Vb * K / Q + K * K) / a0,
    a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0,
  };
  // stage 2: high pass, f0 = 38.13547087602444 Hz, Q = 0.5003270373238773
  const f1 = 38.13547087602444, Q1 = 0.5003270373238773;
  const K1 = Math.tan(Math.PI * f1 / rate);
  const a01 = 1 + K1 / Q1 + K1 * K1;
  const hp = {
    b0: 1 / a01, b1: -2 / a01, b2: 1 / a01,
    a1: 2 * (K1 * K1 - 1) / a01, a2: (1 - K1 / Q1 + K1 * K1) / a01,
  };
  return { shelf, hp };
}

function applyBiquad(x, c) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

export function integratedLufs({ rate, channels }) {
  const { shelf, hp } = kWeight(rate);
  const weighted = channels.map(ch => applyBiquad(applyBiquad(ch, shelf), hp));
  const blockLen = Math.round(0.400 * rate), hop = Math.round(0.100 * rate);
  const n = weighted[0].length;
  const blocks = [];
  for (let s = 0; s + blockLen <= n; s += hop) {
    let sum = 0;
    for (const ch of weighted) {
      let acc = 0;
      for (let i = s; i < s + blockLen; i++) acc += ch[i] * ch[i];
      sum += acc / blockLen;               // channel weight 1.0 for L/R
    }
    blocks.push(sum);
  }
  if (!blocks.length) return null;
  const lufs = (ms) => -0.691 + 10 * Math.log10(ms + 1e-300);
  const absGated = blocks.filter(ms => lufs(ms) > -70);
  if (!absGated.length) return -Infinity;
  const ungated = lufs(absGated.reduce((a, b) => a + b, 0) / absGated.length);
  const relGated = absGated.filter(ms => lufs(ms) > ungated - 10);
  const mean = relGated.reduce((a, b) => a + b, 0) / relGated.length;
  return lufs(mean);
}

if (import.meta.url === 'file://' + process.argv[1]) {
  for (const f of process.argv.slice(2)) {
    const w = readWav(f);
    const l = integratedLufs(w);
    console.log(`${f}  ${(w.frames / w.rate).toFixed(2)} s  ${w.channels.length} ch  ${l === null ? 'no blocks' : l.toFixed(2) + ' LUFS'}`);
  }
}
