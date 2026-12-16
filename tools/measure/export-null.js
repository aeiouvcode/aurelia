// Two exports through the app's own #wav button, at the app's own rate, for the neutrality null.
//
// Why a second harness: docs/EVIDENCE.md records the harness renders at 22050 Hz moving 0.152 per cent of
// samples, and FEATURE-MAP.md records the 44100 Hz export moving 0.03 per cent. Both are documented as if
// they describe the same thing, so one of them is wrong about its path. This drives the real export -
// click #wav, let download() render and encode - and writes the bytes the button would have saved.
//
// The blob is captured by wrapping URL.createObjectURL before the click, so the bytes are the export's
// own; nothing here re-renders or re-encodes anything.
//
// Usage: node tools/measure/export-null.js --out /tmp/export1.wav --port 9391
//        [--url http://127.0.0.1:8001/?score=lacrimosa]   to export a different build
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('port', 9391), OUT = arg('out', '/tmp/export1.wav');
const URL_ = arg('url', 'http://127.0.0.1:8000/?score=lacrimosa');

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/xn' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 600000 });
  await page.open(URL_ + '&v=' + Date.now(), 12000);

  // the score has to be parsed before the button does anything
  let notes = 0;
  for (let i = 0; i < 240 && !notes; i++) { notes = await page.ev('(window.Aurelia && Aurelia.events.length) || 0'); if (!notes) await sleep(500); }
  if (!notes) throw new Error('the page never parsed a score');

  const env = await page.ev(`JSON.stringify({cores: navigator.hardwareConcurrency || 1, slices: window.AURELIA_SLICES || null, phone: matchMedia('(max-width: 600px)').matches, singers: window.AURELIA_SINGERS || 12})`);

  await page.ev(`(()=>{ const orig = URL.createObjectURL; window.__cap = null;
    URL.createObjectURL = b => { window.__cap = b; return orig.call(URL, b); }; return 1; })()`);
  const t0 = Date.now();
  await page.ev(`document.getElementById('wav').click(); 1`);

  let size = 0;
  for (let i = 0; i < 3000; i++) {
    size = await page.ev('window.__cap ? window.__cap.size : 0');
    if (size > 0) break;
    await sleep(1000);
    if (i % 15 === 0) process.stderr.write(`[export] ${((Date.now() - t0) / 1000).toFixed(0)}s, status: ` +
      (await page.ev(`(document.getElementById('status') || {}).textContent || ''`)) + '\n');
  }
  if (!size) throw new Error('the export never produced a blob');
  const secs = (Date.now() - t0) / 1000;

  const b64len = await page.ev(`(async()=>{ const ab = await window.__cap.arrayBuffer(); window.__u8 = new Uint8Array(ab);
    let s = ''; for (let i = 0; i < window.__u8.length; i += 65536) s += String.fromCharCode.apply(null, window.__u8.subarray(i, i + 65536));
    window.__b64 = btoa(s); return window.__b64.length; })()`);
  const CH = 6000000, parts = [];
  for (let o = 0; o < b64len; o += CH) parts.push(await page.ev(`window.__b64.slice(${o}, ${o + CH})`));
  const buf = Buffer.from(parts.join(''), 'base64');
  fs.writeFileSync(OUT, buf);

  // read the header back off the file rather than from the page: the claim is about the bytes
  const sr = buf.readUInt32LE(24), ch = buf.readUInt16LE(22), bits = buf.readUInt16LE(34);
  const dataLen = buf.readUInt32LE(40), frames = dataLen / (ch * bits / 8);
  console.log(JSON.stringify({
    out: OUT, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    sr, ch, bits, seconds: +(frames / sr).toFixed(3), blobSize: size, encodeSecs: +secs.toFixed(1),
    env: JSON.parse(env)
  }, null, 1));
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
