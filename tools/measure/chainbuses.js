// Each bus soloed THROUGH THE CHAIN, so the split inside the master is measured rather than inferred from a
// common transfer. The dry stems answer what the score wrote; these answer what the listener hears from each
// bus once the reverb, the 4 kHz compressor split, the anchor and the room tone are in.
//
// Seeds are taken from the source index, so the two buses are the same performance as the both-stem and the
// master (tools/measure/stems.js, docs/EVIDENCE.md "Stems do not add up").
const fs = require('fs'); const {spawn} = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SR = +arg('sr', 22050), PORT = +arg('port', 9385);
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/cb' + PORT,
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], {stdio: 'ignore'});
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({port: PORT, callTimeoutMs: 1800000});
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 11000);
  const got = await page.ev(`(async()=>{
    Aurelia.events.forEach((e,i)=>{ e._rid = i; });
    const out={}, meta={};
    for (const which of ['choir','orchestra']) {
      window.AURELIA_DRY=undefined; window.AURELIA_NOCOMP=undefined; window.AURELIA_NOTONE=undefined; window.AURELIA_NOTRIM=undefined;
      window.AURELIA_LOG_PATH=[];
      const pick=e=> which==='choir' ? !!e.choir : !e.choir;
      const ev=Aurelia.events.filter(pick).map(e=>Object.assign({},e));
      const seen=new Set(), parts=[]; for(const e of ev) if(e.part&&!seen.has(e.part.n)){seen.add(e.part.n);parts.push(e.part);}
      const lastEnd=Math.max(...ev.map(e=>e.t+e.dur));
      const b=await Engine.render(ev,parts,lastEnd+1,${SR});
      const master=window.AURELIA_LOG_PATH.find(r=>r.stage==='master');
      let pk=0,sum=0,c=0;
      for(let ch=0;ch<b.numberOfChannels;ch++){const d=b.getChannelData(ch);for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>pk)pk=a;sum+=d[i]*d[i];c++;}}
      meta[which]={notes:ev.length, parts:parts.length, rmsDb:+(10*Math.log10(sum/c)).toFixed(2), peakDb:+(20*Math.log10(pk)).toFixed(2), master};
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
      out[which]=btoa(bin);
    }
    return JSON.stringify({meta, wavs:out});
  })()`);
  const o = JSON.parse(got);
  for (const k of Object.keys(o.wavs)) fs.writeFileSync('/downloads/chain_' + k + '.wav', Buffer.from(o.wavs[k], 'base64'));
  console.log(JSON.stringify(o.meta));
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
