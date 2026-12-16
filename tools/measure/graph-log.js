const cdp = require('/home/sandbox/aurelia/tools/measure/cdp.js');
const { spawn } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9636;
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,
    '--user-data-dir='+cdp.profileDir('ed'),'--autoplay-policy=no-user-gesture-required','--hide-scrollbars','about:blank'], {stdio:'ignore'});
  process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch(e){} });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 600000 });
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 15000);
  let n=0; for (let k=0;k<120&&!n;k++){ n = await page.ev('(window.Aurelia && Aurelia.events.length)||0'); if(!n) await sleep(250); }
  const r = await page.ev(`(async () => {
    window.AURELIA_NOTONE = 1; window.AURELIA_BURST = 0;
    const E = [], S = []; let nid = 0;
    const tag = (n, k) => { n.__id = k + '#' + (++nid); return n; };
    for (const C of [window.OfflineAudioContext, window.AudioContext]) { if (!C) continue; const P = C.prototype;
      const wrap = (name, kind) => { const o = P[name]; if (!o || o.__w) return;
        P[name] = function (...a) { const nd = o.apply(this, a); tag(nd, kind); return nd; }; P[name].__w = true; };
      wrap('createGain','gain'); wrap('createBufferSource','buf'); wrap('createOscillator','osc'); wrap('createBiquadFilter','bq');
      wrap('createConvolver','conv'); wrap('createDynamicsCompressor','comp'); wrap('createDelay','del'); wrap('createWaveShaper','ws'); }
    const oc = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (d, ...r) { E.push([this.__id || this.constructor.name, (d && d.__id) || (d && d.constructor && d.constructor.name) || String(d)]); return oc.call(this, d, ...r); };
    const os = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (w, ...r) { S.push({ id: this.__id, at: +(+(w||0)).toFixed(4) }); return os.call(this, w, ...r); };
    const base = Aurelia.events[78];
    const e = Object.assign({}, base, { t: 1.0 }); e.part = Object.assign({}, base.part);
    const b = await Engine.render([e], [e.part], 1.4, 32000);
    const L = b.getChannelData(0), R = b.getChannelData(1);
    let m = 0; for (let i = 0; i < L.length; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (v > m) m = v; }
    const before = S.filter(s => s.at < 1.139).map(s => s.id);
    const fwd = (id, depth, seen) => { if (depth > 6) return []; const out = [];
      for (const [a, z] of E) if (a === id && !seen.has(z)) { seen.add(z); out.push(z); out.push(...fwd(z, depth + 1, seen)); }
      return out; };
    const traces = {}; for (const id of before) traces[id] = fwd(id, 0, new Set([id]));
    const multi = {}; for (const id of before) multi[id] = E.filter(([a]) => a === id).map(([, z]) => z);
    delete window.AURELIA_BURST;
    return JSON.stringify({ peak: +m.toFixed(4), startsBeforeNote: S.filter(s => s.at < 1.139), outgoing: multi, traces, edgeCount: E.length });
  })()`);
  const o = JSON.parse(r);
  console.log('peak with AURELIA_BURST=0: ' + o.peak + '   edges recorded: ' + o.edgeCount);
  console.log('buffer sources before the note: ' + JSON.stringify(o.startsBeforeNote));
  console.log('outgoing per source: ' + JSON.stringify(o.outgoing));
  for (const k of Object.keys(o.traces)) console.log('  chain from ' + k + ': ' + JSON.stringify(o.traces[k]));
  await page.close(); process.exit(0);
})();
