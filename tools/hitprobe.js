// DEV HARNESS: one percussive hit through the master chain, four configurations, rendered in the
// browser and read back from the WAV files. Not shipped.
//   configs: split (shipped) | fullband (comp on the whole band) | slow (fullband, attack .10) | bypass
// Run (repo served on 8000, headless Chrome on 9224):
//   OUT=/tmp/hit SECS=3 PORT=9224 node tools/hitprobe.js
// One percussive hit through the master chain, several configurations, rendered in the browser.
const fs = require('fs');
const PORT = process.env.PORT || 9224, OUT = process.env.OUT || '/tmp/hit', SECS = +(process.env.SECS || 3);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t = list.find(x => x.type === 'page' && x.url.includes('8000')) || list.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const p = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { const {res, rej} = p.get(m.id); p.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } });
  const send = (m, params = {}) => new Promise((res, rej) => { const i = ++id; p.set(i, {res, rej}); ws.send(JSON.stringify({id: i, method: m, params})); });
  await new Promise(r => ws.addEventListener('open', r));
  const ev = async expr => { const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
  await send('Network.enable'); await send('Network.setCacheDisabled', {cacheDisabled: true});
  await send('Page.navigate', {url: 'http://127.0.0.1:8000/?score=lacrimosa'}); await sleep(7000);
  console.log('instrumentFor', await ev(`JSON.stringify(Engine.instrumentFor('Timpani'))`));
  const configs = [['split', {C:0}], ['fullband', {FULLBAND:1}], ['slow', {FULLBAND:1, ATTACK:0.10}], ['bypass', {NOCOMP:1}]];
  for (const [name, hooks] of configs) {
    const sets = Object.entries(hooks).filter(([k,v]) => k !== 'C' && v).map(([k,v]) => `window.AURELIA_${k} = ${v};`).join(' ');
    const expr = `(async () => {
      for (const k of ['AURELIA_PROBE','AURELIA_COMPOFF','AURELIA_NOCOMP','AURELIA_QX','AURELIA_FULLBAND','AURELIA_ATTACK','AURELIA_RELEASE']) delete window[k];
      ${sets}
      const inst = Engine.instrumentFor('Timpani');
      await Engine.loadSet(inst.sets[0]);
      const P = Object.assign({n: 'timp', label: 'Timpani', pan: .35, level: 1}, inst);
      const one = [{t: 0, dur: 1.5, vel: 1, pitch: 45, staff: 'timp', part: P}];
      const buf = await Engine.render(one, [P], ${SECS}, 44100);
      const blob = Engine.wav(buf);
      const ab = await blob.arrayBuffer(), u8 = new Uint8Array(ab);
      let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return JSON.stringify({b64: btoa(s), part: P.label + ' sets ' + P.sets.join(','), n: 1, chain: Engine.chainReport});
    })()`;
    const out = JSON.parse(await ev(expr));
    fs.writeFileSync(`${OUT}-${name}.wav`, Buffer.from(out.b64, 'base64'));
    console.log(name, '| part', out.part, '| events', out.n, '| chain', JSON.stringify(out.chain));
  }
  ws.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
