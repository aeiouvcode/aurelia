// DEV HARNESS: white noise through the real master chain in a real browser, read back from the
// rendered files. Not shipped.
//   three renders, each Engine.render([], [], SECS, 44100) so only the probe is in the graph:
//     split   AURELIA_PROBE + AURELIA_COMPOFF   shipped crossover, compressor bypassed
//     bypass  AURELIA_PROBE + AURELIA_NOCOMP    no master chain, the flat reference
//     control AURELIA_PROBE + AURELIA_COMPOFF + AURELIA_QX=0.7071   Q written as linear
// Run (repo served on 8000, headless Chrome on 9224):
//   OUT=/tmp/probe SECS=6 PORT=9224 node tools/probe.js
// Rendered probe: white noise through the real master chain in the real browser.
// Three renders, each an Engine.render of empty events so only the probe is in the graph:
//   split   - shipped crossover, compressor bypassed (AURELIA_COMPOFF)
//   bypass  - no master chain at all (AURELIA_NOCOMP), the flat reference
//   control - same as split but Q forced to the linear-0.7071 mistake (AURELIA_QX)
const fs = require('fs');
const PORT = process.env.PORT || 9224, OUT = process.env.OUT || '/tmp/probe', SECS = +(process.env.SECS || 6);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t = list.find(x => x.type === 'page' && x.url.includes('8000')) || list.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const p = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { const {res, rej} = p.get(m.id); p.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } });
  const send = (m, params = {}) => new Promise((res, rej) => { const i = ++id; p.set(i, {res, rej}); ws.send(JSON.stringify({id: i, method: m, params})); });
  await new Promise(r => ws.addEventListener('open', r));
  const ev = async (expr, awaitP = true) => {
    const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: awaitP});
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  };
  await send('Network.enable'); await send('Network.setCacheDisabled', {cacheDisabled: true});
  await send('Page.navigate', {url: 'http://127.0.0.1:8000/?score=lacrimosa'});
  await sleep(7000);
  console.log('page', await ev(`JSON.stringify({engine: typeof Engine, sr: (new AudioContext).sampleRate})`));
  const configs = [['split', {PROBE: 1, COMPOFF: 1}], ['bypass', {PROBE: 1, NOCOMP: 1}], ['control', {PROBE: 1, COMPOFF: 1, QX: 0.7071}]];
  for (const [name, hooks] of configs) {
    const expr = `(async () => {
      for (const k of ['AURELIA_PROBE','AURELIA_COMPOFF','AURELIA_NOCOMP','AURELIA_QX','AURELIA_FULLBAND']) delete window[k];
      ${Object.entries(hooks).map(([k, v]) => `window.AURELIA_${k} = ${v};`).join(' ')}
      const t0 = performance.now();
      const buf = await Engine.render([], [], ${SECS}, 44100);
      const blob = Engine.wav(buf);
      const ab = await blob.arrayBuffer(), u8 = new Uint8Array(ab);
      let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return JSON.stringify({b64: btoa(s), ms: Math.round(performance.now() - t0), chain: Engine.chainReport});
    })()`;
    const out = JSON.parse(await ev(expr));
    fs.writeFileSync(`${OUT}-${name}.wav`, Buffer.from(out.b64, 'base64'));
    console.log(name, 'render', out.ms + 'ms', 'bytes', fs.statSync(`${OUT}-${name}.wav`).size, 'chain', JSON.stringify(out.chain));
  }
  ws.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
