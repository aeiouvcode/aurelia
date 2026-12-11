// Aurelia audio engine: sampled orchestra (CC0 VSCO-2 / VCSL) + ensemble formant choir + hall.
// Plays note events extracted from a written score. No MIDI files, no recordings of the piece.
'use strict';
const Engine = (() => {
  const SAMPLE_SETS = ['violins','violas','cellos','basses','flute','oboe','clarinet','bassoon','horn','trumpet','trombone','timpani','organ','piano'];
  const MIX = {violins:1.0,violas:.9,cellos:.95,basses:.8,flute:.55,oboe:.5,clarinet:.42,bassoon:.5,horn:.55,trumpet:.45,trombone:.38,timpani:.8,organ:.35,piano:.9,choir:1.0};
  const REL = {violins:.32,violas:.32,cellos:.35,basses:.35,flute:.2,oboe:.2,clarinet:.22,bassoon:.22,horn:.3,trumpet:.22,trombone:.28,timpani:1.8,organ:.25,piano:.6};
  const ATT = {violins:.035,violas:.035,cellos:.04,basses:.05,flute:.02,oboe:.015,clarinet:.02,bassoon:.02,horn:.03,trumpet:.012,trombone:.02,timpani:.002,organ:.02,piano:.002};
  const cache = {};           // name -> {buffer, shift, zones}
  let decodeCtx = null;

  // ---------- sample loading ----------
  async function loadSet(name, onProgress) {
    if (cache[name]) return cache[name];
    if (!decodeCtx) decodeCtx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 32000);
    const [meta, bin] = await Promise.all([
      fetch(`samples/${name}.json`).then(r => { if (!r.ok) throw new Error('missing ' + name); return r.json(); }),
      fetch(`samples/${name}.mp3`).then(r => { if (!r.ok) throw new Error('missing ' + name); return r.arrayBuffer(); })
    ]);
    const buffer = await new Promise((res, rej) => decodeCtx.decodeAudioData(bin, res, rej));
    // locate the alignment click (written at meta.marker seconds) to cancel MP3 encoder delay
    const d = buffer.getChannelData(0), sr = buffer.sampleRate, lim = Math.min(d.length, sr * 0.3);
    let at = -1; for (let i = 0; i < lim; i++) if (Math.abs(d[i]) > 0.25) { at = i; break; }
    const shift = at >= 0 ? at / sr - meta.marker : 0;
    const zones = meta.zones.map(z => ({...z, start: z.start + shift}));
    cache[name] = {buffer, zones};
    onProgress && onProgress(name);
    return cache[name];
  }

  // ---------- instrument mapping from written part names ----------
  function instrumentFor(label) {
    const s = (label || '').toLowerCase();
    const has = (...k) => k.some(x => s.includes(x));
    if (has('corni di bassetto','basset','clarinet','klarinette','clarinetto')) return {sets:['clarinet']};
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
    return {sets:['piano']};
  }

  // ---------- choir: ensemble formant voices ----------
  const F = { // Csound-style formant table: freqs, dB, bandwidths
    S:{a:[[800,1150,2900,3900,4950],[0,-6,-32,-20,-50],[80,90,120,130,140]],e:[[350,2000,2800,3600,4950],[0,-20,-15,-40,-56],[60,100,120,150,200]],i:[[270,2140,2950,3900,4950],[0,-12,-26,-26,-44],[60,90,100,120,120]],o:[[450,800,2830,3800,4950],[0,-11,-22,-22,-50],[70,80,100,130,135]],u:[[325,700,2700,3800,4950],[0,-16,-35,-40,-60],[50,60,170,180,200]]},
    A:{a:[[800,1150,2800,3500,4950],[0,-4,-20,-36,-60],[80,90,120,130,140]],e:[[400,1600,2700,3300,4950],[0,-24,-30,-35,-60],[60,80,120,150,200]],i:[[350,1700,2700,3700,4950],[0,-20,-30,-36,-60],[50,100,120,150,200]],o:[[450,800,2830,3500,4950],[0,-9,-16,-28,-55],[70,80,100,130,135]],u:[[325,700,2530,3500,4950],[0,-12,-30,-40,-64],[50,60,170,180,200]]},
    T:{a:[[650,1080,2650,2900,3250],[0,-6,-7,-8,-22],[80,90,120,130,140]],e:[[400,1700,2600,3200,3580],[0,-14,-12,-14,-20],[70,80,100,120,120]],i:[[290,1870,2800,3250,3540],[0,-15,-18,-20,-30],[40,90,100,120,120]],o:[[400,800,2600,2800,3000],[0,-10,-12,-12,-26],[40,80,100,120,120]],u:[[350,600,2700,2900,3300],[0,-20,-17,-14,-26],[40,60,100,120,120]]},
    B:{a:[[600,1040,2250,2450,2750],[0,-7,-9,-9,-20],[60,70,110,120,130]],e:[[400,1620,2400,2800,3100],[0,-12,-9,-12,-18],[40,80,100,120,120]],i:[[250,1750,2600,3050,3340],[0,-30,-16,-22,-28],[60,90,100,120,120]],o:[[400,750,2400,2600,2900],[0,-11,-21,-20,-40],[40,80,100,120,120]],u:[[350,600,2400,2675,2950],[0,-20,-32,-28,-36],[40,80,100,120,120]]}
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
  function glottal(ctx, v = 0) {
    let per = glottalWaves.get(ctx);
    if (!per) { per = []; glottalWaves.set(ctx, per); }
    if (per[v]) return per[v];
    const tilt = [1.8, 2.0, 2.2][v] || 2.0;
    const n = 64, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) { im[k] = 1 / Math.pow(k, tilt) * (k % 2 ? 1 : .85); }
    const w = ctx.createPeriodicWave(re, im); per[v] = w; return w;
  }
  function noise(ctx) {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    const R2 = mulberry32(0x9e3779b9); // fixed seed: the same score renders the same take in every session
    for (let i = 0; i < d.length; i++) d[i] = R2() * 2 - 1;
    return (noiseBuf = b);
  }
  let noiseBuf = null;
  // Deterministic humanization: the randoms used to build one event's nodes come
  // from a generator seeded by that event, so every render of a score is the same
  // take and parallel render slices build identical nodes for shared events.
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
    const seq = vowelSeqOf(n.syl, n.vowel || 'a');
    const path = [];
    if (n.fromVowel && n.fromVowel !== seq[0]) path.push({v: n.fromVowel, at: 0});
    path.push({v: seq[0], at: path.length ? Math.min(.14, dur * .35) : 0});
    if (seq.length > 1 && seq[1] !== seq[0] && dur > .45) path.push({v: seq[1], at: dur * .5});
    const tuned = v => {
      const ff = F[part][v][0].slice();
      if ((part === 'S' || part === 'A') && f0 > ff[0] * .92) ff[0] = Math.min(f0 * 1.03, ff[0] + (f0 - ff[0]) * .82);
      return ff;
    };
    const [, db, bw] = F[part][seq[0]];
    const body = ctx.createGain(); body.gain.value = 0;
    body.connect(out);
    const banks = [], bps = [];
    for (let g = 0; g < 3; g++) {
      const bankIn = ctx.createGain(); bankIn.gain.value = 1;
      const gOut = ctx.createGain(); gOut.gain.value = 1 / Math.sqrt(3);
      // Klatt-style cascade: source flows through the resonators in series, so the
      // vowel's relative formant levels emerge naturally instead of being glued on.
      const row = [];
      let head = bankIn;
      const ff = tuned(path[0].v);
      for (let k = 0; k < 5; k++) {
        const fk = ff[k] * TRACT[g].s;
        if (fk > ctx.sampleRate / 2 - 500) { row.push(null); continue; }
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
      const ng = ctx.createGain(); ng.gain.value = .016;
      nz.connect(hp); hp.connect(ng); ng.connect(bankIn);
      const air = ctx.createBiquadFilter(); air.type = 'bandpass'; air.frequency.value = 3200; air.Q.value = .45;
      const ag = ctx.createGain(); ag.gain.value = .008 + .032 * amp;
      nz.connect(air); air.connect(ag); ag.connect(gOut);
      nz.start(t, ((n.t + rnd(0, 1.5)) % 2 + 2) % 2); nz.stop(t + dur + .4); // phase locked to piece time: identical across render slices
      gOut.connect(body);
      banks.push(bankIn);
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
    const a = n.syl ? (onsetOf(n.syl) ? .055 : .1) : .07;
    const end = t + dur + legato;
    const peak = amp * (part === 'S' ? .9 : part === 'B' ? 1.15 : 1);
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
      const o = ctx.createOscillator(); o.setPeriodicWave(glottal(ctx, gv));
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
        mo.connect(mf); mf.connect(mg); mg.connect(out);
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
        const cg = ctx.createGain(); cg.gain.setValueAtTime(0, Math.max(0, tA - on.d * .4));
        cg.gain.linearRampToValueAtTime(on.g * amp * (window.AURELIA_BURST === undefined ? .5 : window.AURELIA_BURST) * kg, tA); // test hook: burst level, 0 means off
        cg.gain.setTargetAtTime(0, tA, on.d * .55);
        cz.connect(cf); cf.connect(cg); cg.connect(out);
        cz.start(Math.max(0, t0 - on.d), ((n.t + off - on.d + rnd(0, 1)) % 2 + 2) % 2); cz.stop(t0 + on.d * 6 + .05); // piece-time phase lock
      }
    }
  }

  // ---------- sampler voice ----------
  function pickZone(set, pitch, vel) {
    let best = null, bd = 1e9;
    for (const z of set.zones) {
      const d = Math.abs(z.pitch - pitch) + (vel > .62 ? (z.vel <= 1 ? .6 : 0) : (z.vel > 1 ? .6 : 0));
      if (d < bd) { bd = d; best = z; }
    }
    return best;
  }
  function sampleNote(ctx, out, setName, pitch, t, dur, amp, gainMul = 1) {
    const set = cache[setName]; if (!set) return;
    const z = pickZone(set, pitch, amp); if (!z) return;
    const norm = .16 / Math.max(.02, z.rms / z.gain * .95);
    // gainMul scales level only: a doubled set is quieter, not played softer, so it must
    // not change the cutoff the voicing lowpass reads from amp (velocity)
    const lvl = Math.min(2.5, norm) * amp * gainMul * MIX[setName];
    const rel = REL[setName], att = ATT[setName];
    // a section, not a soloist: strings and winds get a couple of slightly detuned,
    // slightly late desk-mates; timpani/piano/organ stay single.
    const SECTION = {violins:3, violas:3, cellos:3, basses:2, flute:2, oboe:2, clarinet:2, bassoon:2, horn:2, trumpet:2, trombone:2};
    const voices = SECTION[setName] || 1;
    // test hook: read back what actually reached the voice, not what was passed in
    if (window.AURELIA_LOG_NOTES) window.AURELIA_LOG_NOTES.push({set: setName, pitch, amp: +amp.toFixed(4), zonePitch: z.pitch, zoneVel: z.vel, voices});
    for (let v = 0; v < voices; v++) {
      const rate = Math.pow(2, (pitch - z.pitch) / 12) * (v ? Math.pow(2, rnd(-6, 6) / 1200) : 1);
      const vt = t + (v ? rnd(0, .022) : rnd(0, .008));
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
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000 + 5200 * Math.min(1, amp); lp.Q.value = .3;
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
    const R2 = mulberry32(0x51ed270b); // fixed seed: the same score renders the same take in every session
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
  const ANCHOR_GAIN_DB = {lacrimosa: -3.789, 'swan-lake': -5.535, ode: -3.985, prelude: -1.613};
  let anchorDb = 0, anchorId = null;
  function setAnchor(id) {
    anchorId = id && ANCHOR_GAIN_DB[id] !== undefined ? id : null;
    anchorDb = anchorId ? ANCHOR_GAIN_DB[anchorId] : 0;
    return anchorDb;
  }
  function masterOutput(ctx, master, out) {
    if (!out) out = ctx.destination;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3.5;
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
  function buildGraph(ctx, parts, out) {
    // If the worklet could not load, the anchor falls back to the master gain: the compressor gives back
    // part of it, so the level is not exact, but a page 3.8 dB louder than its download is worse.
    const fbDb = limFailed ? anchorDb : 0;
    const master = ctx.createGain(); master.gain.value = 1.05 * Math.pow(10, fbDb / 20);
    const {comp, report} = masterOutput(ctx, master, out); chainReport = report;
    report.limiter = limState;
    report.anchor = {id: anchorId, gainDb: anchorDb, applied: limFailed ? 'master-gain-fallback' : 'worklet-trim', masterGain: +master.gain.value.toFixed(4), trimDb: limState ? limState.trimDb : null};

    if (window.AURELIA_PROBE) { // test hook: white noise straight into the master, for measuring the chain flat
      const pn = ctx.createBufferSource(); pn.buffer = noise(ctx); pn.loop = true; pn.connect(master); pn.start(0);
    }
    const rev = ctx.createConvolver(); rev.buffer = hallIR(ctx, window.AURELIA_TAIL === undefined ? 5.5 : window.AURELIA_TAIL); if (window.AURELIA_DRY) rev.buffer = ctx.createBuffer(2, 1, ctx.sampleRate); // test hooks: dry voice, hall tail length
    const wet = ctx.createGain(); wet.gain.value = window.AURELIA_WET === undefined ? .62 : window.AURELIA_WET; rev.connect(wet); wet.connect(master); // test hook: wet level
    const buses = {};
    for (const p of parts) {
      const g = ctx.createGain(); g.gain.value = p.mute ? 0 : (p.level ?? 1);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      let head = g;
      // Voicing filter: warm the body, but keep the band the consonants live in.
      // The choir voice writes its s/sh/f bursts at ~6.5 kHz; a 4.3 kHz corner was
      // cutting them by ~11 dB, so the words never reached the mix.
      if (p.choir) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = .5; g.connect(lp); head = lp; }
      if (pan) { pan.pan.value = p.pan || 0; head.connect(pan); pan.connect(master); } else head.connect(master);
      // stage depth: front desks drier, back of the hall wetter
      const SEND = {violins:.22,violas:.24,cellos:.25,basses:.24,flute:.28,oboe:.28,clarinet:.28,bassoon:.3,horn:.34,trumpet:.3,trombone:.32,timpani:.42,organ:.5,piano:.18,choir:.42};
      const send = ctx.createGain(); send.gain.value = p.choir ? SEND.choir : Math.max(...(p.sets || ['piano']).map(s => SEND[s] ?? .27));
      g.connect(send); send.connect(rev);
      buses[p.n] = g;
    }
    return {master, buses};
  }
  function playEvent(ctx, graph, ev, t, singers) {
    const out = graph.buses[ev.staff]; if (!out) return;
    const p = ev.part;
    const save = R; if (ev._rid != null) R = mulberry32((ev._rid + 1) * 2654435761 | 0);
    try {
      if (p.choir) return choirNote(ctx, out, ev, t, ev.dur, ev.vel * .63, singers);
      p.sets.forEach((s, i) => sampleNote(ctx, out, s, ev.pitch + ((p.oct && p.oct[i]) || 0), t, ev.dur, ev.vel, i ? .8 : 1));
    } finally { R = save; }
  }

  // ---------- realtime transport ----------
  let ctx = null, graph = null, timer = null, events = [], parts = [], idx = 0, t0 = 0, playing = false, offset = 0, endT = 0, onEnd = null, chainReport = null;
  async function play(evts, prts, from, end) {
    stop(); evts.forEach((e, i) => { if (e._rid == null) e._rid = i; }); events = evts; parts = prts; endT = end;
    ctx = new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'playback'});
    // resume inside the gesture, then load the limiter module before the graph is built so the very
    // first sample of playback goes through it
    const resuming = ctx.resume();
    const out = await limiterFor(ctx);
    graph = buildGraph(ctx, parts, out);
    offset = from; t0 = ctx.currentTime + .15 - from;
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
    if (ctx) { offset = Math.max(0, ctx.currentTime - t0); try { ctx.close(); } catch (e) {} }
    ctx = null; playing = false;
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
    evts.forEach((e, i) => { if (e._rid == null) e._rid = i; });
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
    return out;
  }
  function wav(b) {
    const n = b.length, ch = b.numberOfChannels, sr = b.sampleRate;
    const chans = [...Array(ch)].map((_, c) => b.getChannelData(c));
    const gains = exportGains(chans, n, ch, sr);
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
    for (let pass = 0; pass < 4; pass++) {
      const ceil = Math.pow(10, ceilDb / 20);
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
      const dEnv = truePeakEnv(del, n, ch);
      const dTp = sincTruePeak(del, n, ch, dEnv);
      excessDb = dbOf(dTp.peak) - EXPORT_TP_DB;
      passes.push({ceilDb: +ceilDb.toFixed(3), deliveredTpDb: +dbOf(dTp.peak).toFixed(3), excessDb: +excessDb.toFixed(3)});
      // Only ever correct downward. If the delivered peak is at or under the target the ceiling is no
      // longer what is setting the level (the anchor is), and raising it just chases a bound that does
      // not bind: measured on broadband noise, the delivered peak sat at -7.418 through four passes
      // while the ceiling climbed to +14.2 dB.
      if (excessDb <= 0.02) break;
      ceilDb -= excessDb;
    }
    // naiveAnchorDb is the gain the live path applies, -18 minus the render RMS, recomputable by hand.
    // convergedGainDb is the gain this loop settled on, higher because the limiter removes energy and
    // the loop re-solves upward. Their gap is the limiter's average work on the take, and the reason
    // the download's peaks sit about 2 dB below the page's at matched loudness (docs/CANARIES.md).
    // Recorded, not used: the live path keeps the naive anchor, because a real-time limiter cannot take
    // that reduction off the peak with the offline look-ahead that made the converged gain safe.
    lastExport = {rmsInDb: dbOf(rms), naiveAnchorDb: +(EXPORT_RMS_DB - dbOf(rms)).toFixed(3), convergedGainDb: +dbOf(gFinal).toFixed(3), convergedMinusNaiveDb: +(dbOf(gFinal) - (EXPORT_RMS_DB - dbOf(rms))).toFixed(3), inputUnderReadDb: tpIn.underReadDb, passes, residualDb: passes.length > 1 ? +(passes[passes.length - 1].deliveredTpDb - passes[passes.length - 2].deliveredTpDb).toFixed(3) : 0, finalTpDb: passes[passes.length - 1].deliveredTpDb, ceilDb: passes[passes.length - 1].ceilDb};
    return gains;
  }

  return {loadSet, instrumentFor, vowelOf, play, stop, now, isPlaying: () => playing, setLevel, render, wav, setAnchor, set onEnd(f) { onEnd = f; }, get chainReport() { return chainReport; }, get lastExport() { return lastExport; }, get limiter() { return limState; }, get limiterStats() { return limStats; }, SAMPLE_SETS};
})();
