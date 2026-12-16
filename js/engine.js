// Aurelia audio engine: sampled orchestra (CC0 VSCO-2 / VCSL) + ensemble formant choir + hall.
// Plays note events extracted from a written score. No MIDI files, no recordings of the piece.
'use strict';
const Engine = (() => {
  const SAMPLE_SETS = ['violins','violas','cellos','basses','flute','oboe','clarinet','bassoon','horn','trumpet','trombone','timpani','organ','piano'];
  // Per-set mix level, read at the sample-voice call site as MIX[setName]. There is no choir entry: the choir
  // does not go through a sample set, and its level is the literal at its own call site (see choirNote's call).
  // A choir key lived here and nothing read it - the same defect as the formant table's dB column.
  const MIX = {violins:1.0,violas:.9,cellos:.95,basses:.8,flute:.55,oboe:.5,clarinet:.42,bassoon:.5,horn:.55,trumpet:.45,trombone:.38,timpani:.8,organ:.35,piano:.9};
  // THE CLOCK, for measuring how long a press takes to make a sound. An AnalyserNode polled once per
  // animation frame resolves to the 16.7 ms frame grid, which is the same order as the quantity being
  // measured; an AudioWorklet block is 128 samples (4.0 ms at 32 kHz, 2.9 at 44.1), which resolves it.
  // The node is a bit-exact pass-through and reports the first block that clears silence with the
  // context time at the START of that block, so the number is graph exit and not the ear.
  const CLOCK_SRC = `
class AureliaClock extends AudioWorkletProcessor {
  constructor() { super(); this.done = false; this.k = 0; }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    if (inp && inp.length) for (let c = 0; c < out.length; c++) out[c].set(inp[c] || inp[0]);
    let peak = 0, energy = 0;
    if (inp) for (const ch of inp) for (let i = 0; i < ch.length; i++) { const v = ch[i], a = v < 0 ? -v : v; if (a > peak) peak = a; energy += v * v; }
    // ENERGY AS WELL AS PEAK. A block peak moves with the phase between overlapping notes; the sum of squares
    // over the same block does not, because phase cancels in it. Two presses that differ in peak and agree in
    // energy are the same audio with a different phase relationship, which is not a level defect.
    // EVERY BLOCK FOR THE FIRST FOUR SECONDS, not only the first non-silent one. The first non-silent block is
    // NOT the first note: this graph always has a noise component (the room tone at minimum), so a
    // threshold of 1e-6 fires on the noise floor and reports the moment the graph came up rather than the
    // moment music did. Measured 2026-12-16: with the tone on the first block was 92.9 ms at peak 1.7e-3,
    // and with AURELIA_NOTONE the first block was still 238 ms at peak 5e-5. The blocks are what let the
    // caller separate floor from signal; the trigger belongs there, where the floor can be measured first.
    if (this.k++ < 1400) this.port.postMessage({ t: currentTime, peak: peak, energy: energy, k: this.k });
    if (!this.done && peak > 1e-6) { this.done = true; this.port.postMessage({ t: currentTime, peak: peak, first: true }); }
    return true;
  }
}
registerProcessor('aurelia-clock', AureliaClock);
`;
  const REL = {violins:.32,violas:.32,cellos:.35,basses:.35,flute:.2,oboe:.2,clarinet:.22,bassoon:.22,horn:.3,trumpet:.22,trombone:.28,timpani:1.8,organ:.25,piano:.6};
  const ATT = {violins:.035,violas:.035,cellos:.04,basses:.05,flute:.02,oboe:.015,clarinet:.02,bassoon:.02,horn:.03,trumpet:.012,trombone:.02,timpani:.002,organ:.02,piano:.002};
  // Bound on the per-note divisor. It exists to stop a badly recorded sample running away, and it
  // was set at 2.5 when the divisor was a guess. It now fights a correction measured from the audio
  // itself, and it binds on exactly one zone - violins 59.022, soft layer, which needs 2.641 at its
  // own written pitch and 2.768 a semitone above. Raised to 3.0, above what the measurement asks for
  // and no further; the load-time warning stays, because a zone that needs 2.6 should still say so.
  const NORM_CLAMP = 3.0;
  const cache = {};           // name -> {buffer, shift, zones}
  const levelTables = {};     // name -> 'applied' | 'missing' | 'stale' | 'incomplete'
  let decodeCtx = null;

  async function sha256hex(buf) {
    if (!(window.crypto && crypto.subtle)) return null;
    const d = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // The recorded layers of one pitch do not deliver the same level per unit of lvl, and the gap
  // grows with pitch: measured on one note alone, dry, no compressor, the loud layer (zone
  // velocity 3) delivers 1.05, 0.91 and 2.03 dB less than the soft layer (zone velocity 1) at C2,
  // C3 and C4. So the mp->mf step, the only step that crosses the layer boundary, delivers 0.70,
  // 0.84 and -0.29 dB where the score asks for 1.74 - and at C4 the layers are not even monotonic
  // (docs/EVIDENCE.md). The cause is that the divisor above is one scalar per pitch group and the
  // layers are separate samples with their own envelope and decay, so no scalar drawn from the
  // group can correct a relationship inside it.
  //
  // The correction is a table MEASURED FROM THE AUDIO at build time by
  // tools/measure/gen-layer-levels.js, not a set of numbers written here: each layer divided by its
  // own measured delivered efficiency against the group's anchor layer, which is the same zone the
  // divisor above was already taken from, so the loudest layer keeps its absolute level and the soft
  // layers come down to it. The table carries the sha256 of the mp3 it was measured from, so a
  // regenerated sample cannot inherit a stale table, and a table that does not cover every zone of
  // the set throws instead of silently falling back to the uncorrected divisor.
  async function applyLayerLevels(name, zones, hash) {
    let t = null;
    try {
      const r = await fetch(`samples/${name}.levels.json`);
      if (r.ok) t = await r.json();
    } catch (e) { t = null; }
    if (!t) {
      levelTables[name] = 'missing';
      console.warn(`samples/${name}.levels.json is missing: ${name} is playing with the uncorrected per-pitch divisor, so its dynamics are wrong. Run tools/measure/gen-layer-levels.js.`);
      return false;
    }
    if (hash && t.mp3_sha256 && t.mp3_sha256 !== hash) {
      levelTables[name] = 'stale';
      throw new Error(`samples/${name}.levels.json was measured from a different ${name}.mp3 - regenerate it with tools/measure/gen-layer-levels.js`);
    }
    const key = z => `${z.pitch.toFixed(3)}|${z.vel}`;
    const eff = new Map(t.zones.map(e => [`${e.pitch.toFixed(3)}|${e.vel}`, e.eff]));
    const missing = zones.filter(z => !eff.has(key(z)));
    if (missing.length) {
      levelTables[name] = 'incomplete';
      throw new Error(`samples/${name}.levels.json covers ${t.zones.length} zones and the set has ${zones.length}; missing ${missing.map(z => z.pitch.toFixed(3) + '/' + z.vel).join(', ')}`);
    }
    const curves = new Map((t.curves || []).map(c => [`${c.pitch.toFixed(3)}|${c.vel}`, c.eff]));
    for (const z of zones) {
      let anchorZone = null;
      for (const o of zones) if (Math.abs(o.pitch - z.pitch) < .6 && Math.abs(o.rms / o.gain - z.grp) < 1e-9) { if (!anchorZone || eff.get(key(o)) > eff.get(key(anchorZone))) anchorZone = o; }
      z.base = z.norm;
      z.anchorZone = anchorZone;
      z.eff = eff.get(key(z));
      z.curve = curves.get(key(z)) || null;
      const worst = (z.curve ? z.curve.map(c => c[1]) : [z.eff]).reduce((m, e) => Math.max(m, anchorZone ? z.base * (effAt(anchorZone, z.pitch) / e) : z.base), 0);
      if (worst > NORM_CLAMP) console.warn(`${name} ${key(z)} corrected divisor reaches ${worst.toFixed(2)}, above the ${NORM_CLAMP} clamp, so it will be short of its correction`);
    }
    levelTables[name] = 'applied';
    return true;
  }

  // ---------- sample loading ----------
  const loadingSets = new Map();
  async function loadSet(name, onProgress) {
    if (cache[name]) return cache[name];
    // Eager loading, idle prefetch and Play can meet while a set is still downloading. Share the pending
    // fetch, decode and table check, not only the completed set. Clear failures too, so Play can retry.
    if (!loadingSets.has(name)) loadingSets.set(name, fetchSet(name).finally(() => loadingSets.delete(name)));
    const set = await loadingSets.get(name);
    onProgress && onProgress(name);
    return set;
  }
  async function fetchSet(name) {
    if (!decodeCtx) decodeCtx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 32000);
    const [meta, bin] = await Promise.all([
      fetch(`samples/${name}.json`).then(r => { if (!r.ok) throw new Error('missing ' + name); return r.json(); }),
      fetch(`samples/${name}.mp3`).then(r => { if (!r.ok) throw new Error('missing ' + name); return r.arrayBuffer(); })
    ]);
    // hash the bytes BEFORE decoding: decodeAudioData detaches the ArrayBuffer it is given, so a
    // digest taken afterwards is a digest of nothing. Caught by the table guard refusing to load.
    const mp3Hash = await sha256hex(bin);
    const buffer = await new Promise((res, rej) => decodeCtx.decodeAudioData(bin, res, rej));
    // locate the alignment click (written at meta.marker seconds) to cancel MP3 encoder delay
    const d = buffer.getChannelData(0), sr = buffer.sampleRate, lim = Math.min(d.length, sr * 0.3);
    let at = -1; for (let i = 0; i < lim; i++) if (Math.abs(d[i]) > 0.25) { at = i; break; }
    const shift = at >= 0 ? at / sr - meta.marker : 0;
    const zones = meta.zones.map(z => ({...z, start: z.start + shift}));
    // One level constant per pitch, taken from the loudest layer at that pitch. This is the set's
    // absolute anchor and nothing more: it is a single scalar for the whole pitch group, so it can
    // set where the pitch sits in the mix and cannot correct a relationship between two layers
    // INSIDE the group. That relationship is what the per-layer table below fixes.
    zones.forEach(z => {
      let g = 0;
      for (const o of zones) if (Math.abs(o.pitch - z.pitch) < .6) g = Math.max(g, o.rms / o.gain);
      z.grp = g || z.rms / z.gain;
      z.norm = .16 / Math.max(.02, z.grp * .95);
    });
    await applyLayerLevels(name, zones, mp3Hash);
    return (cache[name] = {buffer, zones});
  }

  // ---------- instrument mapping from written part names ----------
  function instrumentFor(label) {
    const s = (label || '').toLowerCase();
    const has = (...k) => k.some(x => s.includes(x));
    // THE BASSET HORN IS THE COLOUR THAT IDENTIFIES THIS PIECE, AND IT WAS MAPPING SILENTLY. 'Corni di bassetto' sat
    // inside the clarinet test, so the Lacrimosa's basset horns played the clarinet set with nothing said - while the
    // harp, one line down, is flagged as a substitution. It is still played by the clarinet set, because the library has
    // no basset horn; what changes is that it says so. Same shape as the harp's flag, and no sound changes.
    if (has('corni di bassetto','basset')) return {sets:['clarinet'], substituted:'corni di bassetto played by the clarinet set'};
    if (has('clarinet','klarinette','clarinetto')) return {sets:['clarinet']};
    if (has('violoncello e contrab','cello e basso','basso continuo','vc. cb','violoncelli e bassi')) return {sets:['cellos','basses'], oct:[0,-12]};
    if (has('contrab','double bass','kontrabass')) return {sets:['basses']};
    if (has('violoncell','cello')) return {sets:['cellos']};
    if (has('viola','bratsche')) return {sets:['violas']};
    if (has('violin','violino','geige')) return {sets:['violins']};
    if (has('piccolo','flute','flauto','flöte')) return {sets:['flute']};
    if (has('oboe')) return {sets:['oboe']};
    if (has('bassoon','fagott')) return {sets:['bassoon']};
    if (has('trombone','tromboni','posaune','tuba')) return {sets:['trombone']};
    if (has('trumpet','tromba','trombe','trompete')) return {sets:['trumpet']};
    if (has('horn','corno','corni')) return {sets:['horn']};
    if (has('timpan','pauke','kettle')) return {sets:['timpani']};
    if (has('organ','organo','orgel')) return {sets:['organ']};
    if (has('soprano','sopran','treble voice')) return {choir:'S'};
    if (has('alto','contralto','mezzo')) return {choir:'A'};
    if (has('tenor')) return {choir:'T'};
    if (has('baritone','bass voice','basso','bass')) return {choir:'B'};
    if (has('choir','chorus','voice','vocal','coro')) return {choir:'A'};
    if (has('string','strings','streicher')) return {sets:['violins']};
    if (has('piano','pianoforte','klavier')) return {sets:['piano']};
    // The harp has no set of its own - SAMPLE_SETS carries no harp - so it plays the piano's. That is a
    // substitution rather than a mapping, and it is named here so it is on the record: the Swan Lake score
    // prints an Arpa part and it sounds as a piano (docs/EVIDENCE.md, "Every written part name, and the three
    // that reached the catch-all").
    if (has('harp','arpa','harpe')) return {sets:['piano'], substituted:'harp played by the piano set'};
    // Nothing named this instrument. It still plays, because a silent part is worse than a wrong one, but it
    // says so once: before this line existed the fallback was indistinguishable from a deliberate mapping and
    // three shipped part names rode it without a word.
    if (!instrumentFor.warned) instrumentFor.warned = new Set();
    if (!instrumentFor.warned.has(s)) { instrumentFor.warned.add(s); console.warn('instrumentFor: no mapping for "' + label + '", playing the piano set'); }
    return {sets:['piano'], unmapped:true};
  }

  // ---------- choir: ensemble formant voices ----------
  // Csound-style formant table: freqs and bandwidths, per part and vowel.
  //
  // The third array used to be per-formant levels in dB. It was never applied: the Klatt cascade below makes the
  // vowel's relative levels emerge from the resonators in series, and the dB column was the earlier "glued on"
  // version left in place. A column nothing reads is a trap - two of us reasoned about the choir's presence band
  // from those numbers before an A/B proved the column inert (docs/EVIDENCE.md, "The formant table's amplitude
  // column is dead data"). It is deleted rather than kept as history.
  const F = {
    S:{a:[[800,1150,2900,3900,4950],[80,90,120,130,140]],e:[[350,2000,2800,3600,4950],[60,100,120,150,200]],i:[[270,2140,2950,3900,4950],[60,90,100,120,120]],o:[[450,800,2830,3800,4950],[70,80,100,130,135]],u:[[325,700,2700,3800,4950],[50,60,170,180,200]]},
    A:{a:[[800,1150,2800,3500,4950],[80,90,120,130,140]],e:[[400,1600,2700,3300,4950],[60,80,120,150,200]],i:[[350,1700,2700,3700,4950],[50,100,120,150,200]],o:[[450,800,2830,3500,4950],[70,80,100,130,135]],u:[[325,700,2530,3500,4950],[50,60,170,180,200]]},
    T:{a:[[650,1080,2650,2900,3250],[80,90,120,130,140]],e:[[400,1700,2600,3200,3580],[70,80,100,120,120]],i:[[290,1870,2800,3250,3540],[40,90,100,120,120]],o:[[400,800,2600,2800,3000],[40,80,100,120,120]],u:[[350,600,2700,2900,3300],[40,60,100,120,120]]},
    B:{a:[[600,1040,2250,2450,2750],[60,70,110,120,130]],e:[[400,1620,2400,2800,3100],[40,80,100,120,120]],i:[[250,1750,2600,3050,3340],[60,90,100,120,120]],o:[[400,750,2400,2975],[40,80,100,120]],u:[[350,600,2400,2675,2950],[40,80,100,120,120]]}
  };
  function vowelOf(syl, prev) {
    if (!syl) return prev || 'a';
    let s = syl.toLowerCase().replace(/[^a-zäöüéèàíóú]/g, '').replace(/^qu/, 'q').replace(/ae/g, 'e');
    const m = s.match(/[aeiouyäöüéèàíóú]/);
    if (!m) return prev || 'a';
    return ({y:'i',ä:'e',ö:'e',ü:'u',é:'e',è:'e',à:'a',í:'i',ó:'o',ú:'u'})[m[0]] || m[0];
  }
  function vowelSeqOf(syl, prev) {
    if (!syl) return [prev || 'a'];
    let t = syl.toLowerCase().replace(/[^a-zäöüéèàíóú]/g, '').replace(/^qu/, 'q').replace(/ae/g, 'e');
    const map = {y:'i',ä:'e',ö:'e',ü:'u',é:'e',è:'e',à:'a',í:'i',ó:'o',ú:'u'};
    const seq = [...t].filter(c => /[aeiouyäöüéèàíóú]/.test(c)).map(c => map[c] || c);
    return seq.length ? seq.slice(0, 2) : [prev || 'a'];
  }
  function onsetOf(syl) {
    if (!syl) return null;
    const c = syl.toLowerCase().replace(/[^a-z]/g, '')[0];
    if (!c || 'aeiou'.includes(c)) return null;
    if ('sczfx'.includes(c)) return {f:6500, q:.7, d:.07, g:.5};
    if ('tkqp'.includes(c)) return {f:3200, q:.8, d:.02, g:.9};
    if ('dgb'.includes(c)) return {f:1800, q:.7, d:.016, g:.45};
    if ('hj'.includes(c)) return {f:1500, q:.55, d:.06, g:.25};
    return null; // l, m, n, r, v, w: voiced onsets, handled by softer attack
  }
  // Three glottal-source variants (different spectral tilts) so the section does not share one buzz.
  const glottalWaves = new Map(); // ctx -> [wave per source-tilt variant]
  // THE TILT IS THE LEVER, AND IT IS NOT THE SAME LEVER AT EVERY PITCH. The default glottal roll-off is 1.8-2.2,
  // and it is what leaves the choir with almost no energy between its harmonics: the critic measured 86-92 per cent
  // of the 5-10 kHz band inter-harmonic, while the pulse variant at 1.0-1.3 moves presence from 1.23 to 3.16 per cent
  // and presence:air from 2.2:1 to 20.3:1 on the same note. The pulse variant is too much everywhere though - it
  // overshoots by a factor of two at midi 72 - so the correction has to be largest at the bottom and near zero at the
  // top. AURELIA_TILT_DROP is that curve's depth: the tilt is reduced by drop * (72 - midi) / 24, clamped to the
  // 48-72 range, so midi 48 gets the full drop, midi 60 gets half of it and midi 72 gets none. 0 is the shipped
  // behaviour and the default; a number is a candidate under measurement.
  function tiltFor(f0, v) {
    let tilt = window.AURELIA_VOICE === 'pulse' ? ([1.0, 1.15, 1.3][v] || 1.15) : ([1.8, 2.0, 2.2][v] || 2.0);
    const drop = +window.AURELIA_TILT_DROP || 0;
    if (drop) {
      const midi = 69 + 12 * Math.log2(f0 / 440);
      const k = Math.max(0, Math.min(1, (72 - midi) / 24));
      tilt = Math.max(0.9, tilt - drop * k);
    }
    return Math.round(tilt * 100) / 100;
  }
  function glottal(ctx, v = 0, f0 = 440) {
    let per = glottalWaves.get(ctx);
    if (!per) { per = new Map(); glottalWaves.set(ctx, per); }
    const tilt = tiltFor(f0, v);
    const key = v + ':' + tilt;
    if (per.has(key)) return per.get(key);
    const n = 64, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) { im[k] = 1 / Math.pow(k, tilt) * (k % 2 ? 1 : .85); }
    const w = ctx.createPeriodicWave(re, im); per.set(key, w); return w;
  }
  function noise(ctx) {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    // Fixed seed: the noise is identical in every session.
    //
    // WHAT THAT BUYS, MEASURED 2026-12-16: a re-export is AUDIBLY IDENTICAL AND NOT BYTE-IDENTICAL. Two renders of
    // the same score differ by rms 5.5e-9 against a signal rms of 5.2e-2 - about 1.1e-7 of signal, or -139 dB -
    // with the largest single-sample difference at 1.6e-5 and 62 per cent of samples differing in their last bits.
    // The difference is float32 rounding in the graph, not slice order (one slice differs too), not the aspiration,
    // not the hall and not the tone; a bare oscillator through an OfflineAudioContext is bit-identical twice, so the
    // browser is deterministic and this residual is the graph's own summation. The earlier wording here claimed
    // "one int16 step", which is 3.05e-5 - the right shape and the wrong size, and it invited a hash comparison that
    // must fail. An export is verified by its measured properties, not by its checksum (docs/EVIDENCE.md,
    // "What the nondeterminism actually is").
    const R2 = mulberry32(0x9e3779b9);
    for (let i = 0; i < d.length; i++) d[i] = R2() * 2 - 1;
    return (noiseBuf = b);
  }
  let noiseBuf = null;
  // Deterministic humanization: the randoms used to build one event's nodes come
  // from a generator seeded by that event, so parallel render slices build identical
  // nodes for shared events, and every render of a score is the same take to within
  // one int16 step - not bit-for-bit (docs/EVIDENCE.md, "The neutrality criterion for
  // a renderer change").
  function mulberry32(a) { return function() { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  let R = Math.random;
  const rnd = (a, b) => a + R() * (b - a);
  // Vocal-tract sizes across a real section differ; three "tract groups" shift the whole
  // formant pattern slightly, which is what makes many voices blur into a choir.
  const TRACT = [{s:.94, d:-6}, {s:1, d:0}, {s:1.065, d:6}];
  function choirNote(ctx, out, n, t, dur, amp, singers) {
    const part = n.choir;
    const f0 = 440 * Math.pow(2, (n.pitch - 69) / 12);
    // formant path: optional glide from the previous syllable's vowel, then any diphthong drift
    // A VOWEL THE FORMANT TABLE DOES NOT HAVE IS A CRASH, NOT A MISSING FILTER. vowelSeqOf returns
    // [prev] when the syllable carries no vowel of its own, so an event whose vowel field is anything
    // outside a/e/i/o/u reaches F[part][seq[0]] as undefined and throws "undefined is not iterable".
    // Measured 2026-12-16: an event with vowel 'zzz' throws; the same event with syl null renders. The
    // table has exactly five vowels, so a value outside them has one honest meaning - the neutral one -
    // and it is substituted here, at the indexing site's source, rather than guarded at five call sites.
    const VOK = { a: 1, e: 1, i: 1, o: 1, u: 1 };
    const seq = vowelSeqOf(n.syl, n.vowel || 'a').map(v => (VOK[v] ? v : 'a'));
    const path = [];
    if (n.fromVowel && n.fromVowel !== seq[0]) path.push({v: (VOK[n.fromVowel] ? n.fromVowel : seq[0]), at: 0});
    path.push({v: seq[0], at: path.length ? Math.min(.14, dur * .35) : 0});
    if (seq.length > 1 && seq[1] !== seq[0] && dur > .45) path.push({v: seq[1], at: dur * .5});
    const tuned = v => {
      const ff = F[part][v][0].slice();
      if ((part === 'S' || part === 'A') && f0 > ff[0] * .92) ff[0] = Math.min(f0 * 1.03, ff[0] + (f0 - ff[0]) * .82);
      return ff;
    };
    const [, bw] = F[part][seq[0]];
    const body = ctx.createGain(); body.gain.value = 0;
    // THE CORRECTION MUST SIT BETWEEN THE SOURCE OF THE DEFECT AND THE OUTPUT. With AURELIA_NOTE_OUT the note gets
    // one correction stage that everything it produces passes through: the enveloped voice (body), the voiced-onset
    // murmur and the consonant burst all sum into corrIn, and corrIn is the only thing that reaches the staff bus.
    // The shelf sits at corrIn, after the body envelope, so it can reach what the envelope creates - and the burst
    // can no longer skip it. Each component keeps its own envelope; only the summing point and the correction move.
    // Off by default: the shipped graph is unchanged until this is measured and heard.
    const NOTE_OUT = !!window.AURELIA_NOTE_OUT;
    const airTilt = +window.AURELIA_CHOIR_AIR_TILT || 0;
    const kk = Math.max(0, Math.min(1, (72 - (69 + 12 * Math.log2(f0 / 440))) / 24));
    let corrIn = null;
    // EVERY NODE THIS NOTE CONNECTS TO THE STAFF BUS, so a tap can silence the note's own output without
    // returning early and skipping half its construction. See the tap block at the end of this function.
    const toBus = [];
    if (NOTE_OUT) { corrIn = ctx.createGain(); corrIn.gain.value = 1; body.connect(corrIn); }
    else { body.connect(out); toBus.push(body); }
    const banks = [], bps = [], gouts = [];
    for (let g = 0; g < 3; g++) {
      const bankIn = ctx.createGain(); bankIn.gain.value = 1;
      const gOut = ctx.createGain(); gOut.gain.value = 1 / Math.sqrt(3);
      // Klatt-style cascade: source flows through the resonators in series, so the
      // vowel's relative formant levels emerge naturally instead of being glued on.
      const row = [];
      let head = bankIn;
      const ff = tuned(path[0].v);
      // Assert at the indexing site rather than let a non-finite value surface three lines later as
      // "the provided float value is non-finite". A four-formant table exposed a path that indexes the
      // bandwidth array without a matching formant; this names it instead of describing the symptom.
      // (A length comparison here is wrong, not merely noisy: during a vowel glide ff comes from the
      // PREVIOUS vowel and bw from the current one, so their lengths legitimately differ.)
      // Bound the cascade by BOTH tables: during a vowel glide ff comes from the previous vowel and bw
      // from the current one, so a four-formant vowel reached after a five-formant one asked for a
      // bandwidth that does not exist (index 4, fk 2914, named by the assertion below).
      const nf = Math.min(5, ff.length, bw.length);
      for (let k = 0; k < nf; k++) {
        const fk = ff[k] * TRACT[g].s;
        // A table may carry fewer than five formants. A missing entry is skipped, never turned into a
        // filter with a NaN frequency, so a four-formant voice is a legal voice. (The assertion two lines
        // above is what named this: index 4 of a four-entry table reached the Q assignment as NaN.)
        if (!(fk > 0) || fk > ctx.sampleRate / 2 - 500) { row.push(null); continue; }
        if (!Number.isFinite(bw[k])) throw new Error('formant bandwidth undefined: part ' + part + ' vowel ' + seq[0] +
          ' index ' + k + ' fk ' + fk + ' (filter build)');
        const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = fk; bp.Q.value = fk / (bw[k] * 2.2);
        head.connect(bp); head = bp;
        row.push(bp);
      }
      // lip radiation: about +6 dB/oct above ~1 kHz
      const rad = ctx.createBiquadFilter(); rad.type = 'highshelf'; rad.frequency.value = 1100; rad.gain.value = 11;
      head.connect(rad); rad.connect(gOut);
      bps.push(row);
      // a little direct low-passed source keeps the chest warmth under the formants
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(520, f0 * 2); const lg = ctx.createGain(); lg.gain.value = .12;
      bankIn.connect(lp); lp.connect(lg); lg.connect(gOut);
      // aspiration: air through the same formants, per tract
      const nz = ctx.createBufferSource(); nz.buffer = noise(ctx); nz.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
      // aspiration: the breath that a real voice carries, and the only noise floor this render has.
      // A pulse train is more tonal than the soft wave, so the breath has to come up with it or the
      // flatness falls while the band shares improve (docs/EVIDENCE.md).
      // aspiration: the breath a real voice carries. Test hook AURELIA_NOASP zeroes it so a single
      // voice can be measured without its fixed noise floor dominating a solo LTAS (docs/EVIDENCE.md).
      const ng = ctx.createGain();
      ng.gain.value = window.AURELIA_NOASP ? 0 : (window.AURELIA_VOICE === 'pulse' ? .05 : .016);
      nz.connect(hp); hp.connect(ng); ng.connect(bankIn);
      const air = ctx.createBiquadFilter(); air.type = 'bandpass'; air.frequency.value = 3200; air.Q.value = .45;
      const ag = ctx.createGain(); ag.gain.value = .008 + .032 * amp;
      nz.connect(air); air.connect(ag); ag.connect(gOut);
      nz.start(t, ((n.t + rnd(0, 1.5)) % 2 + 2) % 2); nz.stop(t + dur + .4); // phase locked to piece time: identical across render slices
      // THE CORRECTION THAT CAN BE PITCH-DEPENDENT, because the defect is. At midi 48 the air band is 9.4 times the
      // presence band; at midi 72 it is already 870:1, which says the top is right and should be left alone. AURELIA_
      // CHOIR_AIR_TILT is a per-voice high shelf whose gain is that number in dB at midi 48 and falls linearly to 0 at
      // midi 72, so the low voices are corrected and the top is not touched. 0 is the shipped sound.
      // With NOTE_OUT the single shelf lives at the note's correction stage instead of once per group: three
      // identical shelves on three group paths summed at unity equal one shelf on the sum.
      let voiceOut = gOut;
      if (airTilt && !NOTE_OUT) {
        const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 5000; hs.Q.value = .5;
        hs.gain.value = airTilt * kk; gOut.connect(hs); voiceOut = hs;
      }
      voiceOut.connect(body);
      banks.push(bankIn); gouts.push(gOut);
    }
    // walk the formant path (vowel glide in, diphthong drift)
    if (path.length > 1) {
      for (let i = 1; i < path.length; i++) {
        const ffT = tuned(path[i].v), t0 = t + path[i].at, dt = .12;
        for (let g = 0; g < 3; g++) for (let k = 0; k < 5; k++) {
          const bp = bps[g][k]; if (!bp) continue;
          const fk = ffT[k] * TRACT[g].s; if (fk > ctx.sampleRate / 2 - 500) continue;
          bp.frequency.setValueAtTime(bp.frequency.value, t0);
          bp.frequency.linearRampToValueAtTime(fk, t0 + dt);
          bp.Q.setValueAtTime(bp.Q.value, t0);
          bp.Q.linearRampToValueAtTime(fk / (bw[k] * 2.2), t0 + dt);
        }
      }
    }
    const legato = n.legato ? .1 : .05;
    // test hook: force the envelope attack, so the one constant that differs between a consonant note and a
    // voiced-onset note can be varied on its own. 0/undefined is the shipped value.
    const a = +window.AURELIA_ATTACK || (n.syl ? (onsetOf(n.syl) ? .055 : .1) : .07);
    const end = t + dur + legato;
    // The pulse train carries less energy where the filters pass, so at matched settings it renders
    // 2.4 times quieter than the soft source. That is a level difference, not a timbre one, and it has
    // to be removed before any band or flatness comparison means anything (docs/EVIDENCE.md).
    const SRC_TRIM = window.AURELIA_VOICE === 'pulse' ? 2.40 : 1;
    const peak = amp * (part === 'S' ? .9 : part === 'B' ? 1.15 : 1) * SRC_TRIM;
    if (window.AURELIA_LOG_PATH) window.AURELIA_LOG_PATH.push({stage:'voice', staff:n.staff, choir:part, pitch:n.pitch, amp:+amp.toFixed(5), peak:+peak.toFixed(5), srcTrim:SRC_TRIM, singers, sgBase:+(1 / Math.sqrt(singers) * .32).toFixed(5), gOut:+(1 / Math.sqrt(3)).toFixed(5)});
    body.gain.setValueAtTime(0, t);
    body.gain.linearRampToValueAtTime(peak, t + a);
    body.gain.setTargetAtTime(peak * .88, t + a, .5);
    body.gain.setValueAtTime(peak * (dur > .8 ? .8 : .9), Math.max(t + a + .01, end - .12));
    body.gain.linearRampToValueAtTime(0, end + .08);
    const stopAt = end + .2;
    for (let s = 0; s < singers; s++) {
      const g = s % 3;
      // voices brighten as they sing louder (open quotient drops): pick the source tilt by level
      const gv = amp > .55 ? 0 : amp < .3 ? 2 : 1;
      const o = ctx.createOscillator(); o.setPeriodicWave(glottal(ctx, gv, f0));
      o.frequency.value = f0;
      // scoop up into the note, then hold with a small per-singer offset
      const settle = TRACT[g].d + rnd(-9, 9);
      o.detune.setValueAtTime(settle - rnd(14, 32), t);
      o.detune.linearRampToValueAtTime(settle, t + Math.min(.2, .35 * dur));
      // vibrato: own rate, own late onset, own depth
      const vib = ctx.createOscillator(); vib.frequency.value = rnd(4.3, 6.1);
      const vd = ctx.createGain();
      const von = Math.min(t + dur - .05, t + rnd(.15, .7));
      vd.gain.setValueAtTime(0, t); vd.gain.setValueAtTime(0, von);
      vd.gain.linearRampToValueAtTime(rnd(15, 32), Math.min(t + dur + .1, von + .3));
      vib.connect(vd); vd.connect(o.detune);
      // slow random-walk drift
      const dr = ctx.createOscillator(); dr.frequency.value = rnd(.15, .45); const dg = ctx.createGain(); dg.gain.value = rnd(3, 8); dr.connect(dg); dg.connect(o.detune);
      const sg = ctx.createGain(); const base = 1 / Math.sqrt(singers) * .32 * rnd(.78, 1.12);
      sg.gain.value = base;
      // slow loudness wobble, like breathing
      const al = ctx.createOscillator(); al.frequency.value = rnd(.12, .38);
      const alg = ctx.createGain(); alg.gain.value = base * .16; al.connect(alg); alg.connect(sg.gain);
      o.connect(sg); sg.connect(banks[g]);
      const st = t + rnd(0, Math.min(.024, dur * .12)); // sections attack near-unison; width comes from detune/vibrato, not late entries
      o.start(st); vib.start(st); dr.start(st); al.start(st);
      const sp = stopAt + rnd(0, .06);
      o.stop(sp); vib.stop(sp); dr.stop(sp); al.stop(sp);
    }
    if (NOTE_OUT) {
      if (airTilt) {
        const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 5000; hs.Q.value = .5;
        hs.gain.value = airTilt * kk; corrIn.connect(hs); hs.connect(out); toBus.push(hs);
      } else { corrIn.connect(out); toBus.push(corrIn); }
    }
    // Test hook: render ONE stage of this note to the destination instead of the whole voice, so a
    // spectral feature can be attributed to a stage instead of argued about. The envelope is skipped for
    // the two upstream taps, so a tap render's LEVEL is not comparable to a normal render - only its shape.
    const syl0 = (n.syl || '').toLowerCase().replace(/[^a-z]/g, '')[0];
    if (syl0 && 'lmnrvw'.includes(syl0)) {
      // a voiced onset spoken by a section: two slightly detuned murmurs, not one solo hum
      for (let k = 0; k < 2; k++) {
        const mo = ctx.createOscillator(); mo.type = 'sine'; mo.frequency.value = f0;
        mo.detune.value = k ? rnd(6, 14) : rnd(-4, 4);
        const mf = ctx.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 700;
        const mg = ctx.createGain(); const mpeak = amp * .3 * (k ? .55 : 1) / 1.15;
        mg.gain.setValueAtTime(0, Math.max(0, t - .07));
        mg.gain.linearRampToValueAtTime(mpeak, t - .015);
        mg.gain.linearRampToValueAtTime(0, t + .04);
        mo.connect(mf); mf.connect(mg); mg.connect(corrIn || out); if (!corrIn) toBus.push(mg);
        mo.start(Math.max(0, t - .07)); mo.stop(t + .06);
      }
    }
    const on = onsetOf(n.syl);
    if (on) {
      // the section speaks the consonant together: one dominant burst plus two
      // micro-staggered quieter ones (power ~ +0.8 dB over the old single burst)
      for (let k = 0; k < 3; k++) {
        const off = k ? (k === 1 ? -1 : 1) * rnd(.004, .009) : 0, kg = k ? .35 : 1, t0 = t + off;
        const cz = ctx.createBufferSource(); cz.buffer = noise(ctx);
        const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = on.f * (k ? (k === 1 ? .92 : 1.09) : 1); cf.Q.value = on.q;
        // fast rise into a natural exponential decay: a hard gain corner at the peak
        // reads as a metallic strike, and stopping the source mid-tail clicks
        const tA = Math.max(0, t0 - on.d * .5);
        const cg = ctx.createGain();
        // THE HEAD OF EVERY CONSONANT PLAYS AT UNITY. A fresh GainNode's default is 1, and the first
        // automation on this one is setValueAtTime(0, tA - on.d*.4) - which is LATER than the source's own
        // start at t0 - on.d. So the source runs at 1.0 for that gap (7 ms for the dominant source, 12 ms
        // for the earliest of the three) before anything zeroes it, and the whole section hears a noise
        // burst 15 dB above the note it belongs to. AURELIA_BURST_ZERO sets the initial value to 0 so the
        // automation is the only thing that ever opens this gain. Default OFF until it is measured and heard.
        // DEFAULT ON, GATED. The measurement: the head collapses from 0.2937 to 0.0018 in the first 10 ms, and
        // the burst keeps its designed level (0.0166 in the full window against a gain target of 0.063, scaling
        // exactly with AURELIA_BURST - 0.3326 at 20x the gain). It removes an artefact the node never intended
        // to emit rather than deciding how loud a consonant should be. The UI half of the gate passed 99 of 99
        // on the tree that carries this default (docs/EVIDENCE.md); the export half is a separate call and is
        // not part of that verdict. AURELIA_BURST_ZERO=0 restores the old behaviour for an A/B.
        if (window.AURELIA_BURST_ZERO !== 0) cg.gain.value = 0;
        cg.gain.setValueAtTime(0, Math.max(0, tA - on.d * .4));
        cg.gain.linearRampToValueAtTime(on.g * amp * (window.AURELIA_BURST === undefined ? .5 : window.AURELIA_BURST) * kg, tA); // test hook: burst level, 0 means off
        cg.gain.setTargetAtTime(0, tA, on.d * .55);
        cz.connect(cf); cf.connect(cg); cg.connect(corrIn || out); if (!corrIn) toBus.push(cg);
        cz.start(Math.max(0, t0 - on.d), ((n.t + off - on.d + rnd(0, 1)) % 2 + 2) % 2); cz.stop(t0 + on.d * 6 + .05); // piece-time phase lock
      }
    }
    // A TAP RENDERS ONE STAGE, AND IT NOW BUILDS THE WHOLE NOTE FIRST. It used to return from here before the
    // murmur and the burst were constructed, so a tap render omitted them - which meant a tap could not answer a
    // question about the graph, only about the part of the graph it had already built. The note is now built in
    // full and its own output is disconnected afterwards, so the tapped stage is the only thing that sounds and
    // the automation is identical to a normal render. Levels are still not comparable to a normal render for the
    // two upstream taps, because they bypass the envelope by definition.
    if (window.AURELIA_TAP) {
      const tap = window.AURELIA_TAP;
      const node = tap === 'bank' ? banks[0] : tap === 'out' ? gouts[0] : tap === 'body' ? body : null;
      if (node) { for (const nb of toBus) { try { nb.disconnect(); } catch (e) {} } node.connect(ctx.destination); }
    }
  }

  // ---------- sampler voice ----------
  function pickZone(set, pitch, vel) {
    // test hook: measure one named recorded layer on its own. The vel-only rule cannot reach a
    // layer when a pitch group has two of them above the switch, because they tie on distance and
    // the first in the file wins.
    const fz = window.AURELIA_FORCE_ZONE;
    if (fz) for (const z of set.zones) if (z.vel === fz.vel && Math.abs(z.pitch - fz.pitch) < 1e-6) return z;
    // Choose the pitch group once and then the layer inside it, so a note's dynamics never come
    // from two different recorded pitches. Scoring every zone on its own let a note sitting
    // between two groups take its soft layer from one and its loud layer from the other: at
    // violins written 58 the soft layer played zone 56.99 and the loud layer 59.02, and the
    // mp->mf step read 1.288 of the written 1.743 even after the level curve, because the two
    // samples were resampled by different amounts (docs/EVIDENCE.md). Measured before the change:
    // 18 of 1186 written-pitch/class pairs move, all of them in the case where the chosen group
    // already has the requested layer.
    const loud = vel > .62;
    const fits = z => (z.vel > 1) === loud;
    let near = null, nd = 1e9;
    for (const z of set.zones) { const d = Math.abs(z.pitch - pitch); if (d < nd) { nd = d; near = z; } }
    let best = null, bd = 1e9;
    for (const z of set.zones) {
      if (Math.abs(z.pitch - near.pitch) >= .6 || !fits(z)) continue;
      const d = Math.abs(z.pitch - pitch);
      if (d < bd) { bd = d; best = z; }
    }
    if (best) return best;
    // the group cannot supply this class: borrow the nearest zone that can, as before
    for (const z of set.zones) {
      const d = Math.abs(z.pitch - pitch) + (fits(z) ? 0 : .6);
      if (d < bd) { bd = d; best = z; }
    }
    return best;
  }
  // A zone's delivered level per unit lvl depends on how far the written pitch sits from the
  // zone's recorded pitch, because the sample is resampled and its decay shortens with the rate:
  // measured on violas, the mp->mf step reads 1.749 dB at the zone's own pitch, 1.607 a semitone
  // below and 1.018 a semitone above, against 1.743 written (docs/EVIDENCE.md). So a zone that
  // carries a measured curve is interpolated in dB at the written pitch, and one that does not
  // falls back to its single measured value.
  function effAt(z, pitch) {
    if (!z) return 0;
    if (!z.curve || !z.curve.length) return z.eff > 0 ? z.eff : 0;
    const c = z.curve;
    if (pitch <= c[0][0]) return c[0][1];
    if (pitch >= c[c.length - 1][0]) return c[c.length - 1][1];
    for (let i = 1; i < c.length; i++) {
      if (pitch <= c[i][0]) {
        const t = (pitch - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
        return c[i - 1][1] * Math.pow(c[i][1] / c[i - 1][1], t);
      }
    }
    return c[c.length - 1][1];
  }
  function noteNorm(z, pitch) {
    if (!z.base) return z.norm !== undefined ? z.norm : .16 / Math.max(.02, z.rms / z.gain * .95);
    const e = effAt(z, pitch), a = effAt(z.anchorZone, pitch);
    return (e > 0 && a > 0) ? z.base * (a / e) : z.base;
  }
  function sampleNote(ctx, out, setName, pitch, t, dur, amp, gainMul = 1) {
    const set = cache[setName]; if (!set) return;
    const z = pickZone(set, pitch, amp); if (!z) return;
    const norm = noteNorm(z, pitch);
    // gainMul scales level only: a doubled set is quieter, not played softer, so it must
    // not change the cutoff the voicing lowpass reads from amp (velocity)
    // The recorded level of a velocity layer is NOT applied on top of amp. A layer's
    // own amplitude already carries the recorded difference between p and f, and amp
    // carries the written one, so multiplying both counts the written dynamic twice:
    // measured on the Lacrimosa one part at a time, p->f delivered 11.92 dB for a
    // 5.81 dB written span (docs/EVIDENCE.md). Scaling by the group's loudest recorded
    // level over this layer's own lifts the soft layers to the loud one and leaves the
    // loud layer's absolute level where it was.
    // The layer lift added at 2000e62 is withdrawn. Measured with it (docs/EVIDENCE.md) the
    // five velocity layers of one written note are not monotonic - p delivers 0.022866 and mf
    // 0.022039 - because the lift gives the soft layers 1.47x and the loud layer 1.0x, so
    // crossing the layer switch drops the level by 3.4 dB. Without it the layers are monotonic
    // and deliver 77 to 100% of the written span, which is the ratio this lane predicted.
    const layerLift = 1;
    const lvl = Math.min(NORM_CLAMP, norm) * amp * gainMul * MIX[setName] * layerLift;
    // test hook: read back what actually reached the voice, not what was passed in
    if (window.AURELIA_LOG_NOTES) window.AURELIA_LOG_NOTES.push({set: setName, pitch, amp: +amp.toFixed(4), zonePitch: z.pitch, zoneVel: z.vel, lvl: +lvl.toFixed(6), norm: +norm.toFixed(4), lift: +layerLift.toFixed(4), zrms: +(z.rms || 0).toFixed(5), zgain: +(z.gain || 0).toFixed(4)});
    const rel = REL[setName], att = ATT[setName];
    // a section, not a soloist: strings and winds get a couple of slightly detuned,
    // slightly late desk-mates; timpani/piano/organ stay single.
    const SECTION = {violins:3, violas:3, cellos:3, basses:2, flute:2, oboe:2, clarinet:2, bassoon:2, horn:2, trumpet:2, trombone:2};
    const voices = SECTION[setName] || 1;
    // A section's desk-mates are detuned from the principal by a fixed, characteristic
    // amount, not by a fresh random draw on every note. A per-note draw moves the beat
    // frequency, and a beat whose period (2.2 s at C3 for 6 cents) is longer than the note
    // means the level heard is a slice of an arbitrary phase: measured, one written note
    // varied 5.02 dB peak and 4.58 dB RMS across twelve seeds, twice the 2.18 dB step
    // between p and mp in levelOf (docs/EVIDENCE.md). Fixed offsets and detunes keep the
    // width and make the note reproducible.
    const DETS = [-4, 0, 4], OFFS = [0, .003, .006];
    const shDet = window.AURELIA_VOICE_SHARED ? 0 : null;
    const shOff = (window.AURELIA_VOICE_SHARED || window.AURELIA_VOICE_SHARED_OFFSET) ? 0 : null;
    for (let v = 0; v < voices; v++) {
      const det = window.AURELIA_RANDOM_SECTION ? rnd(-6, 6) / 1200 : (shDet !== null ? 0 : DETS[v % 3] / 1200);
      const off = window.AURELIA_RANDOM_SECTION ? (v ? rnd(0, .022) : rnd(0, .008)) : (shOff !== null ? 0 : (v ? OFFS[v % 3] : 0));
      const rate = Math.pow(2, (pitch - z.pitch) / 12) * (det ? Math.pow(2, det) : 1);
      const vt = t + off;
      const vlvl = lvl * (v ? .55 : 1) / Math.sqrt(1 + (voices - 1) * .55 * .55); // power-matched: a section is as loud as the soloist, just wider
      const src = ctx.createBufferSource(); src.buffer = set.buffer; src.playbackRate.value = rate;
      const g = ctx.createGain();
      let stopAt;
      if (setName === 'timpani' || setName === 'piano') {
        g.gain.setValueAtTime(vlvl, vt);
        const ring = setName === 'piano' ? Math.max(dur, .85) : Math.min(z.len / rate, 2.6);
        if (setName === 'piano') { g.gain.setValueAtTime(vlvl, vt + ring); g.gain.setTargetAtTime(0, vt + ring, rel / 4); }
        stopAt = Math.min(vt + z.len / rate, vt + ring + rel * 1.5 + .05);
        src.start(vt, z.start); src.stop(stopAt);
      } else {
        g.gain.setValueAtTime(0, vt); g.gain.linearRampToValueAtTime(vlvl, vt + att);
        const hold = vt + Math.max(dur, att + .03);
        g.gain.setValueAtTime(vlvl, hold); g.gain.setTargetAtTime(0, hold, rel / 3.5);
        stopAt = hold + rel * 1.6;
        if (z.loop && dur + rel > z.loop[0] / rate * .95) {
          src.loop = true; src.loopStart = z.start + z.loop[0]; src.loopEnd = z.start + z.loop[1];
          src.start(vt, z.start); src.stop(stopAt);
        } else { src.start(vt, z.start); src.stop(Math.min(stopAt, vt + z.len / rate)); }
      }
      // darker when soft
      if (window.AURELIA_NOVOICE) { src.connect(g); } else { // test hook: hear the sample as recorded
        // The corner opens with velocity: 6 kHz at the softest, 11.2 kHz at full. window.AURELIA_VOICE_LP pins it for
        // a measurement (docs/EVIDENCE.md, "The voicing filter's cost"); the shipped value is the expression below.
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.value = window.AURELIA_VOICE_LP || (6000 + 5200 * Math.min(1, amp)); lp.Q.value = .3;
        src.connect(lp); lp.connect(g);
      }
      g.connect(out);
    }
  }

  // ---------- room ----------
  const hallCache = {};
  function hallIR(ctx, secs = 5.5) {
    const key = ctx.sampleRate + ':' + secs;
    if (hallCache[key]) return hallCache[key];
    const sr = ctx.sampleRate, n = Math.floor(sr * secs), b = ctx.createBuffer(2, n, sr);
    // Fixed seed: the hall is the same impulse response in every session, so a take is
    // reproducible to one int16 step and no further (measured: max 1 LSB, rms -118.5 dBFS
    // against a signal at -22.9; docs/EVIDENCE.md, "The neutrality criterion for a
    // renderer change").
    const R2 = mulberry32(0x51ed270b);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const tt = i / sr, env = Math.exp(-tt * 1.3), k = .12 + .8 * Math.exp(-tt * 1.6);
        lp += k * ((R2() * 2 - 1) - lp);
        d[i] = lp * env * (tt < .012 ? tt / .012 : 1);
      }
      for (let r = 0; r < 14; r++) { const i = Math.floor(sr * (.008 + R2() * .07)); d[i] += (R2() < .5 ? -1 : 1) * (.2 + R2() * .4) * (1 - i / (sr * .09)); }
    }
    hallCache[key] = b; return b;
  }
  // ---------- master output chain ----------
  // No master high shelf: the -4 dB highshelf at 3.2 kHz was costing the whole top octave
  // 4 dB on a mix whose orchestra already has no energy above 8 kHz (docs/CANARIES.md,
  // canary 2).
  //
  // The compressor's detector is full band, so high transients drive it and the reduction
  // lands on the top while the sustained body stays put (measured: -2.3 dB at 8-12 kHz
  // against +3.5 dB below 2 kHz on programme material, and no darkening at all on a steady
  // tone). So the master is split at 4 kHz with a 4th-order Linkwitz-Riley pair: the low
  // band is compressed, the top passes at unity, and the export limiter holds true peak at
  // -1 dBTP. The sum is magnitude flat (test/crossover-flat.test.mjs, 0.000 dB worst case
  // from 20 Hz to 20 kHz); on programme material it lifts 6-8 kHz by 1.9 dB and 8-12 kHz by
  // 2.6 dB, and the raw peak rises 3.1 dB, of which 2.80 dB is the compressor no longer
  // shaving HF transients and 0.32 dB is LR4 phase realignment.
  //
  // Web Audio interprets Q in dB for lowpass/highpass, so a Butterworth stage is
  // 20*log10(0.7071) = -3.01, not 0.7071. At 0.7071 each stage was a 1.08 linear Q with a
  // peak at the corner, and the two branches summed to +7 dB there (measured).
  //
  // Returns a report of what it actually built, so a test can assert the branches ran
  // rather than that a flag was set.
  // ---------- live master limiter ----------
  // The export path has held true peak at -1 dBTP since the per-take ceiling landed; the live path
  // never did, and a measured passage through the page clipped at +2.66 dBFS with 6 samples at full
  // scale (one 0.09 ms transient, 25.98 s into a 45.11 s capture). This is the export's own limiter,
  // ported to a worklet so both paths hold the same ceiling with the same look-ahead and the same
  // release: the same sliding-window minimum over the same 4x cubic inter-sample envelope, LA_S =
  // 5 ms, REL_S = 80 ms, ceiling set by the same delivered-peak calibration. The port is a delayed
  // copy of the offline maths, not a similar-sounding one: out[n] = x[n-4] * g * env[n-4], where
  // env is exactly the sequence exportGains' limitFor() would compute over the same samples.
  // The worklet source is a blob URL so the change stays inside this one file.
  const LIM_SRC = `
class AureliaLimiter extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    const p = (opts && opts.processorOptions) || {};
    this.ceil = Math.pow(10, (p.ceilDb == null ? -1.32 : p.ceilDb) / 20);
    this.g = Math.pow(10, (p.trimDb || 0) / 20);
    this.la = Math.max(1, Math.round(0.005 * sampleRate));
    this.rel = Math.max(1, Math.round(0.08 * sampleRate));
    this.D = 4;
    this.n = 0; this.env = 1; this.minEnv = 1; this.blocks = 0;
    this.h = [new Float32Array(8), new Float32Array(8)];
    this.envRing = new Float32Array(8);
    this.R = 2 * this.la + 16;
    this.need = new Float32Array(this.R);
    this.dq = new Int32Array(this.R);
    this.head = 0; this.tail = 0;
  }
  cub(p0, p1, p2, p3, f) {
    const a = -0.5 * p0 + 1.5 * p1 - 1.5 * p2 + 0.5 * p3;
    const b = p0 - 2.5 * p1 + 2 * p2 - 0.5 * p3;
    const c = -0.5 * p0 + 0.5 * p2;
    return ((a * f + b) * f + c) * f + p1;
  }
  tpFrame(d, i) {
    const i0 = i < 0 ? 0 : i;
    const a0 = d[(i0 - 1 < 0 ? 0 : i0 - 1) & 7], a1 = d[i0 & 7], a2 = d[(i0 + 1) & 7], a3 = d[(i0 + 2) & 7];
    let m = Math.abs(a1);
    for (let k = 1; k < 4; k++) { const v = Math.abs(this.cub(a0, a1, a2, a3, k / 4)); if (v > m) m = v; }
    const b0 = d[(i0 - 2 < 0 ? 0 : i0 - 2) & 7];
    for (let k = 1; k < 4; k++) { const v = Math.abs(this.cub(b0, a0, a1, a2, k / 4)); if (v > m) m = v; }
    return m;
  }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    if (!inp || !inp.length || !inp[0]) return true;
    const nch = Math.min(inp.length, out.length, 2);
    const len = out[0].length;
    const h = this.h, R = this.R, need = this.need, dq = this.dq;
    for (let s = 0; s < len; s++) {
      const n = this.n;
      for (let c = 0; c < nch; c++) h[c][n & 7] = inp[c][s];
      if (n >= 2) {
        const i = n - 2;
        let m = 0;
        for (let c = 0; c < nch; c++) { const v = this.tpFrame(h[c], i); if (v > m) m = v; }
        const p = m * this.g;
        const nd = p > this.ceil ? this.ceil / p : 1;
        need[i % R] = nd;
        while (this.tail > this.head && need[dq[(this.tail - 1) % R] % R] >= nd) this.tail--;
        dq[this.tail % R] = i; this.tail++;
        while (this.head < this.tail && dq[this.head % R] <= i - this.la) this.head++;
        const win = need[dq[this.head % R] % R];
        this.env = Math.min(win, this.env + (1 - this.env) / this.rel);
        this.envRing[i & 7] = this.env;
        if (this.env < this.minEnv) this.minEnv = this.env;
      }
      if (n >= this.D) {
        const k = n - this.D;
        const gain = this.g * this.envRing[k & 7];
        for (let c = 0; c < nch; c++) out[c][s] = h[c][k & 7] * gain;
      } else {
        for (let c = 0; c < nch; c++) out[c][s] = 0;
      }
      this.n++;
    }
    this.blocks++;
    if ((this.blocks & 255) === 0) this.port.postMessage({minEnvDb: +(20 * Math.log10(Math.max(this.minEnv, 1e-6))).toFixed(2), frames: this.n});
    return true;
  }
}
registerProcessor('aurelia-limiter', AureliaLimiter);
`;
  let limURL = null, limFailed = false, limNode = null, limState = null, limStats = null;
  let safety = null;   // the true-peak safety stage's last reading, per render
  async function limiterFor(ctx) {
    if (window.AURELIA_NOLIM || limFailed) return ctx.destination;
    try {
      if (!limURL) limURL = URL.createObjectURL(new Blob([LIM_SRC], {type: 'application/javascript'}));
      await ctx.audioWorklet.addModule(limURL);
      const sr = ctx.sampleRate;
      // The ceiling is measured on the DELIVERED signal of this path, not borrowed from the export.
      // Measured on Lacrimosa bars 19-25 at 44.1 kHz: the export's converged ceiling (-1.320) delivers
      // -1.3 dBTP here, because the live limiter has to pull 3.66 dB at the transient while the export's
      // limiter, after the anchor gain, barely touches it - and the live pull flattens the peak enough to
      // remove the inter-sample overshoot the export's ceiling was compensating for. Delivered under-read
      // on this path measured 0.000 dB, so the ceiling is the delivered number: -1.000 reads -1.0 dBTP.
      // The same rule one rate down: at 32 kHz the export's -1.871 delivered -1.6 dBTP here (measured
      // under-read +0.271 dB), and -1.271 delivers -1.0 dBTP. So the live ceiling is the export ceiling
      // minus whatever the live limiter already pulls, which is a measurement per path per rate, not a
      // lookup of a safe number. Measured on Lacrimosa bars 19-25 at both rates.
      const ceilDb = window.AURELIA_LIM_CEIL !== undefined ? +window.AURELIA_LIM_CEIL : (sr < 40000 ? -1.271 : -1.000);
      // The anchor is applied HERE, after the whole master chain, because that is where the export
      // applies it. Put on the master gain instead it is partly given back by the compressor, whose
      // gain reduction depends on level: measured, a -3.789 dB master trim delivered -1.9 LU on
      // Lacrimosa bars 19-25 (I -11.3 to -13.2 LUFS, RMS -14.08 to -16.09 dBFS). Post-chain it is a
      // true -3.789 dB.
      const trimDb = (window.AURELIA_LIM_TRIM !== undefined ? +window.AURELIA_LIM_TRIM : 0) + anchorDb;
      const node = new AudioWorkletNode(ctx, 'aurelia-limiter', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
        channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
        processorOptions: {ceilDb, trimDb},
      });
      node.port.onmessage = (e) => { limStats = e.data; };
      node.connect(ctx.destination);
      limNode = node; limState = {ok: true, ceilDb, trimDb, sr};
      return node;
    } catch (e) {
      limFailed = true; limState = {ok: false, err: String(e), anchorFallbackDb: anchorDb};
      return ctx.destination;
    }
  }
  // ---------- per-score anchor gain ----------
  // The export solves one gain for the whole take so the delivered RMS lands on -18 dBFS. The live
  // path cannot solve that itself: the only thing that produces a buffer is the offline render, and
  // rendering the whole Lacrimosa took 110 s of wall clock for 185.6 s of audio (ratio 0.59), which
  // would put two minutes in front of a tap on Play. So each score's gain is measured once through
  // the export path - Engine.lastExport.rmsInDb, the render's own stereo RMS, gain = -18 minus that -
  // and applied here as a master gain before the limiter, which is where the export applies it.
  // Measured at 44.1 kHz, four scores, 3.9 dB of spread between them: a single trim would be wrong
  // by up to 2 dB on this set. docs/CANARIES.md carries the table and the method.
  // Fallback only. The anchor that ships comes from js/anchors.js, generated by
  // tools/measure/gen-anchors.js from a measured raw peak per score and hash-guarded against the
  // score file. This table predates the build step and drifted 9 dB from the audio it describes
  // (docs/EVIDENCE.md); it is kept so a score with no generated entry still plays, and it warns.
  const ANCHOR_GAIN_DB = {lacrimosa: -3.789, 'swan-lake': -5.535, ode: -3.985, prelude: -1.613};
  let anchorDb = 0, anchorId = null, anchorSource = 'none';
  function setAnchor(id) {
    const gen = (window.AURELIA_ANCHORS || {})[id];
    if (id && gen && typeof gen.anchorDb === 'number') {
      anchorId = id; anchorDb = gen.anchorDb; anchorSource = 'measured';
      return anchorDb;
    }
    anchorId = id && ANCHOR_GAIN_DB[id] !== undefined ? id : null;
    anchorDb = anchorId ? ANCHOR_GAIN_DB[anchorId] : 0;
    anchorSource = anchorId ? 'fallback-table' : 'none';
    if (anchorId) console.warn('no measured anchor for ' + id + ': using the fallback ' + anchorDb + ' dB, measured on an older build. Run tools/measure/gen-anchors.js.');
    return anchorDb;
  }
  function masterOutput(ctx, master, out) {
    if (!out) out = ctx.destination;
    // Threshold, knee and ratio set from a measurement rather than by ear: at -20 dB with a 14 dB
    // knee and 3.5:1 the matched cell pairs retained 0.62 / 0.59 / 0.51 of their written dynamic
    // span, and the pair that did not move at all was the one entirely above the threshold
    // (docs/CANARIES.md). The requirement is that every pair retains 0.75.
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 20; comp.ratio.value = 2.0;
    // attack/release are hookable so the detector's speed can be measured against the split as a
    // way of leaving HF transients alone; the shipped values are the defaults.
    comp.attack.value = window.AURELIA_ATTACK === undefined ? .02 : +window.AURELIA_ATTACK;
    comp.release.value = window.AURELIA_RELEASE === undefined ? .3 : +window.AURELIA_RELEASE;
    const XO = window.AURELIA_XO || 4000;
    // Butterworth stage: Web Audio reads Q in dB, so -3.0103 dB is Q = 0.7071 linear. The hook
    // exists so the mistake (Q written as a linear 0.7071) can be rendered and measured as a
    // control; the shipped default is the dB value.
    const QX = window.AURELIA_QX === undefined ? 20 * Math.log10(Math.SQRT1_2) : +window.AURELIA_QX;
    const report = {mode: 'split', xo: XO, low: false, high: false, compOnLow: false, compOnFull: false, presence: 0};
    // Optional presence EQ, off by default: a measurement hook for the 1-4 kHz deficit
    // against two real recordings of the same movement (docs/CANARIES.md).
    let src = master;
    if (window.AURELIA_PRESENCE) {
      const pf = ctx.createBiquadFilter(); pf.type = 'peaking';
      pf.frequency.value = window.AURELIA_PRESENCE_HZ || 2000; pf.Q.value = 0.7;
      pf.gain.value = window.AURELIA_PRESENCE; master.connect(pf); src = pf; report.presence = window.AURELIA_PRESENCE;
    }
    if (window.AURELIA_NOCOMP) { src.connect(out); report.mode = 'bypass'; } // test hook: hear the mix with no compressor
    else if (window.AURELIA_FULLBAND) { // the pre-split chain, one switch away, for A/B listening
      src.connect(comp); comp.connect(out); report.mode = 'fullband'; report.compOnFull = true;
    } else { // shipped path
      const l1 = ctx.createBiquadFilter(), l2 = ctx.createBiquadFilter();
      const h1 = ctx.createBiquadFilter(), h2 = ctx.createBiquadFilter();
      for (const f of [l1, l2]) { f.type = 'lowpass'; f.frequency.value = XO; f.Q.value = QX; }
      for (const f of [h1, h2]) { f.type = 'highpass'; f.frequency.value = XO; f.Q.value = QX; }
      src.connect(l1); l1.connect(l2); report.low = true;
      if (window.AURELIA_COMPOFF) l2.connect(out); // test hook: crossover sum without the compressor
      else { l2.connect(comp); comp.connect(out); report.compOnLow = true; }
      src.connect(h1); h1.connect(h2); h2.connect(out); report.high = true;
    }
    return {comp, report};
  }
  // Gain for the room tone: uniform noise is RMS 1/sqrt(3) = .5774, and a 1 kHz two-pole lowpass keeps
  // about 11% of that power, so this lands near -60 dBFS in the file.
  const ROOM_TONE_GAIN = 0.0052;
  function buildGraph(ctx, parts, out) {
    // If the worklet could not load, the anchor falls back to the master gain: the compressor gives back
    // part of it, so the level is not exact, but a page 3.8 dB louder than its download is worse.
    // The anchor is a worklet trim when the limiter is actually in the path, and a plain master-gain
    // trim when it is not. Reporting 'worklet-trim' while no worklet was ever inserted is how a
    // clipped render came to be described as limited: measured, the limiter is absent from the
    // offline path on every render (docs/EVIDENCE.md), and with the old condition the anchor was
    // applied to neither the worklet nor the master gain, so the render ran 3.8 dB hotter than the
    // anchor said and the report still claimed a trim.
    const limiterInPath = !!(limState && limState.ok);
    const fbDb = limiterInPath ? 0 : anchorDb;
    const master = ctx.createGain(); master.gain.value = 1.05 * Math.pow(10, fbDb / 20);
    const {comp, report} = masterOutput(ctx, master, out); chainReport = report;
    report.limiter = limState ? {ok: !!limState.ok, err: limState.err || null, ceilDb: limState.ceilDb ?? null} : 'absent';
    report.anchor = {id: anchorId, source: anchorSource, gainDb: anchorDb, applied: limiterInPath ? 'worklet-trim' : 'master-gain', limiterInPath, masterGain: +master.gain.value.toFixed(4), trimDb: limState && limState.ok ? limState.trimDb : null};

    if (window.AURELIA_PROBE) { // test hook: white noise straight into the master, for measuring the chain flat
      const pn = ctx.createBufferSource(); pn.buffer = noise(ctx); pn.loop = true; pn.connect(master); pn.start(0);
    }
    // Room tone. Nothing in the chain had a noise source of its own, so the phrase gaps and the tail
    // were mathematically empty: the tail measured exactly -240 dBFS (docs/EVIDENCE.md). A -60 dBFS
    // tone sits 25.3 dB under the quietest real passage of the whole work (1 s windows, p5 = -34.7
    // dBFS): inaudible on its own, and the gaps stop being digital zero. It is connected after the
    // master gain, so the figure is the level in the file rather than a level before the anchor.
    // Test hook: AURELIA_NOTONE removes it.
    if (!window.AURELIA_NOTONE) {
      const tn = ctx.createBufferSource(); tn.buffer = noise(ctx); tn.loop = true;
      const tf = ctx.createBiquadFilter(); tf.type = 'lowpass'; tf.frequency.value = 1000; tf.Q.value = .5;
      const tg = ctx.createGain(); tg.gain.value = ROOM_TONE_GAIN;
      tn.connect(tf); tf.connect(tg); tg.connect(out || ctx.destination);
      tn.start(0);
    }
    const rev = ctx.createConvolver(); rev.buffer = hallIR(ctx, window.AURELIA_TAIL === undefined ? 5.5 : window.AURELIA_TAIL); if (window.AURELIA_DRY) rev.buffer = ctx.createBuffer(2, 1, ctx.sampleRate); // test hooks: dry voice, hall tail length
    const wet = ctx.createGain(); wet.gain.value = window.AURELIA_WET === undefined ? .62 : window.AURELIA_WET; rev.connect(wet); wet.connect(master); // test hook: wet level
    const buses = {};
    for (const p of parts) {
      const g = ctx.createGain(); g.gain.value = p.mute ? 0 : (p.level ?? 1);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      let head = g, choirFiltered = false;
      // Voicing filter: warm the body, but keep the band the consonants live in.
      // The choir voice writes its s/sh/f bursts at ~6.5 kHz; a 4.3 kHz corner was
      // cutting them by ~11 dB, so the words never reached the mix.
      if (p.choir) {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = .5; g.connect(lp); head = lp;
        // THE BAND'S OWN CORRECTION, behind a hook and off by default. The critic measured 86-92 per cent of the choir's
        // 5-10 kHz energy as inter-harmonic (noise between the partials) and 87 per cent of 1-2 kHz on them (voice), so a
        // shelf over the air band removes breath and consonant noise and leaves the harmonic voice, and a peaking lift in
        // the presence band acts on voice. AURELIA_CHOIR_AIR_CUT is the shelf's gain in dB at 5 kHz upward (negative
        // cuts), AURELIA_CHOIR_PRESENCE the peaking lift in dB at 1.5 kHz. Both 0 is the shipped sound.
        //
        // IT IS INSIDE THE CHOIR BRANCH, AND THAT COST A MEASUREMENT TO LEARN. Written one line lower, outside these
        // braces, the shelf went on every bus: the full mix then lost 12.7 dB of air where its parts summed to 5.39,
        // and a -15 dB cut that is nominally on the choir was really a -15 dB cut on the strings too. The additivity
        // check caught it - rest 3.64 + choir-shelfed 1.75 = 5.39 against a full mix of 2.13 - and every filter number
        // measured before that check is void.
        const airCut = +window.AURELIA_CHOIR_AIR_CUT || 0, presLift = +window.AURELIA_CHOIR_PRESENCE || 0;
        if (airCut) {
          const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 5000; hs.Q.value = .5; hs.gain.value = airCut;
          head.connect(hs); head = hs; choirFiltered = true;
        }
        if (presLift) {
          const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1500; pk.Q.value = 1; pk.gain.value = presLift;
          head.connect(pk); head = pk; choirFiltered = true;
        }
      }
      if (pan) { pan.pan.value = p.pan || 0; head.connect(pan); pan.connect(master); } else head.connect(master);
      // stage depth: front desks drier, back of the hall wetter
      const SEND = {violins:.22,violas:.24,cellos:.25,basses:.24,flute:.28,oboe:.28,clarinet:.28,bassoon:.3,horn:.34,trumpet:.3,trombone:.32,timpani:.42,organ:.5,piano:.18,choir:.42};
      const send = ctx.createGain(); send.gain.value = p.choir ? SEND.choir : Math.max(...(p.sets || ['piano']).map(s => SEND[s] ?? .27));
      // THE SEND COMES OFF THE FILTERED HEAD WHEN THE FILTER IS ON. The choir's 0.42 send used to leave the bus before
      // the voicing lowpass; with the band's correction active, a send tapped pre-filter would carry the cut air into
      // the hall and undo part of it in the reverb. Off, this is byte-identical to before.
      // AURELIA_SEND_POSTLP taps the choir's send after the voicing lowpass even with no shelf, which is the graph the
      // shelf measurements need: otherwise the send moves when the shelf is switched on (pre-lowpass to post-shelf) and
      // two things change at once. Off by default, because moving it changes the hall's HF and that is a change to the
      // shipped sound rather than a measurement detail.
      if (choirFiltered || window.AURELIA_SEND_POSTLP) head.connect(send); else g.connect(send); send.connect(rev);
      buses[p.n] = g;
    }
    // Test hook: every stage between a note and the sample, in order. A level that differs
    // between two renders of the same bars has to be named at a stage, not inferred from a mix.
    if (window.AURELIA_LOG_PATH) {
      for (const p of parts) window.AURELIA_LOG_PATH.push({stage:'bus', part:p.n, choir:!!p.choir, level:p.level ?? 1, pan:p.pan || 0, mute:!!p.mute});
      window.AURELIA_LOG_PATH.push({stage:'master', gain:+master.gain.value.toFixed(5), anchorDb, limiterInPath, wet:+(window.AURELIA_WET === undefined ? .62 : window.AURELIA_WET).toFixed(3), dry:!!window.AURELIA_DRY, nocomp:!!window.AURELIA_NOCOMP, sr:ctx.sampleRate, buses:Object.keys(buses)});
    }
    return {master, buses};
  }
  function playEvent(ctx, graph, ev, t, singers) {
    const out = graph.buses[ev.staff];
    if (window.AURELIA_LOG_PATH) window.AURELIA_LOG_PATH.push({stage:'route', staff:ev.staff, choir:ev.choir || null, found:!!out, t:+ev.t.toFixed(3), vel:+ev.vel.toFixed(4)});
    if (!out) return;
    const p = ev.part;
    const save = R; if (ev._rid != null) {
      const g = mulberry32((ev._rid + 1) * 2654435761 | 0);
      // test hook: record every random draw the note makes, in order, so a log can show
      // whether two seeds build the same note rather than leaving it to inference
      R = window.AURELIA_LOG_RND ? function () { const v = g(); window.AURELIA_LOG_RND.push(+v.toFixed(6)); return v; } : g;
    }
    try {
      // 0.63 is the choir's level. It is a literal here, not a MIX entry, because the choir is not a sample set.
      if (p.choir) return choirNote(ctx, out, ev, t, ev.dur, ev.vel * .63, singers);
      p.sets.forEach((s, i) => sampleNote(ctx, out, s, ev.pitch + ((p.oct && p.oct[i]) || 0), t, ev.dur, ev.vel, i ? .8 : 1));
    } finally { R = save; }
  }

  // ---------- realtime transport ----------
  let ctx = null, graph = null, timer = null, events = [], parts = [], idx = 0, t0 = 0, playing = false, offset = 0, endT = 0, onEnd = null, chainReport = null;
  let clockState = null, reuseCtx = null, playGate = null;
  async function play(evts, prts, from, end) {
    stop(); evts.forEach((e, i) => { if (e._rid == null) e._rid = i; }); events = evts; parts = prts; endT = end;
    // A CONTEXT PER PRESS MEANS A DEVICE NEGOTIATION PER PRESS. resume() on a brand-new context is the classic
    // place 100-200 ms goes in Web Audio, and it is exactly the size of the gap measured between the transport
    // being armed (150 ms head start) and the first note arriving (267-322 ms). AURELIA_REUSE_CTX holds one
    // context for the session so the two can be compared with the same block recorder; stop() then suspends
    // instead of closing. Test hook only: the shipped path still makes a fresh context per press.
    const REUSE = !!window.AURELIA_REUSE_CTX;
    if (REUSE && reuseCtx && reuseCtx.state === 'closed') reuseCtx = null;
    ctx = REUSE ? (reuseCtx || (reuseCtx = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'playback'})))
                : new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'playback'});
    // resume inside the gesture, then load the limiter module before the graph is built so the very
    // first sample of playback goes through it
    const resuming = ctx.resume();
    // When the clock hook is on, this is the moment the measured window opens: the click happened in
    // page time and the context starts near zero, so latency = (this stamp - the click) + first block time.
    if (window.AURELIA_CLOCK) window.__tCtx0 = performance.now();
    const out = await limiterFor(ctx);
    let clockNode = null, pathDelay = null;
    if (window.AURELIA_CLOCK) {
      clockState = { ctx, sr: ctx.sampleRate, blockMs: 128 / ctx.sampleRate * 1000, outputLatency: (typeof ctx.outputLatency === 'number' ? ctx.outputLatency : null), first: null, blocks: [] };
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([CLOCK_SRC], { type: 'application/javascript' })));
      clockNode = new AudioWorkletNode(ctx, 'aurelia-clock', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
      clockNode.port.onmessage = e => { if (!clockState) return; if (e.data.first) { if (clockState.first == null) clockState.first = e.data; } else { clockState.blocks.push(e.data); } };
      clockNode.connect(ctx.destination);
      const pd = +(window.AURELIA_PATH_DELAY || 0);
      if (pd > 0) { pathDelay = ctx.createDelay(1); pathDelay.delayTime.value = pd / 1000; pathDelay.connect(clockNode); }
    }
    // A PER-PLAY GATE between the whole graph and the device. Disconnecting it silences everything this take
    // scheduled, including the reverb tail, which is what a reused context needs before the next take starts.
    playGate = ctx.createGain(); playGate.gain.value = 1; playGate.connect(pathDelay || clockNode || out);
    graph = buildGraph(ctx, parts, playGate);
    // THE HEAD START IS THE PRESS-TO-SOUND TIME, AND IT WAS AN UNEXPLAINED 0.15. Measured 2026-12-16: press
    // to first sample at the graph was 93.9-94.2 ms and seek 94.8-95.0 ms, of which the context cost 1-2 ms
    // and the rest was this constant minus the first note's 70 ms consonant pre-roll (the burst is scheduled
    // at t - .07, js/engine.js). 150 ms of head start bought 80 ms of margin over a pre-roll that needs 70.
    // START_HEAD is now derived rather than inherited: the burst pre-roll (0.07) plus MARGIN_S of scheduler
    // room, and nothing else. MARGIN_S is the number to defend: at 0.03 s it is ten worklet blocks of room
    // between the transport being armed and the first scheduled sample, and a note whose burst is dropped or
    // truncated is worse for a musician than 100 ms of latency, because latency is predictable and a missing
    // attack is not. Lowering MARGIN_S below the burst pre-roll's own slack is what this constant exists to
    // make impossible to do by accident.
    const BURST_PREROLL_S = .07, MARGIN_S = .03, SHIPPED_HEAD_S = BURST_PREROLL_S + MARGIN_S;
    // THE DERIVED VALUE SHIPS, AND IT WAS GATED BEFORE IT SHIPPED: twenty cold starts, twenty under a 4x CPU
    // throttle, and seeks landing mid-note, reading the first scheduled burst's distance from the arm
    // (docs/EVIDENCE.md). At 320 x 568, 0.15 gave 80 ms of app-side delay on every one of six starts and 0.10 gave
    // 30 ms on every one of six, and on every one of four under the throttle. The floor is BURST_PREROLL_S: the
    // consonant burst is scheduled 70 ms before its note, so a head start under 0.07 would put the attack in the
    // past and clip it. AURELIA_HEAD still overrides for measurement.
    const headStart = window.AURELIA_HEAD !== undefined ? +window.AURELIA_HEAD : SHIPPED_HEAD_S;
    offset = from; t0 = ctx.currentTime + headStart - from;
    window.__arm = { reuse: REUSE, ctxState: ctx.state, ctxTimeAtPlay: +ctx.currentTime.toFixed(4), headStart: headStart, t0: +t0.toFixed(4), firstEventT: +(events.length ? events[0].t : NaN) };
    idx = events.findIndex(e => e.t >= from - .01); if (idx < 0) idx = events.length;
    playing = true; pump(); timer = setInterval(pump, 90);
    return resuming;
  }
  function pump() {
    if (!playing) return;
    const horizon = ctx.currentTime + .7;
    while (idx < events.length && t0 + events[idx].t < horizon) {
      const e = events[idx++]; const at = t0 + e.t;
      if (at >= ctx.currentTime - .02) playEvent(ctx, graph, e, Math.max(at, ctx.currentTime), 6);
    }
    if (now() > endT + 3.5) { const cb = onEnd; stop(); cb && cb(); }
  }
  function now() { return playing && ctx ? Math.max(0, ctx.currentTime - t0) : offset; }
  function stop() {
    if (timer) clearInterval(timer); timer = null;
    if (ctx) {
      offset = Math.max(0, ctx.currentTime - t0);
      try {
        if (window.AURELIA_REUSE_CTX) {
          // A SUSPENDED CONTEXT KEEPS ITS SCHEDULED NODES. Suspending stops the clock; it does not cancel what was
          // already scheduled into it, so on the next resume the previous take plays out before the new note - which
          // is exactly what the reuse run measured (a quiet window of 0.09-0.12 against a 0.001768 tone). The graph's
          // master is disconnected here so nothing from that take can reach the output; the held context is then only
          // a warm device, which is what the reuse comparison was always trying to isolate.
          if (playGate) { try { playGate.disconnect(); } catch (e) {} }
          ctx.suspend();
        } else ctx.close();
      } catch (e) {}
    }
    graph = null; playGate = null; ctx = null; playing = false;
  }
  function setLevel(staff, v) { if (graph && graph.buses[staff]) graph.buses[staff].gain.setTargetAtTime(v, ctx.currentTime, .05); }

  // ---------- offline render ----------
  // Parallel slice rendering: each slice renders its span plus a warm-up pre-roll
  // on its own OfflineAudioContext (Chrome renders each offline context on its own
  // thread), then the trimmed spans are concatenated. The pre-roll rebuilds the
  // events that are still sounding at the slice start - identical nodes thanks to
  // the seeded randoms - so convolver tails, compressor state and long notes all
  // match a single-pass render.
  const QUANT = 128, HEAD_S = 35 * QUANT;  // head room for consonant onsets, in samples (~0.1s)
  const TAIL = 6;   // hall ring after the last event
  function renderSlice(evts, prts, o0, o1, pre, sr, singers, onProgress) {
    const span = o1 - o0, len = Math.ceil((pre + span) * sr);
    const off = new OfflineAudioContext(2, len, sr);
    const g = buildGraph(off, prts);
    const lo = o0 - pre + 1e-6; // events before lo end long before the boundary; excluding them keeps render times non-negative
    // sample-exact event placement: the piece-time start sample depends only on the
    // event, so every slice builds bit-identical automation timelines
    const q0s = Math.round(o0 * sr), preSs = Math.round(pre * sr);
    const at = e => (Math.round(e.t * sr) - q0s + preSs) / sr;
    let i = evts.findIndex(e => e.t >= lo); if (i < 0) i = evts.length;
    const step = 8;
    const until = T => { while (i < evts.length && at(evts[i]) < T) { const e = evts[i++]; playEvent(off, g, e, at(e), singers); } };
    until(step + 2);
    if (off.suspend && !window.AURELIA_NOSUSP) {
      for (let T = step; T < pre + span; T += step) {
        const TT = T;
        off.suspend(TT).then(() => { until(TT + step + 2); onProgress && onProgress(Math.min(1, TT / (pre + span))); off.resume(); });
      }
    } else until(1e9);
    return off.startRendering().then(buf => ({buf, trim: Math.round(pre * sr), keep: Math.round(span * sr)}));
  }
  // Progress is the mean of each slice's high-water mark. Slices render in parallel and
  // report out of order, so feeding (k + f) / n straight to the caller made the readout
  // jump backwards - 34, 83, 39, 87, 43, 91, 94, 47 in one measured export. Each slice's
  // own fraction only rises, so their mean only rises.
  function progressReporter(n, onProgress) {
    const hi = new Array(n).fill(0);
    return (k, f) => {
      if (!(f > hi[k])) return;
      hi[k] = f;
      let s = 0; for (const v of hi) s += v;
      onProgress && onProgress(s / n);
    };
  }
  async function render(evts, prts, end, sr, onProgress) {
    // Seed from the note's score identity when it has one, so filtering the score does not change the
    // performance. For a full render _sid equals the array index, so an unfiltered render is unchanged.
    evts.forEach((e, i) => { if (e._rid == null) e._rid = (e._sid != null ? e._sid : i); });
    const singers = window.AURELIA_SINGERS || 12;
    const totalSamples = Math.ceil((end + TAIL) * sr / QUANT) * QUANT, total = totalSamples / sr;
    // warm-up must cover the longest note body+release plus the hall decay
    let maxDur = 0; for (const e of evts) if (e.dur > maxDur) maxDur = e.dur;
    const preS = Math.min(Math.ceil(30 * sr), Math.ceil((maxDur + 3 + 6) * sr / QUANT) * QUANT), pre = preS / sr;
    const cores = Math.max(1, Math.min(8, navigator.hardwareConcurrency || 2));
    let n = window.AURELIA_SLICES || Math.min(cores, Math.floor(total / Math.max(2 * pre, 25)));
    if (!(n > 1)) n = 1;
    const jobs = [], report = progressReporter(n, onProgress);
    for (let k = 0; k < n; k++) {
      const q0 = Math.round(k * totalSamples / n / QUANT) * QUANT, q1 = k + 1 === n ? totalSamples : Math.round((k + 1) * totalSamples / n / QUANT) * QUANT;
      jobs.push(renderSlice(evts, prts, q0 / sr, q1 / sr, (k ? preS : HEAD_S) / sr, sr, singers, f => report(k, f)));
    }
    const segs = await Promise.all(jobs);
    const out = window.AudioBuffer ? new AudioBuffer({numberOfChannels: 2, length: totalSamples, sampleRate: sr})
                                   : new OfflineAudioContext(2, 1, sr).createBuffer(2, totalSamples, sr);
    let pos = 0;
    for (const s of segs) {
      for (let c = 0; c < 2; c++) out.getChannelData(c).set(s.buf.getChannelData(c).subarray(s.trim, s.trim + s.keep), pos);
      pos += s.keep;
    }
    safetyTrim(out);
    return out;
  }

  // Final true-peak safety stage on every rendered buffer.
  //
  // It is a TRIM, not a dynamics limiter, and it is named that way deliberately. Its job is to be
  // idle: on a correctly anchored render it must apply exactly 0 dB, and the report says so. When it
  // does act, the staging is wrong and that is the finding - a limiter that shaped the transient
  // would hide the very thing this lane has spent the night chasing, and would colour a render that
  // needed no help.
  //
  // True peak is measured on a 4x oversampled copy, because a sample peak under-reads by up to 3 dB
  // between samples and the ceiling is what an encoder will overshoot.
  const TP_CEILING_DB = -1;
  function truePeak(buf) {
    let pk = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; }
    }
    // 4x cubic interpolation between samples, which is what an oversampling meter does
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 1; i < d.length - 2; i++) {
        const y0 = d[i - 1], y1 = d[i], y2 = d[i + 1], y3 = d[i + 2];
        for (let k = 1; k < 4; k++) {
          const t = k / 4;
          const v = y1 + 0.5 * t * (y2 - y0 + t * (2 * y0 - 5 * y1 + 4 * y2 - y3 + t * (3 * (y1 - y2) + y3 - y0)));
          const a = Math.abs(v); if (a > pk) pk = a;
        }
      }
    }
    return pk;
  }
  const SAFETY_WARN_DB = 0.1;   // below this the trim is rounding and the warning would be noise
  function safetyTrim(buf) {
    // Test hook: stems must add up to the mix, and a per-file safety trim makes that impossible - each
    // stem would be scaled by its own factor. AURELIA_NOTRIM renders the raw bus so the sum can be checked.
    if (window.AURELIA_NOTRIM) { safety = {peakDb: null, ceilingDb: TP_CEILING_DB, trimDb: 0, skipped: true}; return 0; }
    const pk = truePeak(buf);
    const ceil = Math.pow(10, TP_CEILING_DB / 20);
    if (!(pk > ceil)) { safety = {peakDb: +(20 * Math.log10(pk || 1e-9)).toFixed(2), ceilingDb: TP_CEILING_DB, trimDb: 0}; return 0; }
    const g = ceil / pk;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] *= g;
    }
    const trimDb = +(20 * Math.log10(g)).toFixed(2);
    safety = {peakDb: +(20 * Math.log10(pk)).toFixed(2), ceilingDb: TP_CEILING_DB, trimDb};
    // A DIAGNOSTIC THAT FIRES ON EVERYTHING IS A DIAGNOSTIC NOBODY READS. This printed the same sentence at 0.02 dB as
    // at 8.07 dB, so the one line that would have caught an 8 dB rescue on every export had taught everyone to ignore
    // it. Below a tenth of a decibel it is rounding and says nothing; above it, it names the score and the number.
    if (Math.abs(trimDb) > SAFETY_WARN_DB)
      console.warn(`safety trim applied: ${trimDb} dB on ${anchorId || 'this score'}, raw peak ${safety.peakDb} dBFS against a ${TP_CEILING_DB} dBFS ceiling - the anchor is staged too hot and the safety stage is doing the staging.`);
    return trimDb;
  }
  function wav(b) {
    const n = b.length, ch = b.numberOfChannels, sr = b.sampleRate;
    const chans = [...Array(ch)].map((_, c) => b.getChannelData(c));
    // Test hook: the export's own limiter is a JS gain envelope applied here, not the audio worklet,
    // so AURELIA_NOLIM does not reach it. AURELIA_EXPORT_NOLIM keeps the anchor and drops the peak
    // control, which is the only way to ask whether the limiter is what makes the attack bursts.
    const gains = window.AURELIA_EXPORT_NOLIM ? (() => { const g = new Float32Array(n); g.fill(Math.pow(10, EXPORT_RMS_DB / 20)); return g; })() : exportGains(chans, n, ch, sr);
    // Quantise, then cut the file at the last non-zero sample. The hall tail decays to
    // exact digital zero before the render window ends - measured, 1.707 s of true zero on
    // the 3:06 export - and a file that stops where the sound stops does not show a
    // duration longer than the piece for no audible reason. The conversion is the same
    // ToInt16 the DataView path used, so every non-zero sample is bit-identical. The test is on
    // the written integer, not the float: the hall decays through the sub-LSB range where the
    // float is non-zero and the sample is 0, so a float test never trims anything.
    const pcm = new Int16Array(n * ch);
    let last = -1;
    for (let i = 0; i < n; i++) {
      const gi = gains[i];
      for (let c = 0; c < ch; c++) {
        const z = Math.max(-1, Math.min(1, chans[c][i] * gi));
        const q = z < 0 ? z * 32768 : z * 32767;
        const qi = Math.trunc(q); // ToInt16 truncates, so this is the sample that gets written
        pcm[i * ch + c] = qi;
        if (qi !== 0) last = i;
      }
    }
    const frames = Math.max(1, last + 1), bytes = frames * ch * 2;
    const ab = new ArrayBuffer(44 + bytes), v = new DataView(ab);
    let p = 0; const str = x => { for (const c of x) v.setUint8(p++, c.charCodeAt(0)); }, u32 = x => { v.setUint32(p, x, true); p += 4; }, u16 = x => { v.setUint16(p, x, true); p += 2; };
    str('RIFF'); u32(36 + bytes); str('WAVE'); str('fmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16); str('data'); u32(bytes);
    new Int16Array(ab, 44, frames * ch).set(pcm.subarray(0, frames * ch));
    return new Blob([ab], {type: 'audio/wav'});
  }
  // Export level: anchor loudness to a fixed RMS, then hold the TRUE peak at -1 dBTP with a
  // look-ahead limiter. Peak normalisation made the delivered loudness depend on the loudest
  // transient, so a timbre change moved the level of the whole take; the anchor fixes that.
  //
  // The ceiling is measured per take, not fixed. The 4x cubic envelope in truePeakEnv is cheap and
  // it under-reads inter-sample peaks, but by how much depends on the material at the peak: measured
  // 0.31 dB on Lacrimosa, 1.20 dB with a +12 dB shelf above 8 kHz on the same take, 3.9 dB on
  // broadband noise (docs/CANARIES.md). A single margin constant cannot cover that spread, so
  // sincTruePeak measures this take's own under-read and the internal ceiling is set from it.
  const EXPORT_RMS_DB = -18, EXPORT_TP_DB = -1, LA_S = .005, REL_S = .08, ANCHOR_TOL_DB = .05;
  // The export is anchored on INTEGRATED LOUDNESS to ITU-R BS.1770-4 / EBU R128 at -14 LUFS, the level the
  // streaming services normalise to, not on a raw RMS constant. The RMS constant could not hold a loudness
  // target: measured with an independent meter (tools/measure/lufs.mjs, calibrated against EBU Tech 3341),
  // the -18 dBFS RMS anchor delivered -15.39, -14.65 and -13.90 LUFS on three takes, a 1.50 LU spread.
  // EXPORT_RMS_DB stays as the first guess and as the live path's naive anchor, which has no look-ahead and
  // cannot take the limiter's reduction off the peak.
  const EXPORT_LUFS = -14, LUFS_TOL = 0.1;
  const SINC_PHASES = 16, SINC_TAPS = 32, TPE_WINDOW_DB = 24, TPE_MAX_CANDIDATES = 8192;
  // What the last export measured about itself, so the numbers can be read back instead of assumed.
  let lastExport = null;
  // One gain for the whole take, solved so that the DELIVERED rms lands on the anchor and the
  // peak stays under the ceiling. A single pass cannot do both: the gain comes from the
  // pre-limiter rms, then the peak constraint drags the whole take down, so delivered loudness
  // moved with the loudest transient (measured: 5.6 dB low on a take whose raw peak was 1.7655).
  // The limiter's own response is not scale-invariant because the release ramp is on the gain,
  // so the fix is an iteration rather than a closed form: limit, measure what came out, correct.
  // Inter-sample peak envelope, 4x. The limiter used to look only at sample values, so a file
  // whose every sample sat under -1 dBFS still measured +0.4 dBTP on a true-peak meter and would
  // clip once a phone encoded it. Cubic (Catmull-Rom) interpolation between neighbours gives the
  // sub-sample maximum; it is scale-invariant, so it is computed once per take and the anchor loop
  // reuses it. Cubic slightly under-reads against an ideal band-limited meter, which is why the
  // ceiling is checked on a real meter after the fact rather than trusted.
  // Integrated loudness, ITU-R BS.1770-4: K-weighting (high shelf at 1681.97 Hz, high pass at 38.14 Hz),
  // 400 ms blocks at 75 % overlap, absolute gate at -70 LUFS, relative gate at -10 LU below ungated.
  // Applied to the gained signal on the fly so the limiter's output is what gets measured, not the input's.
  function kWeights(sr) {
    const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    const K = Math.tan(Math.PI * f0 / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K;
    const sh = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
    const f1 = 38.13547087602444, Q1 = 0.5003270373238773;
    const K1 = Math.tan(Math.PI * f1 / sr), a01 = 1 + K1 / Q1 + K1 * K1;
    const hp = [1 / a01, -2 / a01, 1 / a01, 2 * (K1 * K1 - 1) / a01, (1 - K1 / Q1 + K1 * K1) / a01];
    return { sh, hp };
  }
  function integratedLoudness(chans, gains, n, ch, sr) {
    const { sh, hp } = kWeights(sr);
    const blockLen = Math.max(1, Math.round(0.400 * sr)), hop = Math.max(1, Math.round(0.100 * sr));
    const blocks = [], blockAt = new Map();
    for (let c = 0; c < ch; c++) {
      const d = chans[c], w = new Float64Array(n);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0;
      for (let i = 0; i < n; i++) {
        const x = d[i] * gains[i];
        const y = sh[0] * x + sh[1] * x1 + sh[2] * x2 - sh[3] * y1 - sh[4] * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        const u = hp[0] * y + hp[1] * u1 + hp[2] * u2 - hp[3] * v1 - hp[4] * v2;
        u2 = u1; u1 = y; v2 = v1; v1 = u; w[i] = u * u;
      }
      for (let st = 0; st + blockLen <= n; st += hop) {
        let acc = 0; for (let i = st; i < st + blockLen; i++) acc += w[i];
        const key = st;
        const slot = blockAt.get(key);
        if (slot === undefined) { blockAt.set(key, blocks.length); blocks.push(acc / blockLen); }
        else blocks[slot] += acc / blockLen;      // channels SUM inside a block, per BS.1770
      }
    }
    if (!blocks.length) return null;
    const lufs = (ms) => -0.691 + 10 * Math.log10(ms + 1e-300);
    const abs = blocks.filter(ms => lufs(ms) > -70);
    if (!abs.length) return null;
    const ungated = lufs(abs.reduce((a, b) => a + b, 0) / abs.length);
    const rel = abs.filter(ms => lufs(ms) > ungated - 10);
    return lufs(rel.reduce((a, b) => a + b, 0) / rel.length);
  }
  function truePeakEnv(chans, n, ch) {
    const env = new Float32Array(n);
    const at = (d, i) => { const k = i < 0 ? 0 : i >= n ? n - 1 : i; return d[k]; };
    const cubic = (d, i, f) => {
      const p0 = at(d, i - 1), p1 = at(d, i), p2 = at(d, i + 1), p3 = at(d, i + 2);
      const a = -0.5 * p0 + 1.5 * p1 - 1.5 * p2 + 0.5 * p3;
      const b = p0 - 2.5 * p1 + 2 * p2 - 0.5 * p3;
      const c = -0.5 * p0 + 0.5 * p2;
      return ((a * f + b) * f + c) * f + p1;
    };
    for (let c = 0; c < ch; c++) {
      const d = chans[c];
      for (let i = 0; i < n; i++) {
        let m = Math.abs(d[i]);
        for (let k = 1; k < 4; k++) { const v = Math.abs(cubic(d, i, k / 4)); if (v > m) m = v; }
        for (let k = 1; k < 4; k++) { const v = Math.abs(cubic(d, i - 1, k / 4)); if (v > m) m = v; }
        if (m > env[i]) env[i] = m;
      }
    }
    return env;
  }
  // A take's true peak, 16-phase windowed-sinc, evaluated only where the cubic envelope says something
  // is loud. Hann-windowed, 32 taps, unity DC gain. It is the second opinion to the meter,
  // and it is deliberately conservative: measured 0.02 dB high on Lacrimosa and 0.2 dB high on
  // broadband noise against ffmpeg's true-peak meter.
  function sincTruePeak(chans, n, ch, env) {
    const ker = [];
    for (let p = 0; p < SINC_PHASES; p++) {
      const f = p / SINC_PHASES, k = new Float64Array(SINC_TAPS);
      let sum = 0;
      for (let t = 0; t < SINC_TAPS; t++) {
        const x = t - SINC_TAPS / 2 + 1 - f;
        const s = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
        const w = 0.5 + 0.5 * Math.cos(Math.PI * x / (SINC_TAPS / 2));
        k[t] = s * w; sum += k[t];
      }
      for (let t = 0; t < SINC_TAPS; t++) k[t] /= sum;
      ker.push(k);
    }
    let envPeak = 0;
    for (let i = 0; i < n; i++) if (env[i] > envPeak) envPeak = env[i];
    if (envPeak <= 0) return {peak: 0, underDb: 0, candidates: 0};
    const floor = envPeak * Math.pow(10, -TPE_WINDOW_DB / 20);
    const cand = [];
    for (let i = 1; i < n - 1; i++) if (env[i] >= floor && env[i] >= env[i - 1] && env[i] >= env[i + 1]) cand.push(i);
    cand.sort((a, b) => env[b] - env[a]);
    const K = Math.min(cand.length, TPE_MAX_CANDIDATES);
    let peak = 0;
    for (let j = 0; j < K; j++) {
      const i = cand[j];
      for (let c = 0; c < ch; c++) {
        const d = chans[c];
        for (let p = 0; p < SINC_PHASES; p++) {
          const k = ker[p];
          let acc = 0;
          for (let t = 0; t < SINC_TAPS; t++) {
            const idx = i - SINC_TAPS / 2 + 1 + t;
            acc += k[t] * d[idx < 0 ? 0 : idx >= n ? n - 1 : idx];
          }
          const a = acc < 0 ? -acc : acc;
          if (a > peak) peak = a;
        }
      }
    }
    return {peak, underDb: 20 * Math.log10(peak / envPeak), candidates: K};
  }
  function limitFor(tpe, n, sr, g, ceil) {
    const need = new Float32Array(n);
    let worst = 1;
    for (let i = 0; i < n; i++) {
      const p = tpe[i] * g;
      need[i] = p > ceil ? ceil / p : 1;
      if (need[i] < worst) worst = need[i];
    }
    if (worst >= 1) { const flat = new Float32Array(n); flat.fill(g); return flat; }
    const la = Math.max(1, Math.round(LA_S * sr)), rel = Math.max(1, Math.round(REL_S * sr));
    const win = new Float32Array(n);
    const dq = new Int32Array(n); let head = 0, tail = 0;
    for (let i = 0; i < n; i++) {
      while (tail > head && need[dq[tail - 1]] >= need[i]) tail--;
      dq[tail++] = i;
      while (dq[head] <= i - la) head++;
      win[i] = need[dq[head]];
    }
    const out = new Float32Array(n);
    let env = 1;
    for (let i = 0; i < n; i++) { env = Math.min(win[i], env + (1 - env) / rel); out[i] = g * env; }
    return out;
  }
  function exportGains(chans, n, ch, sr) {
    // loudness is the stereo power average, not the mono sum: the two differ by ~0.3 dB on
    // real material, which is most of the anchor tolerance
    let ss = 0; for (let c = 0; c < ch; c++) { const d = chans[c]; for (let i = 0; i < n; i++) ss += d[i] * d[i]; }
    const rms = Math.sqrt(ss / Math.max(1, n * ch));
    const anchor = Math.pow(10, EXPORT_RMS_DB / 20);
    if (rms <= 1e-6) { const out = new Float32Array(n); out.fill(1); return out; }
    // The envelope is scale-invariant, so it is computed once here rather than in every pass.
    const tpe = truePeakEnv(chans, n, ch);
    // The ceiling is set by measuring the DELIVERED true peak, not the input's. Measuring the input's
    // under-read and applying it does not transfer: the limiter flattens the peak region it would have
    // measured, which raises the inter-sample overshoot relative to the envelope. Measured on Lacrimosa:
    // the input under-read 0.129 dB, the delivered file's was 0.314, and a ceiling set from the input
    // delivered -0.8 dBTP against a -1.0 target (docs/CANARIES.md).
    // So this is a fixed point: limit, measure what came out, correct the ceiling, repeat. The anchor
    // loop re-solves the gain each pass, so delivered loudness does not pay for the correction.
    const dbOf = (x) => 20 * Math.log10(Math.max(x, 1e-12));
    const tpIn = sincTruePeak(chans, n, ch, tpe);
    let ceilDb = Math.max(EXPORT_TP_DB - Math.max(0, Math.min(9, tpIn.underDb)), -12);
    const passes = [];
    let gains = null, excessDb = 0, gFinal = anchor / rms;
    // The loudness anchor is solved as an RMS target that is corrected from the DELIVERED loudness each
    // outer pass: K-weighting the whole take inside the 12-step inner loop would cost more than the export.
    // The map from RMS to loudness is close to 1:1 on the same material, so two or three passes converge.
    let rmsTargetDb = EXPORT_RMS_DB, deliveredLufs = null;
    for (let pass = 0; pass < 4; pass++) {
      const ceil = Math.pow(10, ceilDb / 20);
      const anchor = Math.pow(10, rmsTargetDb / 20);
      let g = anchor / rms;
      for (let it = 0; it < 12; it++) {
        gains = limitFor(tpe, n, sr, g, ceil);
        let ss2 = 0;
        for (let c = 0; c < ch; c++) { const d = chans[c]; for (let i = 0; i < n; i++) { const v = d[i] * gains[i]; ss2 += v * v; } }
        const outRms = Math.sqrt(ss2 / Math.max(1, n * ch));
        const err = outRms > 1e-9 ? anchor / outRms : 1;
        if (Math.abs(20 * Math.log10(err)) < ANCHOR_TOL_DB) break;
        g *= err;
      }
      gFinal = g;
      // Measure the delivered signal itself: this is the only measurement that can be right.
      const del = [];
      for (let c = 0; c < ch; c++) { const d = chans[c], o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = d[i] * gains[i]; del.push(o); }
      const lufs = integratedLoudness(del, new Float32Array(n).fill(1), n, ch, sr);
      if (lufs != null) {
        deliveredLufs = lufs;
        const errLu = EXPORT_LUFS - lufs;
        if (Math.abs(errLu) <= LUFS_TOL) { /* loudness landed */ }
        else rmsTargetDb += errLu;
      }
      const dEnv = truePeakEnv(del, n, ch);
      const dTp = sincTruePeak(del, n, ch, dEnv);
      excessDb = dbOf(dTp.peak) - EXPORT_TP_DB;
      passes.push({ceilDb: +ceilDb.toFixed(3), deliveredTpDb: +dbOf(dTp.peak).toFixed(3), excessDb: +excessDb.toFixed(3)});
      // Only ever correct downward. If the delivered peak is at or under the target the ceiling is no
      // longer what is setting the level (the anchor is), and raising it just chases a bound that does
      // not bind: measured on broadband noise, the delivered peak sat at -7.418 through four passes
      // while the ceiling climbed to +14.2 dB.
      // The loop exits only when BOTH constraints hold. Breaking on the peak alone was measured: the
      // Prelude take delivered -15.39 LUFS with its peak 1.35 dB under the ceiling, so the peak was
      // satisfied on pass 1 and the loudness correction never ran.
      const loudOk = deliveredLufs == null || Math.abs(EXPORT_LUFS - deliveredLufs) <= LUFS_TOL;
      if (excessDb <= 0.02 && loudOk) break;
      if (excessDb > 0.02) ceilDb -= excessDb;
    }
    // naiveAnchorDb is the gain the live path applies, -18 minus the render RMS, recomputable by hand.
    // convergedGainDb is the gain this loop settled on, higher because the limiter removes energy and
    // the loop re-solves upward. Their gap is the limiter's average work on the take, and the reason
    // the download's peaks sit about 2 dB below the page's at matched loudness (docs/CANARIES.md).
    // Recorded, not used: the live path keeps the naive anchor, because a real-time limiter cannot take
    // that reduction off the peak with the offline look-ahead that made the converged gain safe.
    lastExport = {deliveredLufs: deliveredLufs == null ? null : +deliveredLufs.toFixed(2), loudnessTarget: EXPORT_LUFS, rmsInDb: dbOf(rms), naiveAnchorDb: +(EXPORT_RMS_DB - dbOf(rms)).toFixed(3), convergedGainDb: +dbOf(gFinal).toFixed(3), convergedMinusNaiveDb: +(dbOf(gFinal) - (EXPORT_RMS_DB - dbOf(rms))).toFixed(3), inputUnderReadDb: tpIn.underReadDb, passes, residualDb: passes.length > 1 ? +(passes[passes.length - 1].deliveredTpDb - passes[passes.length - 2].deliveredTpDb).toFixed(3) : 0, finalTpDb: passes[passes.length - 1].deliveredTpDb, ceilDb: passes[passes.length - 1].ceilDb};
    return gains;
  }

  return {loadSet, get levelTables() { return levelTables; }, get safety() { return safety; }, instrumentFor, vowelOf, play, stop, now, isPlaying: () => playing, get ctx() { return ctx; }, get clock() { return clockState; }, get master() { return graph ? graph.master : null; }, setLevel, render, wav, setAnchor, set onEnd(f) { onEnd = f; }, get chainReport() { return chainReport; }, get lastExport() { return lastExport; }, get limiter() { return limState; }, get limiterStats() { return limStats; }, SAMPLE_SETS};
})();
