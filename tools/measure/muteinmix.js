// The in-mix print: the full score, through the full chain, with ONE bus muted at its own level.
//
// The three domains this closes:
//   dry ratio    - buses with no chain at all;
//   soloed print - each bus as if it were alone in the chain, so it never pushes the compressor;
//   IN-MIX       - the bus in the graph it actually lives in, with the compressor driven by whatever is
//                  left. This is the closest measurable thing to what a listener hears, and it is what the
//                  8-12 per cent range in docs/EVIDENCE.md is waiting on.
//
// Muting at the bus (p.mute) removes the bus from the master AND from the reverb send, so the compressor
// sees only the remaining bus - which is the point. Room tone stays on in both prints because it is in the
// master; it is 25 dB below the quietest real passage and identical in both, so it does not bias a ratio.
const fs = require('fs'); const {spawn} = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SR = +arg('sr', 22050), PORT = +arg('port', 9387);
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/mm' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], {stdio: 'ignore'});
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({port: PORT, callTimeoutMs: 1800000});
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 11000);
  const got = await page.ev(`(async()=>{
    Aurelia.events.forEach((e,i)=>{ e._rid = i; });
    const out={}, meta={};
    for (const muted of ['choir','orchestra']) {
      const ev=Aurelia.events.map(e=>Object.assign({},e));
      const seen=new Set(), parts=[];
      for(const e of ev) if(e.part&&!seen.has(e.part.n)){seen.add(e.part.n);parts.push(e.part);}
      // mute the named bus; everything else plays as shipped
      const pm=parts.map(p=>Object.assign({},p,{mute: muted==='choir' ? !!p.choir : !p.choir}));
      const lastEnd=Math.max(...ev.map(e=>e.t+e.dur));
      const b=await Engine.render(ev,pm,lastEnd+1,${SR});
      let pk=0,sum=0,c=0;
      for(let ch=0;ch<b.numberOfChannels;ch++){const d=b.getChannelData(ch);for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>pk)pk=a;sum+=d[i]*d[i];c++;}}
      meta[muted]={notes:ev.length, mutedParts:pm.filter(p=>p.mute).length, rmsDb:+(10*Math.log10(sum/c)).toFixed(2), peakDb:+(20*Math.log10(pk)).toFixed(2)};
      const sr=b.sampleRate, L=b.getChannelData(0), R=b.numberOfChannels>1?b.getChannelData(1):null;
      const n=L.length, ch2=R?2:1, bytes=44+n*ch2*2, buf=new ArrayBuffer(bytes), dv=new DataView(buf);
      const wr=(o,s)=>{for(let i=0;i<s.length;i++) dv.setUint8(o+i,s.charCodeAt(i));};
      wr(0,'RIFF'); dv.setUint32(4,bytes-8,true); wr(8,'WAVE'); wr(12,'fmt ');
      dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,ch2,true);
      dv.setUint32(24,sr,true); dv.setUint32(28,sr*ch2*2,true); dv.setUint16(32,ch2*2,true); dv.setUint16(34,16,true);
      wr(36,'data'); dv.setUint32(40,n*ch2*2,true);
      let o=44;
      for(let i=0;i<n;i++){ dv.setInt16(o,Math.max(-32768,Math.min(32767,Math.round(L[i]*32767))),true); o+=2;
        if(R){ dv.setInt16(o,Math.max(-32768,Math.min(32767,Math.round(R[i]*32767))),true); o+=2; } }
      const u8=new Uint8Array(buf); let bin='';
      for(let i=0;i<u8.length;i+=65536) bin+=String.fromCharCode.apply(null,u8.subarray(i,i+65536));
      out[muted]=btoa(bin);
    }
    return JSON.stringify({meta, wavs:out});
  })()`);
  const o = JSON.parse(got);
  for (const k of Object.keys(o.wavs)) fs.writeFileSync('/downloads/inmix_no_' + k + '.wav', Buffer.from(o.wavs[k], 'base64'));
  console.log(JSON.stringify(o.meta));
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
