// The full mix, for the noise floor. A dry choir-only render has no floor by construction - it is
// digital silence between the notes - so the floor has to come from a render that carries the hall,
// the orchestra and the shipped chain, measured in the decay tail after the final note.
//
// Prints the gain structure with the render, and the tail length as its own figure: a piece that ends
// abruptly sounds like a render, one that decays sounds like a recording, and that is a property of
// the mix rather than of the notes.
const fs = require('fs'); const {spawn} = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SR = +arg('sr', 22050), PORT = +arg('port', 9371), OUT = arg('out', '/tmp/fullmix.wav');
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/fm' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], {stdio: 'ignore'});
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({port: PORT, callTimeoutMs: 1800000});
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 11000);
  const got = await page.ev(`(async()=>{
    window.AURELIA_LOG_PATH=[];
    const ev=Aurelia.events.map(e=>Object.assign({},e));
    const seen=new Set(), parts=[]; for(const e of ev) if(e.part&&!seen.has(e.part.n)){seen.add(e.part.n);parts.push(e.part);}
    const lastEnd=Math.max(...ev.map(e=>e.t+e.dur));
    const b=await Engine.render(ev,parts,lastEnd+1,${SR});
    const log=window.AURELIA_LOG_PATH;
    const master=log.find(r=>r.stage==='master');
    const buses=log.filter(r=>r.stage==='bus').map(r=>({part:r.part,choir:r.choir,level:r.level}));
    const sr=b.sampleRate, L=b.getChannelData(0), R=b.numberOfChannels>1?b.getChannelData(1):null;
    const n=L.length, ch=R?2:1, bytes=44+n*ch*2, buf=new ArrayBuffer(bytes), dv=new DataView(buf);
    const wr=(o,s)=>{for(let i=0;i<s.length;i++) dv.setUint8(o+i,s.charCodeAt(i));};
    wr(0,'RIFF'); dv.setUint32(4,bytes-8,true); wr(8,'WAVE'); wr(12,'fmt ');
    dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,ch,true);
    dv.setUint32(24,sr,true); dv.setUint32(28,sr*ch*2,true); dv.setUint16(32,ch*2,true); dv.setUint16(34,16,true);
    wr(36,'data'); dv.setUint32(40,n*ch*2,true);
    let o=44;
    for(let i=0;i<n;i++){ dv.setInt16(o,Math.max(-32767,Math.min(32767,Math.round(L[i]*32767))),true); o+=2;
      if(R){ dv.setInt16(o,Math.max(-32767,Math.min(32767,Math.round(R[i]*32767))),true); o+=2; } }
    const u8=new Uint8Array(buf); let bin='';
    for(let i=0;i<u8.length;i+=65536) bin+=String.fromCharCode.apply(null,u8.subarray(i,i+65536));
    return JSON.stringify({notes:ev.length, parts:parts.length, lastEnd:+lastEnd.toFixed(2), seconds:+(n/sr).toFixed(2), master, buses, b64:btoa(bin)});
  })()`);
  const o = JSON.parse(got);
  fs.writeFileSync(OUT, Buffer.from(o.b64, 'base64'));
  delete o.b64; fs.writeFileSync('/tmp/fullmix.json', JSON.stringify(o, null, 1));
  console.log(JSON.stringify({notes: o.notes, parts: o.parts, lastEnd: o.lastEnd, seconds: o.seconds, master: o.master}));
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
