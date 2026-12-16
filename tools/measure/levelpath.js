// Level path: one bar range of one part, rendered solo and in the ensemble through the same
// flags, with the gain printed at every stage between the note and the sample.
//
// The finding this exists to name: four solo choir renders of the same bars sat ~27 dB below
// the ensemble render of those bars. An incoherent sum of four parts is +6 dB, so the gap is a
// path difference. Guessing which stage is the bug is how a mix gets "fixed" twice, so this
// prints the stages and measures both renders instead.
//
//   node tools/measure/levelpath.js [--t0 41.8] [--span 20] [--part S] [--sr 22050]
const fs = require('fs'); const {spawn} = require('child_process');
const cdp = require('./cdp');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const T0 = +arg('t0', 41.8), SPAN = +arg('span', 20), PART = arg('part', 'S'), SR = +arg('sr', 22050);
const PORT = +arg('port', 9331);

(async () => {
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/lp' + PORT,
    '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', 'about:blank'], {stdio: 'ignore'});
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill); process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);
  const page = await cdp.connect({port: PORT, callTimeoutMs: 300000});
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 11000);

  const got = await page.ev(`(async()=>{
    window.AURELIA_DRY=1; window.AURELIA_NOCOMP=1;
    const T0=${T0}, SPAN=${SPAN}, PART='${PART}', SR=${SR};
    const E0=Aurelia.events;
    const win=e=>e.t>=T0 && e.t<T0+SPAN;
    const partsOf=ev=>{const seen=new Set(),ps=[];for(const e of ev) if(e.part&&!seen.has(e.part.n)){seen.add(e.part.n);ps.push(e.part);} return ps;};
    const rebase=ev=>ev.map(e=>Object.assign({},e,{t:e.t-T0}));
    const stat=b=>{
      let pk=0,sum=0,cnt=0;
      for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);
        for(let i=0;i<d.length;i++){const a=Math.abs(d[i]); if(a>pk)pk=a; sum+=d[i]*d[i]; cnt++;}}
      return {peakDb:+(20*Math.log10(pk||1e-12)).toFixed(2), rmsDb:+(10*Math.log10((sum/cnt)||1e-24)).toFixed(2)};
    };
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
    const all=E0.filter(win);
    const out={T0,SPAN,PART,counts:{}};
    const variants=[['S',['S']],['A',['A']],['T',['T']],['B',['B']],['ens',['S','A','T','B']]];
    for(const [tag,chs] of variants){
      const ev=rebase(all.filter(e=>chs.includes(e.choir)));
      out.counts[tag]={notes:ev.length, pitches:[...new Set(ev.map(e=>e.pitch))].length,
        lo:ev.length?Math.min(...ev.map(e=>e.pitch)):null, hi:ev.length?Math.max(...ev.map(e=>e.pitch)):null};
      const ps=partsOf(ev);
      const __tag=tag;
      window.AURELIA_LOG_PATH=[];
      const b=await Engine.render(ev,ps,SPAN+1,SR);
      const log=window.AURELIA_LOG_PATH;
      const st=stat(b);
      const voices=log.filter(r=>r.stage==='voice');
      const buses=log.filter(r=>r.stage==='bus');
      const route=log.filter(r=>r.stage==='route');
      const master=log.find(r=>r.stage==='master');
      const uniq=k=>[...new Set(voices.map(v=>v[k]))];
      out[__tag]={...st, parts:ps.map(p=>({n:p.n,label:p.label,choir:p.choir||null,level:p.level,pan:p.pan})),
        voices:voices.length, dropped:route.filter(r=>!r.found).length,
        amp:uniq('amp'), peak:uniq('peak'), singers:uniq('singers'), sgBase:uniq('sgBase'),
        gOut:uniq('gOut'), srcTrim:uniq('srcTrim'), busLevel:uniq('level'), master,
        expectedDb:+(20*Math.log10(Math.max(...voices.map(v=>v.peak))*Math.max(...voices.map(v=>v.gOut))*1*master.gain)).toFixed(2),
        wav:wav(b)};
    }
    return JSON.stringify(out);
  })()`);
  const o = JSON.parse(got);
  for (const tag of ['S', 'A', 'T', 'B', 'ens']) {
    if (!o[tag]) continue;
    const b64 = o[tag].wav; delete o[tag].wav;
    fs.writeFileSync('/tmp/lp_' + tag + '.wav', Buffer.from(b64, 'base64'));
  }
  fs.writeFileSync('/tmp/lp.json', JSON.stringify(o, null, 1));
  const slim = {counts: o.counts};
  for (const tag of ['S', 'A', 'T', 'B', 'ens']) {
    const r = o[tag]; if (!r) continue;
    slim[tag] = {peakDb: r.peakDb, rmsDb: r.rmsDb, expectedDb: r.expectedDb, parts: r.parts, voices: r.voices,
      dropped: r.dropped, amp: r.amp, peak: r.peak, singers: r.singers, sgBase: r.sgBase, gOut: r.gOut, busLevel: r.busLevel, master: r.master};
  }
  console.log(JSON.stringify(slim, null, 1));
  page.close(); kill(); process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
