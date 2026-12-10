// DEV HARNESS: drive the page's Download WAV path in a real browser.
// Not shipped. Lives under tools/ so the check can be re-run.
//   MODE=prep  URL=... PORT=9222        -> click #wav, wait for the save link, print its text
//   MODE=save  URL=... PORT=9222 DL=... -> click #saved and capture the file the browser writes
// Run (repo dir served on 8000, headless Chrome on 9222 with a persistent profile):
//   python3 -m http.server 8000 &
//   google-chrome --headless=new --remote-debugging-port=9222 --user-data-dir=/tmp/cp-persist about:blank &
//   MODE=prep URL='http://127.0.0.1:8000/?score=lacrimosa' node tools/wavcheck.js   # ~90-110 s
//   MODE=save DL=/tmp/dl node tools/wavcheck.js
const fs = require('fs'), path = require('path');
const URL_ = process.env.URL || 'http://127.0.0.1:8000/?score=lacrimosa';
const PORT = process.env.PORT || 9222, DL = process.env.DL || '/tmp/dl';
const WAIT = +(process.env.WAIT || 100), MODE = process.env.MODE || 'prep';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function listTargets() { return (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); }
function connect(wsUrl) {
  const ws = new WebSocket(wsUrl); let id = 0; const pending = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const {res, rej} = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, {res, rej}); ws.send(JSON.stringify({id: i, method, params})); });
  return new Promise((res, rej) => { ws.onopen = () => res({send, close: () => ws.close()}); ws.onerror = rej; });
}
const ev = async (c, expr) => (await c.send('Runtime.evaluate', {expression: expr, awaitPromise: false, returnByValue: true})).result.value;
(async () => {
  const page = (await listTargets()).find(t => t.type === 'page');
  const c = await connect(page.webSocketDebuggerUrl);
  await c.send('Page.enable');
  if (MODE === 'go') {
    fs.rmSync(DL, {recursive: true, force: true}); fs.mkdirSync(DL, {recursive: true});
    await c.send('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: DL, eventsEnabled: true}).catch(async () => {
      await c.send('Page.setDownloadBehavior', {behavior: 'allow', downloadPath: DL});
    });
    await c.send('Network.enable'); await c.send('Network.setCacheDisabled', {cacheDisabled: true});
    await c.send('Page.navigate', {url: URL_});
    await sleep(5000);
    console.log('PAGE', await ev(c, `JSON.stringify({label:(document.getElementById('wav')||{}).textContent, time:(document.getElementById('time')||{}).textContent, ua:navigator.userAgent})`));
    await ev(c, `document.getElementById('wav').click(); 'clicked'`);
    console.log('CLICKED at', new Date().toISOString());
    c.close(); process.exit(0);
  }
  if (MODE === 'poll') {
    const t0 = Date.now();
    let out = null;
    while (Date.now() - t0 < WAIT * 1000) {
      await sleep(2000);
      const s = JSON.parse(await ev(c, `JSON.stringify({hidden:(document.getElementById('saved')||{}).hidden, text:(document.getElementById('saved')||{}).textContent, status:(document.getElementById('status')||{}).textContent, disabled:(document.getElementById('wav')||{}).disabled})`));
      const files = fs.readdirSync(DL).map(f => f + ':' + fs.statSync(path.join(DL, f)).size);
      console.log('POLL', ((Date.now()-t0)/1000).toFixed(0)+'s', JSON.stringify(s), files.join(','));
      if (files.length && files.every(f => !f.includes('crdownload'))) { out = {s, files}; break; }
    }
    console.log('DONE', JSON.stringify(out));
    c.close(); process.exit(out ? 0 : 2);
  }
  if (MODE === 'prep') {
    await c.send('Network.enable'); await c.send('Network.setCacheDisabled', {cacheDisabled: true});
    await c.send('Page.navigate', {url: URL_});
    await sleep(5000);
    console.log('PAGE', await ev(c, `JSON.stringify({label:(document.getElementById('wav')||{}).textContent, disabled:(document.getElementById('wav')||{}).disabled, time:(document.getElementById('time')||{}).textContent, status:(document.getElementById('status')||{}).textContent})`));
    const t0 = Date.now();
    await ev(c, `document.getElementById('wav').click(); 'clicked'`);
    let out = null;
    while (Date.now() - t0 < WAIT * 1000) {
      await sleep(2000);
      const s = JSON.parse(await ev(c, `JSON.stringify({hidden:(document.getElementById('saved')||{}).hidden, text:(document.getElementById('saved')||{}).textContent, status:(document.getElementById('status')||{}).textContent, disabled:(document.getElementById('wav')||{}).disabled})`));
      console.log('POLL', ((Date.now()-t0)/1000).toFixed(0)+'s', JSON.stringify(s));
      if (!s.hidden && s.text) { out = {...s, secs: ((Date.now() - t0) / 1000).toFixed(1)}; break; }
    }
    console.log('SAVE_LINK', JSON.stringify(out));
    c.close(); process.exit(out ? 0 : 2);
  } else {
    fs.rmSync(DL, {recursive: true, force: true}); fs.mkdirSync(DL, {recursive: true});
    await c.send('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: DL, eventsEnabled: true}).catch(async () => {
      await c.send('Page.setDownloadBehavior', {behavior: 'allow', downloadPath: DL});
    });
    const t0 = Date.now();
    await ev(c, `document.getElementById('saved').click(); 'saved-clicked'`);
    let file = null;
    while (Date.now() - t0 < WAIT * 1000) {
      await sleep(1000);
      const files = fs.readdirSync(DL).filter(f => !f.endsWith('.crdownload'));
      if (files.length) {
        const p = path.join(DL, files[0]); const a = fs.statSync(p).size; await sleep(1500); const b = fs.statSync(p).size;
        if (a === b && b > 0) { file = {name: files[0], size: b, secs: ((Date.now() - t0) / 1000).toFixed(1)}; break; }
      }
    }
    console.log('FILE', JSON.stringify(file));
    c.close(); process.exit(file ? 0 : 1);
  }
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
