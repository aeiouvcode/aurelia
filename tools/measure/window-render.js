// Render one time window of the whole ensemble, so a comparison can be reproduced from a named command.
//
// Why: the reference comparison in docs/EVIDENCE.md was measured on /tmp/ours80b.wav, a file nothing in this
// repository can produce - its name appears in a commit whose message names no command. A number measured on
// an unattributable file is worth less than a number measured on a smaller window anyone can rebuild, so this
// renders the window, prints its hash, and the comparison is re-measured on that.
//
//   node tools/measure/window-render.js --t0 41.81 --span 6 --pre 8 --sr 22050 --out /tmp/window_choir.wav
//   [--url http://127.0.0.1:8001/?score=lacrimosa]   to render a worktree of another branch
//
// --pre is context before the window: it carries the hall's approach into the window and gives the entry
// detector something to find. The output starts at t0 - pre, so a feature at piece time T sits at T - t0 + pre.
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const T0 = +arg('t0', 41.81), SPAN = +arg('span', 6), PRE = +arg('pre', 8), SR = +arg('sr', 22050);
const OUT = arg('out', '/tmp/window.wav'), PORT = +arg('port', 9395);
const URL_ = arg('url', 'http://127.0.0.1:8000/?score=lacrimosa');
// --only choir|inst|all filters the events before the render, so a change to one bus can be measured on that
// bus alone. The in-mix figure is the claim; the isolated one says whether the mechanism works at all.
const ONLY = arg('only', 'all');

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/wr' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 900000 });
  await page.open(URL_ + '&v=' + Date.now(), 12000);
  let notes = 0;
  for (let i = 0; i < 240 && !notes; i++) { notes = await page.ev('(window.Aurelia && Aurelia.events.length) || 0'); if (!notes) await sleep(500); }
  if (!notes) throw new Error('the page never parsed a score');

  const got = await page.ev(`(async()=>{
    const t0=${T0}, span=${SPAN}, pre=${PRE}, sr=${SR};
    const lo = t0 - pre, hi = t0 + span;
    const only = '${ONLY}';
    const ev = Aurelia.events.filter(e => e.t < hi && e.t + e.dur > lo)
      .filter(e => only === 'all' || (only === 'choir' ? !!e.choir : !e.choir))
      .map(e => Object.assign({}, e, {t: +(e.t - lo).toFixed(6)}));
    const seen = new Set(), parts = []; for (const e of ev) if (e.part && !seen.has(e.part.n)) { seen.add(e.part.n); parts.push(e.part); }
    const lastEnd = Math.max(...ev.map(e => e.t + e.dur));
    const b = await Engine.render(ev, parts, lastEnd + 1, sr);
    const sr2 = b.sampleRate, L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : null;
    const n = L.length, ch = R ? 2 : 1, bytes = 44 + n * ch * 2, buf = new ArrayBuffer(bytes), dv = new DataView(buf);
    const wr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    wr(0,'RIFF'); dv.setUint32(4, bytes - 8, true); wr(8,'WAVE'); wr(12,'fmt ');
    dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,ch,true);
    dv.setUint32(24,sr2,true); dv.setUint32(28,sr2*ch*2,true); dv.setUint16(32,ch*2,true); dv.setUint16(34,16,true);
    wr(36,'data'); dv.setUint32(40, n * ch * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) { dv.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), true); o += 2;
      if (R) { dv.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), true); o += 2; } }
    const u8 = new Uint8Array(buf); let bin = '';
    for (let i = 0; i < u8.length; i += 65536) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 65536));
    return JSON.stringify({events: ev.length, parts: parts.length, seconds: +(n / sr2).toFixed(2), b64: btoa(bin)});
  })()`);
  const o = JSON.parse(got);
  const buf = Buffer.from(o.b64, 'base64');
  fs.writeFileSync(OUT, buf);
  const sr = buf.readUInt32LE(24), ch = buf.readUInt16LE(22), frames = buf.readUInt32LE(40) / (ch * 2);
  console.log(JSON.stringify({
    out: OUT, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    window: { t0: T0, span: SPAN, pre: PRE, starts_at: +(T0 - PRE).toFixed(2) },
    sr, ch, seconds: +(frames / sr).toFixed(2), events: o.events, parts: o.parts
  }, null, 1));
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
