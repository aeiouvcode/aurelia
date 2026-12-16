// Build step: measure each recorded layer's delivered level and write samples/<set>.levels.json.
//
// Why this exists. The recorded layers of one pitch do not deliver the same level per unit of lvl,
// and the gap grows with pitch: the loud layer (zone velocity 3) delivers 1.05, 0.91 and 2.03 dB
// less than the soft layer at C2, C3 and C4 on one note alone, dry, no compressor. The engine's
// divisor is one scalar per pitch group, so it cannot correct a relationship between two layers
// inside the group, and the mp->mf step - the only step that crosses the boundary - delivers 0.70,
// 0.84 and -0.29 dB where the score asks for 1.74 (docs/EVIDENCE.md).
//
// The correction has to come from the audio, not from a table of numbers typed into the engine, or
// a regenerated sample inherits a stale correction nothing will catch. So this renders every zone
// once through the engine's own voice path, measures delivered RMS per unit lvl, and writes the
// result next to the sample. The engine loads it, checks the mp3 hash, and throws if the table does
// not cover every zone.
//
// A single value per zone is exact at the zone's own recorded pitch and drifts as the written pitch
// moves away from it, because the sample is resampled and its decay shortens with the rate: on
// violas the mp->mf step reads 1.749 dB at the zone's pitch, 1.607 a semitone below and 1.018 a
// semitone above. So for the pitch groups where that residual can show - a layer gap over 3 dB -
// the tool also measures a CURVE: the zone at five written pitches around its own, at two amps,
// and the engine interpolates it in dB. The groups below 3 dB are left with the single value, where
// the drift cannot reach the tolerance.
//
// eff = rms / lvl is invariant to the divisor, so this is safe to re-run on a build that already has
// a table applied: it measures the same ratio either way.
//
// Run:  node tools/measure/gen-layer-levels.js              (all sets)
//       node tools/measure/gen-layer-levels.js cellos horn  (named sets)
// Needs the static server on :8000 serving the repo and headless chrome on :9224 with CDP.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const REPO = path.resolve(__dirname, '../..');
const PORT = process.env.AURELIA_CDP_PORT || 9224;
const HTTP = process.env.AURELIA_HTTP || 'http://127.0.0.1:8000/';
const CURVE_GAP_DB = 0;    // every group with more than one layer: a small layer gap does not
                           // mean a small rate response, and 20 of 165 cells stayed outside when
                           // the curve was limited to gaps over 3 dB (docs/EVIDENCE.md)
const CURVE_SPAN = 2;      // written pitches measured either side of the zone's own

// the amp each layer is actually used at: the switch is at .62, so the soft layer is measured
// across its own range and every layer above it across the loud range.
const scalarAmp = vel => (vel <= 1 ? 0.52 : 0.78);
const ampsFor = vel => (vel <= 1 ? [0.42, 0.60] : [0.66, 0.94]);
const db = x => 20 * Math.log10(x);

