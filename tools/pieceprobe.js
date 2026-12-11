// DEV HARNESS: full-piece renders through the page's own Download WAV path, one per configuration,
// so programme-material comparisons use the shipped export path. Not shipped.
//   configs: split (shipped) | slow (fullband, attack 0.10 s) | bypass (no master chain)
// Run (repo served on 8000, headless Chrome on 9224; about 2.5 min per configuration):
//   PORT=9224 DL=/tmp/pc node tools/pieceprobe.js
// Full-piece renders through the page's own Download WAV path, one per configuration.
const fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 9224, DL = process.env.DL || '/tmp/pc';
const configs = [
  ['split', {}],
  ['slow', { AURELIA_FULLBAND: 1, AURELIA_ATTACK: 0.10 }],
  ['bypass', { AURELIA_NOCOMP: 1 }],
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t = list.find(x => x.type === 'page' && x.url.includes('8000')) || list.find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const p = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { const {res, rej} = p.get(m.id); p.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } });
  const send = (m, params = {}) => new Promise((res, rej) => { const i = ++id; p.set(i, {res, rej}); ws.send(JSON.stringify({id: i, method: m, params})); });
  await new Promise(r => ws.addEventListener('open', r));
  const ev = async expr => { const r = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
  fs.mkdirSync(DL, {recursive: true});
  for (const [name, hooks] of configs) {
    await send('Network.enable'); await send('Network.setCacheDisabled', {cacheDisabled: true});
    await send('Page.navigate', {url: 'http://127.0.0.1:8000/?score=lacrimosa'}); await sleep(7000);
    const sets = Object.entries(hooks).map(([k, v]) => `window.${k} = ${v};`).join(' ') || '';
    await ev(`(() => { for (const k of ['AURELIA_FULLBAND','AURELIA_ATTACK','AURELIA_NOCOMP']) delete window[k]; ${sets} return 'ok'; })()`);
    const before = Date.now();
    await ev(`document.getElementById('wav').click(); 'clicked'`);
    let st = null;
    while (Date.now() - before < 400000) {
      await sleep(3000);
      st = JSON.parse(await ev(`JSON.stringify({hidden:(document.getElementById('saved')||{}).hidden,text:(document.getElementById('saved')||{}).textContent})`).catch(() => '{"hidden":true,"text":""}'));
      if (st && st.hidden === false && st.text) break;
    }
    if (!st || st.hidden !== false) { console.log(name, 'TIMEOUT'); break; }
    const secs = ((Date.now() - before) / 1000).toFixed(1);
    await send('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: DL, eventsEnabled: true}).catch(async () => send('Page.setDownloadBehavior', {behavior: 'allow', downloadPath: DL}));
    await ev(`document.getElementById('saved').click(); 'saved'`);
    let f = null;
    for (let i = 0; i < 60 && !f; i++) { await sleep(1000); const fs2 = fs.readdirSync(DL).filter(x => !x.endsWith('.crdownload')); if (fs2.length) f = fs2[0]; }
    if (!f) { console.log(name, 'NO FILE'); break; }
    fs.renameSync(path.join(DL, f), path.join(DL, `${name}.wav`));
    console.log(name, 'render', secs + 's', 'bytes', fs.statSync(path.join(DL, `${name}.wav`)).size, 'chain', await ev(`JSON.stringify(Engine.chainReport)`));
  }
  ws.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
