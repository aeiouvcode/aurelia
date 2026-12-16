// The 1 kHz step, as a chain question: at which stage does it appear?
//
// Our ensemble's spectrum is a plateau from 200 to 800 Hz, a 5.5 dB step down between 1 and 1.25 kHz,
// then a flat shelf to 8 kHz. A voice has no corner at 1 kHz; a filter or a crossover does. So the
// question is not "what is the spectrum" but "which stage makes the corner", and the only way to answer
// it is to render each stage on its own and look at the same bands.
//
// Renders the same 16 soprano notes four ways, with AURELIA_TAP naming the stage to stop at:
//   bank - the raw source into the formant filters (glottal pulse, no formants, no radiation)
//   out  - after the formant cascade and the lip-radiation shelf, before the envelope
//   body - after the note envelope (the normal voice output, before the bus)
//   none - the whole path, as shipped
// A tap render skips the envelope, so its level is not comparable - only its shape is.
const fs = require('fs'); const {spawn} = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const T0 = +arg('t0', 41.8), SPAN = +arg('span', 20), PART = arg('part', 'S'), SR = +arg('sr', 22050);
const PORT = +arg('port', 9337);

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/st' + PORT,
    '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', 'about:blank'], {stdio: 'ignore'});
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({port: PORT, callTimeoutMs: 300000});
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 11000);
  const got = await page.ev(`(async()=>{
    window.AURELIA_DRY=1; window.AURELIA_NOCOMP=1;
    const T0=${T0}, SPAN=${SPAN}, PART='${PART}', SR=${SR};
    const ev=Aurelia.events.filter(e=>e.choir===PART && e.t>=T0 && e.t<T0+SPAN).map(e=>Object.assign({},e,{t:e.t-T0}));
    const seen=new Set(), parts=[]; for(const e of ev) if(e.part&&!seen.has(e.part.n)){seen.add(e.part.n);parts.push(e.part);}
    const wav=b=>{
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
      return btoa(bin);
    };
    const out={notes:ev.length};
    for(const tap of ['bank','out','body','none']){
      window.AURELIA_TAP = tap==='none' ? '' : tap;
      const b=await Engine.render(ev.map(e=>Object.assign({},e)),parts,SPAN+1,SR);
      let pk=0,sum=0,c=0;
      for(let ch=0;ch<b.numberOfChannels;ch++){const d=b.getChannelData(ch);for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>pk)pk=a;sum+=d[i]*d[i];c++;}}
      out[tap]={peakDb:+(20*Math.log10(pk||1e-12)).toFixed(2), rmsDb:+(10*Math.log10((sum/c)||1e-24)).toFixed(2), wav:wav(b)};
    }
    window.AURELIA_TAP='';
    return JSON.stringify(out);
  })()`);
  const o = JSON.parse(got);
  console.log('notes', o.notes);
  for (const tap of ['bank', 'out', 'body', 'none']) {
    const r = o[tap];
    console.log(tap, 'peak', r.peakDb, 'rms', r.rmsDb);
    fs.writeFileSync('/tmp/tap_' + tap + '.wav', Buffer.from(r.wav, 'base64'));
  }
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