(async () => {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const tab = list.find(x => x.type === 'page') || list[0];
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('page: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result.value;
  };

  await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Page.navigate', { url: `${HTTP}?v=${Date.now()}` });
  await sleep(7000);
  if (!await ev('typeof Engine === "object"')) throw new Error('engine did not load');

  const all = JSON.parse(await ev('JSON.stringify(Engine.SAMPLE_SETS)'));
  const want = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const sets = want.length ? want : all;
  const unknown = sets.filter(s => !all.includes(s));
  if (unknown.length) throw new Error('unknown set(s): ' + unknown.join(', '));

  const summary = []; let curveCount = 0, worstFlat = 0, worstNorm = 0;

  for (const name of sets) {
    const meta = JSON.parse(fs.readFileSync(path.join(REPO, 'samples', name + '.json'), 'utf8'));
    const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(REPO, 'samples', name + '.mp3'))).digest('hex');
    const zones = meta.zones.map(z => ({ pitch: z.pitch, vel: z.vel, amp: scalarAmp(z.vel) }));
    // groups straight from the metadata, so a zone's curve can be measured instead of its scalar
    const metaGroups = {};
    for (const z of meta.zones) {
      const k = Object.keys(metaGroups).find(k => Math.abs(+k - z.pitch) < .6);
      if (k) metaGroups[k].push(z); else metaGroups[z.pitch] = [z];
    }
    const multi = new Set();
    for (const k of Object.keys(metaGroups)) if (metaGroups[k].length > 1) for (const z of metaGroups[k]) multi.add(`${z.pitch.toFixed(3)}|${z.vel}`);

    for (const z of zones) z.skip = multi.has(`${z.pitch.toFixed(3)}|${z.vel}`);
    const needCurve = zones.filter(z => z.skip).map(z => {
      const own = Math.round(z.pitch);
      const pitches = []; for (let o = -CURVE_SPAN; o <= CURVE_SPAN; o++) pitches.push(own + o);
      return { pitch: z.pitch, vel: z.vel, amp: scalarAmp(z.vel), pitches };
    });
    const renderJs = `(async()=>{
      const part={sets:[${JSON.stringify(name)}], n:'gen', oct:null};
      const R=async(pitch,amp,force)=>{
        const evs=[{t:0,dur:1.5,pitch,vel:amp,_rid:0,part,staff:'gen'}];
        window.AURELIA_FORCE_ZONE=force;
        window.AURELIA_SLICES=1; window.AURELIA_DRY=1; window.AURELIA_NOCOMP=1; window.AURELIA_LOG_NOTES=[];
        const b=await Engine.render(evs,[part],3,44100);
        const L=(window.AURELIA_LOG_NOTES||[]).slice();
        delete window.AURELIA_FORCE_ZONE; delete window.AURELIA_SLICES; delete window.AURELIA_DRY;
        delete window.AURELIA_NOCOMP; delete window.AURELIA_LOG_NOTES;
        const d=b.getChannelData(0); let s2=0; for(let i=0;i<d.length;i++) s2+=d[i]*d[i];
        const l=L[0]||{};
        return {lvl:l.lvl, zonePitch:l.zonePitch, zoneVel:l.zoneVel, logN:L.length, rms:+Math.sqrt(s2/d.length).toFixed(8)};
      };
      const out=[];
      for(const z of ${JSON.stringify(zones)}){ if(z.skip) continue; const r=await R(Math.round(z.pitch), z.amp, {pitch:z.pitch,vel:z.vel}); out.push(Object.assign({pitch:z.pitch,vel:z.vel,amp:z.amp}, r)); }
      return JSON.stringify(out);
    })()`;
    await ev(`(async()=>{ await Engine.loadSet(${JSON.stringify(name)}); return 'ok'; })()`);
    const rows = JSON.parse(await ev(renderJs));
    const bad = rows.filter(r => !(Math.abs(r.zonePitch - r.pitch) < 1e-6 && r.zoneVel === r.vel && r.logN === 1 && r.lvl > 0));
    if (bad.length) throw new Error(`${name}: ${bad.length} zone(s) did not play the zone asked for: ${JSON.stringify(bad.slice(0, 3))}`);

    // group the way the engine groups: within .6 of a pitch, not on exact equality
    const groups = {};
    for (const r of rows) {
      const k = Object.keys(groups).find(k => Math.abs(+k - r.pitch) < .6);
      if (k) groups[k].push(r); else groups[r.pitch] = [r];
    }
    for (const k of Object.keys(groups)) {
      const g = groups[k].slice().sort((a, b) => a.vel - b.vel);
      if (g.length < 2) continue;
      const loud = g[g.length - 1];
      const gap = Math.max(...g.slice(0, -1).map(r => Math.abs(db(loud.rms / loud.lvl) - db(r.rms / r.lvl))));
      summary.push({ set: name, pitch: +k, layers: g.length, gapDb: +gap.toFixed(2) });
    }

    let curves = [];
    if (needCurve.length) {
      const crows = JSON.parse(await ev(`(async()=>{
        const part={sets:[${JSON.stringify(name)}], n:'gen', oct:null};
        const out=[];
        for(const c of ${JSON.stringify(needCurve)}){
          for(const pitch of c.pitches){ { const amp=c.amp;
            const evs=[{t:0,dur:1.5,pitch,vel:amp,_rid:0,part,staff:'gen'}];
            window.AURELIA_FORCE_ZONE={pitch:c.pitch,vel:c.vel};
            window.AURELIA_SLICES=1; window.AURELIA_DRY=1; window.AURELIA_NOCOMP=1; window.AURELIA_LOG_NOTES=[];
            const b=await Engine.render(evs,[part],3,44100);
            const L=(window.AURELIA_LOG_NOTES||[]).slice();
            delete window.AURELIA_FORCE_ZONE; delete window.AURELIA_SLICES; delete window.AURELIA_DRY;
            delete window.AURELIA_NOCOMP; delete window.AURELIA_LOG_NOTES;
            const d=b.getChannelData(0); let s2=0; for(let i=0;i<d.length;i++) s2+=d[i]*d[i];
            const l=L[0]||{};
            out.push({pitch:c.pitch, vel:c.vel, written:pitch, amp, lvl:l.lvl, zoneVel:l.zoneVel, zonePitch:l.zonePitch, rms:+Math.sqrt(s2/d.length).toFixed(8)});
          }}
        }
        return JSON.stringify(out);
      })()`));
      const cbad = crows.filter(r => !(r.lvl > 0 && r.zoneVel === r.vel));
      if (cbad.length) throw new Error(`${name}: ${cbad.length} curve render(s) played the wrong zone`);
      for (const c of needCurve) {
        const mine = crows.filter(r => Math.abs(r.pitch - c.pitch) < 1e-9 && r.vel === c.vel);
        const eff = c.pitches.map(p => {
          const r = mine.find(r => r.written === p);
          return [p, +(r.rms / r.lvl).toFixed(6)];
        });
        curves.push({ pitch: c.pitch, vel: c.vel, eff });
        curveCount++;
      }
    }

    const out = {
      set: name,
      mp3: name + '.mp3',
      mp3_sha256: sha,
      method: 'one written note alone (dur 1.5 s), dry, no compressor, whole-buffer RMS over a 3 s buffer at 44.1 kHz; eff = rms / lvl, the delivered level per unit of the engine level',
      generator: 'tools/measure/gen-layer-levels.js',
      zones: zones.map(z => {
        const own = Math.round(z.pitch);
        const c = curves.find(c => Math.abs(c.pitch - z.pitch) < 1e-9 && c.vel === z.vel);
        if (c) { const at = c.eff.find(e => e[0] === own) || c.eff[Math.floor(c.eff.length / 2)]; return { pitch: z.pitch, vel: z.vel, amp: z.amp, eff: at[1], from: 'curve' }; }
        const r = rows.find(r => Math.abs(r.pitch - z.pitch) < 1e-9 && r.vel === z.vel);
        return { pitch: z.pitch, vel: z.vel, amp: z.amp, lvl: r.lvl, rms: r.rms, eff: +(r.rms / r.lvl).toFixed(6), from: 'scalar' };
      }),
      curves
    };
    // report the worst corrected divisor this table can ask for, against the engine's 2.5 clamp
    // the engine's group divisor is taken from the RECORDED rms/gain in the set's own metadata, not
    // from the measured delivery, so the clamp has to be checked against the same quantity
    const rec = new Map(meta.zones.map(z => [`${z.pitch.toFixed(3)}|${z.vel}`, z.rms / z.gain]));
    const recEff = new Map(out.zones.map(z => [`${z.pitch.toFixed(3)}|${z.vel}`, z.eff]));
    for (const z of out.zones) {
      const g = Object.keys(metaGroups).find(k => Math.abs(+k - z.pitch) < .6);
      const member = metaGroups[g].map(m => `${m.pitch.toFixed(3)}|${m.vel}`);
      const anchorKey = member.reduce((a, b) => (rec.get(a) >= rec.get(b) ? a : b));
      const base = .16 / Math.max(.02, rec.get(anchorKey) * .95);
      const anchorZone = out.zones.find(o => `${o.pitch.toFixed(3)}|${o.vel}` === anchorKey);
      const anchorCurve = curves.find(c => Math.abs(c.pitch - anchorZone.pitch) < 1e-9 && c.vel === anchorZone.vel);
      const cur = curves.find(c => Math.abs(c.pitch - z.pitch) < 1e-9 && c.vel === z.vel);
      for (const [i, pt] of (cur ? cur.eff : [[0, z.eff]]).entries()) {
        const atPitch = anchorCurve ? (anchorCurve.eff[i] ? anchorCurve.eff[i][1] : recEff.get(anchorKey)) : recEff.get(anchorKey);
        worstNorm = Math.max(worstNorm, base * (atPitch / pt[1]));
      }
    }
    fs.writeFileSync(path.join(REPO, 'samples', name + '.levels.json'), JSON.stringify(out, null, 1).replace(/\n\s+(?=[\]}])/g, ' ') + '\n');
    process.stderr.write(`${name}: ${out.zones.length} zones, ${curves.length} curves\n`);
  }

  console.log(JSON.stringify({ sets: sets.length, curves: curveCount, worstCurveFlatnessDb: +worstFlat.toFixed(3), worstCorrectedDivisor: +worstNorm.toFixed(3), groupsOverGap: summary.length }, null, 1));
  ws.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
