// Stems for signal inspection: choir alone, orchestra alone, and both, dry and uncompressed, from the same
// source as the published master. A stem set is only useful if its parts add up, so:
//   - AURELIA_DRY, AURELIA_NOCOMP, AURELIA_NOTONE: the programme itself, not the chain;
//   - AURELIA_NOTRIM: the per-file safety trim would scale each stem by its own factor and break additivity;
//   - one scale factor computed across all three before writing, because the raw dry sum exceeds 0 dBFS
//     (the anchor is staged for the compressor) and clipping each file at int16 would break it too.
const fs = require('fs'); const {spawn} = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SR = +arg('sr', 22050), PORT = +arg('port', 9383);
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/st' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], {stdio: 'ignore'});
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({port: PORT, callTimeoutMs: 1800000});
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 11000);
  const got = await page.ev(`(async()=>{
    window.AURELIA_DRY=1; window.AURELIA_NOCOMP=1; window.AURELIA_NOTONE=1; window.AURELIA_NOTRIM=1;
    // No seeding override any more: the renderer seeds from each note's score identity (_sid), so a
    // filtered render plays the same take as the full one without the harness doing it.
    const bufs={}, meta={};
    for (const which of ['choir','orchestra','both']) {
      const pick=e=> which==='choir' ? !!e.choir : which==='orchestra' ? !e.choir : true;
      const ev=Aurelia.events.filter(pick).map(e=>Object.assign({},e));
      const seen=new Set(), parts=[]; for(const e of ev) if(e.part&&!seen.has(e.part.n)){seen.add(e.part.n);parts.push(e.part);}
      const lastEnd=Math.max(...ev.map(e=>e.t+e.dur));
      const b=await Engine.render(ev,parts,lastEnd+1,${SR});
      let pk=0; for(let ch=0;ch<b.numberOfChannels;ch++){const d=b.getChannelData(ch);for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>pk)pk=a;}}
      bufs[which]=b; meta[which]={notes:ev.length, parts:parts.length, seconds:+(b.length/b.sampleRate).toFixed(2), peakDb:+(20*Math.log10(pk||1e-12)).toFixed(2)};
    }
    let g=1; const ceil=Math.pow(10,-1/20);
    for (const k of Object.keys(bufs)) g=Math.min(g, ceil/Math.pow(10,meta[k].peakDb/20));
    const out={};
    for (const k of Object.keys(bufs)) {
      const b=bufs[k], sr=b.sampleRate, L=b.getChannelData(0), R=b.numberOfChannels>1?b.getChannelData(1):null;
      const n=L.length, ch=R?2:1, bytes=44+n*ch*2, buf=new ArrayBuffer(bytes), dv=new DataView(buf);
      const wr=(o,s)=>{for(let i=0;i<s.length;i++) dv.setUint8(o+i,s.charCodeAt(i));};
      wr(0,'RIFF'); dv.setUint32(4,bytes-8,true); wr(8,'WAVE'); wr(12,'fmt ');
      dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,ch,true);
      dv.setUint32(24,sr,true); dv.setUint32(28,sr*ch*2,true); dv.setUint16(32,ch*2,true); dv.setUint16(34,16,true);
      wr(36,'data'); dv.setUint32(40,n*ch*2,true);
      let o=44;
      for(let i=0;i<n;i++){ dv.setInt16(o,Math.max(-32768,Math.min(32767,Math.round(L[i]*g*32767))),true); o+=2;
        if(R){ dv.setInt16(o,Math.max(-32768,Math.min(32767,Math.round(R[i]*g*32767))),true); o+=2; } }
      const u8=new Uint8Array(buf); let bin='';
      for(let i=0;i<u8.length;i+=65536) bin+=String.fromCharCode.apply(null,u8.subarray(i,i+65536));
      out[k]=btoa(bin);
    }
    return JSON.stringify({meta, gain:+g.toFixed(4), gainDb:+(20*Math.log10(g)).toFixed(2), wavs:out});
  })()`);
  const o = JSON.parse(got);
  for (const k of Object.keys(o.wavs)) fs.writeFileSync('/downloads/stem_' + k + '_dry.wav', Buffer.from(o.wavs[k], 'base64'));
  console.log(JSON.stringify(o.meta), 'shared gain', o.gain, '(' + o.gainDb + ' dB)');
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
