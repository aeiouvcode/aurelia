// The whole piece, choir only, with its note count and f0 distribution printed beside the figure.
//
// Three times in one night a window decided a number, and the third time was the low end: five of
// fourteen bass notes in a 20 s excerpt sit at 98-110 Hz, so that excerpt's low-end figure is about
// the passage as much as about the voice. A level measurement that cannot travel without its window
// cannot be compared to a differently-windowed one by accident.
const fs = require('fs'); const {spawn} = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SR = +arg('sr', 22050), PORT = +arg('port', 9353);
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/wp' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], {stdio: 'ignore'});
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({port: PORT, callTimeoutMs: 900000});
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 11000);
  const got = await page.ev(`(async()=>{
    window.AURELIA_DRY=1; window.AURELIA_NOCOMP=1;
    const ev=Aurelia.events.filter(e=>e.choir==='B').map(e=>Object.assign({},e));
    const seen=new Set(), parts=[]; for(const e of ev) if(e.part&&!seen.has(e.part.n)){seen.add(e.part.n);parts.push(e.part);}
    const end=Math.max(...ev.map(e=>e.t+e.dur))+1;
    const per={};
    for(const v of ['S','A','T','B']){const g=ev.filter(e=>e.choir===v);
      const f0=g.map(e=>440*Math.pow(2,(e.pitch-69)/12));
      per[v]={notes:g.length, lo:+Math.min(...f0).toFixed(1), hi:+Math.max(...f0).toFixed(1),
              in100:f0.filter(f=>f>=89.1&&f<112.2).length};}
    const b=await Engine.render(ev,parts,end,${SR});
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
    return JSON.stringify({notes:ev.length, end:+end.toFixed(1), per, b64:btoa(bin)});
  })()`);
  const o = JSON.parse(got);
  fs.writeFileSync('/tmp/bass_part.wav', Buffer.from(o.b64, 'base64'));
  delete o.b64; fs.writeFileSync('/tmp/bass_part.json', JSON.stringify(o, null, 1));
  console.log(JSON.stringify(o));
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
